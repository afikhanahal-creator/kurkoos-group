// "Send to the accountant": the documents a person filtered (by date, company, status…) go out in one email,
// with the original files attached, a CSV summary for the accounting software, and a short table in the body.
// Attachments stop at ~25MB (Resend takes 40MB after base64); the rest go as links valid for 7 days.
import { escHtml as esc } from '../../src/pages/finance/format.js'
import { env } from './env.js'
import { resendPost } from './http.js'
import { sb, download, audit, insert, rpc } from './db.js'
import { signedUrl, emailOk } from './outbound.js'
import { money } from './format-server.js'
import { expenseWorkbook, expenseCsv, summaryOf } from '../../src/pages/finance/expenseReport.js'
import { bundlePdf } from './bundlePdf.js'

const MAX_DOCS = 300
const MAX_ATTACH = 25 * 1024 * 1024
const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)

export async function sendToAccountant({ ids, to, note, subject, ccMe, user, period, mark, kind = 'accountant', bundle = true }) {
  const share = kind === 'share'   // "share by email": any address, nothing is marked as sent to the accountant
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x))
  if (!list.length) throw Object.assign(new Error('לא נבחרו מסמכים'), { status: 400 })
  if (list.length > MAX_DOCS) throw Object.assign(new Error(`אפשר לשלוח עד ${MAX_DOCS} מסמכים במייל אחד. צמצמו את הטווח.`), { status: 400 })
  const rcpt = [...new Set((Array.isArray(to) ? to : String(to || '').split(/[,;\s]+/)).map((x) => String(x).trim().toLowerCase()).filter(Boolean))]
  if (!rcpt.length || rcpt.length > 5 || !rcpt.every(emailOk)) throw Object.assign(new Error('כתובת מייל לא תקינה (עד 5 כתובות)'), { status: 400 })
  if (!process.env.RESEND_API_KEY) throw Object.assign(new Error('שליחת מיילים לא הוגדרה בשרת (RESEND_API_KEY)'), { status: 503 })

  const docs = await visibleDocs(list, user)
  if (!docs.length) throw Object.assign(new Error('אין מסמכים שאפשר לשלוח מהבחירה הזו'), { status: 400 })
  const names = {
    b: Object.fromEntries(((await sb('fin_businesses?select=id,name')) || []).map((x) => [x.id, x.name])),
    p: Object.fromEntries(((await sb('fin_projects?select=id,name')) || []).map((x) => [x.id, x.name])),
  }

  // files: one bound PDF (owner, 2026-12-21: "every document on its own page, one file instead of many"), or the originals
  // one by one: attach until the size cap, link the rest
  const attachments = []; const linked = []; let size = 0
  const fileName = (d, ext) => `${d.issue_date || String(d.created_at).slice(0, 10)}_${safeName(d.supplier_name) || 'מסמך'}${d.doc_number ? `_${safeName(d.doc_number)}` : ''}${ext}`
  const extOf = (d) => (d.file_name || '').match(/\.[a-z0-9]{2,5}$/i)?.[0] || (d.file_mime === 'application/pdf' ? '.pdf' : '')
  let bound = null
  if (bundle && docs.some((d) => d.file_path)) {
    try {
      const bufs = []; let read = 0
      for (let i = 0; i < docs.length; i += 6) {
        const part = await Promise.all(docs.slice(i, i + 6).map(async (d) => {
          if (!d.file_path || read > 60 * 1024 * 1024) return null
          try { const b = await download(d.file_path); read += b.length; return b } catch { return null }
        }))
        bufs.push(...part)
      }
      const r = await bundlePdf(docs.map((d, i) => ({ ...d, buf: bufs[i] })), { title: `${share ? 'מסמכים מקורקוס' : 'מסמכים לרו״ח'}${period ? ` · ${period}` : ''}`, sub: [...new Set(docs.map((d) => names.b[d.business_id]).filter(Boolean))].slice(0, 4).join(' · '), companies: names.b })
      if (r.pdf.length <= MAX_ATTACH) {
        bound = { pages: r.pages, included: r.included.length }
        size = r.pdf.length
        attachments.push({ filename: `${share ? 'מסמכים' : 'מסמכים-לרוח'}${period ? `-${safeName(period).replace(/\s+/g, '-')}` : ''}-${docs.length}-מסמכים.pdf`, content: Buffer.from(r.pdf).toString('base64') })
        // what could not go inside (a Word file, an encrypted PDF) still goes, as its own attachment or a link
        for (const id of r.separate) {
          const i = docs.findIndex((d) => d.id === id); const b = bufs[i]; const d = docs[i]
          if (b && size + b.length <= MAX_ATTACH) { size += b.length; attachments.push({ filename: fileName(d, extOf(d)), content: b.toString('base64') }) } else linked.push(d)
        }
      }
    } catch { bound = null; attachments.length = 0; linked.length = 0; size = 0 }
  }
  if (!bound) for (let i = 0; i < docs.length; i += 6) {
    const batch = docs.slice(i, i + 6)
    const bufs = await Promise.all(batch.map(async (d) => {
      if (!d.file_path) return null
      if (size + (d.file_size || 0) > MAX_ATTACH) return 'link'
      try { return await download(d.file_path) } catch { return 'link' }
    }))
    batch.forEach((d, j) => {
      const b = bufs[j]
      if (!b) return
      if (b === 'link' || size + b.length > MAX_ATTACH) { linked.push(d); return }
      size += b.length
      attachments.push({ filename: fileName(d, extOf(d)), content: b.toString('base64') })
    })
  }
  const links = await Promise.all(linked.map(async (d) => ({ d, url: await signedUrl(d.file_path, 7 * 86400) })))

  // the summary goes as a real Excel workbook (right to left, documents + by category + by supplier) and as CSV,
  // built by the same module as the "Excel" button in the documents screen, with the Drive link of each copy
  const driveLinks = Object.fromEntries(((await sb(`fin_cloud_synced?document_id=in.(${docs.map((d) => d.id).join(',')})&web_link=not.is.null&select=document_id,web_link`).catch(() => [])) || []).map((r) => [r.document_id, r.web_link]))
  const rowNames = { businesses: names.b, projects: names.p }
  const sumName = `סיכום-מסמכים${period ? `-${safeName(period).replace(/\s+/g, '-')}` : ''}`
  attachments.unshift(
    { filename: `${sumName}.xlsx`, content: Buffer.from(expenseWorkbook(docs, rowNames, driveLinks, { title: period || 'מסמכים' })).toString('base64') },
    { filename: `${sumName}.csv`, content: Buffer.from(expenseCsv(docs, rowNames, driveLinks), 'utf8').toString('base64') },
  )
  const SUMMARY_FILES = 2
  const { total, vat } = summaryOf(docs)
  const notApproved = docs.filter((d) => !['approved', 'sent'].includes(d.status)).length
  const title = subject || `${share ? 'מסמכים מקורקוס' : 'מסמכים לרו״ח'}${period ? ` · ${period}` : ''} · ${docs.length} מסמכים`
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;color:#1f2a33;line-height:1.5">
${note ? `<p>${esc(note).replace(/\n/g, '<br>')}</p>` : '<p>שלום,<br>מצורפים המסמכים.</p>'}
<p><b>${docs.length} מסמכים</b>${period ? ` · ${esc(period)}` : ''} · סה״כ <b>${esc(money(total))}</b> · מע״מ ${esc(money(vat))}${notApproved ? `<br><span style="color:#8a5a00">${notApproved} מהמסמכים עוד לא אושרו אצלנו.</span>` : ''}</p>
<table cellpadding="6" style="border-collapse:collapse;font-size:13px">
<tr style="background:#f0f1f0;text-align:right"><th>תאריך</th><th>ספק</th><th>מספר</th><th>חברה</th><th style="text-align:left">סה״כ</th></tr>
${docs.slice(0, 120).map((d) => `<tr style="border-top:1px solid #e4e6e8"><td>${esc(d.issue_date || '')}</td><td>${esc(d.supplier_name || '')}</td><td>${esc(d.doc_number || '')}</td><td>${esc(names.b[d.business_id] || '')}</td><td style="text-align:left;direction:ltr">${esc(money(d.total_amount || 0))}</td></tr>`).join('')}
</table>
${docs.length > 120 ? `<p>ועוד ${docs.length - 120} מסמכים, כולם בקובץ הסיכום.</p>` : ''}
${links.length ? `<p>קבצים שלא נכנסו למייל (גדולים מדי), בקישורים בתוקף 7 ימים:</p><ul>${links.map(({ d, url }) => `<li>${url ? `<a href="${esc(url)}">${esc(d.supplier_name || d.file_name)} ${esc(d.doc_number || '')}</a>` : esc(d.file_name)}</li>`).join('')}</ul>` : ''}
<p style="color:#6b7680;font-size:12px">נשלח ע״י ${esc(user.email)} ממערכת הנהלת החשבונות של קבוצת קורקוס. ${bound ? `כל המסמכים מאוגדים בקובץ PDF אחד (${bound.pages} עמודים): בעמוד הראשון תוכן עניינים, וכל מסמך מתחיל בעמוד חדש. ` : ''}מצורפים גם קובץ Excel עם סיכום לפי קטגוריה וספק, וקובץ CSV לקליטה בתוכנה.</p></div>`

  const r = await resendPost({ to: rcpt, ...(ccMe && emailOk(user.email) ? { cc: [user.email] } : {}), reply_to: emailOk(user.email) ? user.email : undefined, subject: title, html, attachments }, 50_000)
  const body = await r.text()
  let providerId = null
  try { providerId = JSON.parse(body).id || null } catch { /* not json */ }
  const base = { channel: 'email', kind: share ? 'share' : 'accountant', recipients: rcpt, document_ids: docs.map((d) => d.id), documents_count: docs.length, total, period: period || null, attached: bound ? bound.included : attachments.length - SUMMARY_FILES, linked: links.length, created_by: user.id, created_by_email: user.email }
  // "sent" only when the mail provider accepted the message and gave it an id; otherwise it is a failed delivery
  if (!r.ok || !providerId) {
    const error = `שליחת המייל נכשלה (${r.status}): ${body.slice(0, 160)}`
    await insert('fin_deliveries', { ...base, status: 'failed', error }, 'return=minimal').catch(() => {})
    throw Object.assign(new Error(error), { status: 502 })
  }
  const delivery = await insert('fin_deliveries', { ...base, status: 'sent', provider_id: providerId }).catch(() => null)
  // approved documents become "sent to the accountant" through the same audited export function the screens use
  let marked = 0
  const approved = docs.filter((d) => d.status === 'approved' && !d.exported_at).map((d) => d.id)
  if (mark && !share && approved.length) {
    try { await rpc('fin_record_export', { p_ids: approved, p_business_id: null, p_period: period || null, p_format: 'email', p_destination: `email:${rcpt.join(',')}`, p_integration_id: null, p_allow_reexport: false }, user.token); marked = approved.length } catch { marked = 0 }
  }
  await audit('mail', delivery?.id || null, share ? 'shared_by_email' : 'sent_to_accountant', { to: rcpt, documents: docs.map((d) => d.id), attached: attachments.length - SUMMARY_FILES, linked: links.length, total, provider_id: providerId, marked }, user)
  return { sent: docs.length, attached: bound ? bound.included : attachments.length - SUMMARY_FILES, linked: links.length, total, notApproved, to: rcpt, marked, delivery: delivery?.id || null, bundled: bound }
}

// only documents this person may see: their companies, and never rejected or duplicate ones
async function visibleDocs(list, user) {
  let docs = (await sb(`fin_documents?id=in.(${list.join(',')})&status=not.in.(rejected,duplicate,archived)&select=*&order=issue_date.asc.nullslast`)) || []
  if (user.business_ids?.length) docs = docs.filter((d) => d.business_id && user.business_ids.includes(d.business_id))
  // an employee shares only documents they brought in (the same rule as WhatsApp and the database's own policy)
  if (user.role === 'employee') {
    const mine = new Set(((await sb(`fin_mailboxes?connected_by=eq.${user.id}&select=id`).catch(() => [])) || []).map((m) => m.id))
    docs = docs.filter((d) => d.created_by === user.id || (d.mailbox_id && mine.has(d.mailbox_id)))
  }
  return docs
}

/** the bound PDF alone, to look at or download before sending: { name, pdf (base64), pages, included, separate } */
export async function bundleForIds({ ids, user, period }) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x))
  if (!list.length) throw Object.assign(new Error('לא נבחרו מסמכים'), { status: 400 })
  if (list.length > MAX_DOCS) throw Object.assign(new Error(`אפשר לאגד עד ${MAX_DOCS} מסמכים בקובץ אחד. צמצמו את הטווח.`), { status: 400 })
  const docs = await visibleDocs(list, user)
  if (!docs.length) throw Object.assign(new Error('אין מסמכים שאפשר לאגד מהבחירה הזו'), { status: 400 })
  const b = Object.fromEntries(((await sb('fin_businesses?select=id,name')) || []).map((x) => [x.id, x.name]))
  const bufs = []; let read = 0
  for (let i = 0; i < docs.length; i += 6) {
    bufs.push(...await Promise.all(docs.slice(i, i + 6).map(async (d) => {
      if (!d.file_path || read > 60 * 1024 * 1024) return null
      try { const x = await download(d.file_path); read += x.length; return x } catch { return null }
    })))
  }
  const r = await bundlePdf(docs.map((d, i) => ({ ...d, buf: bufs[i] })), { title: `מסמכים לרו״ח${period ? ` · ${period}` : ''}`, sub: [...new Set(docs.map((d) => b[d.business_id]).filter(Boolean))].slice(0, 4).join(' · '), companies: b })
  if (r.pdf.length > 30 * 1024 * 1024) throw Object.assign(new Error('הקובץ המאוגד גדול מדי (מעל 30MB). צמצמו את הבחירה.'), { status: 413 })
  return { name: `מסמכים-לרוח${period ? `-${safeName(period).replace(/\s+/g, '-')}` : ''}-${docs.length}-מסמכים.pdf`, pdf: Buffer.from(r.pdf).toString('base64'), pages: r.pages, included: r.included.length, separate: r.separate.length }
}
