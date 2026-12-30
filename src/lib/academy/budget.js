/* A budget that meets the building: first the student writes it from offers and papers, then six quarters go by and things happen. The words and numbers are in the course file (`budget`), and here is only how it is counted.
   What was written too low is paid anyway, out of the money for surprises. When that is over, the missing money is found in a hurry, and costs half as much again */
const str = (v, n) => String(v ?? '').slice(0, n), arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n), key = (x) => (/^[a-z]{1,12}$/.test(String(x || '')) ? x : ''), int = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+x) || 0))
/** `real`: what it costs in the end, whatever was written. Without it the student really buys what they wrote (supervision, the margin at the bank). `pot`: the money for surprises */
export function cleanBudget(b) {
  const rows = arr(b?.rows, 9).map((r) => ({ k: key(r?.k), t: str(r?.t, 60), know: str(r?.know, 300), lo: int(r?.lo, 0, 999), hi: int(r?.hi, 0, 999), from: int(r?.from, 0, 999), real: Number.isFinite(r?.real) ? int(r.real, 0, 999) : null, at: Number.isInteger(r?.at) ? int(r.at, 0, 11) : null, good: arr(r?.good, 2).map((v) => int(v, 0, 999)), pot: !!r?.pot, why: str(r?.why, 300) })).filter((r) => r.k && r.t && r.hi > r.lo && r.good.length === 2), has = (k) => rows.some((r) => r.k === k)
  const years = arr(b?.years, 4).map((y) => ({ id: key(y?.id), t: str(y?.t, 60), say: str(y?.say, 200), steps: arr(y?.steps, 8).map((s) => ({ when: str(s?.when, 60), t: str(s?.t, 80), say: str(s?.say, 400), opts: arr(s?.opts, 4).map((o) => ({ t: str(o?.t, 200), good: !!o?.good, cost: int(o?.cost, 0, 99), months: int(o?.months, 0, 12), why: str(o?.why, 400), need: has(o?.need?.[0]) ? [o.need[0], int(o.need[1], 0, 999)] : null, lock: str(o?.lock, 120), later: o?.later ? { at: int(o.later.at, 0, 11), cost: int(o.later.cost, 0, 99), t: str(o.later.t, 240) } : null })).filter((o) => o.t) })).filter((s) => s.say && s.opts.length > 1) })).filter((y) => y.id && y.steps.length > 2)
  const fine = rows.filter((r) => r.pot).length === 1 && years.length && years.every((y) => y.steps.every((s) => s.opts.filter((o) => o.good).length === 1 && s.opts.some((o) => !o.need) && s.opts.every((o) => !o.later || o.later.at < y.steps.length)))
  return fine ? { title: str(b.title, 80), intro: str(b.intro, 600), note: str(b.note, 300), ch: int(b.ch, 0, 999), income: int(b.income, 1, 9999), fixed: arr(b.fixed, 2).length === 2 ? [str(b.fixed[0], 60), int(b.fixed[1], 0, 9999)] : ['', 0], want: int(b.want, 0, 999), rows, years } : null
}
/** The paper: what is left when everything goes as it was written */
export const paperOf = (b, v) => b.income - b.fixed[1] - b.rows.reduce((a, r, i) => a + (v[i] ?? r.from), 0)
export const startOf = (b) => b.rows.map((r) => r.from)
/** `28.5.2/0120`: the budget, and a digit for each quarter. Anything that is not there, or was closed, stops the count */
export function budgetOf(b, id, picks) {
  const y = b.years.find((x) => x.id === id), [a = '', d = ''] = String(picks || '').split('/'), v = a ? a.split('.').map(Number) : [], ok = v.length === b.rows.length && b.rows.every((r, i) => Number.isInteger(v[i]) && v[i] >= r.lo && v[i] <= r.hi) && paperOf(b, v) >= b.want
  if (!y || !ok) return { y, ok: false, v: null, log: [], over: false, score: null }
  const of = (k) => v[b.rows.findIndex((r) => r.k === k)], s = { pot: v[b.rows.findIndex((r) => r.pot)], events: 0, dear: 0, months: 0 }, log = [], due = []
  const pay = (n) => { if (n <= s.pot) { s.pot -= n; return 0 } const short = n - s.pot, more = Math.ceil(short / 2); s.pot = 0; s.dear += more; return more }
  /* what comes by itself at the beginning of a quarter: real bills against the budget, and old decisions that come back */
  const bills = (i) => [...b.rows.flatMap((r, j) => { const gap = r.real === null || r.at !== i ? 0 : r.real - v[j]; if (!gap) return []; if (gap < 0) { s.pot -= gap; return [{ k: r.k, t: r.t, gap }] } return [{ k: r.k, t: r.t, gap, dear: pay(gap) }] }), ...due.filter((x) => x.at === i).map((x) => { s.events += x.cost; return { t: x.t, back: true, gap: x.cost, dear: pay(x.cost) } })]
  const open = (o) => !o.need || of(o.need[0]) >= o.need[1], steps = y.steps; let now = null
  for (let i = 0; i <= steps.length; i++) {
    const was = { ...s }, come = i < steps.length ? bills(i) : []; now = { i, come, was, s: { ...s } }
    const o = steps[i]?.opts[+d[i]]; if (d[i] === undefined || !o || !open(o)) break
    const n = o.cost + o.months; s.events += n; s.months += o.months; const dear = pay(n); if (o.later) due.push(o.later); log.push({ i, o, come, n, dear, was, now: { ...s } })
  }
  const real = b.rows.reduce((t, r, j) => t + (r.pot ? 0 : r.real ?? v[j]), 0), profit = b.income - b.fixed[1] - real - s.events - s.dear, over = log.length === steps.length
  const wrote = b.rows.map((r, j) => ({ r, v: v[j], ok: v[j] >= r.good[0] && v[j] <= r.good[1] })), good = log.filter((x) => x.o.good).length
  return { y, ok: true, v, ...s, log, now, over, real, profit, wrote, good, open, score: over ? Math.round((40 * good) / steps.length + (30 * wrote.filter((x) => x.ok).length) / wrote.length + 30 * Math.max(0, Math.min(1, profit / parOf(b, id)))) : null }
}
/** The best profit that this year allows, so that a hard year is not judged by an easy one */
const pars = new WeakMap()
export function parOf(b, id) {
  const m = pars.get(b) || {}; pars.set(b, m); if (m[id]) return m[id]; m[id] = 1
  const y = b.years.find((x) => x.id === id), i = b.rows.findIndex((r) => r.pot), v = b.rows.map((r) => r.good[0]); while (v[i] < b.rows[i].hi && paperOf(b, v) > b.want) v[i]++
  const best = budgetOf(b, id, `${v.join('.')}/${y.steps.map((s) => s.opts.findIndex((o) => o.good)).join('')}`).profit; m[id] = Math.max(1, best); return m[id]
}
export const okBudget = (b, id, picks, full) => { if (typeof picks !== 'string' || !/^\d{1,3}(\.\d{1,3}){1,8}\/\d{0,8}$/.test(picks)) return false; const r = budgetOf(b, id, picks); return r.ok && r.log.length === picks.split('/')[1].length && (!full || r.over) }
