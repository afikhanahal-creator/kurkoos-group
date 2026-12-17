import { basis, groupBy, isLive, isOpen, isWaiting, lineTotal, round2, sum, vatRateFor } from './calc.js'
import { moneyDate } from './insight.js'

/* Spending by supplier and by category, under one set of filters. The tiles, the two charts, the table and the Excel file
   all read the same rows, so a number is the same wherever it is shown. */
export const noSpend = { project: '', supplier: '', category: '', group: '', status: 'all', from: '', to: '', min: null, max: null, show: 'all', sort: '-total' }

export const PAY = [
  ['all', 'כל התשלומים'],
  ['paid', 'שולם'],
  ['open', 'עוד לא שולם'],
  ['late', 'באיחור'],
  ['waiting', 'ממתין לאישור'],
]
const pays = { all: () => true, paid: (e) => e.status === 'paid', open: isOpen, late: (e, today) => isOpen(e) && !!e.due_date && e.due_date < today, waiting: isWaiting }

export const SHOW = {
  supplier: [
    ['all', 'כל הספקים', () => true],
    ['used', 'עם הוצאות', (r) => r.count > 0],
    ['debt', 'יש מה לשלם', (r) => r.open > 0.5],
    ['planned', 'עם תקציב', (r) => r.planned > 0],
    ['over', 'בחריגה מהתקציב', (r) => r.over > 0.5],
    ['nophone', 'בלי טלפון', (r) => !!r.item && !r.item.phone],
    ['none', 'בלי הוצאות', (r) => !r.count],
  ],
  category: [
    ['all', 'כל הקטגוריות', () => true],
    ['used', 'עם הוצאות', (r) => r.count > 0],
    ['debt', 'יש מה לשלם', (r) => r.open > 0.5],
    ['planned', 'עם תקציב', (r) => r.planned > 0],
    ['over', 'בחריגה מהתקציב', (r) => r.over > 0.5],
    ['noplan', 'הוצאות בלי תקציב', (r) => r.count > 0 && !r.planned],
    ['none', 'בלי הוצאות', (r) => !r.count],
  ],
}
/* every order there is, in groups for the list. The minus is from high to low */
export const SORTS = [
  ['name', 'א׳ עד ת׳', 'לפי שם'],
  ['-name', 'ת׳ עד א׳', 'לפי שם'],
  ['-total', 'הוצאות, גבוה לנמוך', 'לפי הוצאות'],
  ['total', 'הוצאות, נמוך לגבוה', 'לפי הוצאות'],
  ['-planned', 'תקציב, גבוה לנמוך', 'לפי תקציב'],
  ['planned', 'תקציב, נמוך לגבוה', 'לפי תקציב'],
  ['-pct', 'ניצול התקציב, גבוה לנמוך', 'לפי תקציב'],
  ['pct', 'ניצול התקציב, נמוך לגבוה', 'לפי תקציב'],
  ['-open', 'עוד לא שולם, גבוה לנמוך', 'לפי תשלומים'],
  ['open', 'עוד לא שולם, נמוך לגבוה', 'לפי תשלומים'],
  ['-count', 'הכי הרבה הוצאות', 'לפי תשלומים'],
  ['-last', 'תשלום אחרון, מהחדש לישן', 'לפי תשלומים'],
  ['last', 'תשלום אחרון, מהישן לחדש', 'לפי תשלומים'],
].map(([id, name, group]) => ({ id, name, group }))

/* who has nothing to compare (no spending, no budget, no date) stays at the end in both directions */
export function sortRows(rows, sort) {
  const down = sort[0] === '-',
    k = down ? sort.slice(1) : sort,
    way = down ? -1 : 1
  const name = (a, b) => a.name.localeCompare(b.name, 'he')
  if (k === 'name') return [...rows].sort((a, b) => !a.id - !b.id || way * name(a, b))
  return [...rows].sort((a, b) => {
    const x = a[k] || null,
      y = b[k] || null
    if (x === null || y === null) return (x === null) - (y === null) || name(a, b)
    return way * (x < y ? -1 : x > y ? 1 : 0) || name(a, b)
  })
}

const totals = (es, value) => {
  const paid = sum(es.filter((e) => e.status === 'paid'), value),
    open = sum(es.filter(isOpen), value),
    owed = sum(es.filter(isOpen), (e) => e.gross), // what leaves the bank is always with VAT
    waiting = sum(es.filter(isWaiting), value)
  return { count: es.length, net: sum(es, (e) => e.net), vat: sum(es, (e) => e.vat), gross: sum(es, (e) => e.gross), total: sum(es, value), paid, open, owed, waiting, last: es.reduce((d, e) => (e.status === 'paid' && moneyDate(e) > d ? moneyDate(e) : d), '') }
}
const KEY = { supplier: 'supplier_id', category: 'category_id' }
const OTHER = { supplier: 'category', category: 'supplier' }
const NONE = { supplier: 'בלי ספק', category: 'בלי קטגוריה' }

/* by: 'supplier' or 'category', what the table lists.
   rows    what the table shows, in its order      mine, others  the two charts; each ignores its own choice, so the rest stays beside it
   sum     of exactly the rows in the table        counts        how many rows each "show" choice has */
export function spendBoard(db, by, f, { today, withVat = false, q = '' }) {
  const value = withVat ? (e) => e.gross : (e) => e.net,
    other = OTHER[by]
  const projects = new Map(db.bud_projects.map((p) => [p.id, p])),
    units = new Map(db.bud_units.map((u) => [u.id, u])),
    groups = new Map(db.bud_categories.map((c) => [c.id, c.group_name])),
    rate = 1 + vatRateFor(today) / 100
  const inGroup = (x) => !f.group || groups.get(x.category_id) === f.group
  const fits = (e) => isLive(e) && (!f.project || e.project_id === f.project) && pays[f.status](e, today) && (!f.from || moneyDate(e) >= f.from) && (!f.to || moneyDate(e) <= f.to) && inGroup(e)
  const base = db.bud_expenses.filter(fits),
    cut = (list, dim) => (f[dim] ? list.filter((x) => (x[KEY[dim]] ?? '-') === f[dim]) : list)
  /* a budget is compared on the VAT the screen shows, whichever way its project wrote it */
  const plan = (l) => {
    const n = lineTotal(l, units),
      incl = projects.get(l.project_id)?.budget_vat === 'incl'
    return incl === withVat ? n : withVat ? n * rate : n / rate
  }
  const lines = db.bud_lines.filter((l) => (!f.project || l.project_id === f.project) && inGroup(l))
  const narrowed = f.status !== 'all' || !!f.from || !!f.to // part of the spending says nothing about the whole budget

  const build = (dim, es, ls) => {
    const list = dim === 'supplier' ? db.bud_suppliers : db.bud_categories,
      esOf = groupBy(es, (e) => e[KEY[dim]] ?? ''),
      lsOf = groupBy(ls.filter((l) => l[KEY[dim]]), (l) => l[KEY[dim]]) // a budget without a supplier is nobody's budget
    const row = (id, item) => {
      const mine = esOf.get(id) ?? [],
        planned = round2(sum(lsOf.get(id) ?? [], plan)),
        t = totals(mine, value),
        own = new Set((lsOf.get(id) ?? []).filter((l) => l.amount > 0).map((l) => l.project_id)),
        used = sum(mine.filter((e) => own.has(e.project_id) && !isWaiting(e)), value) // only where there is a budget to compare with
      /* over the budget is decided in each project, the way its own page decides it: one project does not cover for another */
      const over = narrowed
        ? 0
        : sum([...groupBy(lsOf.get(id) ?? [], (l) => l.project_id)], ([pid, ls]) => {
            const v = basis(projects.get(pid) ?? {}),
              p = sum(ls, (l) => lineTotal(l, units)),
              u = sum(mine.filter((e) => e.project_id === pid && !isWaiting(e)), v)
            return p > 0 ? Math.max(0, u - p) : 0
          })
      return { id, item, name: item?.name ?? NONE[dim], group: item?.group_name ?? '', trade: item?.trade ?? '', ...t, planned, used, pct: planned > 0 && !narrowed ? (used / planned) * 100 : 0, over }
    }
    const rows = list.map((x) => row(x.id, x))
    if (esOf.has('')) rows.push(row('', null)) // written without a supplier: shown, so the parts add up to the whole
    return rows
  }
  const t = q.trim().toLowerCase(),
    found = (r) => !t || [r.name, r.group, r.trade, r.item?.phone, r.item?.vat_id, r.item?.email, r.item?.notes].some((x) => String(x ?? '').toLowerCase().includes(t))
  const active = narrowed || !!f.project || !!f[other] || !!f.group
  const list = (es, ls) => build(by, es, ls).filter((r) => found(r) && (r.item || r.count)),
    all = list(cut(base, other), cut(lines, other))
  const shows = SHOW[by]
  const within = (r) => (f.min === null || r.total >= f.min) && (f.max === null || r.total <= f.max) && (f.show !== 'all' || !active || r.count > 0 || (r.planned > 0 && !narrowed)) && shows.find(([id]) => id === f.show)[2](r)
  const mine = (rows) => (f[by] ? rows.filter((r) => (r.id || '-') === f[by]) : rows),
    near = all.filter(within),
    rows = mine(near)
  const ids = new Set(rows.map((r) => r.id)),
    shown = cut(base, other).filter((e) => ids.has(e[KEY[by]] ?? ''))
  /* the other chart does not know about its own choice: the rest of it stays as it was, to compare with */
  const free = f[other] ? new Set(mine(list(base, lines).filter(within)).map((r) => r.id)) : ids,
    beside = build(other, base.filter((e) => free.has(e[KEY[by]] ?? '')), []).filter((r) => r.count)
  const chart = /^-?(name|total)$/.test(f.sort) ? f.sort : '-total' // a chart ranks by money, up or down, or by name
  return {
    rows: sortRows(rows, f.sort),
    mine: sortRows(near.filter((r) => r.count), chart),
    others: sortRows(beside, chart),
    sum: { ...totals(shown, value), planned: sum(rows, (r) => r.planned), over: sum(rows, (r) => r.over), people: rows.filter((r) => r.count && r.id).length },
    counts: Object.fromEntries(shows.map(([id, , test]) => [id, all.filter(test).length])),
    items: sortItems(shown, f.sort, value),
    active: active || !!f[by],
    narrowed,
  }
}
/* the expenses themselves follow the order of the page when it is by money, and are the latest first otherwise */
function sortItems(es, sort, value) {
  const way = { total: 1, '-total': -1 }[sort]
  return [...es].sort((a, b) => (way && way * (value(a) - value(b))) || moneyDate(b).localeCompare(moneyDate(a)))
}

/* "5 suppliers are 62% of the spending" : the smallest few that make up more than half, when there are many */
export function heavy(rows) {
  const list = rows.filter((r) => r.total > 0 && r.id !== '').sort((a, b) => b.total - a.total),
    all = sum(rows, (r) => Math.max(0, r.total)) // of everything, what has no supplier too
  if (list.length < 6) return null
  let n = 0,
    at = 0
  while (at < all * 0.6 && n < list.length) at += list[n++].total
  return n <= list.length / 2 ? { n, pct: (at / all) * 100 } : null
}

/* the filters in the address, so a link, a reload and "back" keep them. Only what is not the default */
export const toParams = (f, base = noSpend) => Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== base[k] && v !== null && v !== '').map(([k, v]) => [k, String(v)]))
export function fromParams(get, by, base = noSpend) {
  const f = { ...base }
  for (const k of Object.keys(base)) {
    const v = get(k)
    if (v === null) continue
    if (k === 'min' || k === 'max') f[k] = v !== '' && Number.isFinite(+v) ? +v : null
    else f[k] = v
  }
  if (!PAY.some(([id]) => id === f.status)) f.status = 'all'
  if (!SHOW[by].some(([id]) => id === f.show)) f.show = 'all'
  if (f.sort !== base.sort && !SORTS.some((s) => s.id === f.sort)) f.sort = base.sort
  for (const k of ['from', 'to']) if (f[k] && !/^\d{4}-\d\d-\d\d$/.test(f[k])) f[k] = ''
  return f
}
