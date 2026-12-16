import { buildStyledXlsx, colName } from '../../finance/xlsxPro.js'
import { XLSX_MIME } from '../../finance/xlsx.js'
import { isWaiting, lineTotal, projectStats } from './calc.js'
import { parseCsv } from './import.js'
import { readXlsx } from './readXlsx.js'

const NAVY = '#07293A',
  SOFT = '#E7EEF1',
  RED = '#A90B0C'
const SHEKEL = '[$₪-40D]#,##0;[Red]-[$₪-40D]#,##0',
  DATE = 'dd/mm/yyyy',
  PCT = '0%'

/* a value as a cell: number, text, date of a date column, { f: formula, v: its value }, or { href, v } */
const cell = (v, fmt) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') return { fmt, ...v }
  return { v, fmt, t: typeof v === 'number' ? 'num' : fmt === DATE ? 'date' : 'text' }
}
/* a table sheet: right to left, frozen header, filters, and a total that follows the filter */
function table(name, cols, rows, totals) {
  const body = rows.map((r) => ({ cells: r.map((v, i) => cell(v, cols[i].f)) }))
  const head = { height: 24, cells: cols.map((c) => ({ v: c.h, bold: true, color: '#FFFFFF', fill: NAVY, valign: 'center' })) }
  const value = (v) => (typeof v === 'number' ? v : (v?.v ?? 0))
  const total = {
    cells: cols.map((c, i) => ({
      ...(i === 0
        ? { v: 'סה״כ' }
        : totals.includes(i)
          ? { f: `SUBTOTAL(109,${colName(i)}2:${colName(i)}${rows.length + 1})`, v: rows.reduce((s, r) => s + value(r[i]), 0), fmt: c.f }
          : {}),
      bold: true,
      fill: SOFT,
    })),
  }
  const filter = rows.length ? `A1:${colName(cols.length - 1)}${rows.length + 1}` : ''
  return { name, cols: cols.map((c) => c.w), freeze: 1, filter, rows: [head, ...body, ...(rows.length && totals.length ? [total] : [])] }
}

/* the five sheets of the projects file */
export function projectSheets(db, projects, today) {
  const cat = new Map(db.bud_categories.map((c) => [c.id, c.name])),
    sup = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    unit = new Map(db.bud_units.map((u) => [u.id, u]))
  const all = projects.map((p) => ({ p, s: projectStats(db, p, today) }))
  const summary = table(
    'סיכום',
    [
      { h: 'פרויקט', w: 26 },
      { h: 'התקציב נכתב', w: 16 },
      { h: 'תקציב', w: 18, f: SHEKEL },
      { h: 'חולק לקטגוריות', w: 18, f: SHEKEL },
      { h: 'שולם', w: 18, f: SHEKEL },
      { h: 'ממתין', w: 18, f: SHEKEL },
      { h: 'נשאר', w: 18, f: SHEKEL },
      { h: 'ניצול', w: 10, f: PCT },
      { h: 'בצ״מ', w: 16, f: SHEKEL },
      { h: 'מע״מ בהוצאות', w: 16, f: SHEKEL },
      { h: 'הוצאות כולל מע״מ', w: 18, f: SHEKEL },
    ],
    all.map(({ p, s }, i) => {
      const r = i + 2
      return [
        p.name,
        p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ',
        s.budget,
        s.allocated,
        s.paid,
        s.pending,
        { f: `C${r}-E${r}-F${r}`, v: s.left },
        { f: `IF(C${r}>0,(E${r}+F${r})/C${r},0)`, v: s.usedPct / 100 },
        s.contingency,
        s.vat,
        s.gross,
      ]
    }),
    [2, 3, 4, 5, 6, 8, 9, 10],
  )
  const rows = all.flatMap(({ p, s }) => s.rows.map((r) => ({ p, r })))
  const budget = table(
    'תקציב מול ביצוע',
    [
      { h: 'פרויקט', w: 24 },
      { h: 'קבוצה', w: 26 },
      { h: 'קטגוריה', w: 30 },
      { h: 'תקציב', w: 18, f: SHEKEL },
      { h: 'שולם', w: 18, f: SHEKEL },
      { h: 'ממתין', w: 18, f: SHEKEL },
      { h: 'נשאר', w: 18, f: SHEKEL },
      { h: 'ניצול', w: 10, f: PCT },
      { h: 'מע״מ בהוצאות', w: 16, f: SHEKEL },
      { h: 'הוצאות כולל מע״מ', w: 18, f: SHEKEL },
    ],
    rows.map(({ p, r }, i) => {
      const n = i + 2
      return [
        p.name,
        r.group,
        r.name,
        r.planned,
        r.paid,
        r.pending,
        { f: `D${n}-E${n}-F${n}`, v: r.left },
        { f: `IF(D${n}>0,(E${n}+F${n})/D${n},0)`, v: r.pct / 100 },
        r.vat,
        r.gross,
      ]
    }),
    [3, 4, 5, 6, 8, 9],
  )
  rows.forEach(({ r }, i) => {
    if (r.health === 'over' || r.health === 'unplanned') Object.assign(budget.rows[i + 1].cells[2], { bold: true, color: RED })
  })
  const lines = table(
    'סעיפי תקציב',
    [
      { h: 'פרויקט', w: 24 },
      { h: 'קטגוריה', w: 30 },
      { h: 'סעיף', w: 26 },
      { h: 'יחידה', w: 20 },
      { h: 'סכום ליחידה', w: 18, f: SHEKEL },
      { h: 'כמות', w: 8 },
      { h: 'סה״כ', w: 18, f: SHEKEL },
      { h: 'ספק', w: 24 },
      { h: 'תאריך מתוכנן', w: 14, f: DATE },
      { h: 'הערות', w: 40 },
    ],
    all
      .flatMap(({ p, s }) => s.lines.map((l) => ({ p, l })))
      .map(({ p, l }, i) => {
        const u = unit.get(l.unit_id ?? '')
        return [
          p.name,
          cat.get(l.category_id) ?? '',
          l.title ?? '',
          u?.name ?? 'כל הפרויקט',
          l.amount,
          u?.quantity ?? 1,
          { f: `E${i + 2}*F${i + 2}`, v: lineTotal(l, unit) },
          sup.get(l.supplier_id ?? '') ?? '',
          l.planned_date,
          l.notes,
        ]
      }),
    [6],
  )
  const expenses = all.flatMap(({ p, s }) => [...s.expenses].sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => ({ p, e })))
  const spent = table(
    'הוצאות',
    [
      { h: 'פרויקט', w: 24 },
      { h: 'תאריך', w: 13, f: DATE },
      { h: 'קטגוריה', w: 28 },
      { h: 'ספק', w: 24 },
      { h: 'יחידה', w: 18 },
      { h: 'לפני מע״מ', w: 17, f: SHEKEL },
      { h: 'מע״מ', w: 15, f: SHEKEL },
      { h: 'סה״כ', w: 17, f: SHEKEL },
      { h: 'מצב', w: 14 },
      { h: 'מספר חשבונית', w: 16 },
      { h: 'אמצעי תשלום', w: 15 },
      { h: 'מועד תשלום', w: 13, f: DATE },
      { h: 'שולם בתאריך', w: 13, f: DATE },
      { h: 'הערות', w: 40 },
      { h: 'מסמך', w: 14 },
    ],
    expenses.map(({ p, e }, i) => [
      p.name,
      e.date,
      cat.get(e.category_id) ?? '',
      sup.get(e.supplier_id ?? '') ?? '',
      unit.get(e.unit_id ?? '')?.name ?? '',
      e.net,
      e.vat,
      { f: `F${i + 2}+G${i + 2}`, v: e.gross },
      e.status === 'paid' ? 'שולם' : isWaiting(e) ? 'ממתין לאישור' : 'לתשלום',
      e.invoice_no ?? '',
      e.pay_method ?? '',
      e.due_date,
      e.paid_date,
      e.notes,
      /^https?:\/\//i.test(e.doc_url) ? { v: 'פתיחה', href: e.doc_url, color: '#105572', underline: true } : e.doc_path ? 'מצורף במערכת' : '',
    ]),
    [5, 6, 7],
  )
  const next = expenses.filter(({ e }) => e.status === 'pending' && !isWaiting(e)).sort((a, b) => ((a.e.due_date ?? '9') < (b.e.due_date ?? '9') ? -1 : 1))
  const waiting = table(
    'תשלומים ממתינים',
    [
      { h: 'פרויקט', w: 24 },
      { h: 'מועד תשלום', w: 14, f: DATE },
      { h: 'ספק', w: 24 },
      { h: 'קטגוריה', w: 28 },
      { h: 'לפני מע״מ', w: 17, f: SHEKEL },
      { h: 'מע״מ', w: 15, f: SHEKEL },
      { h: 'לתשלום, כולל מע״מ', w: 20, f: SHEKEL },
      { h: 'הערות', w: 40 },
    ],
    next.map(({ p, e }) => [p.name, e.due_date, sup.get(e.supplier_id ?? '') ?? '', cat.get(e.category_id) ?? '', e.net, e.vat, e.gross, e.notes]),
    [4, 5, 6],
  )
  return [summary, budget, lines, spent, waiting]
}

export function saveFile(body, name, type) {
  const url = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, ' ')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
const save = (sheets, name) => saveFile(buildStyledXlsx(sheets, { title: 'ניהול תקציב, קבוצת קורקוס' }), name, XLSX_MIME)

export async function downloadProjects(db, projects, today) {
  save(projectSheets(db, projects, today), `תקציב ${projects.length === 1 ? projects[0].name : 'כל הפרויקטים'} ${today}.xlsx`)
}
/* a report screen as a workbook: one sheet for each of its tables */
export async function downloadReport(title, report) {
  const F = { money: SHEKEL, pct: PCT, date: DATE, count: '#,##0' },
    seen = new Set()
  const sheets = report.tables.map((t, i) => {
    let name = t.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28)
    if (seen.has(name)) name = `${name.slice(0, 25)} ${i + 1}`
    seen.add(name)
    return table(name, t.cols.map((c) => ({ ...c, f: F[c.f] })), t.rows, t.total)
  })
  save(sheets, `${title}.xlsx`)
}
export async function downloadSupplierTemplate() {
  save([table('ספקים', [['שם ספק', 34], ['ח.פ', 16], ['טלפון', 18], ['מייל', 30], ['תחום', 20], ['הערות', 40]].map(([h, w]) => ({ h, w })), [], [])], 'תבנית רשימת ספקים.xlsx')
}
export async function downloadTemplate(categories) {
  const cols = [
    { h: 'קטגוריה', w: 36 },
    { h: 'סכום', w: 18, f: SHEKEL },
    { h: 'הערות', w: 40 },
  ]
  save(
    [
      table(
        'תקציב',
        cols,
        categories.map((c) => [c, null, null]),
        [],
      ),
    ],
    'תבנית פילוח תקציב.xlsx',
  )
}
/* any table file as plain rows: xlsx, text in UTF-8, UTF-16 or the Hebrew Windows encoding, and the web page that many
   accounting programs save under the name .xls */
export async function fileRows(file) {
  const buffer = await file.arrayBuffer(),
    b = new Uint8Array(buffer)
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(buffer)
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('old xls')
  let src
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) src = new TextDecoder(b[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(buffer)
  else
    try {
      src = new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      src = new TextDecoder('windows-1255').decode(buffer)
    }
  if (!/<table[\s>]/i.test(src)) return parseCsv(src)
  return [...new DOMParser().parseFromString(src, 'text/html').querySelectorAll('tr')].map((r) => [...r.cells].map((c) => c.textContent.trim()))
}
