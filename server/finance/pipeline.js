// The agents' pipeline. One email or one uploaded file goes through:
//   collector (download, fingerprint, de-duplicate) → ocr (Claude reads it) → validation (rules)
//   → classification (company, project, category) → the document waits in review for a person.
import crypto from 'node:crypto'
import { env, costOf, MIME_OK, MAX_FILE, QUOTA_STOP, TIME_BUDGET_MS, DOC_TYPES } from './env.js'
import { sb, one, insert, patch, q, rpc, upload, download, storageUsage, audit } from './db.js'
import { noteSpend, overBudget } from './budget.js'
import { understandingIssues } from '../../src/pages/finance/understand.js'
import { allocationInText } from '../../src/pages/finance/vatRules.js'
import { extract, understandDoc, verify, needsVerify, crossCheck, relevanceOf, firstReadOk, CLASS_LABEL, RELEVANT_CLASSES } from './extract.js'
import { validate, minConfidence } from './validate.js'
import { dateFromEmail } from './emailDate.js'
import { assign, identifySupplier, settings, flushHits } from './assign.js'
import { applyUploadChoice, keepMismatch } from './uploadChoice.js'
import { gate, triage } from './triage.js'
import { forwardInfo, forwardedMeta, addrOf } from './forwarded.js'
import { expand, readable, mimeByName, ZIP, DOCX, XLSX, TIFF } from './unpack.js'
import { fetchFromEmail } from './linked.js'
import * as gmail from './providers/gmail.js'
import * as outlook from './providers/outlook.js'

// senders that mail a receipt for a payment made to someone else
const PAYMENT_SERVICE = /paypal|payoneer|stripe\.com|tranzila|cardcom|payplus|meshulam|grow\.(link|business)|bit\.co\.il/i

export const PROVIDERS = { gmail, outlook }
/* a reading failure in words the office can act on; the known causes come from Anthropic's API, anything else as is */
export function explainFailure(e) {
  const m = String(e?.message || e || '')
  if (/credit balance is too low|billing/i.test(m)) return 'אין יתרה בחשבון Claude (Anthropic). מנהל המערכת מוסיף קרדיט ב-console.anthropic.com › Plans & Billing, ואז "קריאה מחדש"'
  if (/invalid x-api-key|authentication_error|401/i.test(m)) return 'מפתח Claude לא תקין. בודקים את ANTHROPIC_API_KEY ב-Vercel'
  if (/overloaded|rate.?limit|529|429/i.test(m)) return 'שירות הקריאה עמוס כרגע'
  return m.slice(0, 200)
}
// the reading account cannot work until a person fixes it (no credit, a bad key): not the file's fault. An overload is
// different: it passes by itself, and keeps the nightly retry with its attempts
export const isOutage = (why) => /אין יתרה בחשבון Claude|מפתח Claude לא תקין/.test(String(why || ''))
const isoDate = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s : null)
const digits = (s) => String(s || '').replace(/\D/g, '') || null
const money = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null)
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex')
const extOf = (mime) => ({ 'application/pdf': 'pdf', [DOCX]: 'docx', [XLSX]: 'xlsx', [TIFF]: 'tif', 'image/jpeg': 'jpg' }[mime] || (mime.startsWith('text/') ? 'html' : mime.split('/')[1]))
// what the mail scan accepts: what Claude reads directly, and what unpack.js turns into something it reads
export const MAIL_OK = new Set([...MIME_OK, ZIP, DOCX, XLSX, TIFF])
export const mimeOf = (name, given) => {
  if (MAIL_OK.has(given)) return given
  return mimeByName(name) || given
}

/* every source reads documents the same way: a full reading, then, when the reading is unsure, the arithmetic does
   not close or the image is poor, a second independent reading of the critical fields (validation layer 3) */
/* The reading, in tiers (docs/finance/AI-COST.md):
   1. the small model reads (about a twentieth of the mid model's price);
   2. its reading is kept only when it passes firstReadOk (an expense document, a total, a supplier, a date in range,
      a number on a tax document, sure of the key fields, the sums close, a VAT rate that exists, a valid company id);
   3. otherwise the mid model reads it from the start, and the small reading is dropped;
   4. the strongest model checks the critical fields only when the reading is still unsure (needsVerify), as before.
   A small reading that fails is the price of the cascade: it is counted, so the screen shows whether it pays off. */
/* the group's companies, given to the reading so it says which of them a document is addressed to (owner, 2026-12-30: four
   handwritten invoices with the company written clearly on them came in without a company). Read once a minute at most. */
let groupCache = { at: 0, list: [] }
export async function groupNames() {
  if (Date.now() - groupCache.at < 60_000) return groupCache.list
  const rows = (await sb('fin_businesses?select=name,commercial_name,name_en,active').catch(() => [])) || []
  const list = rows.filter((b) => b.active !== false && b.name).map((b) => [...new Set([b.name, b.commercial_name, b.name_en].filter(Boolean))].join(' / '))
  groupCache = { at: Date.now(), list }
  return list
}
export async function readDocument(input, runs, { deadline = Infinity } = {}) {
  if (!input.companies) input = { ...input, companies: await groupNames() }
  const tally = (k) => { if (runs) runs.ocr.stat.details[k] = (runs.ocr.stat.details[k] || 0) + 1 }
  let x; const usage = { in: 0, out: 0, calls: 0, usd: 0 }
  const add = (u) => { usage.in += u?.in || 0; usage.out += u?.out || 0; usage.calls += u?.calls || 1; usage.usd += u?.usd || 0 }
  let first = null
  if (env.tiered() && env.modelFirst() !== env.modelExtract()) {
    try {
      first = await extract(input, { model: env.modelFirst() })
      add(first._usage)
      if (runs) runs.ocr.stat.details.first_usd = (runs.ocr.stat.details.first_usd || 0) + (first._usage?.usd || 0)
    } catch (e) {
      // the service itself failing (overloaded, down, the network) fails the reading: the mid model would meet the same
      // service, and the night retry is the plan for that. An answer that could not be used (cut off, refused, not
      // JSON) is the small model's limit: the mid model reads it
      if (e?.status === 429 || e?.status >= 500 || /overload|timeout|ECONN|fetch failed|network/i.test(String(e?.message || e))) throw e
      first = null
    }
  }
  const verdict = first ? firstReadOk(first) : { ok: false, why: ['first_failed'] }
  if (first && verdict.ok) { x = first; x.reading = { tier: 'small', model: first._usage?.model || env.modelFirst() }; tally('tier_small') }
  else {
    x = await extract(input)
    add(x._usage)
    x.reading = { tier: first ? 'escalated' : 'mid', model: x._usage?.model || env.modelExtract(), ...(first ? { why: verdict.why } : {}) }
    tally(first ? 'tier_escalated' : 'tier_mid')
  }
  if (x.is_financial_document && needsVerify(x) && Date.now() > deadline) x.verification = { skipped: 'time' }
  else if (x.is_financial_document && needsVerify(x)) {
    try {
      const y = await verify(input)
      const cc = crossCheck(x, y)
      x.field_confidence = cc.field_confidence
      x.verification = { second: y, disagree: cc.disagree, at: new Date().toISOString() }
      add(y._usage)
      if (runs) runs.validation.stat.details.verified = (runs.validation.stat.details.verified || 0) + 1
    } catch (e) { x.verification = { error: String(e.message || e).slice(0, 200) } }
  }
  // the understanding: its own call, a financial document only, never fails the reading
  // the same time rule as the verification; it is cut at deadline + 28 s, inside the function's 60 s
  if (x.is_financial_document && Date.now() < deadline) {
    try { const u = await understandDoc(input, { ms: Math.min(30_000, Number.isFinite(deadline) ? deadline + 28_000 - Date.now() : 30_000) }); x.understanding = u.understanding; add(u.usage); tally('understood') }
    catch (e) { x.understanding_error = String(e.message || e).slice(0, 200); tally('understand_failed') }
  } else if (x.is_financial_document) x.understanding_error = 'time'
  Object.defineProperty(x, '_usage', { value: usage, enumerable: false, configurable: true, writable: true })
  if (runs) runs.ocr.stat.details.cost_usd = (runs.ocr.stat.details.cost_usd || 0) + (usage.usd || 0)
  noteSpend(usage.usd)
  return x
}
const usageFields = (x, prev = {}) => ({ ai_tokens_in: (prev.ai_tokens_in || 0) + (x?._usage?.in || 0), ai_tokens_out: (prev.ai_tokens_out || 0) + (x?._usage?.out || 0), ai_calls: (prev.ai_calls || 0) + (x?._usage?.calls || 0) })

/* a failed reading is tried again in the next night run (00:23 UTC), at most 3 times in all; then it waits for a
   person. Retrying during the day would spend money on the same file again and again. */
export const MAX_ATTEMPTS = 3
export const NIGHT_UTC = { h: 0, m: 23 }
export function nextNight(from = new Date()) {
  const t = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), NIGHT_UTC.h, NIGHT_UTC.m))
  if (t.getTime() - from.getTime() < 60 * 60_000) t.setUTCDate(t.getUTCDate() + 1)   // too close: the night after
  return t
}
export const nextRetry = (failures) => (failures >= MAX_ATTEMPTS ? null : new Date(nextNight().getTime() - 60_000).toISOString())

let catCache = null
// company names for the upload-choice warning (read per reading: a company added a minute ago is named too)
const companyNames = async () => { const l = (await sb('fin_businesses?select=id,name').catch(() => [])) || []; const m = new Map(l.map((b) => [b.id, b.name])); return (id) => m.get(id) || '' }
const categories = async () => (catCache ||= ((await sb('fin_categories?select=name&order=sort')) || []).map((c) => c.name))
const automation = async (key) => one(`fin_automations?key=eq.${key}&select=*`)

/* Claude's answer → document fields, issues and suggestions. Never approves. */
/* An email that is itself the receipt (no file attached; the subject says "receipt" / "קבלה": Meta ads, app stores, online
   services) is a receipt, not a "payment confirmation" of an invoice held elsewhere. As a confirmation it would be left out
   of every report and of the archive, and the expense would be missed. */
export const bodyReceipt = (docType, mime, subject) => docType === 'payment_confirmation' && String(mime || '').startsWith('text/') && /קבלה|receipt/i.test(String(subject || '')) && !/אישור הזמנה|order confirmation/i.test(String(subject || ''))

/* Two printed document numbers that are the same number: equal as written, equal once only the digits are kept
   ("2026-0012" / "2026/0012"), or one is the end of the other ("02/130603" / "130603", a branch or book prefix) when the
   totals are also equal. Short numbers (under 4 digits) only count as written: "12" and "0012" may be two receipts. */
const digitsOf = (s) => String(s ?? '').replace(/\D/g, '').replace(/^0+/, '')
export function sameDocNumber(a, b, { total = null, otherTotal = null } = {}) {
  const x = String(a ?? '').trim(); const y = String(b ?? '').trim()
  if (!x || !y) return false
  if (x === y) return true
  const dx = digitsOf(x); const dy = digitsOf(y)
  if (dx.length < 4 || dy.length < 4) return false
  if (dx === dy) return true
  // the totals agree, or one side has none (an email that only names the document and links to it)
  const has = (v) => v !== null && v !== undefined && v !== ''
  const sameTotal = !has(total) || !has(otherTotal) || Number(total) === Number(otherTotal)
  if (!sameTotal) return false
  const [short, long] = dx.length < dy.length ? [dx, dy] : [dy, dx]
  return short.length >= 5 && long.endsWith(short)
}

/* the document already in the system that is this one: the same issuer (VAT number, or the matched supplier when one of
   the readings missed the VAT number) and the same document number (sameDocNumber). The earliest wins. */
export async function sameDocumentIn({ doc_number, supplier_vat_id, supplier_id, total_amount }, { selfId = null } = {}) {
  if (!doc_number) return null
  const not = selfId ? `&id=neq.${selfId}` : ''
  const whos = [supplier_vat_id ? `supplier_vat_id=eq.${supplier_vat_id}` : null, supplier_id ? `supplier_id=eq.${supplier_id}` : null].filter(Boolean)
  for (const who of whos) {
    const exact = (await one(`fin_documents?${who}&doc_number=eq.${q(doc_number)}&status=not.in.(rejected,duplicate,archived)${not}&select=id&order=created_at.asc`))?.id
    if (exact) return exact
    const cands = (await sb(`fin_documents?${who}&doc_number=not.is.null&status=not.in.(rejected,duplicate,archived)${not}&select=id,doc_number,total_amount&order=created_at.asc&limit=300`)) || []
    const hit = cands.find((c) => sameDocNumber(c.doc_number, doc_number, { total: total_amount, otherTotal: c.total_amount }))?.id
    if (hit) return hit
  }
  return null
}

/* The night sweep: an email document still waiting for a person (review / failed) that is the same document as one
   already in the system is joined to it, the way the scan does it now. Cleans what came in before this rule, or what was
   read before the paper was uploaded by hand. Only automatic sources; never an approved document. */
export async function sweepEmailDuplicates({ days = 45, limit = 200 } = {}) {
  const since = new Date(Date.now() - days * 86400_000).toISOString()
  const open = (await sb(`fin_documents?source=in.(gmail,outlook,forward)&status=in.(review,failed)&doc_number=not.is.null&created_at=gte.${encodeURIComponent(since)}&select=id,file_path,file_name,file_mime,file_size,file_hash,doc_number,supplier_vat_id,supplier_id,total_amount,created_at,source,mailbox_id,email_subject,email_from&order=created_at.desc&limit=${limit}`)) || []
  let joined = 0
  for (const d of open) {
    const into = await sameDocumentIn(d, { selfId: d.id })
    if (!into || into === d.id) continue
    // only into an earlier document, or into one a person brought (a hand upload / WhatsApp is the one that stays)
    const orig = await one(`fin_documents?id=eq.${into}&select=id,created_at,source`)
    if (!orig || (isAutomaticSource(orig.source) && String(orig.created_at) > String(d.created_at))) continue
    await absorbDuplicate({ originalId: into, path: d.file_path, name: d.file_name, mime: d.file_mime, size: d.file_size, hash: d.file_hash, meta: d, why: 'night sweep: same supplier and document number' })
    await sb(`fin_documents?id=eq.${d.id}`, { method: 'DELETE', prefer: 'return=minimal' })
    joined++
  }
  return { checked: open.length, joined }
}

/* A document the mail scan (or a forward) brings in that is already in the system, uploaded by hand, by WhatsApp or by an
   earlier email: no second document is made. The file joins the one already there as an attachment ("הגיע גם במייל"),
   its fingerprint goes to the skipped list so the next scan passes it without reading it again, and the log says so. */
const AUTOMATIC = new Set(['gmail', 'outlook', 'forward'])
export const isAutomaticSource = (source) => AUTOMATIC.has(String(source || ''))
export async function absorbDuplicate({ originalId, path, name, mime, size, hash, meta = {}, why = '' }) {
  const from = meta.source === 'forward' ? 'בהעברה' : 'במייל'
  await insert('fin_document_attachments', { document_id: originalId, kind: 'file', file_path: path, file_name: String(name || 'copy').slice(0, 200), file_mime: mime || null, file_size: size || null, note: `אותו מסמך הגיע גם ${from}${meta.email_from ? ` מ-${String(meta.email_from).slice(0, 120)}` : ''}`, created_by: null }, 'return=minimal').catch(() => {})
  await insert('fin_skipped', { source: meta.source || null, mailbox_id: meta.mailbox_id || null, email_subject: meta.email_subject || null, email_from: meta.email_from || null, file_name: String(name || '').slice(0, 200), file_hash: hash || null, document_class: 'duplicate', reason: 'כבר במערכת, צורף למסמך הקיים' }, 'return=minimal').catch(() => {})
  await audit('document', originalId, 'duplicate_absorbed', { file_name: name || null, from: meta.email_from || null, source: meta.source || null, why }, { email: 'agent' }).catch(() => {})
}

export async function analyze(x, { selfId = null, selfCreated = null, mailbox = null, fromEmail = '', subject = '', text = '', mime = '', fileName = '', emailDate = null } = {}, runs) {
  const vat = digits(x.supplier_vat_id)
  const fields = {
    supplier_name: x.supplier_name || null,
    supplier_vat_id: vat,
    doc_type: bodyReceipt(x.doc_type, mime, subject) ? 'receipt' : DOC_TYPES.includes(x.doc_type) ? x.doc_type : 'other',
    doc_number: String(x.doc_number || '').trim() || null,
    issue_date: isoDate(x.issue_date),
    due_date: isoDate(x.due_date),
    payment_date: isoDate(x.payment_date),
    currency: /^[A-Z]{3}$/.test(x.currency || '') ? x.currency : 'ILS',
    amount_before_vat: money(x.amount_before_vat),
    vat_amount: money(x.vat_amount),
    total_amount: money(x.total_amount),
    description: x.description || null,
    payment_method: x.payment_method || null,
    field_confidence: x.field_confidence || null,
    quality: x.quality || null,
    page_count: Number.isInteger(x.page_count) ? x.page_count : null,
    document_class: x.document_class || null,
    relevance: Number.isFinite(Number(x.relevance_confidence)) ? Math.round(Number(x.relevance_confidence) * 100) / 100 : null,
    confidence: minConfidence(x.field_confidence),
    extraction: { ...x, allocation_number: allocationInText(x) },
    email_subject: subject || undefined,
  }
  // no date printed on a document that came by email (Meta's receipts): the date written in the email, else the day it was
  // sent (owner, 2026-12-20: "you must work out the date from when the invoice was emailed or from the email's body")
  const fromMail = !fields.issue_date && emailDate ? dateFromEmail({ text: [text, x.notes, x.totals_text, x.description].filter(Boolean).join('\n'), emailDate }) : null
  if (fromMail) { fields.issue_date = fromMail.date; fields.field_confidence = { ...(fields.field_confidence || {}), issue_date: fromMail.source === 'email_body' ? 0.85 : 0.75 } }
  // step 4: the supplier (existing, or a suggestion that waits for approval in controlled mode)
  const cfg = await settings()
  const sup = await identifySupplier(x, { fromEmail, cfg, documentId: selfId })
  const supplier = sup.supplier
  fields.supplier_id = supplier?.id || null
  if (x.supplier_email) fields.supplier_email = x.supplier_email

  // steps 5-7: company, category, project
  const cls = await assign({ fields, x, mailbox, fromEmail, text, supplier, cfg, documentId: selfId, fileName })
  if (runs) runs.classification.stat.processed++
  for (const k of ['business_id', 'project_id', 'category', 'business_source']) if (cls[k]) fields[k] = cls[k]
  fields.suggestions = { ...cls.suggestions, supplier: { value: supplier?.id || null, match: sup.match, confidence: Math.round((sup.confidence || 0) * 100) / 100, pending: !!sup.pending } }
  fields.ai_snapshot = { supplier_id: supplier?.id || null, supplier_match: sup.match, business_id: cls.suggestions.business_id?.value || null, category: cls.suggestions.category?.value || null, project_id: cls.suggestions.project_id?.value || null }
  fields._pendingHits = cls.pendingHits

  // validation
  const not = selfId ? `&id=neq.${selfId}` : ''
  const dupCheck = await automation('duplicate_check')
  let duplicateOf = null; let possibleDuplicate = false
  if (dupCheck?.enabled !== false) {
    // signal 1: the same issuer and the same document number (any source, any file). The issuer is its VAT number, or the
    // supplier the reading matched when one of the two readings missed the VAT number; the number is compared written
    // either way ("02/130603" on the paper a person uploaded, "130603" in the email), see sameDocNumber
    duplicateOf = await sameDocumentIn({ doc_number: fields.doc_number, supplier_vat_id: vat, supplier_id: fields.supplier_id, total_amount: fields.total_amount }, { selfId })
    // signal 2: the same supplier, total and date (±1 day): a photo of an invoice that also arrived by email
    if (!duplicateOf && fields.total_amount !== null && fields.issue_date && (fields.supplier_id || vat)) {
      const d0 = new Date(`${fields.issue_date}T00:00:00Z`); const lo = new Date(d0.getTime() - 86400_000).toISOString().slice(0, 10); const hi = new Date(d0.getTime() + 86400_000).toISOString().slice(0, 10)
      const who = fields.supplier_id ? `supplier_id=eq.${fields.supplier_id}` : `supplier_vat_id=eq.${vat}`
      // two receipts with different printed numbers are two purchases (two coffees, two fuel fill-ups): only a copy
      // without a number, or with the same number, is suspected; and only an earlier document can be "the original"
      // a receipt with a number is compared only with the same number; one without a number with any earlier receipt
      const numbers = fields.doc_number ? `&doc_number=eq.${q(fields.doc_number)}` : ''
      const earlier = selfCreated ? `&created_at=lt.${encodeURIComponent(selfCreated)}` : ''
      possibleDuplicate = (await one(`fin_documents?${who}&total_amount=eq.${fields.total_amount}&issue_date=gte.${lo}&issue_date=lte.${hi}&status=not.in.(rejected,duplicate,archived)${not}${numbers}${earlier}&select=id&order=created_at.asc`))?.id || false
      // signal 3: one charge, two papers. A payment service (PayPal and the like) mails its own receipt for a payment
      // the supplier also mails a receipt for; the two carry different numbers, so signal 2 lets both in and the expense
      // counts twice. Same supplier, same total, the same day (±1), one from a payment service and one not: suspected,
      // for a person to decide (two real charges of the same sum on following days stay possible).
      if (!possibleDuplicate && fields.supplier_id) {
        const mine = PAYMENT_SERVICE.test(fromEmail || '')
        const near = (await sb(`fin_documents?supplier_id=eq.${fields.supplier_id}&total_amount=eq.${fields.total_amount}&issue_date=gte.${lo}&issue_date=lte.${hi}&status=not.in.(rejected,duplicate,archived)${not}${earlier}&select=id,email_from&order=created_at.asc`)) || []
        possibleDuplicate = near.find((d) => PAYMENT_SERVICE.test(d.email_from || '') !== mine && (d.email_from || fromEmail))?.id || false
      }
    }
  }
  const flag = await automation('amount_flag')
  const rules = (await sb('fin_rules?enabled=eq.true&kind=eq.amount_flag&select=match')) || []
  const thresholds = [flag?.enabled !== false ? Number(flag?.config?.min_amount) : null, ...rules.map((r) => Number(r.match?.min_amount))].filter((v) => v > 0)
  let supplierMedian = null
  if (fields.supplier_id) {
    const past = ((await sb(`fin_documents?supplier_id=eq.${fields.supplier_id}&status=in.(approved,sent)&select=total_amount&limit=30`)) || []).map((d) => Number(d.total_amount)).filter((v) => v > 0).sort((a, b) => a - b)
    if (past.length >= 3) supplierMedian = past[Math.floor(past.length / 2)]
  }
  fields.issues = [...validate(fields, { duplicateOf, possibleDuplicate: !!possibleDuplicate, flagAmount: thresholds.length ? Math.min(...thresholds) : null, supplierMedian, extractionNotes: x.notes, quality: x.quality, disagree: x.verification?.disagree }), ...cls.issues]
  // the deeper reading: line items against the totals, a contractor claim's arithmetic (warnings only: the paper decides)
  fields.issues.push(...understandingIssues(fields))
  if (fromMail) fields.issues.push({ level: 'info', code: 'date_from_email', field: 'issue_date', message: fromMail.reason })
  // a suspected duplicate is linked to the original, never dropped: a person confirms or dismisses it
  fields.duplicate_of = duplicateOf || possibleDuplicate || null
  fields.duplicate_state = duplicateOf ? 'confirmed' : possibleDuplicate ? 'suspected' : null
  if (sup.pending) fields.issues.push({ level: 'warn', code: 'supplier_pending', field: 'supplier_name', message: 'ספק חדש: נוצרה הצעה שממתינה לאישור' })
  if (sup.conflict) fields.issues.push({ level: 'error', code: 'supplier_conflict', field: 'supplier_vat_id', message: `השם תואם לספק "${sup.conflict.name}" אבל מספר העוסק שונה` })
  const rel = relevanceOf(x)
  const what = rel.cls ? CLASS_LABEL[rel.cls] : null
  if (rel.verdict === 'skip') fields.issues.unshift({ level: 'warn', code: 'not_financial', field: null, message: what ? `זה נראה כמו ${what}, לא חשבונית או קבלה. אם זו לא הוצאה, דחו אותו` : 'לא נראה כמו מסמך כספי' })
  else if (rel.verdict === 'unsure') fields.issues.unshift({ level: 'warn', code: 'unsure_class', field: null, message: `לא בטוח שזה מסמך הוצאה${what ? ` (אולי ${what})` : ''}. בדקו לפני האישור` })
  if (runs) { runs.validation.stat.processed++; if (fields.issues.some((i) => i.level === 'error')) runs.validation.stat.details.flagged = (runs.validation.stat.details.flagged || 0) + 1 }

  if (cls.flow === 'income') fields.issues = fields.issues.filter((i) => !['supplier_pending', 'not_financial', 'unsure_class'].includes(i.code))   // our own company is no supplier to approve
  fields.status = duplicateOf ? 'duplicate' : cls.flow === 'income' ? 'archived' : 'review'   // issued by us: kept apart, never an expense
  fields.processed_at = new Date().toISOString()
  if (fields.status === 'archived') fields.archived_at = fields.processed_at
  fields.stage = duplicateOf ? 'ready' : fields.issues.some((i) => i.level === 'error') ? 'validating' : 'ready'
  fields.stage_at = fields.processed_at
  if (fields.email_subject === undefined) delete fields.email_subject
  return fields
}

/* A record that was entered without its paper (a charge taken from a supplier's billing log, a receipt somebody will
   bring later) waits for the paper. When a document with a file arrives for the same charge (same supplier, and the
   same number or the same total on the same day ±1) the paper takes the record's place: the record is closed as its
   duplicate, and what a person already set on it (company, project, category, notes) moves to the document. A record
   that was already approved is left alone; the new document then stays flagged for a person. */
export async function settlePlaceholder(doc, user = null) {
  if (!doc?.id || !doc.file_path || !doc.supplier_id || doc.total_amount == null) return null
  const open = (await sb(`fin_documents?supplier_id=eq.${doc.supplier_id}&file_path=is.null&status=in.(review,processing,failed)&id=neq.${doc.id}&select=id,doc_number,issue_date,total_amount,business_id,project_id,category,category_id,notes,description`)) || []
  const day = (d) => (d ? new Date(`${d}T00:00:00Z`).getTime() / 86400_000 : null)
  const same = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005
  const byNumber = doc.doc_number ? open.find((p) => p.doc_number && String(p.doc_number).trim() === String(doc.doc_number).trim()) : null
  const near = open.filter((p) => same(p.total_amount, doc.total_amount) && day(p.issue_date) !== null && day(doc.issue_date) !== null && Math.abs(day(p.issue_date) - day(doc.issue_date)) <= 1)
    .sort((a, b) => Math.abs(day(a.issue_date) - day(doc.issue_date)) - Math.abs(day(b.issue_date) - day(doc.issue_date)))
  const ph = byNumber || near[0]
  if (!ph) return null
  await patch(`fin_documents?id=eq.${ph.id}`, { status: 'duplicate', duplicate_state: 'confirmed', duplicate_of: doc.id })
  const take = {}
  for (const k of ['business_id', 'project_id', 'category', 'category_id', 'notes']) if ((doc[k] === null || doc[k] === undefined || doc[k] === '') && ph[k]) take[k] = ph[k]
  if (doc.duplicate_of === ph.id) {
    // the reading compared the paper with its own placeholder: that is not a duplicate
    take.duplicate_of = null; take.duplicate_state = null
    if (doc.status === 'duplicate') { take.status = 'review'; take.stage = 'ready' }
    take.issues = (doc.issues || []).filter((i) => !['possible_duplicate', 'duplicate'].includes(i.code))
  }
  const out = Object.keys(take).length ? await patch(`fin_documents?id=eq.${doc.id}`, take) : doc
  await audit('document', doc.id, 'file_arrived_for_record', { record: ph.id, moved: Object.keys(take).filter((k) => !['duplicate_of', 'duplicate_state', 'status', 'stage', 'issues'].includes(k)) }, user).catch(() => {})
  await audit('document', ph.id, 'duplicate_confirmed', { of: doc.id, reason: 'the source file arrived' }, user).catch(() => {})
  return { record: ph.id, document: out || doc }
}

/* a project of another company never rides along: it becomes a suggestion and the document is flagged */
async function keepProjectInCompany(fields) {
  if (!fields.project_id || !fields.business_id) return
  const p = await one(`fin_projects?id=eq.${fields.project_id}&select=business_id,name`)
  if (p?.business_id && p.business_id !== fields.business_id) {
    fields.project_id = null
    ;(fields.issues ||= []).push({ level: 'warn', code: 'project_company', field: 'project_id', message: `הפרויקט "${p.name}" שייך לחברה אחרת ולכן לא שויך` })
  }
}

/* after a person edits a document: run the validation rules again on the stored fields (no AI) */
export async function revalidate(doc) {
  const not = `&id=neq.${doc.id}`
  let duplicateOf = null; let possibleDuplicate = false
  if (doc.doc_number && doc.supplier_vat_id) duplicateOf = (await one(`fin_documents?supplier_vat_id=eq.${doc.supplier_vat_id}&doc_number=eq.${q(doc.doc_number)}&status=not.in.(rejected,duplicate,archived)${not}&select=id`))?.id || null
  if (!duplicateOf && doc.duplicate_state !== 'dismissed' && doc.supplier_id && doc.issue_date && doc.total_amount !== null) possibleDuplicate = !!(await one(`fin_documents?supplier_id=eq.${doc.supplier_id}&issue_date=eq.${doc.issue_date}&total_amount=eq.${doc.total_amount}&status=not.in.(rejected,duplicate,archived)${not}&select=id`))
  const flag = await automation('amount_flag')
  // a value a person typed is no longer "unsure": drop the AI confidence of fields that changed
  const fc = { ...(doc.field_confidence || {}) }
  for (const k of Object.keys(fc)) if (doc.extraction && String(doc.extraction[k] ?? '') !== String(doc[k] ?? '') && !(Number(doc.extraction[k]) === Number(doc[k]) && doc[k] !== null)) fc[k] = 1
  const issues = validate({ ...doc, field_confidence: fc }, { duplicateOf, possibleDuplicate, flagAmount: flag?.enabled !== false ? Number(flag?.config?.min_amount) || null : null })
  // assignment findings that are still true after the edit
  const sup = doc.supplier_id ? await one(`fin_suppliers?id=eq.${doc.supplier_id}&select=status`) : null
  for (const i of doc.issues || []) {
    // what the reading found about the paper itself stays true after an edit
    if (['unreadable', 'blurry', 'cropped', 'missing_pages', 'handwritten'].includes(i.code)) issues.push(i)
    // a disagreement between the two readings stays until a person changes that field
    if (i.code === 'ai_disagree' && doc.extraction && String(doc.extraction[i.field] ?? '') === String(doc[i.field] ?? '')) issues.push(i)
    if (i.code === 'possible_duplicate' && doc.duplicate_state === 'suspected' && !possibleDuplicate) issues.push(i)
    if (i.code === 'supplier_pending' && sup?.status === 'pending') issues.push(i)
    if (['no_company', 'unknown_recipient', 'company_suggested'].includes(i.code) && !doc.business_id) issues.push(i)
    if (keepMismatch(i, doc)) issues.push(i)
    if (i.code === 'issued_by_group' && doc.status === 'archived') issues.push(i)
    if (i.code === 'rule_missing_vat' && !doc.supplier_vat_id) issues.push(i)
  }
  // the lines and a claim's arithmetic, against the values a person may just have corrected
  if (doc.extraction && typeof doc.extraction === 'object') issues.push(...understandingIssues(doc))
  return patch(`fin_documents?id=eq.${doc.id}`, { issues, field_confidence: fc, confidence: minConfidence(fc) })
}

/* re-read a stored document (an upload, or a retry of a failed one). Approved ones are left alone. */
export async function processStored(doc, runs, trigger = 'upload', started = Date.now()) {
  if (['approved', 'sent'].includes(doc.status)) return { skipped: 'approved' }
  // one reader per document: the claim counts the attempt up front and parks the next retry in the future, so two runs
  // never read (and pay for) the same document, and a reading that kills the function still runs out of attempts
  let legacy = false
  const claimed = await rpc('fin_doc_claim', { p_id: doc.id, p_next: nextRetry((doc.failures || 0) + 1) }).catch((e) => { if (/fin_doc_claim|schema cache/.test(String(e.message))) { legacy = true; return 0 } throw e })
  if (!legacy && (claimed === null || claimed === undefined || (Array.isArray(claimed) && !claimed.length))) return { skipped: 'busy' }
  // the file, the counters and the category list are fetched together, before the reading (one after another before)
  const file = download(doc.file_path).then((buf) => ({ buf }), (err) => ({ err }))
  categories().catch(() => {})
  const cur = legacy ? { ...doc, attempts: (doc.attempts || 0) + 1, failures: (doc.failures || 0) + 1 } : await one(`fin_documents?id=eq.${doc.id}&select=attempts,failures,ai_tokens_in,ai_tokens_out,ai_calls`)
  let x = null
  try {
    const got = await file; if (got.err) throw got.err
    const buf = got.buf
    const mime = doc.file_mime || 'application/pdf'
    const isText = mime.startsWith('text/')
    x = await readDocument(isText ? { text: buf.toString('utf8').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' '), categories: await categories() } : { ...readable(mime, buf), categories: await categories(), hint: `${trigger} file ${doc.file_name || ''}` }, runs, { deadline: started + 25_000 })
    runs.ocr.stat.processed++
    const mb = doc.mailbox_id ? await one(`fin_mailboxes?id=eq.${doc.mailbox_id}&select=*`) : null
    const fields = await analyze(x, { selfId: doc.id, selfCreated: doc.created_at, mailbox: mb, fromEmail: doc.email_from || '', subject: doc.email_subject || '', mime: doc.file_mime || '', fileName: doc.file_name || '', emailDate: doc.email_date || null }, runs)
    applyUploadChoice(fields, doc, await companyNames())      // a company (and, on the first reading, a category) chosen at upload wins
    // a person already said "not a duplicate": a new reading does not raise it again
    if (doc.duplicate_state === 'dismissed' && fields.duplicate_state === 'suspected') { fields.duplicate_state = 'dismissed'; fields.issues = fields.issues.filter((i) => i.code !== 'possible_duplicate') }
    await keepProjectInCompany(fields)
    fields.attempts = cur.attempts
    fields.failures = 0
    fields.next_retry_at = null
    Object.assign(fields, usageFields(x, cur))
    delete fields._pendingHits
    // only the night retry joins it by itself; a person who asked for a new reading sees the result and decides
    if (fields.status === 'duplicate' && fields.duplicate_of && isAutomaticSource(doc.source) && trigger === 'retry') {
      await absorbDuplicate({ originalId: fields.duplicate_of, path: doc.file_path, name: doc.file_name, mime: doc.file_mime, size: doc.file_size, hash: doc.file_hash, meta: doc, why: 'same supplier and document number' })
      await sb(`fin_documents?id=eq.${doc.id}`, { method: 'DELETE', prefer: 'return=minimal' })
      if (fields.suggestions?.supplier?.match === 'new' && fields.supplier_id) await sb(`fin_suppliers?id=eq.${fields.supplier_id}&status=eq.pending`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {})
      return { absorbed: true, into: fields.duplicate_of }
    }
    const saved = await patch(`fin_documents?id=eq.${doc.id}`, fields)
    const settled = saved ? await settlePlaceholder(saved).catch(() => null) : null
    return settled?.document || saved
  } catch (e) {
    runs.ocr.stat.errors++
    const why = explainFailure(e)
    // the reading account was out (no credit, a bad key): not the file's fault, so it does not use up an
    // attempt, and the guardian (guardian.js) reads it again within 20 minutes of the service answering
    if (isOutage(why)) {
      return await patch(`fin_documents?id=eq.${doc.id}`, {
        status: 'failed', attempts: cur.attempts, failures: Math.max(0, (cur.failures || 1) - 1), stage: 'failed', stage_at: new Date().toISOString(), next_retry_at: new Date(Date.now() + 20 * 60_000).toISOString(), ...usageFields(x, cur),
        issues: [{ level: 'error', code: 'ocr_waiting', field: null, message: `ממתין לקריאה: ${why}. המסמך נשמר, והמערכת תקרא אותו מעצמה ברגע שהשירות יחזור.` }],
      })
    }
    const retry = nextRetry(cur.failures)
    return await patch(`fin_documents?id=eq.${doc.id}`, {
      status: 'failed', attempts: cur.attempts, failures: cur.failures, stage: retry ? 'failed' : 'dead', stage_at: new Date().toISOString(), next_retry_at: retry, ...usageFields(x, cur),
      issues: [{ level: 'error', code: 'ocr_failed', field: null, message: retry ? `הקריאה נכשלה (ניסיון ${cur.attempts}): ${why}. ניסיון נוסף אוטומטי בסריקת הלילה.` : `הקריאה נכשלה ${cur.failures} פעמים ברצף: ${why}. אפשר לנסות שוב ידנית או למלא את הפרטים.` }],
    })
  }
}

export async function accessTokenFor(mb) {
  const s = await one(`fin_mailbox_secrets?mailbox_id=eq.${mb.id}&select=*`)
  if (!s) { const e = new Error('החיבור לתיבה חסר. חברו אותה מחדש'); e.auth = true; throw e }
  if (s.access_token && s.expires_at && new Date(s.expires_at).getTime() - Date.now() > 60_000) return s.access_token
  try {
    const t = await PROVIDERS[mb.provider].refresh(s.refresh_token)
    await patch(`fin_mailbox_secrets?mailbox_id=eq.${mb.id}`, { access_token: t.access_token, refresh_token: t.refresh_token || s.refresh_token, expires_at: new Date(Date.now() + (t.expires_in || 3600) * 1000).toISOString(), updated_at: new Date().toISOString() })
    return t.access_token
  } catch (e) {
    if (e.code === 'invalid_grant' || e.status === 400 || e.status === 401) { const err = new Error('ההרשאה בוטלה או פגה. חברו את התיבה מחדש'); err.auth = true; throw err }
    throw e
  }
}

const MONEY_SIGNS = /₪|ש["״]ח|\bNIS\b|\bILS\b|\bUSD\b|\bEUR\b|[$€£]\s?\d|\d\s?[$€£]|סה["״]?כ|לתשלום|שולם|חשבונית|קבלה|זיכוי|מע["״]מ|\b(total|amount|subtotal|invoice|receipt|paid|payment|vat|tax)\b/i
/* the conductor's memory: senders that sent a kept document before, and senders that only ever sent skipped files */
export async function conductorContext(runs) {
  const GENERIC = /^(gmail|googlemail|outlook|hotmail|live|yahoo|walla|icloud|me)\./
  const addr = (f) => (String(f || '').match(/<([^>]+)>/)?.[1] || String(f || '')).trim().toLowerCase()
  const kept = ((await sb('fin_documents?select=email_from&email_from=not.is.null&status=not.in.(rejected,failed)&limit=5000').catch(() => [])) || [])
  const supplierAddrs = new Set()
  for (const r of kept) { const a = addr(r.email_from); if (!a) continue; supplierAddrs.add(a); const dm = a.split('@')[1]; if (dm && !GENERIC.test(dm)) supplierAddrs.add(`@${dm}`) }
  const skippedRows = ((await sb('fin_skipped?select=email_from&email_from=not.is.null&limit=5000').catch(() => [])) || [])
  const skipCount = new Map(); for (const r of skippedRows) { const a = addr(r.email_from); if (a) skipCount.set(a, (skipCount.get(a) || 0) + 1) }
  // the team's own addresses: a forward from one of them is read in full, and they never become "noise senders"
  const members = ((await sb('fin_members?select=email,role&active=is.true').catch(() => [])) || [])
  const team = new Set(members.map((r) => addr(r.email)).filter(Boolean))
  const trusted = new Set(members.filter((r) => r.role === 'admin').map((r) => addr(r.email)).filter(Boolean))   // the owners: everything they send is read
  const gateCtx = { supplierAddrs, team, trusted, noiseSenders: new Set([...skipCount].filter(([a, n]) => n >= 3 && !supplierAddrs.has(a) && !team.has(a)).map(([a]) => a)) }
  const tally = (k) => { const g = runs.collector.stat.details.conductor || (runs.collector.stat.details.conductor = {}); g[k] = (g[k] || 0) + 1 }
  return { gateCtx, tally }
}

/* one email: its files (ZIPs opened, Word / Excel / TIFF made readable) and, when it has no file, its body, each through
   the conductor (rules, the cheap check, the reading). Used by the regular sync and by the scan engine (scan.js).
   Returns what happened, so the scan engine can record it per message. */
export function messageProcessor({ mb, runs, stats, started, gateCtx, tally }) {
  return async (prov, token, id) => {
    const before = { imported: stats.imported, skipped: stats.skipped }
    let unreadable = 0
    const msg = await prov.getMessage(token, id)
    // a forwarded email is read as the original supplier's, with its own subject and date (forwarded.js)
    const fwd = forwardInfo(msg)
    // whoever is trusted for this mailbox: the owners, and the mailbox itself (mail it sent to itself was put there on purpose)
    const own = new Set([...(gateCtx?.trusted || []), addrOf(mb?.email)].filter(Boolean))
    const meta = forwardedMeta({ email_message_id: id, email_subject: (msg.subject || '').slice(0, 300), email_from: (msg.from || '').slice(0, 300), email_date: msg.date, mailbox_id: mb.id, source: mb.provider }, fwd)
    if (fwd) tally('forwarded')
    // a logo or a signature image (under 15 KB) is not a document; a ZIP opens into its files further down
    const files = msg.files.map((f) => ({ ...f, mime: mimeOf(f.name, f.mime) })).filter((f) => MAIL_OK.has(f.mime) && f.size <= MAX_FILE && !(f.mime.startsWith('image/') && f.mime !== TIFF && f.size < 15_000))
    let got = 0

    // what this email's files turned out to be so far, and the files the short check hesitated about. A hesitant file
    // is decided when the whole email has been seen: alone it waits for a person, next to files that are not expense
    // documents (and with nothing accepted) it is skipped with them. One unsolicited email must not open documents.
    const seen = { accepted: 0, notExpense: 0 }
    const doubts = []
    const take = async (buf, mime, name, extractInput) => {
      const hash = sha(buf)
      if (await one(`fin_documents?file_hash=eq.${hash}&select=id`)) { stats.skipped++; runs.collector.stat.details.duplicates = (runs.collector.stat.details.duplicates || 0) + 1; return }
      // a file that was already read and skipped as "not an invoice" is not read (and paid for) again
      if (await one(`fin_skipped?file_hash=eq.${hash}&select=id`).catch(() => null)) { stats.skipped++; return }
      // gate 1 (rules, free) and gate 2 (a short question to a small model) decide whether the full reading is worth paying for
      const skipAs = async (cls, conf, reason, label) => {
        tally(label); stats.skipped++; seen.notExpense++
        runs.collector.stat.details.not_financial = [...(runs.collector.stat.details.not_financial || []), `${meta.email_subject} · ${name}`].slice(-20)
        await insert('fin_skipped', { source: mb.provider, mailbox_id: mb.id, email_subject: meta.email_subject, email_from: meta.email_from, file_name: String(name).slice(0, 200), file_hash: hash, document_class: cls, confidence: conf, reason }, 'return=minimal').catch(() => {})
      }
      const g = gate({ name: String(name).split(' › ').pop(), subject: meta.email_subject, from: meta.email_from }, { ...gateCtx, trusted: own, ...(fwd ? { forwardedBy: fwd.byAddr } : {}) })   // a file inside a ZIP is judged by its own name
      if (g.verdict === 'noise') { await skipAs(g.cls, 1, `דולג בלי קריאה: ${g.reason}`, 'skipped_by_rule'); return }
      // the automatic reading's spending cap (budget.js): the file is kept and read the next night, nothing is paid now
      const cap = await overBudget().catch(() => ({ over: false }))
      if (cap.over) {
        tally('budget_wait')
        const path = `${mb.provider}/${new Date().toISOString().slice(0, 7)}/${hash.slice(0, 24)}.${extOf(mime)}`
        await upload(path, buf, mime.startsWith('text/') ? 'text/html; charset=utf-8' : mime)
        const which = cap.over === 'month' ? 'התקציב החודשי' : 'התקציב היומי'
        try {
          await insert('fin_documents', { ...meta, file_path: path, file_name: String(name).slice(0, 200), file_mime: mime.startsWith('text/') ? 'text/html' : mime, file_size: buf.length, file_hash: hash, attempts: 0, failures: 0, status: 'failed', stage: 'failed', stage_at: new Date().toISOString(), next_retry_at: new Date(nextNight().getTime() - 60_000).toISOString(),
            issues: [{ level: 'warn', code: 'budget_wait', field: null, message: `${which} לקריאה האוטומטית נוצל (${cap.spent.toFixed(2)} מתוך ${cap.cap} דולר). המסמך נשמר וייקרא בלילה. אפשר לקרוא אותו עכשיו ב"קריאה מחדש".` }] })
          stats.imported++; got++
        } catch (e) { if (e.code === '23505') stats.skipped++; else throw e }
        return
      }
      let doubt = null
      if (g.verdict === 'invoice') tally('direct')
      else {
        try {
          const t = await triage({ buf: extractInput.buf, mime: extractInput.mime || mime, text: extractInput.text, name, subject: meta.email_subject, from: meta.email_from })
          runs.ocr.stat.details.triage_tokens = (runs.ocr.stat.details.triage_tokens || 0) + (t.usage?.in || 0) + (t.usage?.out || 0)
          runs.collector.stat.details.triage_usd = (runs.collector.stat.details.triage_usd || 0) + costOf(env.modelTriage(), t.usage?.in, t.usage?.out)
          noteSpend(costOf(env.modelTriage(), t.usage?.in, t.usage?.out))
          if (t.verdict === 'skip') { await skipAs(t.cls, t.conf, `בדיקה מקדימה: ${CLASS_LABEL[t.cls] || 'לא חשבונית או קבלה'}`, 'skipped_by_triage'); return }
          // a hesitant "no" is still a no: without positive evidence a file does not become a document
          if (t.verdict === 'unsure' && t.lean !== 'yes') { await skipAs(t.cls || 'other', t.conf, `בדיקה מקדימה: כנראה ${CLASS_LABEL[t.cls] || 'לא חשבונית או קבלה'}`, 'skipped_by_triage'); return }
          if (t.verdict === 'unsure') doubt = t; else tally('triage_keep')
        } catch { tally('triage_error') }   // a fault of the check is not a doubt about the file: the full reading decides, and it retries on its own
      }
      if (doubt) { doubts.push({ buf, mime, name, hash, doubt, skipAs }); return }   // decided after the email's other files
      let x = null; let failure = null
      try { x = await readDocument(extractInput, runs, { deadline: started + TIME_BUDGET_MS - 20_000 }); runs.ocr.stat.processed++ } catch (e) { failure = e; runs.ocr.stat.errors++ }
      // not an invoice or a receipt (quote, contract, newsletter, letter): no financial record, one line in the skip list.
      // Only a sure answer skips; an unsure one is kept and goes to a person.
      // From mail, a class that is not an expense document and that the reading itself did not call financial is skipped
      // even when the reading was not sure of the class: it is not an invoice either way. (A person's own upload is kept.)
      const rel0 = x ? relevanceOf(x) : null
      const rel = rel0?.verdict === 'unsure' && rel0.cls && !RELEVANT_CLASSES.includes(rel0.cls) && x.is_financial_document !== true ? { ...rel0, verdict: 'skip' } : rel0
      if (rel?.verdict === 'skip') {
        seen.notExpense++
        runs.collector.stat.details.not_financial = [...(runs.collector.stat.details.not_financial || []), `${meta.email_subject} · ${name}`].slice(-20)
        runs.collector.stat.details.skipped_by_class = { ...(runs.collector.stat.details.skipped_by_class || {}), [rel.cls || 'other']: ((runs.collector.stat.details.skipped_by_class || {})[rel.cls || 'other'] || 0) + 1 }
        await insert('fin_skipped', { source: mb.provider, mailbox_id: mb.id, email_subject: meta.email_subject, email_from: meta.email_from, file_name: String(name).slice(0, 200), file_hash: hash, document_class: rel.cls, confidence: rel.conf, reason: rel.cls ? `${CLASS_LABEL[rel.cls]}, לא חשבונית או קבלה` : 'לא מסמך כספי' }, 'return=minimal').catch(() => {})
        stats.skipped++
        return
      }
      const path = `${mb.provider}/${new Date().toISOString().slice(0, 7)}/${hash.slice(0, 24)}.${extOf(mime)}`
      await upload(path, buf, mime.startsWith('text/') ? 'text/html; charset=utf-8' : mime)
      runs.collector.stat.processed++
      const base = { ...meta, file_path: path, file_name: String(name).slice(0, 200), file_mime: mime.startsWith('text/') ? 'text/html' : mime, file_size: buf.length, file_hash: hash, attempts: 1 }
      const fields = x
        ? await analyze(x, { mailbox: mb, fromEmail: meta.email_from, subject: meta.email_subject, text: msg.text || '', mime, fileName: name, emailDate: meta.email_date || null }, runs)
        : { status: 'failed', failures: 1, stage: 'failed', stage_at: new Date().toISOString(), next_retry_at: nextRetry(1), issues: [{ level: 'error', code: 'ocr_failed', field: null, message: `הקריאה נכשלה (ניסיון 1): ${explainFailure(failure)}. ניסיון נוסף אוטומטי בסריקת הלילה.` }] }
      if (x) Object.assign(fields, usageFields(x))
      const pendingHits = fields._pendingHits; delete fields._pendingHits
      await keepProjectInCompany(fields)
      const newSupplier = fields.suggestions?.supplier?.match === 'new' ? fields.supplier_id : null
      // already in the system (uploaded by hand, by WhatsApp, or an earlier email): joins that document, no second one
      if (fields.status === 'duplicate' && fields.duplicate_of) {
        await absorbDuplicate({ originalId: fields.duplicate_of, path, name, mime: base.file_mime, size: buf.length, hash, meta, why: 'same supplier and document number' })
        if (newSupplier) await sb(`fin_suppliers?id=eq.${newSupplier}&status=eq.pending`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {})
        stats.skipped++; got++; seen.accepted++
        runs.collector.stat.details.duplicates = (runs.collector.stat.details.duplicates || 0) + 1
        return
      }
      try {
        const row = await insert('fin_documents', { ...base, ...fields }); stats.imported++; got++; seen.accepted++
        if (row) { await settlePlaceholder(row).catch(() => {}); await flushHits(row.id, pendingHits); if (fields.supplier_id) await patch(`fin_suppliers?id=eq.${fields.supplier_id}&suggested_from=is.null&status=eq.pending`, { suggested_from: row.id }).catch(() => {}) }
        // a document an owner sent or forwarded: the team hears of it on WhatsApp from the office line (ownerNotice.js)
        const owner = fwd && own.has(fwd.byAddr) ? fwd.byAddr : (own.has(addrOf(msg.from)) ? addrOf(msg.from) : '')
        if (row && owner) { tally('owner_notice'); const { notifyOwnerMailDocument } = await import('./ownerNotice.js'); await notifyOwnerMailDocument({ ...base, ...fields, ...row }, { byAddr: owner, forwarded: !!fwd }).catch(() => {}) }
      } catch (e) {
        // the document was not stored: a supplier suggested only by it goes too
        if (newSupplier) await sb(`fin_suppliers?id=eq.${newSupplier}&status=eq.pending`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {})
        if (e.code === '23505') stats.skipped++; else throw e
      }
    }

    // up to 12 files from one email (ZIP contents included); each is checked by the gate before anything is paid for
    let left = 12
    for (const f of files) {
      if (left <= 0) break
      for (const part of expand(f.name, f.mime, await f.load())) {
        if (left-- <= 0) break
        if (part.mime.startsWith('image/') && part.mime !== TIFF && part.data.length < 15_000) continue
        let input
        try { input = readable(part.mime, part.data) } catch { runs.collector.stat.errors++; unreadable++; continue }   // a damaged TIFF or Office file
        await take(part.data, part.mime, part.name, { ...input, categories: await categories(), hint: `email from ${meta.email_from}, subject "${meta.email_subject}", file ${part.name}${input.note ? `. ${input.note}` : ''}` })
      }
    }
    // a receipt written in the email itself
    if (!got && !files.length) {
      const plain = msg.text || String(msg.html || '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      // only a body with signs of money or of a document is worth a check (free; a full mailbox scan meets every letter)
      if (plain.length > 80 && MONEY_SIGNS.test(`${meta.email_subject} ${plain}`)) {
        // an email that only links to the document ("לצפייה במסמך לחץ כאן"): the document itself is fetched and read, not
        // the email around it. When no file is reachable the email is read and shown as a page (as Meta's receipts are).
        const linked = msg.html && Date.now() - started < TIME_BUDGET_MS - 15_000 ? await fetchFromEmail(msg.html, { budgetMs: 12_000 }).catch(() => null) : null
        let took = false
        if (linked) {
          let input = null
          try { input = readable(linked.mime, linked.buf) } catch { input = null }
          if (input) {
            runs.collector.stat.details.linked = (runs.collector.stat.details.linked || 0) + 1
            await take(linked.buf, linked.mime, linked.name, { ...input, categories: await categories(), hint: `email from ${meta.email_from}, subject "${meta.email_subject}", the document behind the email's link (${linked.host})` })
            took = true
          }
        }
        const buf = Buffer.from(msg.html || `<pre>${plain.replace(/</g, '&lt;')}</pre>`, 'utf8')
        if (!took) await take(buf, 'text/html', `${meta.email_subject || 'email'}.html`, { text: `From: ${meta.email_from}\nSubject: ${meta.email_subject}\n\n${plain}`, categories: await categories() })
      }
    }
    // the hesitant files, now that the whole email was seen
    for (const d of doubts) {
      if (seen.notExpense > 0 && seen.accepted === 0) {
        await d.skipAs(d.doubt.cls || 'other', d.doubt.conf, 'בדיקה מקדימה: לא ברור שזו חשבונית, ושאר הקבצים במייל אינם חשבוניות או קבלות', 'skipped_with_email')
        continue
      }
      // alone (or next to a real invoice) it waits for a person, without paying for the reading: "yes, it is an invoice"
      // reads it, "not relevant" lists it. Its type is "other" until then, so it is never copied to the cloud archive.
      tally('needs_confirmation')
      const path = `${mb.provider}/${new Date().toISOString().slice(0, 7)}/${d.hash.slice(0, 24)}.${extOf(d.mime)}`
      await upload(path, d.buf, d.mime.startsWith('text/') ? 'text/html; charset=utf-8' : d.mime)
      try {
        await insert('fin_documents', { ...meta, file_path: path, file_name: String(d.name).slice(0, 200), file_mime: d.mime.startsWith('text/') ? 'text/html' : d.mime, file_size: d.buf.length, file_hash: d.hash, attempts: 0, status: 'review', doc_type: 'other', confidence: d.doubt.conf,
          issues: [{ level: 'warn', code: 'needs_confirmation', field: null, message: `המערכת לא בטוחה שזה חשבונית או קבלה${d.doubt.cls && CLASS_LABEL[d.doubt.cls] ? ` (נראה כמו ${CLASS_LABEL[d.doubt.cls]})` : ''}. אם זו חשבונית, לוחצים "כן, לקרוא"; אם לא, "לא רלוונטי".` }] })
        stats.imported++
      } catch (e) { if (e.code === '23505') stats.skipped++; else throw e }
    }
    await sb('fin_mail_seen', { method: 'POST', body: { mailbox_id: mb.id, message_id: id }, prefer: 'resolution=ignore-duplicates,return=minimal' })
    return { files: files.length, kept: stats.imported - before.imported, skipped: stats.skipped - before.skipped, unreadable, subject: meta.email_subject, from: meta.email_from, date: meta.email_date }
  }
}

/* one mailbox: scanner finds candidates, collector downloads, the rest of the pipeline reads them */
export async function syncMailbox(mb, started, runs, trigger) {
  const prov = PROVIDERS[mb.provider]
  const lastRuns = (await sb(`fin_sync_runs?mailbox_id=eq.${mb.id}&select=error&order=started_at.desc&limit=5`)) || []
  let attempt = 1
  for (const r of lastRuns) { if (r.error) attempt++; else break }
  const run = await insert('fin_sync_runs', { mailbox_id: mb.id, trigger, attempt })
  const stats = { scanned: 0, imported: 0, skipped: 0 }
  const progress = { candidates: 0, todo: 0 }   // for the history scan's progress (not stored in fin_sync_runs)
  let complete = true; let error = null; let authError = false
  const scanStart = new Date().toISOString()
  try {
    if (!prov) throw new Error(`ספק לא נתמך: ${mb.provider}`)
    const token = await accessTokenFor(mb)
    // a backfill ("old receipts") scans from the new start of the period; seen messages are skipped, so only the gap costs anything
    const start = mb.sync_from ? new Date(`${mb.sync_from}T00:00:00Z`) : new Date(Date.now() - (mb.days_back || 90) * 86400_000)
    // a backfill reads only the gap [sync_from, backfill_until), with a higher cap, so a busy mailbox still reaches its old mail
    const gap = mb.backfill_pending && mb.backfill_until && mb.last_sync_at
    const since = mb.backfill_pending || !mb.last_sync_at ? start : new Date(new Date(mb.last_sync_at).getTime() - 2 * 86400_000)
    // a long range (a year back, or a first scan of an old period) is listed one month at a time, newest month first:
    // a list cap never hides the oldest months of a busy mailbox
    const until = gap ? new Date(`${mb.backfill_until}T00:00:00Z`) : new Date()
    let ids = []
    if (until - since > 40 * 86400_000) {
      for (let b = until; b > since;) { const a = new Date(b); a.setUTCMonth(a.getUTCMonth() - 1); const from = a < since ? since : a; ids.push(...await prov.listCandidates(token, from, mb.query, { until: b, max: 2500 })); b = from }
      ids = [...new Set(ids)]
    } else ids = await prov.listCandidates(token, since, mb.query, gap ? { until, max: 2500 } : {})
    runs.scanner.stat.processed += ids.length
    // which were already scanned, 150 ids per question (a long list does not fit in one address)
    const seen = new Set()
    for (let i = 0; i < ids.length; i += 150) {
      const part = ids.slice(i, i + 150)
      for (const r of (await sb(`fin_mail_seen?mailbox_id=eq.${mb.id}&select=message_id&message_id=in.(${part.map((x) => `"${x}"`).join(',')})`)) || []) seen.add(r.message_id)
    }
    const todo = ids.filter((id) => !seen.has(id)).reverse()       // oldest first
    progress.candidates = ids.length; progress.todo = todo.length
    const { gateCtx, tally } = todo.length ? await conductorContext(runs) : { gateCtx: {}, tally: () => {} }
    const processMessage = messageProcessor({ mb, runs, stats, started, gateCtx, tally })
    runs.scanner.stat.details.new_messages = (runs.scanner.stat.details.new_messages || 0) + todo.length

    for (const id of todo) {
      if (Date.now() - started > TIME_BUDGET_MS) { complete = false; break }
      const usage = await storageUsage()
      if (usage !== null && usage >= QUOTA_STOP) { complete = false; error = `האחסון ב-Supabase מלא ב-${Math.round(usage * 100)}%. הייבוא נעצר כדי לא לחסום את האתר`; break }
      stats.scanned++
      await processMessage(prov, token, id)
    }
  } catch (e) {
    complete = false
    authError = !!e.auth
    error = String(e.message || e)
    runs.scanner.stat.errors++
  }
  const upd = {
    last_scan_at: scanStart,
    last_error: error,
    status: authError ? 'error' : error ? (mb.status === 'paused' ? 'paused' : 'error') : 'active',
    docs_found: (mb.docs_found || 0) + stats.imported,
    errors_count: error ? (mb.errors_count || 0) + 1 : mb.errors_count || 0,
  }
  if (!error) upd.last_success_at = new Date().toISOString()
  // a gap scan does not move last_sync_at: the regular scan still owns the recent mail
  if (complete) { if (!(mb.backfill_pending && mb.backfill_until && mb.last_sync_at)) upd.last_sync_at = scanStart; upd.backfill_pending = false; upd.backfill_until = null }
  await patch(`fin_mailboxes?id=eq.${mb.id}`, upd).catch(() => {})
  if (run) await patch(`fin_sync_runs?id=eq.${run.id}`, { ...stats, finished_at: new Date().toISOString(), error }).catch(() => {})
  return { mailbox: mb.email, provider: mb.provider, ...stats, complete, error, attempt, candidates: progress.candidates, remaining: Math.max(0, progress.todo - stats.scanned), from: mb.sync_from, backfill: !!mb.backfill_pending && !complete }
}
