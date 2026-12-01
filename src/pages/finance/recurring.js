// Regular suppliers whose invoice of this month is late. One rule for every place that says "not arrived": the nightly
// email (server/finance/agents.js), the scheduled reports (server/finance/reports.js), the "missing" report
// (Reports.jsx) and the fixed-expenses screen (Fixed.jsx). An invoice is "late" only after the supplier's usual day of
// the month has passed (plus a few days of grace), never just because a new month started: on 2026-12-01 the old check
// told the managers that Simplex, Coral-Tel and Meta had "not arrived this month", though they issue on the 10th
// and November's were all in. It also said so every night; now each late supplier is told once a month.
const GRACE_DAYS = 3

/* the date in Israel, as YYYY-MM-DD */
export { israelToday as israelDay } from './format.js'
import { israelToday as israelDay } from './format.js'
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7) }
const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate() }
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)] }

/* one supplier: firsts = Map(month -> first invoice day). 'arrived' this month, 'waiting' (its day has not passed yet),
   'late', or null when it has no rhythm (fewer than `need` of the 4 months before). */
export function monthState(firsts, today = israelDay(), need = 3) {
  const month = today.slice(0, 7); const day = Number(today.slice(8, 10))
  if (firsts.has(month)) return { state: 'arrived' }
  const seen = [1, 2, 3, 4].map((n) => shift(month, -n)).filter((m) => firsts.has(m))
  if (seen.length < need) return { state: null }
  const usual = median(seen.map((m) => firsts.get(m)))
  const due = Math.min(usual + GRACE_DAYS, lastDay(month))
  return { state: day > due ? 'late' : 'waiting', usual, due, lastMonth: [...firsts.keys()].sort().pop() }
}
/* dates (YYYY-MM-DD…) -> Map(month -> first day) */
export const firstsOf = (dates) => { const m = new Map(); for (const x of dates) { const iso = String(x || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue; const k = iso.slice(0, 7); const d = Number(iso.slice(8, 10)); if (!m.has(k) || d < m.get(k)) m.set(k, d) } return m }
/* the last day of a month, for asking about a month that already ended */
export const endOf = (ym) => `${ym}-${String(lastDay(ym)).padStart(2, '0')}`

/* rows: { supplier_name, issue_date }. A supplier is regular when it billed in 3 of the 4 months before this one;
   its usual day is the median of the first invoice day of those months. Returns the late ones with what to say. */
export function lateRecurring(rows, today = israelDay()) {
  const by = new Map()
  for (const r of rows) { const name = String(r.supplier_name || '').trim(); if (name) (by.get(name) || by.set(name, []).get(name)).push(r.issue_date) }
  const late = []
  for (const [name, dates] of by) { const s = monthState(firstsOf(dates), today); if (s.state === 'late') late.push({ name, usual: s.usual, due: `${today.slice(0, 7)}-${String(s.due).padStart(2, '0')}`, lastMonth: s.lastMonth }) }
  return late.sort((a, b) => a.name.localeCompare(b.name, 'he'))
}

/* tell once a month per supplier: state = { month, told: [names] } */
export function toTell(late, state, today = israelDay()) {
  const month = today.slice(0, 7)
  const told = new Set(state?.month === month ? state.told || [] : [])
  const fresh = late.filter((x) => !told.has(x.name))
  for (const x of fresh) told.add(x.name)
  return { fresh, next: { month, told: [...told] } }
}
