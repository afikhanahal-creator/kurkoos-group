import { TAG } from '../../finance/xlsxLook.js'
import { buildStyledXlsx, colName } from '../../finance/xlsxPro.js'
import { XLSX_MIME } from '../../finance/xlsx.js'
import { groupBy, lineTotal, sum } from './calc.js'
import { showDate } from './format.js'
import { gapOf, gapRows, stateOf } from './gap.js'
import { parseCsv } from './import.js'
import { cell, coloursOf, DATE, INK, LINE, NAVY, PCT, projectSheets, RED, SHEKEL, SOFT, table, tagOfName, TONE } from './projectBook.js'
import { readXlsx } from './readXlsx.js'

export { projectSheets }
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
    const at = t.cols.findIndex((c) => c.h === 'קבוצה'),
      groups = coloursOf(at < 0 ? [] : t.rows.map((r) => r[at])),
      look = (h) => (h === 'ספק' ? { tag: tagOfName } : h === 'קבוצה' ? { tag: (v) => groups.get(v) ?? TAG.grey } : h === 'קטגוריה' || h === 'סה״כ' ? { bold: true } : {})
    return table(name, t.cols.map((c) => ({ ...c, f: F[c.f], ...look(c.h) })), t.rows, t.total, { title: t.title, note: title, tab: ['#07293A', '#105572', '#2F9E6B', '#EE9A3A', '#5B4B8A'][i % 5] })
  })
  save(sheets, `${title}.xlsx`)
}
export async function downloadSupplierTemplate() {
  save([table('ספקים', [['שם ספק', 34], ['ח.פ', 16], ['טלפון', 18], ['מייל', 30], ['תחום', 20], ['הערות', 40]].map(([h, w]) => ({ h, w })), [], [])], 'תבנית רשימת ספקים.xlsx')
}
/* ---------- the budget of one project, for people: it opens on the budget itself, and that sheet can be loaded back ---------- */
const heads = (cols) => ({ height: 26, cells: cols.map((c) => ({ v: c.h, bold: true, color: '#FFFFFF', fill: NAVY, valign: 'center', wrap: true })) })
const top = (title, notes, width) => ({
  rows: [{ height: 34, cells: [{ v: title, bold: true, size: 18, color: NAVY, valign: 'center' }] }, ...notes.map((v) => ({ cells: [{ v, color: INK }] })), { cells: [] }],
  merges: [title, ...notes].map((_, i) => `A${i + 1}:${colName(width - 1)}${i + 1}`),
})
const PLAN = [
  { h: 'קבוצה', w: 28 },
  { h: 'קטגוריה', w: 32 },
  { h: 'תיאור', w: 32 },
  { h: 'כמות', w: 10, f: '#,##0.##' },
  { h: 'יחידת מידה', w: 12 },
  { h: 'מחיר ליחידה', w: 14, f: SHEKEL },
  { h: 'סכום', w: 18, f: SHEKEL },
  { h: 'ספק', w: 24 },
  { h: 'תאריך מתוכנן', w: 14, f: DATE },
  { h: 'הערות', w: 40 },
]
const HOW = 'אפשר למלא ולערוך כאן, ואז לטעון את הקובץ בעמוד התקציב. שורה לכל הוצאה, ואפשר כמה שורות לאותה קטגוריה. אם יש כמות ומחיר, אפשר להשאיר את הסכום ריק.'
const planSheet = (title, notes, rows, foot = []) => {
  const colour = coloursOf(rows.map((r) => r[0]))
  const t = top(title, notes, PLAN.length),
    first = t.rows.length + 2, // the row under the headers, counted from 1
    last = first + rows.length - 1
  const body = rows.map((r) => ({ cells: r.map((v, i) => ({ ...cell(v, PLAN[i].f), border: LINE, ...(i === 0 && r[0] ? { fill: colour.get(r[0])[0], color: colour.get(r[0])[1], bold: true } : i === 1 || i === 6 ? { bold: true } : i === 7 && r[7] ? { fill: tagOfName(r[7])[0], color: tagOfName(r[7])[1], bold: true } : {}) })) }))
  const line = (name, v, bold) => ({ cells: PLAN.map((c, i) => ({ ...(i === 0 ? { v: name } : i === 6 ? cell(v, SHEKEL) : {}), bold, fill: bold ? SOFT : undefined })) })
  return {
    name: 'תקציב', cols: PLAN.map((c) => c.w), freeze: first - 1, merges: t.merges, tab: '#105572',
    filter: rows.length ? `A${first - 1}:${colName(PLAN.length - 1)}${last}` : '',
    rows: [...t.rows, heads(PLAN), ...body, line('סה״כ', { f: `SUM(G${first}:G${Math.max(first, last)})`, v: sum(rows, (r) => r[6] ?? 0) }, true), ...foot.map(([name, v]) => line(name, v))],
  }
}
const vatWords = (p) => (p.budget_vat === 'incl' ? 'הסכומים כוללים מע״מ' : 'הסכומים לפני מע״מ')
/* a line that is counted per unit says so in its notes, here and when the file comes back */
export const lineNotes = (l, unit) => [l.notes, unit && `${unit.quantity} × ${unit.name}`].filter(Boolean).join('. ')

export function budgetSheets(db, p, c, today) {
  const sup = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    units = new Map(c.units.map((u) => [u.id, u])),
    about = [p.name, p.address, showDate(today)].filter(Boolean).join('  |  ')
  const plan = planSheet(
    `תקציב ${p.name}`,
    [`${[p.address, vatWords(p)].filter(Boolean).join('. ')}. עודכן ב-${showDate(today)}.`, HOW],
    c.rows.flatMap((r) => r.lines.map((l) => [r.group, r.name, l.title ?? '', l.qty ?? null, l.uom ?? '', l.unit_price ?? null, lineTotal(l, units), sup.get(l.supplier_id ?? '') ?? '', l.planned_date, lineNotes(l, units.get(l.unit_id))])),
    p.budget ? [['תקציב הפרויקט', p.budget], [c.unallocated < 0 ? 'חולק יותר מהתקציב' : 'עוד לא חולק', Math.abs(c.unallocated)]] : [],
  )
  /* against what really happened, group by group */
  const COLS = [{ h: 'קטגוריה', w: 34 }, ...(c.base ? [{ h: 'תקציב מקורי', w: 17, k: 'original' }] : []), { h: 'תקציב', w: 17, k: 'planned' }, { h: 'שולם', w: 17, k: 'paid' }, { h: 'מחויב', w: 17, k: 'pending' }, { h: 'נשאר', w: 17, k: 'left' }, { h: 'ניצול', w: 10 }, { h: 'מצב', w: 16 }, { h: 'מע״מ', w: 15, k: 'vat' }, { h: 'סה״כ כולל מע״מ', w: 18, k: 'gross' }]
  const t = top('תקציב מול ביצוע', [about, `${vatWords(p)}, חוץ משתי העמודות האחרונות.`], COLS.length),
    out = [...t.rows, heads(COLS)]
  const totals = (name, rows, look) => {
    const n = (k) => sum(rows, (r) => r[k]),
      planned = n('planned')
    return { cells: COLS.map((x, i) => ({ ...(i === 0 ? { v: name } : x.k ? { v: n(x.k), t: 'num', fmt: SHEKEL } : x.h === 'ניצול' && planned > 0 ? { v: (n('paid') + n('pending')) / planned, t: 'num', fmt: PCT } : {}), bold: true, fill: SOFT, ...look })) }
  }
  const colour = coloursOf(c.rows.map((r) => r.group))
  for (const [name, rows] of groupBy(c.rows, (r) => r.group)) {
    out.push(totals(name, rows, { fill: colour.get(name)[0], color: colour.get(name)[1] }))
    for (const r of rows) {
      const [fill, color, word] = TONE[stateOf(r)]
      out.push({
        cells: COLS.map((x, i) => ({
          border: LINE,
          ...(i === 0 ? { v: r.name } : x.k ? { v: r[x.k], t: 'num', fmt: SHEKEL, ...(x.k === 'left' && r.left < -0.5 ? { color: RED, bold: true } : {}) } : x.h === 'ניצול' ? (r.planned > 0 ? { v: r.pct / 100, t: 'num', fmt: PCT } : {}) : { v: word, fill, color, bold: true }),
        })),
      })
    }
  }
  out.push(totals('סה״כ', c.rows, { fill: NAVY, color: '#FFFFFF' }))
  const sheets = [plan, { name: 'תקציב מול ביצוע', cols: COLS.map((x) => x.w), freeze: t.rows.length + 1, merges: t.merges, rows: out }],
    gaps = gapRows(c)
  if (gaps.length) {
    const G = [{ h: 'קטגוריה', w: 32 }, { h: 'מה קרה', w: 16 }, { h: 'תקציב', w: 17, f: SHEKEL }, { h: 'נרשם', w: 17, f: SHEKEL }, { h: 'הפער', w: 17, f: SHEKEL }, { h: 'ספקים', w: 50 }],
      g = top('מחוץ לתקציב', [about, 'הוצאות בקטגוריות בלי תקציב, ומה שנרשם מעל התקציב.'], G.length)
    sheets.push({
      name: 'מחוץ לתקציב', cols: G.map((x) => x.w), freeze: g.rows.length + 1, merges: g.merges, tab: '#EE9A3A',
      rows: [
        ...g.rows, heads(G),
        ...gaps.map((r) => ({
          cells: [r.name, TONE[r.planned ? 'over' : 'unplanned'][2], r.planned, r.used, gapOf(r), [...new Set(r.expenses.map((e) => sup.get(e.supplier_id)).filter(Boolean))].join(', ')].map((v, i) => ({ ...cell(v, G[i].f), border: LINE, ...(i === 4 ? { bold: true, color: '#8A4A00' } : {}) })),
        })),
        { cells: G.map((_, i) => ({ ...(i === 0 ? { v: 'סה״כ' } : i === 4 ? { v: sum(gaps, gapOf), t: 'num', fmt: SHEKEL } : {}), bold: true, fill: SOFT })) },
      ],
    })
  }
  return sheets
}
export async function downloadBudget(db, p, c, today) {
  save(budgetSheets(db, p, c, today), `תקציב לעריכה ${p.name} ${today}.xlsx`)
}
/* every category, ready to be filled */
export const templateSheets = (categories, p) => [planSheet(`תקציב ${p.name}`, [`${vatWords(p)}. מלאו סכומים רק איפה שצריך.`, HOW], categories.map((x) => [x.group, x.name, ...Array(8).fill(null)]))]
export async function downloadTemplate(categories, p) {
  save(templateSheets(categories, p), `תבנית תקציב ${p.name}.xlsx`)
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
