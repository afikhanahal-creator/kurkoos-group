import { addMonths, daysBetween } from './format.js'

export const round2 = (n) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100
/* money is added in whole agorot, so thousands of rows add up exactly */
export const cents = (n) => Math.round(round2(n) * 100)
export const sum = (rows, f) => rows.reduce((s, r) => s + cents(f(r)), 0) / 100
/* a cancelled expense is kept for the record and counted nowhere; one that waits for approval is not a commitment yet */
export const isLive = (e) => e.approval !== 'cancelled'
export const isWaiting = (e) => e.approval === 'waiting' && e.status !== 'paid'
export const isOpen = (e) => e.status === 'pending' && e.approval !== 'waiting' && e.approval !== 'cancelled'
export function groupBy(rows, key) {
  const m = new Map()
  for (const r of rows) {
    const k = key(r),
      l = m.get(k)
    if (l) l.push(r)
    else m.set(k, [r])
  }
  return m
}

/* VAT by the date of the expense. The source of truth is src/pages/finance/taxRules.js in kurkoos-group:
   a change in the law is a new row here, never an edit of an old one. */
const VAT = [
  { from: '2025-01-01', rate: 18 },
  { from: '2015-10-01', rate: 17 },
  { from: '0000', rate: 18 },
]
export const vatRateFor = (date) => VAT.find((v) => date >= v.from).rate
/* what was typed -> before VAT, the VAT, and what actually leaves the bank. The three always add up to the agora. */
export function splitVat(amount, mode, rate) {
  const a = round2(amount)
  if (mode === 'exempt') return { net: a, vat: 0, gross: a, vat_rate: 0 }
  if (mode === 'excl') {
    const vat = round2((a * rate) / 100)
    return { net: a, vat, gross: round2(a + vat), vat_rate: rate }
  }
  const net = round2(a / (1 + rate / 100))
  return { net, vat: round2(a - net), gross: a, vat_rate: rate }
}

/* divide an amount into parts without losing an agora: the last part takes the remainder */
export function divide(total, weights) {
  const all = weights.reduce((s, w) => s + w, 0)
  let left = round2(total)
  return weights.map((w, i) => {
    const p = i === weights.length - 1 ? left : round2((total * w) / all)
    left = round2(left - p)
    return p
  })
}
/* the same expense in n parts; every part keeps net + vat = gross, and the parts add up to the whole */
export function divideExpense(e, weights) {
  const gross = divide(e.gross, weights),
    net = divide(e.net, weights)
  return gross.map((g, i) => ({ gross: g, net: net[i], vat: round2(g - net[i]) }))
}
export const healthOf = (planned, used, nearPct) =>
  planned <= 0 ? (used > 0 ? 'unplanned' : 'idle') : used > planned + 0.005 ? 'over' : (used / planned) * 100 >= nearPct ? 'near' : used > 0 ? 'ok' : 'idle'

export const lineTotal = (l, units) => round2(l.amount * (l.unit_id ? (units.get(l.unit_id)?.quantity ?? 1) : 1))
/* a project's budget is written either with VAT or without it; expenses are compared on the same basis */
export const basis = (p) => (e) => (p.budget_vat === 'incl' ? e.gross : e.net)

export function projectStats(db, p, today) {
  const nearPct = p.near_pct ?? db.bud_settings[0]?.near_pct ?? 85
  const controls = new Map((db.bud_controls ?? []).filter((c) => c.project_id === p.id).map((c) => [c.category_id, c]))
  const value = basis(p)
  const units = new Map(db.bud_units.filter((u) => u.project_id === p.id).map((u) => [u.id, u]))
  const lines = db.bud_lines.filter((l) => l.project_id === p.id)
  const expenses = db.bud_expenses.filter((e) => e.project_id === p.id && isLive(e))
  const linesOf = groupBy(lines, (l) => l.category_id),
    expensesOf = groupBy(expenses, (e) => e.category_id)
  const rows = []
  for (const c of db.bud_categories) {
    const ls = linesOf.get(c.id) ?? [],
      es = expensesOf.get(c.id) ?? []
    if (!ls.length && !es.length) continue
    const planned = sum(ls, (l) => lineTotal(l, units))
    const paid = sum(
        es.filter((e) => e.status === 'paid'),
        value,
      ),
      pending = sum(
        es.filter(isOpen),
        value,
      ),
      waiting = sum(es.filter(isWaiting), value)
    const used = round2(paid + pending)
    rows.push({
      id: c.id,
      name: c.name,
      group: c.group_name,
      sort: c.sort,
      planned,
      paid,
      pending,
      waiting,
      used,
      control: controls.get(c.id) ?? null,
      left: round2(planned - used),
      pct: planned > 0 ? (used / planned) * 100 : 0,
      vat: sum(es, (e) => e.vat),
      gross: sum(es, (e) => e.gross),
      health: healthOf(planned, used, controls.get(c.id)?.near_pct ?? nearPct),
      lines: ls,
      expenses: es,
    })
  }
  rows.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'he'))
  const groups = [...groupBy(rows, (r) => r.group)].map(([name, rs]) => ({
    name,
    rows: rs,
    planned: sum(rs, (r) => r.planned),
    paid: sum(rs, (r) => r.paid),
    pending: sum(rs, (r) => r.pending),
    used: sum(rs, (r) => r.used),
  }))
  const allocated = sum(rows, (r) => r.planned)
  const budget = p.budget || allocated
  const paid = sum(rows, (r) => r.paid),
    pending = sum(rows, (r) => r.pending),
    waiting = sum(rows, (r) => r.waiting),
    used = round2(paid + pending)
  const contingency = round2((budget * p.contingency_pct) / 100)
  /* what the contingency has to cover: money above a category's plan, and money spent where nothing was planned */
  const beyondPlan = allocated > 0 ? sum(rows, (r) => Math.max(0, -r.left)) : Math.max(0, round2(used - budget))
  const overdue = expenses.filter((e) => e.status === 'pending' && e.due_date && e.due_date < today)
  const days = p.start_date && p.end_date && p.end_date > p.start_date ? daysBetween(p.start_date, p.end_date) : 0
  const timePct = days ? Math.min(100, Math.max(0, (daysBetween(p.start_date, today) / days) * 100)) : null
  const monthly = months(expenses, value)
  /* this month and the two before it, quiet months included; a younger project is averaged over its own months */
  const now = today.slice(0, 7),
    window = [-2, -1, 0].map((n) => addMonths(`${now}-01`, n).slice(0, 7)).filter((m) => monthly.length > 0 && m >= monthly[0].month)
  const pace = window.length
    ? round2(
        sum(
          monthly.filter((m) => window.includes(m.month)),
          (m) => m.total,
        ) / window.length,
      )
    : 0
  const left = round2(budget - used)
  return {
    rows,
    groups,
    units: [...units.values()],
    lines,
    expenses,
    allocated,
    unallocated: round2(budget - allocated),
    budget,
    paid,
    pending,
    waiting,
    used,
    left,
    usedPct: budget > 0 ? (used / budget) * 100 : 0,
    paidPct: budget > 0 ? (paid / budget) * 100 : 0,
    contingency,
    ceiling: round2(budget + contingency),
    beyondPlan,
    vat: sum(expenses, (e) => e.vat),
    gross: sum(expenses, (e) => e.gross),
    overdue,
    over: rows.filter((r) => r.health === 'over'),
    near: rows.filter((r) => r.health === 'near'),
    unplanned: rows.filter((r) => r.health === 'unplanned'),
    timePct,
    monthly,
    pace,
    monthsLeft: pace > 0 && left > 0 ? left / pace : null,
    health: healthOf(budget, used, nearPct),
  }
}

/* money by month, with the quiet months in between, and the running total */
export function months(expenses, value) {
  const out = []
  if (!expenses.length) return out
  const by = groupBy(expenses, (e) => (e.status === 'paid' ? (e.paid_date ?? e.date) : (e.due_date ?? e.date)).slice(0, 7))
  const keys = [...by.keys()].sort(),
    last = keys[keys.length - 1]
  let [y, m] = keys[0].split('-').map(Number),
    running = 0
  for (let k = keys[0]; k <= last && out.length < 240;) {
    const total = sum(by.get(k) ?? [], value)
    running = round2(running + total)
    out.push({ month: k, total, running })
    if (++m > 12) {
      m = 1
      y++
    }
    k = `${y}-${String(m).padStart(2, '0')}`
  }
  return out
}
