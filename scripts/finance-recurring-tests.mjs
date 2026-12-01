// The "regular invoice is late" rule (src/pages/finance/recurring.js). Run: node scripts/finance-recurring-tests.mjs
// The case behind it: on 2026-12-01 the managers were told that suppliers who issue on the 10th "had not arrived this month".
import assert from 'node:assert/strict'
import { lateRecurring, toTell, israelDay } from '../src/pages/finance/recurring.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok', name) }
const monthly = (name, day, months = ['07', '08', '09', '10', '11']) => months.map((m) => ({ supplier_name: name, issue_date: `2026-${m}-${String(day).padStart(2, '0')}` }))
const rows = [...monthly('סימפלקס', 10), ...monthly('קורל - תל', 10),
  ...['2026-07-02', '2026-08-01', '2026-09-22', '2026-10-11', '2026-11-01', '2026-11-08'].map((d) => ({ supplier_name: 'Meta', issue_date: d }))]

t('R1 the first of the month is never late for a supplier that issues on the 10th', () => {
  assert.deepEqual(lateRecurring(rows, '2026-12-01').map((x) => x.name), [])
  assert.deepEqual(lateRecurring(rows, '2026-12-13').map((x) => x.name), ['Meta'])
})
t('R2 after the usual day and three days of grace it is late, with its usual day and last month', () => {
  const late = lateRecurring(rows, '2026-12-14')
  assert.deepEqual(late.map((x) => x.name).sort(), ['Meta', 'סימפלקס', 'קורל - תל'].sort())
  const s = late.find((x) => x.name === 'סימפלקס'); assert.equal(s.usual, 10); assert.equal(s.lastMonth, '2026-11')
})
t('R3 an invoice of this month that arrived ends it; one supplier seen twice in four months is not regular', () => {
  assert.equal(lateRecurring([...rows, { supplier_name: 'סימפלקס', issue_date: '2026-12-10' }], '2026-12-20').some((x) => x.name === 'סימפלקס'), false)
  assert.equal(lateRecurring(monthly('חד פעמי', 5, ['10', '11']), '2026-12-20').length, 0)
})
t('R4 told once a month, again the next month', () => {
  const a = toTell(lateRecurring(rows, '2026-12-14'), {}, '2026-12-14'); assert.equal(a.fresh.length, 3)
  assert.equal(toTell(lateRecurring(rows, '2026-12-15'), a.next, '2026-12-15').fresh.length, 0)
  assert.equal(toTell([{ name: 'סימפלקס' }], a.next, '2027-01-20').fresh.length, 1)
})
t('R5 the day is Israel\'s: 23:30 UTC on Nov 30 is already Dec 1 here', () => {
  assert.equal(israelDay(new Date('2026-11-30T23:30:00Z')), '2026-12-01')
})
console.log(`${n}/5 passed`)
