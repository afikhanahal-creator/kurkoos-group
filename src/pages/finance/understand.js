// Document understanding: what a document is, what it says about money, how it relates to the other documents, and
// what a person should do next. The reading (server/finance/extract.js) writes `extraction.understanding`; these pure
// rules check it, connect it and turn it into words. Shared by the server (issues at reading time) and the screens.
//  - Nothing here invents a value: a figure that was not printed stays missing and is said to be missing.
//  - Two documents are related only on two independent signals (the supplier and a printed reference, or the supplier
//    with the same sum near in time), never on the supplier and the sum alone, and the reason is always shown.
//  - Documents of two different companies are never compared.
//  - Recommendations navigate; nothing here approves, pays, sends or deletes.
import { israelToday } from './format.js'

/* the fine-grained kinds the reader can name. `money` = what the document does to the books:
   expense (an expense), proof (proof of a payment, never a second expense), credit (lowers an expense),
   claim (a payment demand: owed, not yet a tax document), offer (a commercial offer or order: not an expense),
   record (delivery / measurement / protocol: evidence, no money), admin (a certificate or form), other */
export const KINDS = {
  tax_invoice: ['חשבונית מס', 'expense'],
  invoice_receipt: ['חשבונית מס / קבלה', 'expense'],
  receipt: ['קבלה', 'proof'],
  transaction_invoice: ['חשבון עסקה', 'claim'],
  credit_note: ['חשבונית זיכוי', 'credit'],
  partial_credit_note: ['חשבונית זיכוי חלקית', 'credit'],
  payment_demand: ['דרישת תשלום', 'claim'],
  partial_bill: ['חשבון חלקי', 'claim'],
  interim_bill: ['חשבון ביניים', 'claim'],
  cumulative_bill: ['חשבון מצטבר', 'claim'],
  final_bill: ['חשבון סופי', 'claim'],
  contractor_bill: ['חשבון קבלן', 'claim'],
  progress_bill: ['חשבון התקדמות בנייה', 'claim'],
  bill_of_quantities: ['חשבון כמויות / כתב כמויות', 'claim'],
  payment_confirmation: ['אישור תשלום', 'proof'],
  bank_transfer: ['אישור העברה בנקאית', 'proof'],
  charges_detail: ['פירוט חיובים', 'record'],
  expense_report: ['דוח הוצאות', 'record'],
  quote: ['הצעת מחיר', 'offer'],
  work_order: ['הזמנת עבודה', 'offer'],
  purchase_order: ['הזמנת רכש', 'offer'],
  order_confirmation: ['אישור הזמנה', 'offer'],
  contract: ['חוזה או הסכם', 'offer'],
  delivery_note: ['תעודת משלוח', 'record'],
  weighing_slip: ['תעודת שקילה', 'record'],
  handover_protocol: ['פרוטוקול מסירה', 'record'],
  supervision_report: ['דוח פיקוח', 'record'],
  defects_report: ['דוח ליקויים', 'record'],
  tax_withholding_cert: ['אישור ניכוי מס במקור', 'admin'],
  bookkeeping_cert: ['אישור ניהול ספרים', 'admin'],
  insurance_cert: ['אישור ביטוח', 'admin'],
  bank_details: ['טופס פרטי בנק', 'admin'],
  supplier_form: ['טופס ספק', 'admin'],
  official_letter: ['מכתב רשמי', 'other'],
  legal: ['מסמך משפטי', 'other'],
  permit: ['היתר או אישור רשות', 'admin'],
  plans: ['תכניות ומפרטים', 'record'],
  other: ['מסמך אחר', 'other'],
  unknown: ['סוג לא מזוהה', 'other'],
}
export const KIND_KEYS = Object.keys(KINDS)
export const REF_KINDS = ['invoice', 'receipt', 'quote', 'purchase_order', 'work_order', 'delivery_note', 'contract', 'credit_note', 'payment', 'other']
const REF_LABEL = { invoice: 'חשבונית', receipt: 'קבלה', quote: 'הצעת מחיר', purchase_order: 'הזמנת רכש', work_order: 'הזמנת עבודה', delivery_note: 'תעודת משלוח', contract: 'חוזה', credit_note: 'חשבונית זיכוי', payment: 'תשלום', other: 'מסמך' }
export const refLabel = (k) => REF_LABEL[k] || 'מסמך'

// the older document_class (and doc_type) a kind falls back to, for documents read before kinds existed
const FROM_CLASS = { tax_invoice: 'tax_invoice', invoice_receipt: 'invoice_receipt', receipt: 'receipt', transaction_invoice: 'transaction_invoice', credit_note: 'credit_note', supplier_bill: 'payment_demand', payment_confirmation: 'payment_confirmation', quote: 'quote', purchase_order: 'purchase_order', contract: 'contract', legal: 'legal' }
const FROM_TYPE = { invoice: 'tax_invoice', invoice_receipt: 'invoice_receipt', receipt: 'receipt', credit: 'credit_note', proforma: 'transaction_invoice', supplier_bill: 'payment_demand', payment_confirmation: 'payment_confirmation', quote: 'quote' }

export const understandingOf = (doc) => (doc?.extraction && typeof doc.extraction === 'object' ? doc.extraction.understanding || null : null)
export function kindOf(doc) {
  const k = understandingOf(doc)?.kind
  if (k && KINDS[k]) return k
  return FROM_CLASS[doc?.document_class] || FROM_TYPE[doc?.doc_type] || 'unknown'
}
export const kindLabel = (k) => (KINDS[k] || KINDS.unknown)[0]
export const moneyRole = (k) => (KINDS[k] || KINDS.unknown)[1]

const n = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const near = (a, b, tol) => Math.abs(a - b) <= tol
const tolFor = (v) => Math.max(1, Math.abs(v) * 0.002)   // one shekel, or 0.2% on a large sum (rounding per line)

/* do the line items add up to the document? `basis` is what they were compared with. A line without a total makes the
   check partial: it is said, never filled in. */
export function linesCheck(doc) {
  const u = understandingOf(doc)
  const lines = Array.isArray(u?.line_items) ? u.line_items.filter((l) => l && (String(l.description || '').trim() || n(l.total) !== null)) : []
  if (!lines.length) return { state: 'none', count: 0 }
  const totals = lines.map((l) => n(l.total))
  const known = totals.filter((v) => v !== null)
  const sum = Math.round(known.reduce((a, b) => a + b, 0) * 100) / 100
  // each line that prints quantity, unit price and total must agree with itself
  const badLines = lines.map((l, i) => ({ i, q: n(l.quantity), p: n(l.unit_price), d: n(l.discount) || 0, t: n(l.total) }))
    .filter((x) => x.q !== null && x.p !== null && x.t !== null && !near(x.q * x.p - x.d, x.t, tolFor(x.t)) && !near(x.q * x.p, x.t, tolFor(x.t)))
    .map((x) => x.i)
  if (known.length < lines.length) return { state: 'partial', count: lines.length, sum, missing: lines.length - known.length, badLines }
  const net = n(doc.amount_before_vat); const tot = n(doc.total_amount)
  const disc = n(u?.discount_total ?? doc.extraction?.discount_amount) || 0
  const extra = n(doc.extraction?.extra_charges) || 0
  const tries = u?.lines_are === 'including_vat' ? [['total', tot]] : u?.lines_are === 'before_vat' ? [['net', net]] : [['net', net], ['total', tot]]
  for (const [basis, target] of tries) {
    if (target === null) continue
    for (const adj of [0, -disc, extra, extra - disc]) if (near(sum + adj, target, tolFor(target))) return { state: badLines.length ? 'line_math' : 'ok', count: lines.length, sum, basis, target, badLines }
  }
  const [basis, target] = tries.find(([, t]) => t !== null) || [null, null]
  if (target === null) return { state: 'no_total', count: lines.length, sum, badLines }
  return { state: 'mismatch', count: lines.length, sum, basis, target, diff: Math.round((sum - target) * 100) / 100, badLines }
}

/* a contractor's payment claim: the contract, what was billed before, this claim, deductions and what is due now.
   Each figure is what the paper prints; the arithmetic between them is checked, never used to fill a gap. */
export function claimCheck(doc) {
  const c = understandingOf(doc)?.contract
  if (!c || typeof c !== 'object') return null
  const v = { contract: n(c.contract_value), before: n(c.previously_billed), paid: n(c.previously_paid), now: n(c.this_claim), cum: n(c.cumulative_billed), retention: n(c.retention), advance: n(c.advance_deduction), due: n(c.balance_due) }
  if (Object.values(v).every((x) => x === null)) return null
  const problems = []
  if (v.before !== null && v.now !== null && v.cum !== null && !near(v.before + v.now, v.cum, tolFor(v.cum))) problems.push(`מצטבר ${fmt(v.cum)} לא שווה לקודם ${fmt(v.before)} ועוד החשבון הזה ${fmt(v.now)}`)
  if (v.contract !== null && v.cum !== null && v.cum > v.contract + tolFor(v.contract)) problems.push(`המצטבר ${fmt(v.cum)} עובר את ערך החוזה ${fmt(v.contract)}`)
  if (v.now !== null && v.due !== null && (v.retention !== null || v.advance !== null)) {
    const expect = v.now - (v.retention || 0) - (v.advance || 0)
    if (!near(expect, v.due, tolFor(v.due)) && !near(expect * 1.18, v.due, tolFor(v.due))) problems.push(`לתשלום ${fmt(v.due)} לא מתיישב עם ${fmt(v.now)} פחות עיכבון וקיזוז מקדמה`)
  }
  const cum = v.cum ?? (v.before !== null && v.now !== null ? v.before + v.now : null)
  const left = v.contract !== null && cum !== null ? Math.round((v.contract - cum) * 100) / 100 : null
  return { ...v, cumulative: cum, contractLeft: left, problems }
}
const fmt = (v) => `₪${Number(v).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`

/* a short Hebrew summary built only from stored fields: for a document read before the reader wrote one, and as the
   frame around the reader's own words */
export function factSummary(doc, { company = '', project = '' } = {}) {
  const u = understandingOf(doc)
  const k = kindOf(doc)
  const lines = []
  lines.push(`${kindLabel(k)}${doc.supplier_name ? ` מ${doc.supplier_name}` : ''}${doc.doc_number ? ` מס׳ ${doc.doc_number}` : ''}${doc.issue_date ? `, מתאריך ${doc.issue_date.split('-').reverse().join('.')}` : ''}.`)
  if (u?.purpose) lines.push(String(u.purpose).trim())
  else if (doc.description) lines.push(String(doc.description).trim())
  const m = []
  if (n(doc.amount_before_vat) !== null) m.push(`לפני מע״מ ${fmt(doc.amount_before_vat)}`)
  if (n(doc.vat_amount) !== null) m.push(`מע״מ ${fmt(doc.vat_amount)}`)
  if (n(doc.total_amount) !== null) m.push(`סה״כ ${fmt(doc.total_amount)}`)
  if (m.length) lines.push(m.join(' · ') + '.')
  else lines.push('הסכום לא נקרא מהמסמך.')
  if (company || project) lines.push(`משויך ל${[company, project].filter(Boolean).join(', פרויקט ')}.`)
  else lines.push('עדיין לא שויך לחברה.')
  return lines
}

const digitsTail = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '')
const sameNumber = (a, b) => { const x = digitsTail(a); const y = digitsTail(b); return !!x && !!y && x.length >= 3 && (x === y || (x.length >= 5 && y.length >= 5 && (x.endsWith(y) || y.endsWith(x)))) }
const who = (d) => d.supplier_id || (d.supplier_vat_id ? `vat:${d.supplier_vat_id}` : null)
const dayOf = (d) => d.issue_date || String(d.email_date || d.created_at || '').slice(0, 10)
const days = (a, b) => (new Date(b) - new Date(a)) / 86400_000
const LIVE = (d) => !['rejected', 'duplicate', 'archived'].includes(d.status)
const sameCompany = (a, b) => !a.business_id || !b.business_id || a.business_id === b.business_id

/* how this document relates to others. Each answer names the other document, what the relation is, and every signal
   that supports it. Kept only when two independent signals agree (the supplier counts as one). */
export function relationsOf(doc, documents) {
  if (!doc?.id) return []
  const out = []
  const myKind = kindOf(doc); const myRole = moneyRole(myKind)
  const refs = (understandingOf(doc)?.references || []).filter((r) => r && String(r.number || '').trim())
  for (const o of documents) {
    if (o.id === doc.id || !LIVE(o) || !sameCompany(doc, o)) continue
    const reasons = []
    const supplier = !!who(doc) && who(doc) === who(o)
    if (supplier) reasons.push('אותו ספק')
    // a number printed on this document that is the other document's number, or the other way round
    const iRef = refs.find((r) => sameNumber(r.number, o.doc_number))
    const theyRef = (understandingOf(o)?.references || []).find((r) => r && sameNumber(r.number, doc.doc_number))
    if (iRef) reasons.push(`המסמך מפנה ל${refLabel(iRef.kind)} ${iRef.number}`)
    if (theyRef) reasons.push(`המסמך השני מפנה למספר ${doc.doc_number}`)
    const a = Math.abs(n(doc.total_amount) || 0); const b = Math.abs(n(o.total_amount) || 0)
    const sameSum = a > 0 && b > 0 && near(a, b, 1)
    const gap = dayOf(doc) && dayOf(o) ? days(dayOf(o), dayOf(doc)) : null
    if (sameSum) reasons.push('אותו סכום')
    if (gap !== null && Math.abs(gap) <= 60) { const g = Math.abs(Math.round(gap)); reasons.push(g === 0 ? 'באותו יום' : `${g === 1 ? 'יום אחד' : g === 2 ? 'יומיים' : `${g} ימים`} ${gap > 0 ? 'אחרי' : 'לפני'}`) }
    const sameProject = !!doc.project_id && doc.project_id === o.project_id
    if (sameProject) reasons.push('אותו פרויקט')
    const referenced = !!(iRef || theyRef)
    // the second signal: a printed reference, or the same sum within 180 days. The supplier alone never relates two papers
    if (!supplier || !(referenced || (sameSum && gap !== null && Math.abs(gap) <= 180))) {
      // a series of claims on one contract: same supplier and project, both claims, no shared sum needed
      if (!(supplier && sameProject && myRole === 'claim' && moneyRole(kindOf(o)) === 'claim')) continue
    }
    const oRole = moneyRole(kindOf(o))
    let rel = 'related'
    if (myRole === 'proof' && ['expense', 'claim'].includes(oRole)) rel = 'pays'
    else if (['expense', 'claim'].includes(myRole) && oRole === 'proof') rel = 'paid_by'
    else if (myRole === 'credit' && ['expense', 'claim'].includes(oRole)) rel = 'credits'
    else if (['expense', 'claim'].includes(myRole) && oRole === 'credit') rel = 'credited_by'
    else if (myRole === 'expense' && kindOf(o) === 'transaction_invoice') rel = 'replaces'
    else if (myKind === 'transaction_invoice' && oRole === 'expense') rel = 'replaced_by'
    else if (myRole === 'claim' && oRole === 'claim') rel = 'same_contract'
    else if (oRole === 'offer') rel = 'from_offer'
    out.push({ id: o.id, rel, reasons, strength: (referenced ? 2 : 0) + (sameSum ? 1 : 0) + (sameProject ? 1 : 0) + (supplier ? 1 : 0), doc: o })
  }
  return out.sort((x, y) => y.strength - x.strength).slice(0, 8)
}
export const REL_LABEL = { pays: 'מאשר תשלום של', paid_by: 'שולם, לפי', credits: 'מזכה את', credited_by: 'זוכה ב', replaces: 'מחליף את חשבון העסקה', replaced_by: 'הוחלף בחשבונית', same_contract: 'חשבון נוסף באותו חוזה', from_offer: 'קשור להצעה / הזמנה', related: 'קשור ל' }

/* what a person may want to do next, from what is known. Each is a suggestion with a reason; the screen decides how to
   act on it (open a field, a filter, a related document). Never an action by itself. */
export function nextSteps(doc, { relations = [], lines = linesCheck(doc), claim = claimCheck(doc), now = new Date() } = {}) {
  const out = []
  const k = kindOf(doc); const role = moneyRole(k)
  const issues = Array.isArray(doc.issues) ? doc.issues : []
  const u = understandingOf(doc)
  if (!doc.business_id) out.push({ key: 'company', label: 'לשייך לחברה', why: 'המסמך לא משויך לאף חברה' })
  if (!doc.project_id && (doc.business_id || u?.project_hint || doc.extraction?.project_hint)) out.push({ key: 'project', label: 'לשייך לפרויקט', why: u?.project_hint || doc.extraction?.project_hint ? `במסמך כתוב: ${u?.project_hint || doc.extraction?.project_hint}` : 'אין פרויקט' })
  if (lines.state === 'mismatch') out.push({ key: 'lines', label: 'לבדוק את השורות מול הסכום', why: `סכום השורות ${fmt(lines.sum)} מול ${fmt(lines.target)}` })
  if (claim?.problems?.length) out.push({ key: 'claim', label: 'לבדוק את חישוב החשבון', why: claim.problems[0] })
  if (claim?.due !== null && claim?.due !== undefined && !relations.some((r) => r.rel === 'paid_by')) out.push({ key: 'balance', label: 'לבדוק יתרה לתשלום', why: `לתשלום לפי המסמך ${fmt(claim.due)}` })
  if (['expense', 'claim'].includes(role) && k !== 'invoice_receipt' && !relations.some((r) => r.rel === 'paid_by') && !doc._paidBy) {
    const age = dayOf(doc) ? days(dayOf(doc), israelToday(now)) : 0
    if (age > 30) out.push({ key: 'receipt', label: 'לחפש קבלה תואמת', why: `אין אישור תשלום, ${Math.round(age)} ימים מתאריך המסמך` })
  }
  if (role === 'proof' && !relations.some((r) => r.rel === 'pays')) out.push({ key: 'invoice', label: 'למצוא את החשבונית ששולמה', why: 'קבלה בלי חשבונית תואמת במערכת' })
  if (role === 'credit' && !relations.some((r) => r.rel === 'credits')) out.push({ key: 'original', label: 'לקשר לחשבונית המקורית', why: 'זיכוי בלי חשבונית מקורית מזוהה' })
  if (doc.duplicate_state === 'suspected') out.push({ key: 'duplicate', label: 'לבדוק כפילות', why: 'נמצא מסמך דומה מאוד' })
  if ((u?.missing || []).length || issues.some((i) => ['missing_number', 'no_number', 'cropped', 'missing_pages'].includes(i.code))) out.push({ key: 'ask', label: 'לבקש מהספק מסמך חסר או ברור יותר', why: (u?.missing || [])[0] || 'חסרים פרטים במסמך' })
  if (doc.status === 'review' && !issues.some((i) => i.level === 'error') && doc.business_id && lines.state !== 'mismatch' && !claim?.problems?.length) out.push({ key: 'approve', label: 'לאשר את המסמך', why: 'הפרטים נקראו ואין שגיאות' })
  if (doc.status === 'approved' && !doc.exported_at) out.push({ key: 'export', label: 'להעביר לרואה החשבון', why: 'מאושר ועוד לא נשלח' })
  return out.slice(0, 6)
}

/* reading-time issues from the understanding, for the review queue (warnings, never errors: the paper decides) */
export function understandingIssues(doc) {
  const out = []
  const l = linesCheck(doc)
  if (l.state === 'mismatch') out.push({ level: 'warn', code: 'lines_mismatch', field: 'amount_before_vat', message: `סכום שורות המסמך (${fmt(l.sum)}) לא מתיישב עם ${l.basis === 'total' ? 'הסכום הכולל' : 'הסכום לפני מע״מ'} (${fmt(l.target)})` })
  if (l.badLines?.length) out.push({ level: 'warn', code: 'line_math', field: null, message: `בשורה ${l.badLines.map((i) => i + 1).join(', ')} כמות כפול מחיר לא שווה לסה״כ השורה` })
  const c = claimCheck(doc)
  for (const p of c?.problems || []) out.push({ level: 'warn', code: 'claim_math', field: 'total_amount', message: p })
  return out
}
