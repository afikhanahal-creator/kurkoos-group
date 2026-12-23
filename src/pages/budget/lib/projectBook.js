import { TAG, tagOfName as tagOf } from '../../finance/xlsxLook.js'
import { colName } from '../../finance/xlsxPro.js'
import { groupBy, isOpen, isWaiting, lineTotal, projectStats, round2, sum, vatRateFor } from './calc.js'
import { showDate } from './format.js'
import { stateOf } from './gap.js'

/* The workbook of a project, for the team and the management. Every project gets the same sheets, in the same order, with the
   same columns, and a group of categories keeps one colour through all of them. It opens on the estimated budget. */
export const NAVY = '#07293A',
  TEAL = '#105572',
  RED = '#A90B0C',
  SOFT = '#E7EEF1',
  BAND = '#F5F8FA',
  LINE = '#D5DDE3',
  INK = '#4C5563',
  MIST = '#8FB6C8'
/* a zero is a quiet dash, so the figures that are there stand out */
export const SHEKEL = '[$₪-40D]#,##0;[Red]-[$₪-40D]#,##0;"–"',
  DATE = 'dd/mm/yyyy',
  PCT = '0%;-0%;"–"'
/* the colour of a name in the finance system, without its two dark ones */
export const tagOfName = (name) => {
  const pair = tagOf(name)
  return pair[1] === '#FFFFFF' ? TAG.teal : pair
}
/* [fill, text, word] of every state */
export const TONE = {
  unplanned: ['#FFECD2', '#8A4A00', 'עוד לא הוגדר'],
  over: ['#FBDCDC', RED, 'חריגה'],
  near: ['#FFF1C2', '#7A5200', 'קרוב לתקרה'],
  full: ['#CDEBDA', '#14603C', 'נוצל במלואו'],
  ok: ['#E2F4EA', '#14603C', 'בתקציב'],
  idle: ['#EEF2F5', INK, 'טרם התחיל'],
}
const PAID = { שולם: ['#D6F0E1', '#14603C'], לתשלום: ['#FFF1C2', '#7A5200'], 'ממתין לאישור': ['#FFECD2', '#8A4A00'] }
/* colours by order and not by name, so two groups of one file never look the same. No pink and no rose: they read
   as red, and red says only that something went over */
const ORDER = ['sky', 'amber', 'teal', 'purple', 'lime', 'indigo', 'orange', 'green', 'yellow', 'blue']
export const coloursOf = (names) => new Map([...new Set(names)].map((n, i) => [n, TAG[ORDER[i % ORDER.length]]]))

/* a value as a cell: number, text, date of a date column, { f: formula, v: its value }, or { href, v } */
export const cell = (v, fmt) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'object') return { fmt, ...v }
  return { v, fmt, t: typeof v === 'number' ? 'num' : fmt === DATE ? 'date' : 'text' }
}
const raw = (v) => (v && typeof v === 'object' ? v.v : v)
const lines = (text, width) => Math.ceil(String(text ?? '').length / Math.max(6, width * 1.05))

/* the dark band on top of a sheet: its name, and under it what it is about */
export const band = (width, v, look) => Array.from({ length: width }, (_, i) => ({ ...(i === 0 ? { v } : {}), fill: NAVY, valign: 'center', ...look }))
/* the VAT beside a budget sum. A budget written before VAT gets the VAT and the sum with it; when every project of the file
   is written with VAT, the VAT inside the sum and the sum before it. In a mixed file the two columns are always the VAT and
   the sum with it. of() gives the two figures, f() the two formulas for the sum in `ref` and the VAT in `vat` */
export const vatPair = (ps, today) => {
  const rate = vatRateFor(today),
    inside = ps.every((p) => p.budget_vat === 'incl'),
    k = 1 + rate / 100
  const vatOf = (p, a) => round2(p.budget_vat === 'incl' ? a - a / k : (a * rate) / 100)
  return {
    rate,
    inside,
    heads: inside ? ['מתוכו מע״מ', 'לפני מע״מ'] : ['מע״מ', 'כולל מע״מ'],
    of: (p, a) => [vatOf(p, a), round2(inside ? a - vatOf(p, a) : p.budget_vat === 'incl' ? a : a + vatOf(p, a))],
    f: (p, ref, vat) => [`ROUND(${p.budget_vat === 'incl' ? `${ref}-${ref}/${k}` : `${ref}*${rate / 100}`},2)`, inside ? `${ref}-${vat}` : p.budget_vat === 'incl' ? `${ref}` : `${ref}+${vat}`],
  }
}
/* a table: colour over the headers by what the column is (head), coloured tags (tag: value -> [fill, text]), light bands,
   filters, and a total that follows the filter. With a title it starts on the third row. */
export function table(name, cols, rows, totals, { title, note, tab, empty } = {}) {
  const top = title ? 2 : 0,
    first = top + 2, // the first row of data, counted from 1
    last = first + rows.length - 1,
    wide = colName(cols.length - 1)
  const head = { height: 30, cells: cols.map((c) => ({ v: c.h, bold: true, color: '#FFFFFF', fill: c.head ?? NAVY, border: '#FFFFFF', valign: 'center', wrap: true })) }
  const body = rows.map((r, n) => ({
    height: Math.min(90, Math.max(21, 15 * Math.max(...r.map((v, i) => (cols[i].wrap ? lines(raw(v), cols[i].w) : 1))) + 6)),
    cells: r.map((v, i) => {
      const c = cols[i],
        at = cell(v, c.f),
        pair = c.tag && at ? c.tag(raw(v)) : null
      return { border: LINE, ...(pair ? { fill: pair[0], color: pair[1], bold: true } : { fill: c.fill ?? (n % 2 ? BAND : undefined), bold: c.bold, color: c.color }), wrap: c.wrap, ...at }
    }),
  }))
  const total = {
    height: 26,
    cells: cols.map((c, i) => ({
      ...(i === 0
        ? { v: 'סה״כ' }
        : totals.includes(i)
          ? { f: `SUBTOTAL(109,${colName(i)}${first}:${colName(i)}${last})`, v: round2(rows.reduce((s, r) => s + (Number(raw(r[i])) || 0), 0)), fmt: c.f }
          : {}),
      bold: true,
      color: '#FFFFFF',
      fill: TEAL,
      border: TEAL,
    })),
  }
  return {
    name,
    tab,
    cols: cols.map((c) => c.w),
    freeze: top + 1,
    filter: rows.length ? `A${top + 1}:${wide}${last}` : '',
    merges: [...(title ? [`A1:${wide}1`, `A2:${wide}2`] : []), ...(!rows.length && empty ? [`A${first}:${wide}${first}`] : [])],
    rows: [
      ...(title ? [{ height: 38, cells: band(cols.length, title, { color: '#FFFFFF', bold: true, size: 18 }) }, { height: 22, cells: band(cols.length, note ?? '', { color: MIST }) }] : []),
      head,
      ...body,
      ...(rows.length && totals.length ? [total] : []),
      ...(!rows.length && empty ? [{ height: 34, cells: [{ v: empty, color: '#14603C', fill: '#E2F4EA', bold: true, align: 'center' }] }] : []),
    ],
  }
}

const vatWords = (ps) => (ps.every((p) => p.budget_vat === 'incl') ? 'הסכומים כוללים מע״מ' : ps.some((p) => p.budget_vat === 'incl') ? 'כל פרויקט לפי השיטה שבה נכתב התקציב שלו' : 'הסכומים לפני מע״מ')

/* ---------- the first sheet: what was planned, group by group, and where it stands today ---------- */
const PLAN = [
  { h: 'קטגוריה', w: 34 },
  { h: 'תקציב משוער', w: 18, head: TEAL },
  { h: 'חלק מהתקציב', w: 13, head: TEAL },
  { h: 'סעיפים', w: 10, head: TEAL },
  { h: 'נוצל עד היום', w: 18, head: '#2F7D5B' },
  { h: 'נשאר', w: 18, head: '#2F7D5B' },
  { h: 'ניצול', w: 10, head: '#2F7D5B' },
  { h: 'כמה נוצל', w: 17, head: '#2F7D5B' },
  { h: 'מצב', w: 17, head: '#7A5200' },
  { h: 'מע״מ', w: 15, head: '#5F7683' },
  { h: 'כולל מע״מ', w: 18, head: '#5F7683' },
  { h: 'ספקים', w: 40, head: '#5B4B8A' },
]
function planSheet(all, sup, colour, today) {
  const many = all.length > 1,
    n = (k) => sum(all, ({ s }) => s[k]),
    spare = n('unallocated'),
    reserve = n('contingency'),
    ps = all.map(({ p }) => p),
    vat = vatPair(ps, today),
    withVat = sum(all, ({ p, s }) => vat.of(p, s.budget)[1])
  const cards = [
    ['תקציב הפרויקט', n('budget'), NAVY, '#FFFFFF'],
    ['חולק לקטגוריות', n('allocated'), '#CFE4EC', NAVY],
    [spare < -0.5 ? 'חולק יותר מהתקציב' : 'עוד לא חולק', Math.abs(spare), ...(spare < -0.5 ? ['#FBDCDC', RED] : ['#FFF1C2', '#7A5200'])],
    ['נוצל עד היום', n('used'), '#CDEBDA', '#14603C'],
    ['נשאר בתקציב', n('left'), '#E2F4EA', n('left') < 0 ? RED : '#14603C'],
    [vat.inside ? 'התקציב לפני מע״מ' : 'התקציב כולל מע״מ', withVat, SOFT, NAVY],
  ]
  if (many) cards[0][0] = 'תקציב כל הפרויקטים'
  const pair = (look) => cards.flatMap((c) => [look(c), look(c, true)])
  const out = [
      { height: 38, cells: band(PLAN.length, many ? 'תקציב משוער, כל הפרויקטים' : `תקציב משוער, ${ps[0].name}`, { color: '#FFFFFF', bold: true, size: 18 }) },
      { height: 22, cells: band(PLAN.length, [many ? '' : ps[0].address, vatWords(ps), reserve > 0 ? `בנוסף לתקציב יש ${Math.round(reserve).toLocaleString('en-US')} ₪ לבלתי צפוי` : '', `נכון ל-${showDate(today)}`].filter(Boolean).join('  |  '), { color: MIST }) },
      { height: 10, cells: [] },
      { height: 22, cells: pair(([v, , fill, color], blank) => ({ v: blank ? null : v, fill, color, align: 'center' })) },
      { height: 34, cells: pair(([, v, fill, color], blank) => ({ v: blank ? null : v, t: 'num', fmt: SHEKEL.replace('[Red]', ''), fill, color, bold: true, size: 16, align: 'center' })) },
      { height: 12, cells: [] },
      { height: 30, cells: PLAN.map((c, i) => ({ v: i === 9 ? vat.heads[0] : i === 10 ? vat.heads[1] : c.h, bold: true, color: '#FFFFFF', fill: c.head ?? NAVY, border: '#FFFFFF', valign: 'center', wrap: true })) },
    ],
    merges = ['A1:L1', 'A2:L2', ...[0, 1, 2, 3, 4, 5].flatMap((i) => [4, 5].map((r) => `${colName(i * 2)}${r}:${colName(i * 2 + 1)}${r}`))],
    whole = n('budget'),
    projects = []
  const add2 = (refs, c) => (refs.length > 1 && refs.every((x, i) => !i || x === refs[i - 1] + 1) ? `SUM(${c}${refs[0]}:${c}${refs.at(-1)})` : refs.map((x) => `${c}${x}`).join('+'))
  const bar = (r) => ({ f: `REPT("█",MIN(10,ROUND(G${r}*10,0)))` })
  const blocks = (u) => '█'.repeat(Math.min(10, Math.max(0, Math.round(u * 10))))
  /* a line of totals over the rows `refs`: plain sums, so a figure changed by hand changes them too */
  const totals = (name, r, refs, vals, look, extra = {}) => {
    const taxes = [9, 10].map((i) => ({ f: add2(refs, colName(i)), v: vals.tax[i - 9], fmt: SHEKEL }))
    const add = (c) => (refs.length > 1 && refs.every((x, i) => !i || x === refs[i - 1] + 1) ? `SUM(${c}${refs[0]}:${c}${refs.at(-1)})` : refs.map((x) => `${c}${x}`).join('+')),
      share = vals.planned > 0 ? vals.used / vals.planned : 0
    return {
      height: 26,
      cells: [
        { v: name },
        { f: add('B'), v: vals.planned, fmt: SHEKEL },
        { f: whole > 0 ? `B${r}/$A$5` : '0', v: whole > 0 ? vals.planned / whole : 0, fmt: PCT },
        { f: add('D'), v: vals.count, fmt: '#,##0' },
        { f: add('E'), v: vals.used, fmt: SHEKEL },
        { f: `B${r}-E${r}`, v: round2(vals.planned - vals.used), fmt: SHEKEL },
        { f: `IF(B${r}>0,E${r}/B${r},0)`, v: share, fmt: PCT },
        { ...bar(r), v: blocks(share) },
        {},
        ...taxes,
        {},
      ].map((c) => ({ bold: true, border: LINE, ...look, ...c, ...extra })),
    }
  }
  const valsOf = (rows, p) => ({ planned: sum(rows, (r) => r.planned), used: sum(rows, (r) => r.used), count: rows.reduce((s, r) => s + r.lines.length, 0), tax: [0, 1].map((i) => sum(rows, (r) => vat.of(r.p ?? p, r.planned)[i])) })
  for (const { p, s } of all) {
    const at = many ? out.push(null) : 0, // the project's own line is written once its groups are known
      groups = []
    for (const [group, rows] of groupBy(s.rows, (r) => r.group)) {
      const head = out.push(null),
        refs = [],
        [fill, color] = colour.get(group)
      for (const r of rows) {
        const row = out.length + 1,
          [tone, ink, word] = TONE[stateOf(r)],
          used = r.planned > 0 ? r.used / r.planned : 0,
          tax = vat.of(p, r.planned),
          taxF = vat.f(p, `B${row}`, `J${row}`),
          names = [...new Set([...r.lines, ...r.expenses].map((x) => sup.get(x.supplier_id ?? '')?.name).filter(Boolean))].join(', ')
        refs.push(row)
        out.push({
          height: Math.min(66, Math.max(21, 15 * lines(names, PLAN[11].w) + 6)),
          cells: [
            { v: r.name, bold: true },
            { v: r.planned, t: 'num', fmt: SHEKEL, bold: true },
            { f: whole > 0 ? `B${row}/$A$5` : '0', v: whole > 0 ? r.planned / whole : 0, fmt: '0.0%;-0.0%;"–"', color: INK },
            { v: r.lines.length, t: 'num', fmt: '#,##0;-#,##0;"–"', color: INK },
            { v: r.used, t: 'num', fmt: SHEKEL },
            { f: `B${row}-E${row}`, v: r.left, fmt: SHEKEL },
            { f: `IF(B${row}>0,E${row}/B${row},0)`, v: used, fmt: PCT },
            { ...bar(row), v: blocks(used), color: r.health === 'over' ? RED : r.health === 'near' ? '#D9A516' : '#2F9E6B' },
            { v: word, fill: tone, color: ink, bold: true },
            { f: taxF[0], v: tax[0], fmt: SHEKEL, color: INK },
            { f: taxF[1], v: tax[1], fmt: SHEKEL, bold: true },
            { v: names, wrap: true, color: INK },
          ].map((c) => ({ border: LINE, ...c })),
        })
      }
      groups.push(head)
      const sums = valsOf(rows, p),
        line = totals(`סה״כ ${group}`, head, refs, sums, { fill, color }) // named as a sum: a group of one category is not that category twice
      /* the bar of a group says how it stands, like the bar of a category: red only when it went over */
      line.cells[7].color = sums.used > sums.planned + 0.005 ? RED : sums.planned > 0 && sums.used / sums.planned >= 0.85 ? '#D9A516' : '#2F9E6B'
      out[head - 1] = line
    }
    if (many) {
      projects.push(at)
      out[at - 1] = totals(p.name, at, groups, valsOf(s.rows, p), { fill: NAVY, color: '#FFFFFF', size: 12 })
    }
    if (!groups.length) out.push({ cells: [{ v: 'עוד אין תקציב לקטגוריות', color: INK }] })
    if (!many || !groups.length) projects.splice(0, projects.length, ...(many ? projects.filter((x) => x !== at) : groups))
  }
  if (projects.length) {
    const rows = all.flatMap(({ p, s }) => s.rows.map((x) => ({ ...x, p }))),
      r = out.length + 1
    out.push(totals('סה״כ חולק לקטגוריות', r, projects, valsOf(rows), { fill: TEAL, color: '#FFFFFF' }))
    const foot = (name, f, v, look) => out.push({ height: 24, cells: PLAN.map((_, i) => ({ border: LINE, bold: true, ...look, ...(i === 0 ? { v: name } : i === 1 ? { f, v, fmt: SHEKEL } : {}) })) })
    foot(spare < -0.5 ? 'חולק יותר מהתקציב' : 'עוד לא חולק לקטגוריות', `$A$5-B${r}`, spare, spare < -0.5 ? { fill: '#FBDCDC', color: RED } : { fill: '#FFF1C2', color: '#7A5200' })
    foot(cards[0][0], `B${r}+B${r + 1}`, whole, { fill: NAVY, color: '#FFFFFF' })
  }
  return { name: 'תקציב משוער', tab: NAVY, cols: PLAN.map((c) => c.w), freeze: 7, merges, rows: out }
}

/* the six sheets. With more than one project, every table opens with a column of the project. */
export function projectSheets(db, projects, today) {
  const cat = new Map(db.bud_categories.map((c) => [c.id, c])),
    sup = new Map(db.bud_suppliers.map((s) => [s.id, s])),
    unit = new Map(db.bud_units.map((u) => [u.id, u]))
  const all = projects.map((p) => {
      const s = projectStats(db, p, today)
      return { p, s: { ...s, rows: [...groupBy(s.rows, (r) => r.group).values()].flat() } } // the groups stay together in every sheet
    }),
    many = all.length > 1,
    colour = coloursOf([...db.bud_categories].sort((a, b) => a.sort - b.sort).map((c) => c.group_name)), // of the whole list, so a group looks the same in every project's file
    ofProject = coloursOf(projects.map((p) => p.name)),
    ofGroup = (g) => colour.get(g) ?? TAG.grey,
    nameOf = (id) => sup.get(id ?? '')?.name ?? '',
    sheet = (name, title, note, tab, cols, rows, totals, empty) => {
      const shift = many ? 1 : 0
      return table(name, many ? [{ h: 'פרויקט', w: 26, tag: (v) => ofProject.get(v), wrap: true }, ...cols] : cols, rows.map(({ p, r }) => (many ? [p.name, ...r(shift)] : r(shift))), totals.map((i) => i + shift), { title: many ? title : `${title}, ${projects[0].name}`, note, tab, empty })
    }
  const vat = vatPair(projects, today),
    money = vatWords(projects),
    when = `נכון ל-${showDate(today)}`,
    group = { h: 'קבוצה', w: 32, tag: ofGroup, wrap: true },
    name = { h: 'קטגוריה', w: 32, bold: true, wrap: true },
    who = { h: 'ספק', w: 26, tag: (v) => tagOfName(v), wrap: true },
    cash = (h, w, head, more) => ({ h, w, f: SHEKEL, head, ...more }),
    GREEN = '#2F7D5B',
    GREY = '#5F7683'

  const rows = all.flatMap(({ p, s }) => s.rows.map((r) => ({ p, r })))
  const tones = new Map(Object.values(TONE).map(([fill, color, word]) => [word, [fill, color]]))
  /* an expense that waits for approval is not money used yet, but its VAT and total are in the last two columns:
     its own column appears only when there is one, so that a row still adds up */
  const held = rows.some(({ r }) => r.waiting > 0.005)
  const actual = sheet(
    'תקציב מול ביצוע', 'תקציב מול ביצוע', `${money}, חוץ משתי העמודות האחרונות  |  ${when}`, GREEN,
    [group, name, cash('תקציב', 17, TEAL, { bold: true }), cash('שולם', 16, GREEN), cash('מחויב, עוד לא שולם', 17, GREEN), ...(held ? [cash('ממתין לאישור', 16, '#8A4A00')] : []), cash('נשאר', 17, GREEN), { h: 'ניצול', w: 10, f: PCT, head: GREEN }, { h: 'מצב', w: 17, head: '#7A5200', tag: (v) => tones.get(v) }, cash('מע״מ בהוצאות', 15, GREY), cash('הוצאות כולל מע״מ', 18, GREY)],
    rows.map(({ p, r }, i) => ({
      p,
      r: (x) => {
        const c = (n) => `${colName(n + x)}${i + 4}`
        return [r.group, r.name, r.planned, r.paid, r.pending, ...(held ? [r.waiting] : []), { f: `${c(2)}-${c(3)}-${c(4)}`, v: r.left }, { f: `IF(${c(2)}>0,(${c(3)}+${c(4)})/${c(2)},0)`, v: r.planned > 0 ? r.used / r.planned : 0 }, TONE[stateOf(r)][2], r.vat, r.gross]
      },
    })),
    held ? [2, 3, 4, 5, 6, 9, 10] : [2, 3, 4, 5, 8, 9], 'עוד אין תקציב ואין הוצאות',
  )

  const order = new Map(rows.map(({ p, r }, i) => [`${p.id} ${r.id}`, i]))
  const planned = all.flatMap(({ p, s }) => [...s.lines].sort((a, b) => order.get(`${p.id} ${a.category_id}`) - order.get(`${p.id} ${b.category_id}`)).map((l) => ({ p, l })))
  const detail = sheet(
    'פירוט התקציב', 'פירוט התקציב', `כל סעיף שתוכנן, ולפי איזה חישוב  |  ${money}`, '#5B4B8A',
    [group, name, { h: 'תיאור', w: 34, wrap: true }, { h: 'כמות', w: 10, f: '#,##0.##' }, { h: 'יחידה', w: 14 }, cash('מחיר ליחידה', 15, TEAL), cash('סכום', 17, TEAL, { bold: true }), cash(vat.heads[0], 15, GREY, { color: INK }), cash(vat.heads[1], 17, GREY, { bold: true }), who, { h: 'תאריך מתוכנן', w: 14, f: DATE }, { h: 'הערות', w: 38, wrap: true, color: INK }],
    planned.map(({ p, l }, i) => ({
      p,
      r: (x) => {
        const u = unit.get(l.unit_id ?? ''),
          c = cat.get(l.category_id),
          qty = u ? u.quantity : (l.qty ?? null),
          price = u ? l.amount : (l.unit_price ?? null),
          total = lineTotal(l, unit),
          sums = qty !== null && price !== null && Math.abs(qty * price - total) < 0.01,
          at = (n) => `${colName(n + x)}${i + 4}`,
          tax = vat.of(p, total),
          taxF = vat.f(p, at(6), at(7))
        return [c?.group_name ?? '', c?.name ?? '', l.title ?? '', qty, u?.name ?? l.uom ?? '', price, sums ? { f: `${colName(3 + x)}${i + 4}*${colName(5 + x)}${i + 4}`, v: total } : total, { f: taxF[0], v: tax[0] }, { f: taxF[1], v: tax[1] }, nameOf(l.supplier_id), l.planned_date, l.notes]
      },
    })),
    [6, 7, 8], 'עוד לא נכתבו סעיפים בתקציב',
  )

  const expenses = all.flatMap(({ p, s }) => [...s.expenses].sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => ({ p, e })))
  const stateWord = (e) => (e.status === 'paid' ? 'שולם' : isWaiting(e) ? 'ממתין לאישור' : 'לתשלום')
  const spent = sheet(
    'הוצאות', 'כל ההוצאות', `מהישנה לחדשה  |  ${when}`, '#2F9E6B',
    [{ h: 'תאריך', w: 13, f: DATE }, who, group, name, cash('לפני מע״מ', 16, TEAL), cash('מע״מ', 14, GREY), cash('סה״כ', 16, TEAL, { bold: true }), { h: 'מצב', w: 15, head: '#7A5200', tag: (v) => PAID[v] }, { h: 'מועד תשלום', w: 13, f: DATE, head: '#7A5200' }, { h: 'מספר חשבונית', w: 15 }, { h: 'הערות', w: 38, wrap: true, color: INK }, { h: 'מסמך', w: 15 }],
    expenses.map(({ p, e }, i) => ({
      p,
      r: (x) => {
        const c = cat.get(e.category_id)
        return [
          e.date, nameOf(e.supplier_id), c?.group_name ?? '', c?.name ?? '', e.net, e.vat, { f: `${colName(4 + x)}${i + 4}+${colName(5 + x)}${i + 4}`, v: e.gross }, stateWord(e),
          e.status === 'paid' ? (e.paid_date ?? e.due_date) : e.due_date, e.invoice_no ?? '', [e.notes, unit.get(e.unit_id ?? '')?.name, e.pay_method].filter(Boolean).join(', '),
          /^https?:\/\//i.test(e.doc_url) ? { v: 'פתיחה', href: e.doc_url, color: TEAL, underline: true } : e.doc_path || e.fin_document_id ? 'מצורף במערכת' : '',
        ]
      },
    })),
    [4, 5, 6], 'עוד לא נרשמו הוצאות',
  )

  const bySupplier = all.flatMap(({ p, s }) => [...groupBy(s.expenses, (e) => e.supplier_id ?? '')].map(([id, es]) => ({ p, id, es, gross: sum(es, (e) => e.gross) })).sort((a, b) => b.gross - a.gross)),
    everything = sum(expenses, ({ e }) => e.gross)
  const suppliers = sheet(
    'לפי ספקים', 'הוצאות לפי ספקים', `מהגדול לקטן  |  ${when}`, '#EE9A3A',
    [{ ...who, w: 32 }, { h: 'טלפון', w: 16 }, { h: 'הוצאות', w: 10, f: '#,##0' }, cash('לפני מע״מ', 17, TEAL), cash('מע״מ', 15, GREY), cash('סה״כ', 17, TEAL, { bold: true }), cash('מזה שולם', 17, GREEN), cash('עוד לא שולם', 17, '#7A5200'), { h: 'חלק מההוצאות', w: 13, f: PCT }],
    bySupplier.map(({ p, id, es, gross }) => ({
      p,
      r: () => {
        const paid = sum(es.filter((e) => e.status === 'paid'), (e) => e.gross)
        return [nameOf(id) || 'בלי ספק', sup.get(id)?.phone ?? '', es.length, sum(es, (e) => e.net), sum(es, (e) => e.vat), gross, paid, round2(gross - paid), everything > 0 ? gross / everything : 0]
      },
    })),
    [2, 3, 4, 5, 6, 7], 'עוד לא נרשמו הוצאות',
  )

  const next = expenses.filter(({ e }) => isOpen(e)).sort((a, b) => ((a.e.due_date ?? '9') < (b.e.due_date ?? '9') ? -1 : 1))
  const waiting = sheet(
    'תשלומים קרובים', 'תשלומים שעוד לא יצאו', `הקרוב ביותר ראשון  |  ${when}`, RED,
    [{ h: 'מועד תשלום', w: 14, f: DATE, head: '#7A5200', tag: (v) => (v < today ? ['#FBDCDC', RED] : ['#FFF1C2', '#7A5200']) }, who, group, name, cash('לפני מע״מ', 17, TEAL), cash('מע״מ', 15, GREY), cash('לתשלום, כולל מע״מ', 20, TEAL, { bold: true }), { h: 'הערות', w: 40, wrap: true, color: INK }],
    next.map(({ p, e }) => ({ p, r: () => [e.due_date, nameOf(e.supplier_id), cat.get(e.category_id)?.group_name ?? '', cat.get(e.category_id)?.name ?? '', e.net, e.vat, e.gross, e.notes] })),
    [4, 5, 6], 'אין תשלומים פתוחים. כל מה שנרשם כבר שולם.',
  )
  return [planSheet(all, sup, colour, today), actual, detail, spent, suppliers, waiting]
}
