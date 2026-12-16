// The money rules of the project budgets: progress, forecast, merging, partial payments, reports and the supplier import. Run: node scripts/budget-control-tests.mjs
import assert from 'node:assert/strict'
import { alertsOf, cannotMerge, control, curve, invoiceParts, mergeExpenses, portfolio, STAGES, unmerge } from '../src/pages/budget/lib/control.js'
import { basis, sum } from '../src/pages/budget/lib/calc.js'
import { buildReport, REPORTS } from '../src/pages/budget/lib/reports.js'
import { planSync, sameSupplier } from '../src/pages/budget/lib/suppliers.js'
import { emptyDB } from '../src/pages/budget/lib/types.js'

const TODAY = '2026-12-16'
let n = 0
const exp = (net, x = {}) => ({ id: `e${++n}`, project_id: 'p', category_id: 'a', unit_id: null, supplier_id: null, line_id: null, net, vat: Math.round(net * 18) / 100, gross: Math.round(net * 118) / 100, vat_rate: 18, date: '2026-11-10', due_date: null, status: 'paid', paid_date: '2026-11-10', approval: 'approved', notes: '', invoice_no: '', pay_method: '', doc_path: '', doc_url: '', wa_remind: false, remind_days: [0, 1], split_group: null, merged_from: null, created_at: `2026-11-10T00:00:0${n % 10}Z`, ...x })
const make = (o = {}) => ({
  ...emptyDB(),
  bud_projects: [{ id: 'p', name: 'מבחן', address: '', budget: 5e6, budget_vat: 'excl', contingency_pct: 0, status: 'active', start_date: '2026-01-01', end_date: '2027-12-31', notes: '', final_cost: null, near_pct: null, low_pct: 5, high_pct: 10 }],
  bud_categories: [{ id: 'a', name: 'ברזל', group_name: 'שלד', sort: 1 }, { id: 'b', name: 'ריצוף', group_name: 'גמר', sort: 2 }],
  bud_lines: [{ id: 'l1', project_id: 'p', category_id: 'a', unit_id: null, supplier_id: null, amount: 3e6, title: '', planned_date: null }, { id: 'l2', project_id: 'p', category_id: 'b', unit_id: null, supplier_id: null, amount: 2e6, title: '', planned_date: null }],
  ...o,
})
const look = (db) => control(db, db.bud_projects[0], TODAY)

/* the owner's scenario: 5M budget, 2M paid, 0.5M committed, 2.8M still expected, 45% built */
{
  const db = make({ bud_expenses: [exp(2e6), exp(5e5, { status: 'pending', paid_date: null, due_date: '2027-01-10' })] })
  db.bud_projects[0].final_cost = 5.3e6
  db.bud_baselines = [{ id: 'b1', project_id: 'p', version: 1, total: 5e6, rows: [{ category_id: 'a', name: 'ברזל', amount: 3e6 }, { category_id: 'b', name: 'ריצוף', amount: 2e6 }], created_at: '2026-01-01' }]
  db.bud_stages = [{ id: 's1', project_id: 'p', name: 'שלד', sort: 1, weight: 45, progress: 100, planned_pct: null }, { id: 's2', project_id: 'p', name: 'גמר', sort: 2, weight: 55, progress: 0, planned_pct: null }]
  const c = look(db)
  assert.deepEqual([c.original, c.paid, c.pending, c.remaining, c.forecast, c.deviation, c.unspent, c.free], [5e6, 2e6, 5e5, 2.8e6, 5.3e6, 3e5, 3e6, 2.5e6])
  assert.deepEqual([c.paidPct, c.openPct, c.usedPct, c.physical].map((x) => +x.toFixed(6)), [40, 10, 50, 45])
  assert.equal(+c.devPct.toFixed(6), 6)
  assert.equal(c.gap, -5)
  assert.equal(c.level, 'near')
  assert.deepEqual([c.scenarios.low, c.scenarios.mid, c.scenarios.high], [5.16e6, 5.3e6, 5.58e6])
  assert.ok(alertsOf(db, db.bud_projects[0], c, TODAY, basis(db.bud_projects[0])).some((a) => a.kind === 'forecast' && a.level === 'bad'))
  // an invoice out of the expected work does not raise the forecast, and paying a commitment moves it once
  const more = look({ ...db, bud_expenses: [...db.bud_expenses, exp(1e5, { category_id: 'b' })] })
  assert.deepEqual([more.forecast, more.remaining, more.paid], [5.3e6, 2.7e6, 2.1e6])
  const paid = look({ ...db, bud_expenses: db.bud_expenses.map((e) => ({ ...e, status: 'paid', paid_date: TODAY })) })
  assert.deepEqual([paid.paid, paid.pending, paid.forecast], [2.5e6, 0, 5.3e6])
  // a change in the budget is seen, the locked one stays
  const raised = look({ ...db, bud_projects: [{ ...db.bud_projects[0], budget: 6e6 }] })
  assert.deepEqual([raised.original, raised.budget, raised.deviation], [5e6, 6e6, 3e5])
  for (const [kind] of REPORTS) {
    const r = buildReport(kind, db, db.bud_projects, TODAY)
    for (const t of r.tables) for (const row of t.rows) assert.equal(row.length, t.cols.length, kind)
  }
  assert.equal(portfolio([c, c]).over, 6e5)
  const line = curve(c, db.bud_projects[0], basis(db.bud_projects[0]), TODAY)
  assert.equal(line.rows.at(-1).forecast, 5.3e6)
  assert.equal(line.rows.at(-1).plan, 5e6)
  assert.equal(line.rows.filter((r) => r.actual !== null).at(-1).actual, 2e6)
}
/* without an estimate: what is left of each category, and an overrun is not swallowed by another category */
{
  const c = look(make({ bud_expenses: [exp(3.2e6)] }))
  assert.deepEqual([c.remaining, c.forecast, c.deviation], [2e6, 5.2e6, 2e5])
  assert.equal(c.over.length, 1)
}
/* waiting is expected and not committed; cancelled counts nowhere */
{
  const c = look(make({ bud_expenses: [exp(100, { status: 'pending', approval: 'waiting' }), exp(1000, { status: 'pending', approval: 'cancelled' })] }))
  assert.deepEqual([c.paid, c.pending, c.waiting, c.used, c.forecast], [0, 0, 100, 0, 5e6])
}
/* merging keeps every agora and comes apart again; paid and unpaid never mix */
{
  const list = [exp(0.1), exp(0.2), exp(1234.57)],
    one = mergeExpenses(list, { category_id: 'a', supplier_id: null, date: TODAY, notes: '' }, 'm', TODAY)
  assert.equal(one.net, 1234.87)
  assert.equal(one.gross, sum(list, (e) => e.gross))
  const back = unmerge({ ...make(), bud_expenses: [one] }, one)
  assert.deepEqual(back.map((e) => [e.id, e.gross]), list.map((e) => [e.id, e.gross]))
  assert.equal(unmerge(make(), { ...one, gross: 5 }), null)
  assert.ok(cannotMerge([exp(1), exp(1, { status: 'pending' })]))
  assert.ok(cannotMerge([exp(1), exp(1, { approval: 'cancelled' })]))
  assert.equal(cannotMerge([exp(1), exp(2, { category_id: 'b' })]), '')
}
/* one invoice paid in part */
{
  const g = [exp(600, { split_group: 'g' }), exp(400, { split_group: 'g', status: 'pending', paid_date: null })]
  assert.deepEqual(invoiceParts(g).get('g'), { paid: 708, total: 1180, left: 472 })
}
assert.equal(STAGES.reduce((s, [, w]) => s + w, 0), 100)
/* a thousand projects' worth of rows stays quick */
{
  const db = make({ bud_expenses: Array.from({ length: 10000 }, (_, i) => exp(10.1, { category_id: i % 2 ? 'a' : 'b' })) }),
    at = performance.now(),
    c = look(db)
  assert.equal(c.paid, 101000)
  assert.ok(performance.now() - at < 500)
}
/* the supplier import */
{
  const ours = [{ id: '1', name: 'קורל תל', vat_id: '' }, { id: '2', name: 'ע.ג. שפע', vat_id: '' }, { id: '3', name: 'שם אחר לגמרי', vat_id: '514-230101' }]
  const theirs = [{ id: 'f1', name: 'קורל - תל בע"מ', vat_number: '512676289' }, { id: 'f2', name: 'ע.ג. שפע בנין והשקעות בע״מ' }, { id: 'f3', name: 'ראיתה חברה לבניין', vat_id: '514230101' }, { id: 'f4', name: 'מאוליד בע"מ' }, { id: 'f5', name: 'מאוליד' }]
  const p = planSync(theirs, ours)
  assert.deepEqual(p.fresh.map((f) => f.id), ['f4'])
  assert.deepEqual(p.link.map((l) => [l.from.id, l.into.id]), [['f1', '1'], ['f3', '3']])
  assert.deepEqual(p.ask.map((a) => [a.from.id, a.near.map((x) => x.id)]), [['f2', ['2']]])
  // a second run finds nothing to do
  const after = [...ours.map((s, i) => ({ ...s, fin_supplier_id: ['f1', 'f2', 'f3'][i] })), { id: '4', name: 'מאוליד בע"מ', vat_id: '', fin_supplier_id: 'f4' }]
  const q = planSync(theirs, after)
  assert.deepEqual([q.fresh.length, q.link.length, q.ask.length, q.here], [0, 0, 0, 5])
  assert.ok(!sameSupplier({ name: 'א', vat_id: '' }, { name: 'ב', vat_id: '' }))
}
console.log('budget control: all passed')
