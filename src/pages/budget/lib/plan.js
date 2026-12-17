import { cents, groupBy, round2, sum } from './calc.js'

/* A budget file against the budget that is here, one row for every category.
   update: only what is different in the file changes. replace: what is not in the file leaves too. add: everything is added on top.
   A category that is the same in both is never touched, so a file that was exported and loaded again changes nothing. */
const sign = (l) => [l.title ?? '', cents(l.total ?? l.amount), l.notes ?? '', l.supplier ?? '', l.planned_date ?? ''].join('|')
const same = (a, b) => a.length === b.length && a.map(sign).sort().join('\n') === b.map(sign).sort().join('\n')
/* here: [{ name, lines: [{ id, total, title, notes, supplier, planned_date }] }], file: the lines of readItems */
export function compare(here, file, mode) {
  const now = new Map(here.map((c) => [c.name, c.lines])),
    inFile = groupBy(file, (l) => l.category),
    rows = []
  for (const [name, lines] of inFile) {
    const old = now.get(name) ?? [],
      was = sum(old, (l) => l.total),
      to = sum(lines, (l) => l.amount)
    if (mode === 'add') rows.push({ name, was, now: round2(was + to), add: lines, drop: [], kind: old.length ? 'changed' : 'new' })
    else if (same(old.filter((l) => l.total > 0), lines)) rows.push({ name, was, now: was, add: [], drop: [], kind: 'same' })
    else rows.push({ name, was, now: to, add: lines, drop: old, kind: old.length ? 'changed' : 'new' })
  }
  if (mode === 'replace') for (const [name, old] of now) if (old.length && !inFile.has(name)) rows.push({ name, was: sum(old, (l) => l.total), now: 0, add: [], drop: old, kind: 'gone' })
  const order = { new: 0, changed: 1, gone: 2, same: 3 }
  return rows.sort((a, b) => order[a.kind] - order[b.kind])
}
