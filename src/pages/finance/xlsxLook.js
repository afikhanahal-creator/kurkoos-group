/* The one look of every Excel file the system exports (after the owner's reference: dark blue headers, soft bands,
   coloured tags, right to left), and a builder for plain tables in that look.

   tableXlsx(sheets) takes the same simple description as xlsx.js buildXlsx: { name, columns: [{ header, type, width }],
   rows, totals }, and adds a title, a line under it, frozen headers, filters, number formats with the currency sign,
   coloured tags and links. Every number is written as the system holds it; a total row holds the system's own total,
   never a figure Excel invents. Pure: the browser and the server build the same file. */
import { buildStyledXlsx, colName, moneyFmt, FMT } from './xlsxPro.js'

export const C = { head: '#0B3A5B', headText: '#FFFFFF', band: '#F1F7FB', line: '#D5DEE8', ink: '#14202B', muted: '#5B6B7A', title: '#07293A', totalFill: '#E3EDF5', link: '#1D4ED8', credit: '#9A3412' }
export const TAG = {
  blue: ['#DBEAFE', '#1E40AF'], purple: ['#EDE9FE', '#5B21B6'], green: ['#DCFCE7', '#166534'], orange: ['#FFEDD5', '#9A3412'], grey: ['#E5E7EB', '#374151'], red: ['#FEE2E2', '#991B1B'], yellow: ['#FEF9C3', '#854D0E'],
  teal: ['#CCFBF1', '#115E59'], pink: ['#FCE7F3', '#9D174D'], indigo: ['#E0E7FF', '#3730A3'], lime: ['#ECFCCB', '#3F6212'], sky: ['#E0F2FE', '#075985'], amber: ['#FEF3C7', '#92400E'], rose: ['#FFE4E6', '#9F1239'],
  navy: ['#1E3A8A', '#FFFFFF'], forest: ['#166534', '#FFFFFF'],
}
// the colours a name may get (a supplier, a company, a category): the same name always gets the same colour
const PALETTE = ['sky', 'amber', 'teal', 'indigo', 'pink', 'lime', 'purple', 'orange', 'rose', 'green', 'blue', 'yellow', 'navy', 'forest']
export const tagOfName = (name) => { let h = 0; for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0; return TAG[PALETTE[h % PALETTE.length]] }
// a document type, by its Hebrew name (the label the exports already write)
const TYPE_COLOR = { 'חשבונית מס': 'blue', 'חשבונית מס/קבלה': 'purple', 'חשבונית מס / קבלה': 'purple', 'קבלה': 'green', 'אישור תשלום': 'green', 'חשבונית זיכוי': 'orange', 'חשבון עסקה': 'grey', 'חשבון ספק': 'grey', 'הצעת מחיר': 'grey' }
export const tagOfType = (label) => TAG[TYPE_COLOR[label] || 'grey']

const base = { border: C.line, color: C.ink }
export const headCell = (h) => ({ v: h, bold: true, color: C.headText, fill: C.head, border: C.head, wrap: true })
export const tagCell = (v, pair) => (v === '' || v === null || v === undefined ? { v: '', ...base } : { v, bold: true, fill: pair[0], color: pair[1], border: C.line })
const pctFmt = (v) => (Math.abs(v * 100 - Math.round(v * 100)) < 0.005 ? '0%' : '0.0%')
const r2 = (v) => Math.round(v * 100) / 100
const dmy = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

/* one sheet. columns: { header, type: text|money|int|pct|date|link, width, tag: 'name'|'type'|fn(value,row)->pair,
   cur (index of the row's currency column, for money), bold, wrap, sum: { cur, eq } (the total row becomes a formula that
   follows the filters and adds only rows whose currency column equals `eq`; its stored value is the system's total) }.
   A row may be { cells: [...], note } in place of an array. */
// columns that carry a name or a document type are tags, and money follows the row's currency, unless said otherwise
const AUTO_TAG = { 'ספק': 'name', 'חברה': 'name', 'סוג מסמך': 'type' }
export function styledSheet(sh, { today = '' } = {}) {
  const curAt = sh.columns.findIndex((c) => c.header === 'מטבע')
  const cols = sh.columns.map((c) => ({ ...c, ...(c.tag === undefined && AUTO_TAG[c.header] ? { tag: AUTO_TAG[c.header] } : {}), ...(c.type === 'money' && c.cur === undefined && curAt >= 0 ? { cur: curAt } : {}) }))
  const rowsIn = sh.rows || []
  const HEAD = 3; const first = HEAD + 1; const last = HEAD + rowsIn.length
  const out = [
    { height: 30, cells: [{ v: sh.title || sh.name, bold: true, size: 16, color: C.title }] },
    { height: 20, cells: [{ v: [sh.subtitle, today ? `הופק ב-${dmy(today)}` : ''].filter(Boolean).join(' · '), color: C.muted, size: 10 }] },
    { height: 32, cells: cols.map((c) => headCell(c.header)) },
  ]
  rowsIn.forEach((r, i) => {
    const band = i % 2 ? { fill: C.band } : {}
    const cells = cols.map((c, ci) => {
      const v = r[ci]
      const look = { ...base, ...band, ...(c.wrap ? { wrap: true } : {}), ...(c.bold ? { bold: true } : {}) }
      if (c.tag) return { ...tagCell(v, typeof c.tag === 'function' ? c.tag(v, r) : c.tag === 'type' ? tagOfType(v) : tagOfName(v)), ...(c.wrap ? { wrap: true } : {}) }
      if (c.type === 'link') return v ? { v: c.label || 'פתיחת המסמך', href: v, color: C.link, underline: true, border: C.line, ...band } : { v: '', ...look }
      if (v === null || v === undefined || v === '') return { v: '', ...look }
      if (c.type === 'date') return { v, t: 'date', fmt: FMT.date, ...look }
      if (c.type === 'money') return Number.isFinite(Number(v)) ? { v: r2(Number(v)), t: 'num', fmt: moneyFmt(c.cur !== undefined ? r[c.cur] : 'ILS'), ...look, ...(Number(v) < 0 ? { color: C.credit } : {}) } : { v, ...look }
      if (c.type === 'int') return Number.isFinite(Number(v)) ? { v: Number(v), t: 'num', fmt: FMT.int, ...look } : { v, ...look }
      if (c.type === 'pct') return Number.isFinite(Number(v)) ? { v: Number(v), t: 'num', fmt: pctFmt(Number(v)), ...look } : { v, ...look }
      return { v, ...look }
    })
    const text = r.map((v) => String(v ?? '')).reduce((m, s, ci) => Math.max(m, cols[ci]?.wrap ? Math.ceil(s.length / Math.max(8, (cols[ci].width || 14) * 1.1)) : 1), 1)
    out.push({ height: Math.min(120, Math.max(22, text * 14 + 8)), cells })
  })
  for (const t of sh.totals || []) {
    if (!rowsIn.length) break
    out.push({ height: 6, cells: [] })
    out.push({ height: 26, cells: cols.map((c, ci) => {
      const v = t[ci]; const look = { bold: true, fill: C.totalFill, border: C.head, color: C.title }
      if (v === null || v === undefined || v === '') return { v: '', ...look }
      if (ci > 0 && ['money', 'int', 'pct'].includes(c.type) && Number.isFinite(Number(v))) {
        const fmt = c.type === 'money' ? moneyFmt('ILS') : c.type === 'pct' ? pctFmt(Number(v)) : FMT.int
        if (c.sum && c.type === 'money') {
          const L = colName(ci); const K = colName(c.sum.cur)
          return { f: `SUMPRODUCT(SUBTOTAL(109,OFFSET(${L}${first},ROW(${L}${first}:${L}${last})-ROW(${L}${first}),0))*(${K}${first}:${K}${last}="${c.sum.eq}"))`, v: r2(Number(v)), fmt, ...look }
        }
        return { v: c.type === 'money' ? r2(Number(v)) : Number(v), t: 'num', fmt, ...look }
      }
      return { v, ...look, ...(ci > 0 ? { wrap: true } : {}) }
    }) })
  }
  const lastCol = colName(cols.length - 1)
  return { name: sh.name, tab: sh.tab, cols: cols.map((c) => c.width || 14), rows: out, freeze: HEAD, filter: rowsIn.length ? `A${HEAD}:${lastCol}${last}` : null, merges: cols.length > 1 ? [`A1:${colName(Math.min(cols.length, 8) - 1)}1`, `A2:${colName(Math.min(cols.length, 10) - 1)}2`] : [] }
}

/* the plain description (xlsx.js) in the system's look */
export function tableXlsx(sheets, { title = 'Kurkoos Finance', today = '' } = {}) {
  return buildStyledXlsx(sheets.map((s) => styledSheet(s, { today })), { title })
}

/* the rows of one sheet split by company (the column at `at`), a tab for each, named after it: Excel allows 31
   characters, none of \\ / ? * [ ] :, and no two tabs with one name. Nothing when there is only one company. */
export function byCompanyTabs(rows, at, taken = [], none = 'לא משויך') {
  const by = new Map()
  for (const r of rows) { const k = r[at] || none; if (!by.has(k)) by.set(k, []); by.get(k).push(r) }
  if (by.size < 2) return []
  const used = new Set(taken)
  return [...by.entries()].sort((a, b) => (a[0] === none) - (b[0] === none) || a[0].localeCompare(b[0], 'he')).map(([company, list]) => {
    const base = String(company).replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).trim() || 'חברה'
    let name = base; let i = 2
    while (used.has(name)) { const suf = ` (${i++})`; name = `${base.slice(0, 31 - suf.length)}${suf}` }
    used.add(name)
    return { name, company, rows: list }
  })
}
