// The expenses report as rows: used by the browser (Excel / CSV download) and by the server (the accountant email),
// so the file looks the same wherever it is made. Pure: no DOM, no network.
import { israelDay, israelToday, monthLabel } from './format.js'
import { tableXlsx } from './xlsxLook.js'

const TYPE = { invoice: 'חשבונית מס', invoice_receipt: 'חשבונית מס/קבלה', receipt: 'קבלה', credit: 'חשבונית זיכוי', supplier_bill: 'חשבון ספק', payment_confirmation: 'אישור תשלום', proforma: 'חשבון עסקה', quote: 'הצעת מחיר', other: 'אחר' }
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const sign = (d) => (d.doc_type === 'credit' ? -1 : 1)
const dateOf = (d) => d.issue_date || israelDay(d.email_date || d.created_at)
const r2 = (n) => Math.round(n * 100) / 100

export const COLUMNS = [
  { header: 'תאריך המסמך', type: 'date', width: 13 },
  { header: 'ספק', type: 'text', width: 26 },
  { header: 'ח.פ / עוסק', type: 'text', width: 13 },
  { header: 'סוג מסמך', type: 'text', width: 16 },
  { header: 'מספר מסמך', type: 'text', width: 14 },
  { header: 'חברה', type: 'text', width: 20 },
  { header: 'פרויקט', type: 'text', width: 20 },
  { header: 'קטגוריה', type: 'text', width: 18 },
  { header: 'סכום לפני מע״מ', type: 'money', width: 15 },
  { header: 'מע״מ', type: 'money', width: 12 },
  { header: 'סכום כולל', type: 'money', width: 14 },
  { header: 'מטבע', type: 'text', width: 8 },
  { header: 'אמצעי תשלום', type: 'text', width: 14 },
  { header: 'קישור ב-Google Drive', type: 'text', width: 40 },
]

/* names: { businesses: {id: name}, projects: {id: name} }, links: {documentId: url} */
export function expenseRows(docs, names = {}, links = {}) {
  const list = [...docs].sort((a, b) => String(dateOf(a)).localeCompare(String(dateOf(b))))
  return list.map((d) => [
    dateOf(d), d.supplier_name || d.file_name || '', d.supplier_vat_id || '', TYPE[d.doc_type] || d.doc_type || '', d.doc_number || '',
    names.businesses?.[d.business_id] || '', names.projects?.[d.project_id] || '', d.category || '',
    num(d.amount_before_vat) === null ? null : r2(sign(d) * Math.abs(num(d.amount_before_vat))),
    num(d.vat_amount) === null ? null : r2(sign(d) * Math.abs(num(d.vat_amount))),
    num(d.total_amount) === null ? null : r2(sign(d) * Math.abs(num(d.total_amount))),
    d.currency || 'ILS', d.payment_method || '', links[d.id] || '',
  ])
}

/* totals add shekels only: amounts in other currencies are listed per currency, never added to ₪ */
function totalsOf(rows) {
  const ils = rows.filter((r) => !r[11] || r[11] === 'ILS')
  const sum = (i, list = ils) => r2(list.reduce((s, r) => s + (Number(r[i]) || 0), 0))
  const other = {}
  for (const r of rows) if (r[11] && r[11] !== 'ILS') other[r[11]] = r2((other[r[11]] || 0) + (Number(r[10]) || 0))
  return { before: sum(8), vat: sum(9), total: sum(10), count: rows.length, ilsCount: ils.length, other }
}
const otherNote = (t) => Object.entries(t.other).map(([c, v]) => `${c} ${v.toFixed(2)}`).join(', ')
function groupBy(rows, key, empty = 'ללא') {
  const m = new Map()
  for (const r of rows.filter((x) => !x[11] || x[11] === 'ILS')) { const k = r[key] || empty; const g = m.get(k) || { name: k, count: 0, before: 0, vat: 0, total: 0, vatId: r[2] }; g.count++; g.before += Number(r[8]) || 0; g.vat += Number(r[9]) || 0; g.total += Number(r[10]) || 0; m.set(k, g) }
  return [...m.values()].sort((a, b) => b.total - a.total)
}

/* one tab per company when the documents belong to more than one: the tab is named after the company (Excel allows 31
   characters, no \\ / ? * [ ] :, and no two tabs with one name), documents without a company in "ללא חברה" */
const RESERVED = new Set(['מסמכים', 'לפי חברה', 'לפי חודש', 'לטיפול', 'לפי קטגוריה', 'לפי ספק'])
export function companySheets(rows) {
  const by = new Map()
  for (const r of rows) { const k = r[5] || 'לא משויך'; if (!by.has(k)) by.set(k, []); by.get(k).push(r) }
  if (by.size < 2) return []
  const used = new Set(RESERVED)
  return [...by.entries()].sort((a, b) => (a[0] === 'לא משויך') - (b[0] === 'לא משויך') || a[0].localeCompare(b[0], 'he')).map(([name, list]) => {
    const base = String(name).replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).trim() || 'חברה'
    let tab = base; let i = 2
    while (used.has(tab)) { const suf = ` (${i++})`; tab = `${base.slice(0, 31 - suf.length)}${suf}` }
    used.add(tab)
    return { name: tab, company: name, rows: list }
  })
}

/* what needs a hand, oldest first: the managers' and the accountant's list of what to do next, with how long it waited */
const ACTIONS = [
  [(d) => d.status === 'review', 'ממתין לאישור'],
  [(d) => !d.business_id, 'לא משויך לחברה'],
  [(d) => num(d.total_amount) === null, 'חסר סכום'],
  [(d) => !String(d.doc_number || '').trim() && !['receipt', 'payment_confirmation'].includes(d.doc_type), 'חסר מספר מסמך'],
  [(d) => !d.issue_date, 'חסר תאריך מסמך'],
  [(d) => d.status === 'approved' && !d.exported_at, 'מאושר ועוד לא נשלח לרואה החשבון'],
]
export function actionRows(docs, names = {}, links = {}, today = israelToday()) {
  const out = []
  for (const d of docs) {
    if (['rejected', 'duplicate', 'archived', 'processing', 'failed'].includes(d.status)) continue
    const why = ACTIONS.filter(([f]) => f(d)).map(([, t]) => t)
    if (!why.length) continue
    const since = dateOf(d); const days = since ? Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${String(since).slice(0, 10)}T12:00:00Z`)) / 86400000)) : null
    out.push([since, days, d.supplier_name || d.file_name || '', d.doc_number || '', names.businesses?.[d.business_id] || 'לא משויך',
      num(d.total_amount) === null ? null : r2(sign(d) * Math.abs(num(d.total_amount))), d.currency || 'ILS', why.join(' · '), links[d.id] || ''])
  }
  return out.sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1))
}

/* the workbook: every document (with its totals), a tab per company, the companies side by side, months, what needs a
   hand, by category, by supplier. Built the same way in the browser and for the accountant's email. */
export function expenseWorkbook(docs, names, links, { title = 'הוצאות', today = israelToday() } = {}) {
  const rows = expenseRows(docs, names, links)
  const t = totalsOf(rows)
  const ILS = { cur: 11, eq: 'ILS' }
  const cols = COLUMNS.map((c, i) => ({ ...c, ...(i === 1 || i === 5 ? { tag: 'name' } : i === 3 ? { tag: 'type' } : {}), ...(c.type === 'money' ? { cur: 11, sum: ILS } : {}), ...(i === 13 ? { type: 'link', width: 18 } : {}), ...(i === 10 ? { bold: true } : {}) }))
  const totalRow = (x) => [['סה״כ בש״ח', '', '', '', '', '', '', docsWord(x.ilsCount), x.before, x.vat, x.total, 'ILS', '', otherNote(x) ? `במטבע אחר (לא בסה״כ): ${otherNote(x)}` : '']]
  const sub = (x) => `${docsWord(x.count)} · סה״כ ${ils(x.total)} כולל מע״מ${otherNote(x) ? ` · במטבע אחר: ${otherNote(x)}` : ''}`
  const companies = companySheets(rows)
  const only = !companies.length && rows[0]?.[5] ? rows[0][5] : ''
  const sumCols = (first) => [{ header: first, type: 'text', width: 26, tag: 'name' }, { header: 'מסמכים', type: 'int', width: 10 }, { header: 'לפני מע״מ', type: 'money', width: 16 }, { header: 'מע״מ', type: 'money', width: 14 }, { header: 'סכום כולל', type: 'money', width: 16, bold: true }, { header: 'אחוז מההוצאות', type: 'pct', width: 14 }]
  const share = (g) => (t.total ? g.total / t.total : 0)
  const grouped = (key, empty) => groupBy(rows, key, empty).map((g) => [g.name, g.count, r2(g.before), r2(g.vat), r2(g.total), share(g)])
  const byMonth = groupBy(rows.map((r) => { const k = String(r[0] || '').slice(0, 7); const x = [...r]; x[7] = /^\d{4}-\d{2}$/.test(k) ? k : ''; return x }), 7).sort((a, b) => String(a.name).localeCompare(String(b.name)))
  const acts = actionRows(docs, names, links, today)
  return tableXlsx([
    { name: 'מסמכים', title: `${title}${only ? ` – ${only}` : ''}`, subtitle: sub(t), columns: cols, rows, totals: totalRow(t), tab: '#0B3A5B' },
    // documents of more than one company: a tab of its own for each company, named after it, with its own totals
    ...companies.map((c) => { const x = totalsOf(c.rows); return { name: c.name, title: `${title} – ${c.company}`, subtitle: sub(x), columns: cols, rows: c.rows, totals: totalRow(x), tab: '#16688C' } }),
    { name: 'לפי חברה', title: 'ההוצאות לפי חברה', subtitle: 'בשקלים בלבד, זיכויים בניכוי', columns: sumCols('חברה'), rows: grouped(5, 'לא משויך'), totals: [['סה״כ', t.ilsCount, t.before, t.vat, t.total, 1]], tab: '#166534' },
    { name: 'לפי חודש', title: 'ההוצאות לפי חודש', subtitle: 'לפי תאריך המסמך, בשקלים בלבד', columns: [{ header: 'חודש', type: 'text', width: 18 }, ...sumCols('').slice(1)], rows: byMonth.map((g) => [/^\d{4}-\d{2}$/.test(g.name) ? monthLabel(g.name) : 'בלי תאריך', g.count, r2(g.before), r2(g.vat), r2(g.total), share(g)]), totals: [['סה״כ', t.ilsCount, t.before, t.vat, t.total, 1]], tab: '#166534' },
    { name: 'לטיפול', title: 'מה מחכה לטיפול', subtitle: acts.length ? 'הוותיק ביותר ראשון' : 'אין מסמכים שמחכים לטיפול', tab: '#B45309',
      columns: [{ header: 'תאריך המסמך', type: 'date', width: 13 }, { header: 'ימים מאז', type: 'int', width: 10, bold: true }, { header: 'ספק', type: 'text', width: 26, tag: 'name' }, { header: 'מספר מסמך', type: 'text', width: 14 }, { header: 'חברה', type: 'text', width: 20, tag: 'name' }, { header: 'סכום כולל', type: 'money', width: 15, cur: 6 }, { header: 'מטבע', type: 'text', width: 8 }, { header: 'מה צריך לעשות', type: 'text', width: 44, wrap: true, tag: () => TAG_TODO }, { header: 'קישור', type: 'link', width: 18 }],
      rows: acts },
    { name: 'לפי קטגוריה', title: 'ההוצאות לפי קטגוריה', subtitle: 'בשקלים בלבד', columns: sumCols('קטגוריה'), rows: grouped(7, 'בלי קטגוריה'), totals: [['סה״כ', t.ilsCount, t.before, t.vat, t.total, 1]], tab: '#5B21B6' },
    { name: 'לפי ספק', title: 'ההוצאות לפי ספק', subtitle: 'בשקלים בלבד', columns: [{ header: 'ספק', type: 'text', width: 28, tag: 'name' }, { header: 'ח.פ / עוסק', type: 'text', width: 13 }, { header: 'מסמכים', type: 'int', width: 10 }, { header: 'לפני מע״מ', type: 'money', width: 16 }, { header: 'מע״מ', type: 'money', width: 14 }, { header: 'סכום כולל', type: 'money', width: 16, bold: true }],
      rows: groupBy(rows, 1).map((g) => [g.name, g.vatId || '', g.count, r2(g.before), r2(g.vat), r2(g.total)]), totals: [['סה״כ', '', t.ilsCount, t.before, t.vat, t.total]], tab: '#5B21B6' },
  ], { title, today })
}
const TAG_TODO = ['#FEF3C7', '#92400E']
const docsWord = (n) => (n === 1 ? 'מסמך אחד' : `${n} מסמכים`)
// ₪1,234.50 / -₪578.10, without the direction marks toLocaleString puts around a minus sign
const ils = (v) => `${v < 0 ? '-' : ''}₪${Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`

/* CSV that Excel opens correctly: UTF-8 with BOM, CRLF, dates dd/mm/yyyy, plain numbers; a total line at the end */
export function expenseCsv(docs, names, links) {
  const rows = expenseRows(docs, names, links)
  const t = totalsOf(rows)
  const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const dmy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
  const lines = [COLUMNS.map((c) => c.header), ...rows.map((r) => r.map((v, i) => (i === 0 ? dmy(v) : COLUMNS[i].type === 'money' && v !== null ? Number(v).toFixed(2) : v)))]
  lines.push([], ['סה״כ בש״ח', '', '', '', '', '', '', `${t.count} מסמכים`, t.before.toFixed(2), t.vat.toFixed(2), t.total.toFixed(2), 'ILS'])
  if (otherNote(t)) lines.push([`במטבע אחר (לא בסה״כ): ${otherNote(t)}`])
  return `﻿${lines.map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`
}
export const summaryOf = (docs) => totalsOf(expenseRows(docs))
