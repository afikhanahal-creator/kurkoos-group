import { round2, sum } from './calc.js'

/* The gap: money that left, or was committed, and is not in the budget. Either the category has no budget at all, or it passed it. */
export const gapOf = (r) => (r.health === 'unplanned' || r.health === 'over' ? round2(r.used - r.planned) : 0)
/* before any category has a budget there is nothing to compare with, so there is no gap either */
export const gapRows = (c) => (c.allocated > 0 ? c.rows.filter((r) => gapOf(r) > 0).sort((a, b) => gapOf(b) - gapOf(a)) : [])

/* how a category stands against its budget of today */
export const stateOf = (r) => {
  if (r.health === 'unplanned' || r.health === 'over') return r.health
  if (r.planned > 0 && r.used > 0 && Math.abs(r.left) <= 0.5 && !r.pending && !r.waiting) return 'full'
  return r.health === 'near' || (r.planned > 0 && r.forecast - r.planned > 0.5) ? 'near' : r.used > 0 ? 'ok' : 'idle'
}
/* the budget in parts that add up to all of it: spent inside, spent outside, planned and still there, never divided */
export function partsOf(c) {
  const gap = sum(gapRows(c), gapOf)
  return { gap, inside: round2(c.used - gap), ahead: c.allocated > 0 ? sum(c.rows, (r) => Math.max(0, r.left)) : 0, spare: c.allocated > 0 ? c.unallocated : c.left }
}

/* ---------- closing it: where the money comes from ---------- */
export const SPARE = 'spare',
  GROW = 'grow'
const plain = (r) => r.lines.filter((l) => !l.unit_id)
/* a category can give what is left in it, out of lines that are not per unit */
export const canGive = (r) => Math.max(0, Math.min(r.left, sum(plain(r), (l) => l.amount)))
export function sourcesOf(c, project) {
  return {
    spare: project.budget > 0 ? Math.max(0, c.unallocated) : 0,
    givers: c.rows.filter((r) => r.planned > 0 && canGive(r) > 0.5).sort((a, b) => canGive(b) - canGive(a)),
  }
}
/* a first answer for every row: undivided money, then the category with the most left, and a bigger budget only when nothing else is enough */
export function suggest(rows, c, project) {
  const { spare, givers } = sourcesOf(c, project),
    left = new Map([[SPARE, spare], ...givers.map((r) => [r.id, canGive(r)])])
  return rows.map((r) => {
    const need = gapOf(r),
      from = [...left].find(([, n]) => n >= need)?.[0] ?? GROW
    if (from !== GROW) left.set(from, round2(left.get(from) - need))
    return { id: r.id, amount: need, from }
  })
}
/* the sources that were asked for more than they have: id -> what is missing */
export function shortOf(picks, c, project) {
  const { spare } = sourcesOf(c, project),
    out = new Map()
  for (const id of new Set(picks.map((p) => p.from))) {
    if (id === GROW) continue
    const r = c.rows.find((x) => x.id === id),
      miss = round2(sum(picks.filter((p) => p.from === id), (p) => p.amount) - (id === SPARE ? spare : r ? canGive(r) : 0))
    if (miss > 0) out.set(id, miss)
  }
  return out
}
/* picks -> the rows to write. The whole budget changes only for what was asked to make it bigger. */
export function coverSteps(picks, c, project, make) {
  const rows = new Map(c.rows.map((r) => [r.id, r])),
    amounts = [],
    fresh = []
  for (const p of picks) {
    const r = rows.get(p.id),
      l = r.lines[0]
    if (r.lines.length === 1 && !l.unit_id && l.unit_price == null) amounts.push({ id: l.id, was: l.amount, now: round2(l.amount + p.amount), price: null })
    else fresh.push(make(r.id, p.amount, r.planned ? 'תוספת לתקציב' : '', r.planned ? '' : 'נוסף אחרי שכבר נרשמו הוצאות'))
  }
  for (const id of new Set(picks.map((p) => p.from))) {
    if (id === SPARE || id === GROW) continue
    let take = sum(picks.filter((p) => p.from === id), (p) => p.amount)
    for (const l of plain(rows.get(id)).sort((a, b) => b.amount - a.amount)) {
      const n = Math.min(take, l.amount)
      if (n > 0) amounts.push({ id: l.id, was: l.amount, now: round2(l.amount - n), price: l.unit_price ?? null })
      take = round2(take - n)
    }
  }
  const more = sum(picks.filter((p) => p.from === GROW), (p) => p.amount)
  return { fresh, amounts, budget: more && project.budget > 0 ? { was: project.budget, now: round2(project.budget + more) } : null }
}
/* steps that belong together: when one fails, the ones before it are taken back. Each is [do, undo]. */
export async function together(steps) {
  const done = []
  for (const s of steps)
    try {
      await s[0]()
      done.push(s)
    } catch (e) {
      for (const d of done.reverse()) await d[1]().catch(() => {})
      throw e
    }
}
export const backwards = (steps) => [...steps].reverse().map(([go, back]) => [back, go])
