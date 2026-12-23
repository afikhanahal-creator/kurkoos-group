import { groupBy, lineTotal, round2, sum } from './calc.js'
import { addDays, addMonths, daysBetween } from './format.js'

/* Earned value: the only honest way to hold money against construction.
   BAC  the locked budget of the construction itself. Land, fees and financing are paid long before anything is built, so they stay out of all of these
   EV   BAC x the part that was built (the stages by their weights)
   AC   what was paid for construction. Approved bills that were not paid yet are shown beside it and are not in it
   PV   BAC x the part that should have been built by the same day (the dates of the stages; without them, the dated budget lines and the project's dates)
   CPI = EV/AC   SPI = EV/PV   CV = EV-AC   SV = EV-PV   All in shekels, on the VAT basis of the project's budget.
   EAC is the forecast of the project (control.js). eacByPace is only a cross-check: what it would cost if the rest is as efficient as what was built so far */
export const clamp = (n, a = 0, b = 100) => Math.min(b, Math.max(a, n))
export const weighted = (list, f) => {
  const all = list.reduce((s, g) => s + g.weight, 0)
  return all ? list.reduce((s, g) => s + g.weight * f(g), 0) / all : null
}
const byDates = (g, day) => {
  if (!g.planned_end) return null
  if (day >= g.planned_end) return 100
  if (!g.planned_start || day < g.planned_start) return 0
  return clamp((daysBetween(g.planned_start, day) / Math.max(1, daysBetween(g.planned_start, g.planned_end))) * 100)
}
/* how much of a stage should be done by now: what the manager wrote, or the part of its dates that has passed */
export const stagePlan = (g, today) => g.planned_pct ?? byDates(g, today)
/* the same on any other day. What the manager wrote holds for today, and the dates are stretched to meet it */
const stagePlanAt = (g, day, today) => {
  const at = byDates(g, day),
    now = byDates(g, today)
  if (g.planned_pct === null || g.planned_pct === undefined || day === today) return day === today ? stagePlan(g, today) : at
  if (day < today) return now > 0 ? (at / now) * g.planned_pct : 0
  return now < 100 ? g.planned_pct + ((at - now) / (100 - now)) * (100 - g.planned_pct) : 100
}
/* how much of a stage was built by a day in the past: an even pace between its real dates, and exactly the reported number today */
const stageDoneAt = (g, day, today, from) => {
  if (day >= today || !g.progress) return g.progress
  const end = g.progress >= 100 && g.actual_end && g.actual_end < today ? g.actual_end : today,
    start = [g.actual_start, g.planned_start, from].find((d) => d && d < end)
  if (day >= end) return g.progress
  return !start || day <= start ? 0 : g.progress * (daysBetween(start, day) / daysBetween(start, end))
}

export const hasDates = (p) => !!(p.start_date && p.end_date && p.end_date > p.start_date)
/* the money planned up to a day: lines with a date fall on it, the rest is spread evenly over the schedule */
export function planLine(p, { lines, units, original, allocated }) {
  if (!hasDates(p)) return () => null
  const us = new Map(units.map((u) => [u.id, u])),
    scale = allocated > 0 && original > 0 ? Math.min(1, original / allocated) : 1,
    dated = lines.filter((l) => l.planned_date).map((l) => [l.planned_date, lineTotal(l, us)]),
    rest = Math.max(0, original - round2(sum(dated, (l) => l[1]) * scale)),
    days = daysBetween(p.start_date, p.end_date)
  return (day) => round2(sum(dated.filter((l) => l[0] <= day), (l) => l[1]) * scale + rest * clamp(daysBetween(p.start_date, day) / days, 0, 1))
}
export const isSide = (r) => /אגרות|מימון/.test(r.group ?? '')
const paidOn = (e) => e.paid_date ?? e.date

export function evm(c, p, today) {
  const side = c.rows.filter(isSide),
    sideIds = new Set(side.map((r) => r.id)),
    bac = Math.max(0, round2(c.original - sum(side, (r) => r.original))),
    ac = round2(c.paid - sum(side, (r) => r.paid)),
    open = round2(c.pending - sum(side, (r) => r.pending)),
    stages = c.stages.filter((g) => g.weight > 0),
    ev = c.physical === null || !bac ? null : round2((bac * c.physical) / 100)
  const mode = stages.length && stages.every((g) => g.planned_end) ? 'stages' : hasDates(p) && bac ? 'dates' : null
  const spread = planLine(p, { lines: c.lines.filter((l) => !sideIds.has(l.category_id)), units: c.units, original: bac, allocated: round2(c.allocated - sum(side, (r) => r.planned)) })
  const pvAt = mode === 'stages' ? (day) => round2((bac * weighted(stages, (g) => stagePlanAt(g, day, today))) / 100) : mode ? spread : () => null
  const pv = bac ? pvAt(today) : null,
    cpi = ev !== null && ac > 0 ? ev / ac : null,
    spi = ev !== null && pv > 0 ? ev / pv : null
  return {
    bac, ac, ev, pv, open, mode, cpi, spi, sideIds, pvAt,
    planPct: pv === null || !bac ? null : (pv / bac) * 100,
    side: sum(side, (r) => r.original) + sum(side, (r) => r.paid) > 0 ? [...new Set(side.map((r) => r.group))] : [],
    cv: ev === null ? null : round2(ev - ac),
    sv: ev === null || pv === null ? null : round2(ev - pv),
    eacByPace: cpi && c.physical >= 15 ? round2(sum(side, (r) => r.forecast) + bac / cpi) : null,
  }
}

const weekEnd = (d) => addDays(d, 6 - new Date(`${d}T00:00:00Z`).getUTCDay()) // Saturday
const monthEnd = (d) => addDays(addMonths(`${d.slice(0, 7)}-01`, 1), -1)
/* the three lines: planned value, what was paid, and what the work that was done is worth. A point is the end of a week or a month; the current one stands on today */
export function lifeline(c, p, value, today, { unit = 'month', from, to } = {}) {
  const x = c.evm,
    paid = c.expenses.filter((e) => e.status === 'paid' && !x.sideIds.has(e.category_id)),
    starts = [p.start_date, ...paid.map(paidOn), ...c.stages.flatMap((g) => [g.actual_start, g.planned_start])].filter((d) => d && d <= today).sort(),
    ends = [today, x.mode === 'dates' ? p.end_date : null, ...(x.mode === 'stages' ? c.stages.map((g) => g.planned_end) : [])].filter(Boolean).sort()
  const first = from && from > (starts[0] ?? today) ? from : (starts[0] ?? today),
    last = to && to < ends.at(-1) ? to : ends.at(-1),
    end = unit === 'week' ? weekEnd : monthEnd
  const days = []
  for (let d = first; d <= last && days.length < 420;) {
    const e = end(d),
      at = d <= today && today <= e ? today : e
    days.push(at > last ? last : at)
    if (at === today && e > today && last > today) days.push(e > last ? last : e)
    d = addDays(e, 1)
  }
  const by = groupBy(paid, paidOn),
    dates = [...by.keys()].sort()
  let i = 0,
    run = 0
  return [...new Set(days)].map((at) => {
    while (i < dates.length && dates[i] <= at) run = round2(run + sum(by.get(dates[i++]), value))
    return {
      at,
      pv: x.pvAt(at),
      ac: at > today ? null : at === today ? x.ac : run,
      ev: at > today || x.ev === null ? null : at === today ? x.ev : round2((x.bac * weighted(c.stages.filter((g) => g.weight > 0), (g) => stageDoneAt(g, at, today, p.start_date))) / 100),
    }
  })
}
