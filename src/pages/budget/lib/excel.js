import { TAG } from '../../finance/xlsxLook.js'
import { buildStyledXlsx, colName } from '../../finance/xlsxPro.js'
import { XLSX_MIME } from '../../finance/xlsx.js'
import { groupBy, lineTotal, round2, sum, vatRateFor } from './calc.js'
import { israelToday, showDate } from './format.js'
import { gapOf, gapRows, stateOf } from './gap.js'
import { parseCsv } from './import.js'
import { BAND, cell, coloursOf, DATE, INK, LINE, NAVY, PCT, projectSheets, RED, SHEKEL, SOFT, table, tagOfName, TEAL, TONE } from './projectBook.js'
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
const MIST = '#8FB6C8',
  GREEN = '#2F7D5B',
  CARD = { fill: SOFT, border: '#FFFFFF', align: 'center', valign: 'center' }
const heads = (cols) => ({ height: 30, cells: cols.map((c) => ({ v: c.h, bold: true, color: '#FFFFFF', fill: c.head ?? NAVY, border: '#FFFFFF', valign: 'center', wrap: true })) })
const across = (width, v, look) => Array.from({ length: width }, (_, i) => ({ ...(i === 0 ? { v } : {}), ...look }))
/* the row of the headers, counted from 1: the name, the lines under it, the cards when there are any, and a gap */
const headRow = (lines, cards) => lines.length + (cards ? 3 : 0) + 3
/* the top of every sheet: its name on a dark band, what it is about under it, then the figures that matter as cards.
   slots says which columns every card takes, [from, to] */
const top = (title, lines, width, cards = [], slots = []) => {
  const wide = colName(width - 1)
  const rows = [
    { height: 38, cells: across(width, title, { fill: NAVY, color: '#FFFFFF', bold: true, size: 18, valign: 'center' }) },
    { height: 22, cells: across(width, lines[0] ?? '', { fill: NAVY, color: MIST, valign: 'center' }) },
    ...lines.slice(1).map((v) => ({ height: 22, cells: across(width, v, { fill: SOFT, color: INK, valign: 'center' }) })),
  ]
  const merges = rows.map((_, i) => `A${i + 1}:${wide}${i + 1}`)
  if (cards.length) {
    const at = rows.length + 2
    const row = (height, pick) => {
      const cells = Array.from({ length: width }, () => ({}))
      cards.forEach((c, n) => {
        for (let i = slots[n][0]; i <= slots[n][1]; i++) cells[i] = { ...CARD, ...pick(c, i === slots[n][0]) }
      })
      return { height, cells }
    }
    rows.push({ height: 8, cells: [] }, row(20, (c, first) => ({ ...(first ? { v: c.name } : {}), color: INK, size: 10 })), row(30, (c, first) => ({ ...(first ? cell(c.v, c.f ?? SHEKEL) : {}), color: c.bad ? RED : NAVY, bold: true, size: 15 })))
    for (const [a, b] of slots.slice(0, cards.length)) if (a !== b) merges.push(`${colName(a)}${at}:${colName(b)}${at}`, `${colName(a)}${at + 1}:${colName(b)}${at + 1}`)
  }
  rows.push({ height: 8, cells: [] })
  return { rows, merges }
}
/* the VAT beside every sum, both ways: a budget written before VAT gets the VAT and the sum with it, one written with VAT
   gets the VAT inside it and the sum before it. The names of these columns are never read as a sum when the file comes back. */
const planCols = (incl) => [
  { h: 'קבוצה', w: 24 },
  { h: 'קטגוריה', w: 30 },
  { h: 'תיאור', w: 30 },
  { h: 'כמות', w: 9, f: '#,##0.##' },
  { h: 'יחידת מידה', w: 11 },
  { h: 'מחיר ליחידה', w: 14, f: SHEKEL },
  { h: 'סכום', w: 17, f: SHEKEL, head: TEAL },
  { h: incl ? 'מתוכו מע״מ' : 'מע״מ', w: 14, f: SHEKEL, head: TEAL },
  { h: incl ? 'לפני מע״מ' : 'כולל מע״מ', w: 17, f: SHEKEL, head: TEAL },
  { h: 'ספק', w: 24 },
  { h: 'תאריך מתוכנן', w: 14, f: DATE },
  { h: 'הערות', w: 40 },
]
const PLAN_SLOTS = [[0, 0], [1, 1], [2, 2], [3, 5], [6, 8]]
const HOW = 'אפשר למלא ולערוך כאן, ואז לטעון את הקובץ בעמוד התקציב. שורה לכל הוצאה, ואפשר כמה שורות לאותה קטגוריה. אם יש כמות ומחיר, אפשר להשאיר את הסכום ריק.'
/* rows: [group, category, title, quantity, unit, price of one, sum, supplier, date, notes] */
const planSheet = (title, lines, rows, p, today, budget) => {
  const incl = p.budget_vat === 'incl',
    rate = vatRateFor(today),
    PLAN = planCols(incl),
    wide = colName(PLAN.length - 1),
    withCards = rows.length > 0 && budget !== undefined,
    first = headRow(lines, withCards) + 1,
    last = first + rows.length - 1,
    total = last + 1,
    colour = coloursOf(rows.map((r) => r[0]))
  const vatOf = (a) => (a === null || a === undefined ? null : round2(incl ? a - a / (1 + rate / 100) : (a * rate) / 100)),
    otherOf = (a) => (a === null || a === undefined ? null : round2(incl ? a - vatOf(a) : a + vatOf(a)))
  const body = rows.map((r, n) => {
    const at = first + n,
      vat = { f: `IF(ISNUMBER(G${at}),ROUND(${incl ? `G${at}-G${at}/${1 + rate / 100}` : `G${at}*${rate / 100}`},2),"")`, v: vatOf(r[6]) },
      other = { f: `IF(ISNUMBER(G${at}),G${at}${incl ? '-' : '+'}H${at},"")`, v: otherOf(r[6]) },
      full = [...r.slice(0, 7), vat, other, ...r.slice(7)]
    return {
      height: 21,
      cells: full.map((v, i) => ({
        ...cell(v, PLAN[i].f),
        border: LINE,
        fill: n % 2 ? BAND : undefined,
        ...(i === 0 && r[0] ? { fill: colour.get(r[0])[0], color: colour.get(r[0])[1], bold: true } : i === 1 || i === 6 || i === 8 ? { bold: true } : i === 7 ? { color: INK } : i === 9 && r[7] ? { fill: tagOfName(r[7])[0], color: tagOfName(r[7])[1], bold: true } : {}),
      })),
    }
  })
  const sums = [sum(rows, (r) => r[6] ?? 0), sum(rows, (r) => vatOf(r[6]) ?? 0), sum(rows, (r) => otherOf(r[6]) ?? 0)],
    value = first - 3 // the row of the figures on the cards: under it come a gap and the headers
  const cards = withCards
    ? [
        ...(budget ? [{ name: 'תקציב הפרויקט', v: budget }] : []),
        { name: 'חולק לקטגוריות', v: { f: `G${total}`, v: sums[0] } },
        ...(budget ? [{ name: 'נשאר לחלק', v: { f: `A${value}-B${value}`, v: round2(budget - sums[0]) }, bad: budget - sums[0] < -0.5 }] : []),
        { name: incl ? `מתוכו מע״מ ${rate}%` : `מע״מ ${rate}%`, v: { f: `H${total}`, v: sums[1] } },
        { name: incl ? 'סה״כ לפני מע״מ' : 'סה״כ כולל מע״מ', v: { f: `I${total}`, v: sums[2] } },
      ]
    : []
  const t = top(title, lines, PLAN.length, cards, budget ? PLAN_SLOTS : [PLAN_SLOTS[0], PLAN_SLOTS[1], PLAN_SLOTS[2]])
  const totals = { height: 26, cells: PLAN.map((c, i) => ({ ...(i === 0 ? { v: 'סה״כ' } : i >= 6 && i <= 8 ? { f: `SUBTOTAL(109,${colName(i)}${first}:${colName(i)}${Math.max(first, last)})`, v: sums[i - 6], fmt: SHEKEL } : {}), bold: true, color: '#FFFFFF', fill: TEAL, border: TEAL })) }
  const how = rows.length ? [{ height: 8, cells: [] }, { height: 34, cells: across(PLAN.length, HOW, { fill: SOFT, color: INK, size: 10, wrap: true, valign: 'center' }) }] : []
  return {
    name: 'תקציב', cols: PLAN.map((c) => c.w), freeze: first - 1, tab: TEAL,
    merges: [...t.merges, ...(how.length ? [`A${total + 2}:${wide}${total + 2}`] : [])],
    filter: rows.length ? `A${first - 1}:${wide}${last}` : '',
    rows: [...t.rows, heads(PLAN), ...body, totals, ...how],
  }
}
const vatWords = (p) => (p.budget_vat === 'incl' ? 'הסכומים כוללים מע״מ' : 'הסכומים לפני מע״מ')
/* a line that is counted per unit says so in its notes, here and when the file comes back */
export const lineNotes = (l, unit) => [l.notes, unit && `${unit.quantity} × ${unit.name}`].filter(Boolean).join('. ')

export function budgetSheets(db, p, c, today) {
  const sup = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    units = new Map(c.units.map((u) => [u.id, u])),
    about = [p.name, p.address, `עודכן ב-${showDate(today)}`].filter(Boolean).join('  |  ')
  const plan = planSheet(
    `תקציב ${p.name}`,
    [[p.address, vatWords(p), `עודכן ב-${showDate(today)}`].filter(Boolean).join('  |  ')],
    c.rows.flatMap((r) => r.lines.map((l) => [r.group, r.name, l.title ?? '', l.qty ?? null, l.uom ?? '', l.unit_price ?? null, lineTotal(l, units), sup.get(l.supplier_id ?? '') ?? '', l.planned_date, lineNotes(l, units.get(l.unit_id))])),
    p, today, p.budget || 0,
  )
  /* against what really happened, group by group */
  const COLS = [
    { h: 'קטגוריה', w: 34 },
    ...(c.base ? [{ h: 'תקציב מקורי', w: 17, k: 'original', head: TEAL }] : []),
    { h: 'תקציב', w: 17, k: 'planned', head: TEAL },
    { h: 'שולם', w: 17, k: 'paid', head: GREEN },
    { h: 'מחויב', w: 17, k: 'pending', head: GREEN },
    { h: 'נשאר', w: 17, k: 'left', head: GREEN },
    { h: 'ניצול', w: 10, head: GREEN },
    { h: 'מצב', w: 16, head: GREEN },
    { h: 'מע״מ', w: 15, k: 'vat', head: INK },
    { h: 'סה״כ כולל מע״מ', w: 18, k: 'gross', head: INK },
  ]
  const all = (k) => sum(c.rows, (r) => r[k]),
    used = all('paid') + all('pending')
  const t = top(
      'תקציב מול ביצוע',
      [about, `${vatWords(p)}, חוץ משתי העמודות האחרונות: המע״מ של מה שנרשם, והסכום איתו.`],
      COLS.length,
      [
        { name: 'תקציב', v: all('planned') },
        { name: 'שולם', v: all('paid') },
        { name: 'מחויב', v: all('pending') },
        { name: 'נשאר', v: all('left'), bad: all('left') < -0.5 },
        ...(all('planned') > 0 ? [{ name: 'ניצול', v: used / all('planned'), f: PCT }] : []),
      ],
      [0, 1, 2, 3, 4].map((i) => [i, i]),
    ),
    out = [...t.rows, heads(COLS)]
  const totals = (name, rows, look) => {
    const n = (k) => sum(rows, (r) => r[k]),
      planned = n('planned')
    return { height: 24, cells: COLS.map((x, i) => ({ ...(i === 0 ? { v: name } : x.k ? { v: n(x.k), t: 'num', fmt: SHEKEL } : x.h === 'ניצול' && planned > 0 ? { v: (n('paid') + n('pending')) / planned, t: 'num', fmt: PCT } : {}), bold: true, fill: SOFT, ...look })) }
  }
  const colour = coloursOf(c.rows.map((r) => r.group))
  for (const [name, rows] of groupBy(c.rows, (r) => r.group)) {
    out.push(totals(`סה״כ ${name}`, rows, { fill: colour.get(name)[0], color: colour.get(name)[1] })) // named as a sum: a group of one category is not that category twice
    for (const r of rows) {
      const [fill, color, word] = TONE[stateOf(r)]
      out.push({
        height: 21,
        cells: COLS.map((x, i) => ({
          border: LINE,
          ...(i === 0 ? { v: r.name } : x.k ? { v: r[x.k], t: 'num', fmt: SHEKEL, ...(x.k === 'left' && r.left < -0.5 ? { color: RED, bold: true } : x.k === 'vat' ? { color: INK } : {}) } : x.h === 'ניצול' ? (r.planned > 0 ? { v: r.pct / 100, t: 'num', fmt: PCT } : {}) : { v: word, fill, color, bold: true }),
        })),
      })
    }
  }
  out.push(totals('סה״כ', c.rows, { fill: TEAL, color: '#FFFFFF', border: TEAL }))
  const sheets = [plan, { name: 'תקציב מול ביצוע', cols: COLS.map((x) => x.w), freeze: t.rows.length + 1, merges: t.merges, tab: GREEN, rows: out }],
    gaps = gapRows(c)
  if (gaps.length) {
    const G = [{ h: 'קטגוריה', w: 32 }, { h: 'מה קרה', w: 16 }, { h: 'תקציב', w: 17, f: SHEKEL, head: TEAL }, { h: 'נרשם', w: 17, f: SHEKEL, head: GREEN }, { h: 'הפער', w: 17, f: SHEKEL, head: '#8A4A00' }, { h: 'ספקים', w: 50 }],
      g = top('מחוץ לתקציב', [about, 'הוצאות בקטגוריות בלי תקציב, ומה שנרשם מעל התקציב.'], G.length)
    sheets.push({
      name: 'מחוץ לתקציב', cols: G.map((x) => x.w), freeze: g.rows.length + 1, merges: g.merges, tab: '#EE9A3A',
      rows: [
        ...g.rows, heads(G),
        ...gaps.map((r) => {
          const tone = TONE[r.planned ? 'over' : 'unplanned']
          return { height: 21, cells: [r.name, tone[2], r.planned, r.used, gapOf(r), [...new Set(r.expenses.map((e) => sup.get(e.supplier_id)).filter(Boolean))].join(', ')].map((v, i) => ({ ...cell(v, G[i].f), border: LINE, ...(i === 0 ? { bold: true } : i === 1 ? { fill: tone[0], color: tone[1], bold: true } : i === 4 ? { bold: true, color: '#8A4A00' } : {}) })) }
        }),
        { height: 26, cells: G.map((_, i) => ({ ...(i === 0 ? { v: 'סה״כ' } : i === 4 ? { v: sum(gaps, gapOf), t: 'num', fmt: SHEKEL } : {}), bold: true, color: '#FFFFFF', fill: TEAL, border: TEAL })) },
      ],
    })
  }
  return sheets
}
export async function downloadBudget(db, p, c, today) {
  save(budgetSheets(db, p, c, today), `תקציב לעריכה ${p.name} ${today}.xlsx`)
}
/* every category, ready to be filled */
export const templateSheets = (categories, p, today = israelToday()) => [planSheet(`תקציב ${p.name}`, [`${vatWords(p)}. מלאו סכומים רק איפה שצריך, והמע״מ מחושב לבד.`, HOW], categories.map((x) => [x.group, x.name, ...Array(8).fill(null)]), p, today)]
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
