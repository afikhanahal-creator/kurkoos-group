// The money rules of the project budgets: progress, forecast, merging, partial payments, reports and the supplier import. Run: node scripts/budget-control-tests.mjs
import assert from 'node:assert/strict'
import { alertsOf, cannotMerge, control, curve, invoiceParts, mergeExpenses, portfolio, STAGES, unmerge } from '../src/pages/budget/lib/control.js'
import { basis, sum } from '../src/pages/budget/lib/calc.js'
import { buildReport, REPORTS } from '../src/pages/budget/lib/reports.js'
import { lifeline } from '../src/pages/budget/lib/evm.js'
import { byRisk, cashflow, cashTogether, insightsOf, track } from '../src/pages/budget/lib/pulse.js'
import { parseCsv, readItems } from '../src/pages/budget/lib/import.js'
import { backwards, coverSteps, gapOf, gapRows, GROW, partsOf, shortOf, SPARE, stateOf, suggest, together } from '../src/pages/budget/lib/gap.js'
import { readXlsx } from '../src/pages/budget/lib/readXlsx.js'
import { buildStyledXlsx } from '../src/pages/finance/xlsxPro.js'
import { compare } from '../src/pages/budget/lib/plan.js'
import { budgetSheets, lineNotes, projectSheets, templateSheets } from '../src/pages/budget/lib/excel.js'
import { applySync, doubles, planSync, readSuppliers, sameSupplier } from '../src/pages/budget/lib/suppliers.js'
import { adds, docOf, formOf, matchDocs, payChange, payOf, sameNo, tagChange, tagKey, theirPhones, twins, validVat, whoIs } from '../src/pages/budget/lib/docs.js'
import { commitRows, groupPages, review, sumsOf, totals, windows } from '../src/pages/budget/lib/intake.js'
import { nameTaken, projectOf, remember } from '../src/pages/budget/lib/places.js'
import { parseDay, sixWeeks } from '../src/pages/budget/lib/day.js'
import { ANIMS } from '../src/pages/budget/lib/anims.js'
import { ARTS, moment } from '../src/pages/budget/lib/moments.js'
import { weekOf } from '../src/pages/budget/lib/week.js'
import { autoAdd, bookOf, checkPhone, directory, fillPlan, importable, phoneKey, phonesOf } from '../src/pages/budget/lib/contacts.js'
import { fromParams, heavy, noSpend, SORTS, sortRows, spendBoard, toParams } from '../src/pages/budget/lib/spend.js'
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
  /* earned value of the same scenario: 45% of 5M is worth 2.25M, and it cost 2M */
  assert.deepEqual([c.evm.bac, c.evm.ev, c.evm.ac, c.evm.cv, c.evm.cpi], [5e6, 2.25e6, 2e6, 2.5e5, 1.125])
  assert.equal(c.evm.mode, 'dates')
  assert.equal(c.evm.sv, Math.round((c.evm.ev - c.evm.pv) * 100) / 100)
  assert.equal(track(c, db.bud_projects[0]).level, 'bad') // 6% over at the end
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
/* earned value: land is out, the stages' dates make the plan, and the three lines end today on the same numbers as the cards */
{
  const day = (o) => ({ planned_pct: null, planned_start: null, planned_end: null, actual_start: null, actual_end: null, ...o })
  const db = make({
    bud_categories: [{ id: 'a', name: 'ברזל', group_name: 'שלד', sort: 1 }, { id: 'b', name: 'ריצוף', group_name: 'גמר', sort: 2 }, { id: 'l', name: 'רכישת קרקע', group_name: 'קרקע, אגרות ומימון', sort: 0 }],
    bud_expenses: [exp(1e6, { category_id: 'l', paid_date: '2026-01-05' }), exp(1.2e6, { paid_date: '2026-06-10' }), exp(6e5, { paid_date: '2026-11-10' }), exp(1e5, { status: 'pending', paid_date: null, due_date: '2026-12-01' })],
    bud_stages: [day({ id: 's1', project_id: 'p', name: 'שלד', sort: 1, weight: 50, progress: 80, planned_start: '2026-01-01', planned_end: '2026-12-01', actual_start: '2026-02-01' }), day({ id: 's2', project_id: 'p', name: 'גמר', sort: 2, weight: 50, progress: 0, planned_start: '2027-01-01', planned_end: '2027-12-31' })],
  })
  db.bud_lines = [{ ...db.bud_lines[0], amount: 2e6 }, db.bud_lines[1], { ...db.bud_lines[0], id: 'l3', category_id: 'l', amount: 1e6 }]
  const p = db.bud_projects[0],
    c = look(db),
    x = c.evm
  assert.deepEqual([x.mode, x.bac, x.ac, x.open, x.ev, x.pv, x.cv, x.sv], ['stages', 4e6, 1.8e6, 1e5, 1.6e6, 2e6, -2e5, -4e5])
  assert.deepEqual([x.spi, +x.cpi.toFixed(4)], [0.8, 0.8889])
  assert.equal(x.eacByPace, 5.5e6) // land 1M + 4M / 0.8889
  for (const unit of ['month', 'week']) {
    const rows = lifeline(c, p, basis(p), TODAY, { unit }),
      now = rows.find((r) => r.at === TODAY)
    assert.deepEqual([now.pv, now.ac, now.ev], [x.pv, x.ac, x.ev])
    assert.equal(rows.at(-1).pv, x.bac)
    assert.ok(rows.every((r, i) => !i || (r.at > rows[i - 1].at && r.pv >= rows[i - 1].pv && (r.ev === null || r.ev >= rows[i - 1].ev) && (r.ac === null || r.ac >= rows[i - 1].ac))))
    assert.ok(rows.every((r) => r.at <= TODAY || (r.ac === null && r.ev === null)))
  }
  const part = lifeline(c, p, basis(p), TODAY, { from: '2026-10-01', to: '2026-11-30' })
  assert.deepEqual(part.map((r) => [r.at, r.ac]), [['2026-10-31', 1.2e6], ['2026-11-30', 1.8e6]])
  const t = track(c, p)
  // the pace sentence says the same as the chart: paid against planned, without land
  const gap = Math.round((c.evm.ac / c.evm.pv - 1) * 100),
    pace = t.dims.find((d) => d.key === 'pace').text
  assert.ok(Math.abs(gap) < 5 ? pace.includes('כמו בתוכנית') : pace.includes(`${Math.abs(gap)}% ${gap > 0 ? 'יותר' : 'פחות'}`), pace)
  assert.deepEqual(t.dims.map((d) => d.level), ['ok', 'warn', 'bad', 'ok'])
  // nothing measured is said to be unknown, never fine
  const bare = make()
  bare.bud_projects[0].start_date = bare.bud_projects[0].end_date = null
  assert.deepEqual(track(look(bare), bare.bud_projects[0]).dims.map((d) => d.level), ['ok', 'idle', 'idle', 'ok'])
  // every insight carries its number, its meaning, what to check, how sure it is and a link
  const found = insightsOf(db, p, c, TODAY, basis(p))
  for (const kind of ['cpi', 'late']) assert.ok(found.some((a) => a.kind === kind), kind)
  for (const a of found) assert.ok(a.title && a.why && a.means && a.check && ['high', 'mid', 'low'].includes(a.sure) && a.href.startsWith('/projects/p'), a.kind)
}
/* cash: every shekel stands on one month, nothing is lost and nothing is counted twice */
{
  const db = make({ bud_expenses: [exp(1e6), exp(1e5, { status: 'pending', paid_date: null, due_date: '2026-11-01' }), exp(2e5, { status: 'pending', paid_date: null, due_date: '2027-02-01' }), exp(5e4, { status: 'pending', paid_date: null, approval: 'waiting', due_date: '2027-03-01' }), exp(1e4, { status: 'pending', paid_date: null })] })
  db.bud_lines[1].planned_date = '2027-04-15'
  const p = db.bud_projects[0],
    c = look(db),
    f = cashflow(c, p, TODAY, 12, 3)
  const at = (m) => f.rows.find((r) => r.month === m)
  assert.deepEqual([at('2026-11').paid, at('2026-12').open, at('2027-02').open, at('2027-03').waiting, f.undated], [1.18e6, 1.18e5, 2.36e5, 5.9e4, 11800])
  assert.ok(at('2027-04').expected > 2.36e6 && at('2027-04').heavy)
  const all = [...f.all.values()]
  assert.equal(Math.round(sum(all, (r) => r.paid + r.open + r.waiting + r.expected) + f.undated), Math.round(c.forecast * 1.18))
  assert.equal(cashTogether([f, f]).need, f.need * 2)
  db.bud_projects[0].end_date = '2026-06-01'
  assert.deepEqual([cashflow(look({ ...db }), p, TODAY).spread, cashflow(look({ ...db }), p, TODAY).why], [false, 'past'])
}
/* insights about suppliers and money that may be left; the riskiest category comes first */
{
  const db = make({ bud_suppliers: [{ id: 's', name: 'ספק' }], bud_expenses: [1e4, 1e4, 1e4, 2e4, 2e4].map((v, i) => exp(v, { supplier_id: 's', category_id: 'b', date: `2026-0${i + 1}-01`, paid_date: `2026-0${i + 1}-01` })) })
  db.bud_lines[1].supplier_id = 's'
  db.bud_lines[1].amount = 6e4
  db.bud_controls = [{ id: 'c', project_id: 'p', category_id: 'a', final_cost: 2.5e6, near_pct: null }]
  const c = look(db),
    kinds = insightsOf(db, db.bud_projects[0], c, TODAY, basis(db.bud_projects[0])).map((a) => a.kind)
  for (const k of ['dearer', 'room', 'over']) assert.ok(kinds.includes(k), k)
  assert.ok(!kinds.includes('supplier')) // the overrun of its category already says it
  db.bud_lines.push({ ...db.bud_lines[1], id: 'l9', supplier_id: null, amount: 1e5 })
  const more = look({ ...db })
  assert.ok(insightsOf(db, db.bud_projects[0], more, TODAY, basis(db.bud_projects[0])).some((a) => a.kind === 'supplier'))
  assert.equal(byRisk(c)[0].id, 'b')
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
  // a second run only completes the company number of the first
  const after = [...ours.map((s, i) => ({ ...s, fin_supplier_id: ['f1', 'f2', 'f3'][i] })), { id: '4', name: 'מאוליד בע"מ', vat_id: '', fin_supplier_id: 'f4' }]
  const q = planSync(theirs, after)
  assert.deepEqual([q.fresh.length, q.link.length, q.ask.length, q.here], [0, 1, 0, 5])
  assert.ok(!sameSupplier({ name: 'א', vat_id: '' }, { name: 'ב', vat_id: '' }))
}
/* who is only on an approved invoice is offered too, is never connected to a card, and is not offered again once it is here */
{
  const loose = [{ id: 'doc:333000111', name: 'סטודיו כלשהו', vat_id: '333000111', phone: '03-5550000', loose: true }, { id: 'doc:שרברבלדוגמה', name: 'שרברב לדוגמה', loose: true }]
  const ours = [{ id: '1', name: 'שרברב לדוגמה בע"מ', vat_id: '', phone: '' }]
  const p = planSync(loose, ours),
    r = applySync(p, ours, { make: () => ({ id: 'n1', created_at: '' }) })
  assert.deepEqual(p.fresh.map((f) => f.id), ['doc:333000111'])
  assert.deepEqual(r.rows.map((x) => [x.name, x.vat_id, x.phone, x.fin_supplier_id]), [['סטודיו כלשהו', '333000111', '03-5550000', null]])
  assert.ok(r.changes.every((x) => !('fin_supplier_id' in x.c)))
  const q = planSync(loose, [...ours, ...r.rows])
  assert.deepEqual([q.fresh.length, q.ask.length, q.here], [0, 0, 2])
  assert.ok(applySync(q, [...ours, ...r.rows], { make: () => ({}) }).changes.every((x) => !('fin_supplier_id' in x.c)))
}
/* a supplier that was approved or paid in the finance system enters by itself, once. A similar name and a card nobody approved wait for a person */
{
  const dir = directory(
    [
      { id: 'a', name: 'ספק מאושר בע"מ', status: 'active', vat_id: '511111111', phone: '03-5550001' },
      { id: 'b', name: 'נגריית הבדיקה', status: 'pending' },
      { id: 'c', name: 'זגג שרק הוצע', status: 'pending' },
      { id: 'd', name: 'אינסטלטור דוגמה צפון בע"מ', status: 'active' },
      { id: 'e', name: 'כבר כאן', status: 'active' },
      { id: 'g', name: 'נמחק כאן', status: 'active' },
    ],
    [
      { id: 'd1', supplier_id: 'b', supplier_name: 'נגריית הבדיקה', date: '2026-01-01' },
      { id: 'd2', supplier_id: null, supplier_name: 'בלי כרטיס', supplier_vat_id: '522222222', phone: '04-5550002', date: '2026-01-02' },
    ],
  )
  const ours = [{ id: '1', name: 'אינסטלטור דוגמה', vat_id: '' }, { id: '2', name: 'כבר כאן', vat_id: '', fin_supplier_id: 'e' }]
  let k = 0
  const make = () => ({ id: `n${++k}`, created_at: '' })
  const r = autoAdd(dir, ours, new Set(['g']), make)
  assert.deepEqual(r.rows.map((x) => [x.name, x.fin_supplier_id, x.vat_id, x.phone]), [['ספק מאושר בע"מ', 'a', '511111111', '03-5550001'], ['נגריית הבדיקה', 'b', '', ''], ['בלי כרטיס', null, '522222222', '04-5550002']])
  assert.deepEqual(r.ids, ['a', 'b', 'doc:522222222'])
  assert.equal(autoAdd(dir, [...ours, ...r.rows], new Set(['g']), make).rows.length, 0) // the second time there is nothing to add
  assert.deepEqual(importable(dir).map((x) => x.id), ['a', 'b', 'c', 'd', 'e', 'g', 'doc:522222222']) // the import screen still offers everyone
}
/* running it again and again never doubles anyone, from the finance system or from a file */
{
  let k = 0
  const make = () => ({ id: `n${++k}`, created_at: '' })
  const run = (list, ours, o = {}) => {
    const plan = planSync(list, ours, o),
      r = applySync(plan, ours, { ...o, make })
    return { plan, r, ours: [...ours.map((s) => ({ ...s, ...r.changes.find((c) => c.s.id === s.id)?.c })), ...r.rows] }
  }
  const books = [{ id: 'f1', name: 'אלפא צבעים בע"מ', vat_id: '511111118' }, { id: 'f2', name: 'בטא זכוכית', phone: '050-1234567' }, { id: 'f3', name: 'זכוכית השרון', phone: '+972501234567' }, { id: 'f4', name: 'משה כהן', vat_id: '11111111' }, { id: 'f5', name: 'משה כהן', vat_id: '22222222' }]
  const one = run(books, [{ id: '1', name: 'אלפא צבעים', vat_id: '', phone: '', email: '' }], { answer: { f3: 'new:f2', f5: 'new' } })
  assert.deepEqual(one.plan.fresh.map((f) => f.id), ['f2', 'f4'])
  assert.deepEqual(one.plan.ask.map((a) => a.from.id), ['f3', 'f5'])
  assert.deepEqual(one.ours.map((s) => s.name), ['אלפא צבעים', 'בטא זכוכית', 'משה כהן', 'משה כהן (22222222)']) // a name is kept once
  assert.deepEqual([one.ours[0].fin_supplier_id, one.ours[0].vat_id, one.r.skip], ['f1', '511111118', ['f3']])
  const two = run(books, one.ours, { skip: new Set(one.r.skip) })
  assert.deepEqual([two.plan.fresh.length, two.plan.ask.length, two.r.rows.length, two.r.changes.length], [0, 0, 0, 0])
  // the finance system got a phone number later; it arrives, and what is written here stays
  const later = run([{ ...books[0], phone: '03-5555555', name: 'שם חדש' }, ...books.slice(1)], one.ours, { skip: new Set(['f3']) })
  assert.deepEqual(later.r.changes.map((c) => c.c), [{ phone: '03-5555555' }])
  // the record we were connected to was merged there into another one
  const moved = run([{ id: 'f9', name: 'אלפא צבעים וגבס' }], [{ id: '1', name: 'אלפא צבעים', vat_id: '', fin_supplier_id: 'f1' }], { answer: { f9: '1' } })
  assert.deepEqual([moved.plan.fresh.length, moved.ours[0].fin_supplier_id, moved.r.skip], [0, 'f9', []])
  // a file of the accounting program: a title above the headers, a lost zero, a total, the same company twice
  const file = readSuppliers(parseCsv('דוח ספקים,,,\nמפתח,שם חשבון,ח.פ. / עוסק מורשה,טלפון נייד,דוא"ל\n10,"אלפא צבעים בע""מ",511111118,501112222,a@b.co\n11,גמא חשמל,57799793,,\n12,גמא חשמל בעמ,,031234567,\n,סה"כ,,,\n'))
  assert.deepEqual(file.map((f) => [f.name, f.vat_id, f.phone, f.email]), [['אלפא צבעים בע"מ', '511111118', '0501112222', 'a@b.co'], ['גמא חשמל', '057799793', '', ''], ['גמא חשמל בעמ', '', '031234567', '']])
  const up = run(file, one.ours, { file: true })
  assert.deepEqual([up.r.rows.map((r) => [r.name, r.phone, r.fin_supplier_id]), up.r.changes.map((c) => c.c), up.plan.twice], [[['גמא חשמל', '031234567', null]], [{ phone: '0501112222', email: 'a@b.co' }], 1])
  const again = run(file, up.ours, { file: true })
  assert.deepEqual([again.r.rows.length, again.r.changes.length, again.plan.ask.length], [0, 0, 0])
  // and when it shows up in the finance system too, it is connected and not added
  const both = run([...books, { id: 'f7', name: 'גמא חשמל', vat_id: '57799793' }], up.ours, { skip: new Set(['f3']) })
  assert.deepEqual([both.r.rows.length, both.r.changes.map((c) => c.c.fin_supplier_id)], [0, ['f7']])
  assert.deepEqual(readSuppliers([['קטגוריה', 'סכום'], ['ברזל', 5]]), [])
  assert.equal(doubles([{ id: 'a', name: 'דנה אינסטלציה' }, { id: 'b', name: 'דנה עבודות אינסטלציה' }, { id: 'c', name: 'רמי אינסטלציה' }]).length, 1)
}
{
  // every action answers with an animation that exists, and only what is worth it gets the big card
  for (const a of ARTS) assert.ok(ANIMS[a]?.().layers.length, a)
  // the player writes into the data, so nothing may be shared between two parts of it or between two plays
  for (const a of ARTS) {
    const seen = new Set(), walk = (x) => {
      if (!x || typeof x !== 'object') return
      if ('ty' in x) assert.ok(!seen.has(x), `${a}: shared part`), seen.add(x)
      Object.values(x).forEach(walk)
    }
    walk(ANIMS[a]()), walk(ANIMS[a]())
  }
  const open = { status: 'pending' }, paid = { status: 'paid' }
  for (const [m, art, big] of [
    [moment('add', 'bud_expenses', [paid]), 'paid', true],
    [moment('add', 'bud_expenses', [open, paid]), 'add', true],
    [moment('add', 'bud_projects', [{}]), 'house', true],
    [moment('add', 'bud_lines', [{}]), 'add'],
    [moment('edit', 'bud_expenses', { notes: 'x' }), 'save'],
    [moment('edit', 'bud_expenses', paid), 'paid', true],
    [moment('edit', 'bud_stages', { progress: 100 }), 'house', true],
    [moment('edit', 'bud_reminders', { done: true }), 'approve'],
    [moment('replace', 'bud_expenses', [paid, open], [open]), 'paid', true],
    [moment('replace', 'bud_expenses', [paid, paid], [paid]), 'divide', true],
    [moment('replace', 'bud_expenses', [paid], [paid, paid]), 'merge', true],
    [moment('remove', 'bud_projects'), 'remove'],
  ]) {
    assert.deepEqual([m.art, m.big], [art, big])
    assert.ok(ARTS.includes(m.art))
  }
}
/* the weekly card: Sunday to Saturday, VAT included, and a late payment still has to leave */
{
  const open = { status: 'pending', paid_date: null }
  const w = weekOf([
    exp(100, { ...open, due_date: '2026-12-01' }),
    exp(200, { ...open, due_date: '2026-12-13' }),
    exp(300, { ...open, due_date: '2026-12-19' }),
    exp(400, { ...open, due_date: '2026-12-20' }),
    exp(500, { ...open, approval: 'cancelled', due_date: '2026-12-17' }),
    exp(600, { paid_date: '2026-12-14' }),
    exp(700, { paid_date: '2026-12-12' }),
  ], TODAY)
  assert.deepEqual([w.from, w.to, w.days.length], ['2026-12-13', '2026-12-19', 7])
  assert.deepEqual([w.due, w.late, w.lateCount, w.paid, w.next], [708, 354, 2, 708, null])
  assert.deepEqual(w.days.map((d) => d.due), [236, 0, 0, 0, 0, 0, 354])
  assert.equal(w.days.find((d) => d.now).day, TODAY)
  /* a Sunday opens its own week and a Saturday closes it */
  assert.equal(weekOf([], '2026-12-13').from, '2026-12-13')
  assert.equal(weekOf([], '2026-12-19').from, '2026-12-13')
  /* nothing to pay this week: the card names the payment after it */
  assert.equal(weekOf([exp(1, { ...open, due_date: '2027-01-09' }), exp(2, { ...open, due_date: '2026-12-25' })], TODAY).next.due_date, '2026-12-25')
}
/* ---------- a date typed by a person, and the month in the calendar ---------- */
{
  for (const [typed, day] of [['5.3.26', '2026-03-05'], ['05/03/2026', '2026-03-05'], ['5-3', '2026-03-05'], ['05032026', '2026-03-05'], ['29.2.28', '2028-02-29'], ['31.2.26', null], ['5.13.26', null], ['', null]]) assert.equal(parseDay(typed, '2026-12-17'), day, typed)
  assert.deepEqual([sixWeeks('2026-12')[0][0], sixWeeks('2026-12').flat().length, sixWeeks('2026-02')[0][0]], ['2026-11-29', 42, '2026-02-01'])
}
/* ---------- what was spent outside the budget, and closing it ---------- */
{
  const cat = (id, name) => ({ id, name, group_name: 'כללי', sort: 5 })
  const db = make({ bud_expenses: [exp(1000, { category_id: 'c' }), exp(2.5e6, { category_id: 'b' }), exp(100)] })
  db.bud_categories.push(cat('c', 'מודד'))
  db.bud_lines[0].amount = 2.9e6 // 100,000 were never divided
  const p = db.bud_projects[0],
    c = look(db),
    rows = gapRows(c)
  assert.deepEqual(rows.map((r) => [r.id, gapOf(r), stateOf(r)]), [['b', 5e5, 'over'], ['c', 1000, 'unplanned']])
  const x = partsOf(c)
  assert.deepEqual(x, { gap: 501000, inside: 2000100, ahead: 2899900, spare: 1e5 })
  /* divided + never divided is the whole budget; what is outside it is on top */
  assert.equal(x.inside + x.ahead + x.spare, p.budget)
  const picks = suggest(rows, c, p)
  assert.deepEqual(picks.map((k) => [k.id, k.from]), [['b', 'a'], ['c', SPARE]])
  assert.equal(shortOf(picks, c, p).size, 0)
  assert.equal(shortOf([{ id: 'b', amount: 5e5, from: SPARE }], c, p).get(SPARE), 4e5)
  const line = (category_id, amount, title, notes) => ({ ...db.bud_lines[0], id: `n${category_id}`, category_id, amount, title, notes })
  const apply = (picked) => {
    const s = coverSteps(picked, c, p, line),
      to = new Map(s.amounts.map((a) => [a.id, a.now]))
    return look({ ...db, bud_projects: [{ ...p, budget: s.budget?.now ?? p.budget }], bud_lines: [...db.bud_lines.map((l) => ({ ...l, amount: to.get(l.id) ?? l.amount })), ...s.fresh] })
  }
  const done = apply(picks)
  assert.deepEqual([gapRows(done).length, done.budget, done.unallocated, done.allocated], [0, 5e6, 99000, 4901000])
  /* a bigger budget grows by exactly what was added, and nothing else moves */
  const grown = apply(picks.map((k) => ({ ...k, from: GROW })))
  assert.deepEqual([gapRows(grown).length, grown.budget, grown.unallocated], [0, 5501000, 1e5])
  /* nothing divided yet: there is no gap to speak of */
  assert.equal(gapRows(look({ ...db, bud_lines: [] })).length, 0)
  /* a failure in the middle leaves nothing behind */
  const log = [],
    step = (k, bad) => [async () => { if (bad) throw new Error('x'); log.push(`+${k}`) }, async () => void log.push(`-${k}`)]
  await assert.rejects(together([step(1), step(2), step(3, true)]))
  await together(backwards([step('a'), step('b')]))
  assert.deepEqual(log, ['+1', '+2', '-2', '-1', '-b', '-a'])
}
/* ---------- the budget file: out, changed by a person, and back ---------- */
{
  const db = make({ bud_expenses: [exp(1000, { category_id: 'c' })], bud_suppliers: [{ id: 's', name: 'ספק א' }] })
  db.bud_categories.push({ id: 'c', name: 'מודד', group_name: 'כללי', sort: 5 })
  db.bud_units = [{ id: 'u', project_id: 'p', name: 'דירות', quantity: 3 }]
  db.bud_lines.push({ id: 'l3', project_id: 'p', category_id: 'b', unit_id: 'u', supplier_id: 's', amount: 1000, title: 'מטבח', qty: null, unit_price: null, planned_date: '2027-02-01', notes: 'לבדוק' })
  const c = look(db),
    sheets = budgetSheets(db, db.bud_projects[0], c, TODAY),
    made = buildStyledXlsx(sheets),
    values = await readXlsx(await new Blob([made]).arrayBuffer()) // a real file, written and read
  assert.deepEqual(sheets.map((s) => s.name), ['תקציב', 'תקציב מול ביצוע', 'מחוץ לתקציב'])
  const back = readItems(values, TODAY).lines
  assert.deepEqual(back.map((l) => [l.category, l.title, l.amount, l.planned_date, l.supplier]), [['ברזל', '', 3e6, null, ''], ['ריצוף', '', 2e6, null, ''], ['ריצוף', 'מטבח', 3000, '2027-02-01', 'ספק א']])
  /* the VAT stands beside every sum, and the figures on top follow the table */
  const at = (rows, name) => rows.find((r) => r[1] === name && !r[2]),
    headers = values.find((r) => r[1] === 'קטגוריה')
  assert.deepEqual([headers.slice(6, 9), at(values, 'ברזל').slice(6, 9)], [['סכום', 'מע״מ', 'כולל מע״מ'], [3e6, 540000, 3540000]])
  const plain = (sh) => sh.rows.map((r) => r.cells.map((x) => x?.v ?? '')),
    cards = plain(sheets[0])
  assert.deepEqual([cards[3].filter(Boolean), cards[4].filter((v) => v !== '')], [['תקציב הפרויקט', 'חולק לקטגוריות', 'נשאר לחלק', 'מע״מ 18%', 'סה״כ כולל מע״מ'], [5e6, 5003000, -3000, 900540, 5903540]])
  assert.equal(sheets[0].rows[4].cells[2].f, 'A5-B5')
  /* a budget written with VAT: the VAT inside the sum and the sum before it, and the file still comes back as it was typed */
  const inside = budgetSheets(db, { ...db.bud_projects[0], budget_vat: 'incl' }, c, TODAY)[0],
    insideRows = plain(inside)
  assert.deepEqual([insideRows.find((r) => r[1] === 'קטגוריה').slice(6, 9), at(insideRows, 'ברזל').slice(6, 9)], [['סכום', 'מתוכו מע״מ', 'לפני מע״מ'], [3e6, 457627.12, 2542372.88]])
  assert.deepEqual(readItems(insideRows, TODAY).lines.map((l) => l.amount), [3e6, 2e6, 3000])
  const here = c.rows.map((r) => ({ name: r.name, lines: r.lines.map((l) => ({ ...l, total: l.unit_id ? l.amount * 3 : l.amount, supplier: l.supplier_id ? 'ספק א' : '', notes: lineNotes(l, l.unit_id && c.units[0]) })) }))
  assert.ok(compare(here, back, 'replace').every((r) => r.kind === 'same'))
  const edited = readItems([['קטגוריה', 'תיאור', 'כמות', 'מחיר ליחידה', 'סכום'], ['ברזל', '', 10, 250.5, null], ['גינון', '', '', '', 400], ['חשמל', '', '', '', 'לבדוק'], ['סה״כ', '', '', '', 2905]], TODAY)
  assert.deepEqual([edited.lines.map((l) => [l.category, l.amount, l.unit_price]), edited.skipped.length], [[['ברזל', 2505, 250.5], ['גינון', 400, null]], 1])
  const kinds = (mode) => Object.fromEntries(compare(here, edited.lines, mode).map((r) => [r.name, [r.kind, r.now]]))
  assert.deepEqual(kinds('update'), { ברזל: ['changed', 2505], גינון: ['new', 400] })
  assert.deepEqual(kinds('replace'), { ברזל: ['changed', 2505], גינון: ['new', 400], ריצוף: ['gone', 0] })
  assert.deepEqual(kinds('add'), { ברזל: ['changed', 3002505], גינון: ['new', 400] })
  /* an empty template is a file with nothing to load, and no row in it is a mistake */
  assert.deepEqual(readItems(templateSheets([{ name: 'ברזל', group: 'שלד' }], db.bud_projects[0])[0].rows.map((r) => r.cells.map((x) => x.v)), TODAY), { items: [], lines: [], skipped: [] })
}
/* ---------- documents: which invoice belongs to which expense, and what is never entered twice ---------- */
{
  const sup = [{ id: 's', name: 'שפע בנין', vat_id: '514072156', phone: '', email: '', fin_supplier_id: 'f1' }, { id: 't', name: 'חוסאם', vat_id: '', phone: '03-1111111', email: '', fin_supplier_id: null }]
  const es = [exp(180000, { id: 'x1', supplier_id: 's', date: '2026-12-15', paid_date: '2026-12-15' }), exp(2000, { id: 'x2', supplier_id: 't', date: '2026-03-10', paid_date: '2026-03-10' }), exp(2000, { id: 'x3', supplier_id: 't', date: '2026-11-15', paid_date: '2026-11-15' })]
  const doc = (id, x) => ({ id, status: 'approved', duplicate_of: null, supplier_id: null, doc_type: 'invoice', supplier_name: '', supplier_vat_id: '', doc_number: '', issue_date: '2026-12-03', payment_date: null, total_amount: 0, ...x })
  const docs = [
    doc('d1', { supplier_id: 'f1', supplier_name: 'שם אחר לגמרי', doc_number: '01483', total_amount: 212400 }),
    doc('d2', { supplier_name: 'חוסאם בע"מ', doc_number: '02/027861', issue_date: '2026-11-16', total_amount: 2360, status: 'review' }),
    doc('d3', { supplier_id: 'f1', doc_number: '9', total_amount: 212400, issue_date: '2026-05-01' }), // the same sum, months away
    doc('d4', { supplier_name: 'מישהו אחר', total_amount: 2360 }),
    doc('d5', { supplier_id: 'f1', total_amount: 212400, duplicate_of: 'd1' }),
    doc('d6', { supplier_id: 'f1', total_amount: 212400, doc_type: 'credit' }), // money back is not the payment
  ]
  const m = matchDocs(docs, es, sup, new Set())
  assert.deepEqual(m.map((x) => [x.d.id, x.e.id]).sort(), [['d1', 'x1'], ['d2', 'x3']])
  assert.equal(m.find((x) => x.d.id === 'd2').d.waiting, true)
  assert.deepEqual(tagChange(m.find((x) => x.d.id === 'd1'), TODAY), { fin_document_id: 'd1', invoice_no: '01483' })
  assert.equal(matchDocs(docs, es, sup, new Set(['d1'])).length, 1)
  assert.equal(matchDocs(docs, es, sup, new Set(), new Set([tagKey(m[0].d, m[0].e)])).length, 1) // "not this one" is remembered
  assert.equal(matchDocs(docs, es.map((e) => ({ ...e, fin_document_id: 'other' })), sup, new Set()).length, 0)
  // one document is one expense, even when two of the same sum are near it
  assert.equal(matchDocs([docs[0]], [es[0], { ...es[0], id: 'x9' }], sup, new Set()).length, 1)

  assert.ok(sameNo('02/027861', '2027861') && sameNo('INV-7', 'inv7') && !sameNo('', '') && !sameNo('12', '13'))
  const t = (x) => twins({ supplier_id: 't', invoice_no: '', gross: 2360, date: '2026-11-18', ...x }, es).map((y) => y.e.id)
  assert.deepEqual([t({}), t({ date: '2026-11-30' }), t({ gross: 2361.5 }), t({ supplier_id: null }), t({ supplier_id: 's' })], [['x3'], [], [], [], []])
  const numbered = [{ ...es[2], invoice_no: '77' }, { ...es[2], id: 'gone', approval: 'cancelled' }]
  assert.equal(twins({ supplier_id: 't', invoice_no: '78', gross: 2360, date: '2026-11-15' }, numbered).length, 0) // another number is another invoice
  assert.equal(twins({ supplier_id: 't', invoice_no: '077', gross: 5, date: '2025-01-01' }, numbered)[0].number, true)
  assert.equal(docOf(docs[5]).gross, -212400)

  assert.equal(whoIs({ name: 'חברה בשם אחר', vat_id: '514072156' }, sup).id, 's')
  assert.equal(whoIs({ name: 'שפע בנין', vat_id: '512457490' }, sup).id, null) // the same name with another company number
  assert.deepEqual(whoIs({ name: 'חוסאם מדידות', vat_id: '' }, sup).near.map((x) => x.id), ['t'])
  assert.deepEqual(adds({ name: 'x', vat_id: '514763366', phone: '09-7990140', email: 'a@b.co' }, sup[1]), { vat_id: '514763366', email: 'a@b.co' }) // the phone that is there stays
  assert.deepEqual(adds({ name: 'x', vat_id: '512457490', phone: '09-7990140' }, sup[0]), {})

  assert.deepEqual(formOf({ gross: 118, vat: 18, net: 100 }), { mode: 'excl', amount: '100', gross: 118 })
  assert.deepEqual(formOf({ gross: 118, vat: 18, credit: true }), { mode: 'excl', amount: '-100', gross: -118 })
  assert.deepEqual([formOf({ gross: 50, vat: 0 }).mode, formOf({ gross: 50, vat: null }).mode, formOf({ gross: null, net: 5 }).amount], ['exempt', 'incl', '5'])
  assert.deepEqual([validVat('51-4072156'), validVat('514072157'), validVat('59591412'), validVat('')], ['514072156', '', '059591412', ''])
  assert.equal(theirPhones('03-1234567, 054-0000003', ['+972 3 1234567']), '054-0000003')
}

/* ---------- the workbook of a project: the same sheets for every project, and the figures of the screens ---------- */
{
  const db = make({ bud_expenses: [exp(1000, { category_id: 'c' }), exp(500, { category_id: 'b', status: 'pending', due_date: '2027-01-01' })], bud_suppliers: [{ id: 's', name: 'ספק א' }] })
  db.bud_categories.push({ id: 'c', name: 'מודד', group_name: 'כללי', sort: 5 })
  const p = db.bud_projects[0],
    c = look(db),
    one = projectSheets(db, [p], TODAY),
    two = projectSheets(db, [p, { ...p, id: 'q', name: 'פרויקט ריק' }], TODAY),
    names = ['תקציב משוער', 'תקציב מול ביצוע', 'פירוט התקציב', 'הוצאות', 'לפי ספקים', 'תשלומים קרובים'],
    row = (sheet, word) => sheet.rows.findLast((r) => r.cells[0]?.v === word).cells.map((x) => x?.v)
  assert.deepEqual([one.map((s) => s.name), two.map((s) => s.name)], [names, names])
  assert.deepEqual([row(one[0], 'סה״כ חולק לקטגוריות')[1], row(one[0], 'סה״כ חולק לקטגוריות')[4], row(one[0], 'תקציב הפרויקט')[1]], [c.allocated, c.used, c.budget])
  assert.deepEqual([row(one[1], 'סה״כ')[2], row(one[1], 'סה״כ')[9]], [c.allocated, c.gross])
  assert.equal(row(one[3], 'סה״כ')[6], c.gross)
  /* the VAT of the budget stands in the first sheet and in the detail, and adds up to the same figure */
  assert.deepEqual([row(one[0], 'סה״כ חולק לקטגוריות').slice(9, 11), row(one[2], 'סה״כ').slice(7, 9)], [[c.allocated * 0.18, c.allocated * 1.18], [c.allocated * 0.18, c.allocated * 1.18]])
  assert.equal(row(one[4], 'סה״כ')[5], c.gross)
  /* the bar of a group is red only when the group went over, whatever colour the group itself got */
  {
    const bars = (net) => { const w = make({ bud_expenses: [exp(net, { category_id: 'b' })] }), planned = w.bud_lines.filter((l) => l.category_id === 'b').reduce((t, l) => t + l.amount, 0); return [planned, projectSheets(w, [w.bud_projects[0]], TODAY)[0].rows.find((r) => r.cells[0]?.v === 'סה״כ גמר').cells[7].color] }
    const planned = bars(1)[0]
    assert.deepEqual([bars(planned)[1], bars(planned + 500)[1], bars(1)[1]], ['#D9A516', '#A90B0C', '#2F9E6B'])
  }
  /* an expense that waits for approval gets a column of its own, only when there is one, so that a row adds up to its total */
  {
    const w = make({ bud_expenses: [exp(1000, { category_id: 'b' }), exp(400, { category_id: 'b', status: 'pending', approval: 'waiting' })] }),
      s = projectSheets(w, [w.bud_projects[0]], TODAY)[1],
      t = row(s, 'סה״כ'),
      has = (x) => x.rows.some((r) => r.cells.some((y) => y?.v === 'ממתין לאישור'))
    assert.deepEqual([has(s), has(one[1]), t[5], t[3] + t[4] + t[5] + t[9]], [true, false, 400, t[10]])
  }
  assert.equal(row(two[0], 'סה״כ חולק לקטגוריות')[1], c.allocated) // an empty project adds nothing
  assert.ok((await readXlsx(await new Blob([buildStyledXlsx(two)]).arrayBuffer())).length > 5)
}
/* ---------- spending by supplier and by category: one set of rows behind every number ---------- */
{
  const db = make({
    bud_suppliers: [{ id: 's1', name: 'ברק', phone: '050-1234567' }, { id: 's2', name: 'אלון', phone: '' }, { id: 's3', name: 'גל', phone: '' }],
    bud_expenses: [
      exp(1000, { supplier_id: 's1' }),
      exp(500, { supplier_id: 's1', category_id: 'b', status: 'pending', paid_date: null, due_date: '2026-12-01' }),
      exp(3000, { supplier_id: 's2', paid_date: '2026-12-05' }),
      exp(200),
      exp(999, { supplier_id: 's1', approval: 'cancelled' }),
      exp(70, { supplier_id: 's2', status: 'pending', paid_date: null, approval: 'waiting' }),
    ],
  })
  const look2 = (by, f = {}, o = {}) => spendBoard(db, by, { ...noSpend, ...f }, { today: TODAY, ...o }),
    ids = (b) => b.rows.map((r) => r.id)
  const all = look2('supplier')
  assert.deepEqual(ids(all), ['s2', 's1', '', 's3']) // the biggest first; who has nothing is last
  assert.deepEqual([all.sum.total, all.sum.paid, all.sum.open, all.sum.waiting, all.sum.count], [4770, 4200, 500, 70, 5])
  const of = (rows) => rows.reduce((n, r) => n + r.total, 0)
  for (const f of [{}, { status: 'paid' }, { project: 'p' }, { from: '2026-12-01' }, { min: 1200 }, { show: 'debt' }, { status: 'late' }, { group: db.bud_categories[0].group_name }])
    for (const by of ['supplier', 'category']) {
      const b = look2(by, f)
      assert.ok(Math.abs(of(b.rows) - b.sum.total) < 0.01 && Math.abs(of(b.mine) - b.sum.total) < 0.01 && Math.abs(of(b.others) - b.sum.total) < 0.01, `${by} ${JSON.stringify(f)}`)
    }
  assert.equal(look2('supplier').sum.total, look2('category').sum.total)
  assert.deepEqual([look2('supplier').sum.planned, look2('supplier').rows.find((r) => !r.id).planned], [0, 0]) // budget lines that name no supplier
  assert.deepEqual(ids(look2('supplier', { sort: 'total' })), ['', 's1', 's2', 's3']) // low to high still keeps the empty ones at the end
  assert.deepEqual(ids(look2('supplier', { sort: 'name' })), ['s2', 's1', 's3', ''])
  assert.deepEqual(ids(look2('supplier', { sort: '-name' })), ['s3', 's1', 's2', ''])
  assert.deepEqual(ids(look2('supplier', { status: 'late' })), ['s1'])
  assert.deepEqual(ids(look2('supplier', { show: 'nophone' })), ['s2', 's3'])
  assert.deepEqual(ids(look2('supplier', {}, { q: '050-12' })), ['s1'])
  assert.deepEqual(ids(look2('supplier', { category: 'b' })), ['s1'])
  for (const f of [{}, { status: 'open' }, { category: 'b' }]) assert.ok(Math.abs(sum(look2('supplier', f).items, (e) => e.net) - look2('supplier', f).sum.total) < 0.01) // the list of expenses is the number
  /* a chosen supplier stays beside the others in its own chart, and narrows the other chart */
  const one = look2('supplier', { supplier: 's1' })
  assert.deepEqual([one.rows.length, one.mine.length, one.others.map((r) => [r.id, r.total])], [1, 3, [['a', 1000], ['b', 500]]])
  assert.deepEqual(look2('supplier', { category: 'b' }).others.map((r) => r.total), look2('supplier').others.map((r) => r.total)) // and its own choice does not change the rest of it
  /* the page of the project and this page say the same about every category */
  const cats = look2('category'),
    c = look(db)
  for (const r of c.rows) assert.deepEqual([cats.rows.find((x) => x.id === r.id).planned, cats.rows.find((x) => x.id === r.id).paid], [r.planned, r.paid])
  assert.equal(look2('supplier', {}, { withVat: true }).sum.total, look2('supplier').sum.gross)
  /* one project over its budget is not hidden by another that has room */
  const two = make({ bud_projects: [db.bud_projects[0], { ...db.bud_projects[0], id: 'p2' }], bud_lines: [{ id: 'x', project_id: 'p', category_id: 'a', unit_id: null, amount: 100 }, { id: 'y', project_id: 'p2', category_id: 'a', unit_id: null, amount: 900 }], bud_expenses: [exp(150)] })
  assert.equal(spendBoard(two, 'category', noSpend, { today: TODAY }).rows.find((r) => r.id === 'a').over, 50)
  /* every order works in both directions, and the address keeps the filters */
  for (const { id } of SORTS) assert.equal(sortRows(all.rows, id).length, 4)
  const f = { ...noSpend, project: 'p', min: 0, sort: 'name', from: '2026-01-01' },
    link = new URLSearchParams(toParams(f))
  assert.deepEqual(fromParams((k) => link.get(k), 'supplier'), f)
  assert.deepEqual(fromParams((k) => ({ sort: 'nope', status: 'x', from: 'y', min: 'z' })[k] ?? null, 'supplier'), noSpend)
  assert.equal(heavy([1, 2]), null)
  assert.equal(heavy([100, 50, 5, 5, 5, 5, 5].map((total) => ({ total }))).n, 2)
}
/* ---------- how to reach a supplier, from the finance system ---------- */
{
  assert.equal(phoneKey('+972-50-1234567'), phoneKey('0501234567'))
  assert.deepEqual(phonesOf('0502511090, 09-7443201'), ['0502511090', '09-7443201'])
  const doc = (id, name, phone, x = {}) => ({ supplier_id: id, supplier_name: name, supplier_vat_id: '', phone, mail: '', date: '2026-11-01', ...x })
  const dir = directory(
    [
      { id: 'f1', name: 'ברק בע״מ', vat_id: '511111111', phone: '03-1111111' },
      { id: 'f2', name: 'אלון', vat_number: '522222222' },
      { id: 'f3', name: 'גל' },
      { id: 'f4', name: 'החברה שלנו', vat_id: '533333333' },
    ],
    [doc('f1', 'ברק', '03-1111111'), doc('f1', 'ברק', '052-7777777'), doc('f2', 'אלון', '09-2222222', { mail: 'sender@invoice-one.com' }), doc('f2', 'אלון', '09-2222222', { mail: 'alon@alon.co.il' }), doc('f2', 'אלון', '09-9999999', { date: '2026-12-01' }), doc('f3', 'גל', '050-0000001'), doc(null, 'דנה', '054-4444444')],
    [{ id: 'b', name: 'החברה שלנו', vat_id: '533333333', phone: '0500000001', email: 'office@ours.co.il' }],
  )
  const by = Object.fromEntries(dir.list.map((f) => [f.id, f]))
  assert.deepEqual([by.f1.phone, by.f1.more], ['03-1111111', ['052-7777777']]) // the card first, the rest beside it
  assert.deepEqual([by.f2.phone, by.f2.email], ['09-2222222', 'alon@alon.co.il']) // what repeats, and never the service that sent the invoice
  assert.equal(by.f3.phone, '') // our own number on their invoice is the customer's
  assert.equal(by.f4.phone, '0500000001')
  const s = (id, name, x = {}) => ({ id, name, phone: '', email: '', vat_id: '', fin_supplier_id: null, ...x })
  const ours = [s('1', 'ברק'), s('2', 'משהו אחר', { vat_id: '522222222', phone: '08-5555555' }), s('3', 'דנה'), s('4', 'ברקת'), s('5', 'ברק', { vat_id: '599999999' })]
  const plan = fillPlan(dir, ours)
  assert.deepEqual(plan.map(({ s: x, c }) => [x.id, c]), [
    ['1', { phone: '03-1111111', vat_id: '511111111', fin_supplier_id: 'f1' }],
    ['2', { email: 'alon@alon.co.il', fin_supplier_id: 'f2' }], // the number that is written stays
    ['3', { phone: '054-4444444' }],
  ]) // a similar name, or the same name with another company number, is not filled
  assert.deepEqual(fillPlan(dir, [s('3', 'דנה')], new Set(['fill:3:phone'])), []) // emptied by a person: stays empty
  assert.deepEqual(checkPhone(ours[1], bookOf(ours[1], dir)), { other: '09-2222222' })
  assert.deepEqual(checkPhone({ phone: '+972 3 1111111' }, by.f1), { same: true })
}

/* a similar name is joined by itself only when an invoice there is the same day and sum as an expense here */
{
  const bill = (id, total, x = {}) => ({ supplier_id: id, supplier_name: '', date: '2026-11-10', pay: '2026-11-10', total, ...x })
  const cards = [{ id: 'k1', name: 'צבעי הגליל שיווק בע״מ', vat_id: '544444444', phone: '04-1111111' }, { id: 'k2', name: 'צבעי הגליל צפון' }]
  const s = (id, name, x = {}) => ({ id, name, phone: '', email: '', vat_id: '', fin_supplier_id: null, ...x })
  const ours = [s('1', 'צבעי הגליל'), s('2', 'צבעי הגליל חיפה')]
  const dir = directory(cards, [bill('k1', '1180.00')])
  assert.deepEqual(fillPlan(dir, ours), []) // the name alone: nothing
  assert.deepEqual(fillPlan(dir, ours, new Set(), [exp(1000, { supplier_id: '1' })]).map(({ s: x, c }) => [x.id, c]), [['1', { phone: '04-1111111', vat_id: '544444444', fin_supplier_id: 'k1' }]])
  assert.deepEqual(fillPlan(dir, ours, new Set(), [exp(1000, { supplier_id: '1', date: '2026-11-11', paid_date: '2026-11-11' })]), []) // another day
  assert.deepEqual(fillPlan(dir, ours, new Set(), [exp(900, { supplier_id: '1' })]), []) // another sum
  assert.deepEqual(fillPlan(dir, ours, new Set(), [exp(1000, { supplier_id: '1' }), exp(1000, { supplier_id: '2' })]), []) // two here fit the card: a person decides
  assert.deepEqual(fillPlan(directory(cards, [bill('k1', 1180), bill('k2', 1180)]), ours, new Set(), [exp(1000, { supplier_id: '1' })]), []) // two cards fit
  assert.deepEqual(fillPlan(dir, [s('1', 'צבעי הגליל', { vat_id: '599999999' })], new Set(), [exp(1000, { supplier_id: '1' })]), []) // another company number
  assert.deepEqual(fillPlan(dir, [s('1', 'צבעי הגליל'), s('3', 'אחר', { fin_supplier_id: 'k1' })], new Set(), [exp(1000, { supplier_id: '1' })]).map(({ s: x }) => x.id), ['3']) // the card is somebody's already
  assert.deepEqual(fillPlan(dir, [s('9', 'אינסטלציה כהן')], new Set(), [exp(1000, { supplier_id: '9' })]), []) // the sum fits and the name does not
}

/* the payment day of a document reaches the expense, and from there the calendar */
{
  assert.deepEqual(payOf({ paid: false, paid_date: '2026-12-10', due_date: '', date: '2026-11-01' }, TODAY), { paid: true, paid_date: '2026-12-10', due_date: '' })
  assert.deepEqual(payOf({ paid: true, paid_date: '2027-01-15', date: '2026-12-01' }, TODAY), { paid: false, paid_date: '', due_date: '2027-01-15' }) // a postdated cheque
  assert.deepEqual(payOf({ paid: true, date: '2026-12-01' }, TODAY), { paid: true, paid_date: '2026-12-01', due_date: '' })
  assert.deepEqual(payOf({ due_date: '2027-02-01', date: '2026-12-01' }, TODAY), { paid: false, paid_date: '', due_date: '2027-02-01' })
  const open = exp(100, { status: 'pending', paid_date: null }), pay = payOf({ paid_date: '2026-12-10' }, TODAY)
  assert.deepEqual(payChange(open, pay), { status: 'paid', paid_date: '2026-12-10', approval: 'approved' })
  assert.deepEqual(payChange(open, payOf({ due_date: '2027-01-01' }, TODAY)), { due_date: '2027-01-01' })
  assert.deepEqual(payChange({ ...open, due_date: '2026-12-30' }, payOf({ due_date: '2027-01-01' }, TODAY)), {}) // what a person wrote stays
  assert.deepEqual(payChange({ ...open, split_group: 'g' }, pay), {})
  assert.deepEqual(payChange(exp(100), pay), {})
}

/* taking in many documents at once */
{
  const pg = (n, o = {}) => ({ n, ...o })
  assert.deepEqual(groupPages([pg(1, { first: true }), pg(2, { continues: true }), pg(3), pg(4, { blank: true }), pg(5, { first: true, continues: true })]).map((g) => g.map((x) => x.n)), [[1, 2], [3], [5]]) // a file never continues the one before it
  for (const len of [1, 2, 12, 13, 23, 24, 100]) {
    const w = windows(len, 12), asked = new Set(w.flatMap(([a, b], i) => Array.from({ length: b - a }, (_, k) => a + k).slice(i ? 1 : 0)))
    assert.equal(asked.size, len)
    assert.ok(w.every(([a, b], i) => b - a <= 12 && (!i || a === w[i - 1][1] - 1))) // each window sees the page before its first question
  }
  const R = (o = {}) => ({ supplier: { name: 'אלף', vat_id: '511021495', phone: '', email: '', address: '' }, kind: 'tax_invoice', invoice_no: '1', date: '2026-12-01', due_date: '', paid_date: '', net: 100, vat: 18, gross: 118, credit: false, paid: false, foreign: false, category: 'ברזל', description: '', invoice: true, unclear: [], unsure: false, ...o })
  const doc = (id, reading, o = {}) => ({ id, intake_id: 'i', sort: +id.slice(1), pages: [1], hash: id, doc_path: `${id}.pdf`, state: reading ? 'read' : 'waiting', error: '', reading, edits: {}, ...o })
  assert.deepEqual(sumsOf(R({ net: null, vat: null }), '2026-12-01'), { net: 100, vat: 18, gross: 118, vat_rate: 18, guess: 'vat' }) // only the total is printed
  assert.equal(sumsOf(R({ credit: true }), '2026-12-01').gross, -118)
  assert.equal(sumsOf(R({ foreign: true }), '2026-12-01').gross, null)
  const db = make({ bud_suppliers: [{ id: 's1', name: 'ותיק', vat_id: '514763366', phone: '', email: '', fin_supplier_id: null }], bud_expenses: [exp(2000, { supplier_id: 's1', invoice_no: '77', status: 'pending', paid_date: null, date: '2026-11-10' })] })
  const old = { name: 'ותיק', vat_id: '514763366', phone: '03-5555555', email: '', address: '' }
  const docs = [
    doc('d1', R()), doc('d2', R({ invoice_no: '2' })), doc('d3', R()), // the first one again
    doc('d4', R({ supplier: old, invoice_no: '0077', net: 2000, vat: 360, gross: 2360 })), // recorded before
    doc('d5', R({ supplier: old, kind: 'receipt', invoice_no: '900', net: 2000, vat: 360, gross: 2360, date: '2026-12-10' })), // the payment of that one
    doc('d6', R({ invoice_no: '6', category: '' })), doc('d7', R({ invoice_no: '7', net: 100, vat: 18, gross: 150 })), doc('d8', null),
    doc('d9', R({ invoice_no: '9' }), { edits: { skip: true } }), doc('d10', R({ invoice_no: '10', foreign: true }), { edits: { net: 10, vat: 0, gross: 10 } }),
  ]
  const rows = review(docs, db, TODAY, { project: 'p' }), level = Object.fromEntries(rows.map((r) => [r.doc.id, r.level]))
  assert.deepEqual(level, { d1: 'ok', d2: 'ok', d3: 'bad', d4: 'bad', d5: 'bad', d6: 'care', d7: 'care', d8: 'busy', d9: 'skip', d10: 'ok' })
  assert.deepEqual(rows.filter((r) => r.dup).map((r) => r.dup.why), ['number', 'number', 'proof'])
  assert.equal(review([{ ...docs[2], edits: { alone: true } }], db, TODAY, { project: 'p' })[0].level, 'ok') // a person said it is another one
  assert.equal(review([doc('d1', R({ invoice_no: 'x' }))], { ...db, bud_expenses: [{ ...db.bud_expenses[0], id: 'old' }] }, TODAY, { hashes: new Map([['d1', 'old']]) })[0].dup.why, 'file')
  let id = 0
  const ready = rows.filter((r) => r.level === 'ok'), out = commitRows(ready, { db, today: TODAY, now: 'now', make: () => `new${++id}` })
  assert.equal(out.suppliers.length, 1) // three papers of one new supplier
  assert.deepEqual(out.expenses.map((e) => [e.id, e.project_id, e.supplier_id, e.doc_path]), ['d1', 'd2', 'd10'].map((x) => [x, 'p', 'new1', `${x}.pdf`])) // the document's id, so it can never enter twice
  assert.ok(out.expenses.every((e) => Math.abs(e.net + e.vat - e.gross) < 0.011 && e.status === 'pending'))
  assert.equal(totals(ready).gross, 246)
  assert.ok(commitRows(ready, { db, pay: 'paid', today: TODAY, now: 'now', make: () => 'z' }).expenses.every((e) => e.status === 'paid' && e.paid_date))
}
/* which project a document belongs to */
{
  const pr = (id, name, address = '', status = 'active') => ({ id, name, address, status }),
    db = make({ bud_projects: [pr('h4', 'ארזים 4'), pr('h41', 'ארזים 41', 'ארזים 41, תל אביב'), pr('s', 'וילה לדוגמה', 'האלון 12'), pr('old', 'הברוש 17', '', 'completed')], bud_expenses: [exp(1, { supplier_id: 'x', project_id: 's' }), exp(1, { supplier_id: 'x', project_id: 's' }), exp(1, { supplier_id: 'y', project_id: 's' }), exp(1, { supplier_id: 'y', project_id: 'h4' })] }),
    of = (r, who, m) => {
      const g = projectOf(r, who, db, m)
      return g && [g.id, g.why, g.sure]
    }
  assert.deepEqual(of({ place: 'אתר: ארזים 41' }), ['h41', 'place', true]) // and not ארזים 4
  assert.deepEqual(of({ place: 'עבודות בארזים 4' }), ['h4', 'place', true])
  assert.deepEqual(of({ place: 'רח׳ האלון 12' }), ['s', 'place', true])
  assert.equal(of({ place: 'ארזים 4, וילה לדוגמה' }), null) // two projects on one paper
  assert.equal(of({ place: 'הברוש 17' }), null) // not active
  assert.deepEqual(of({ place: 'המגרש בפינה', project: 's' }), ['s', 'ai', true])
  assert.deepEqual(of({ site: 'ארזים 41 תל אביב' }), ['h41', 'site', false])
  assert.deepEqual(of({}, 'x'), ['s', 'supplier', false])
  assert.equal(of({}, 'y'), null)
  const m = remember([{ id: 'e1', place: 'אתר גוש 6' }, { id: 'e2', place: 'מחסן' }, { id: 'e3', place: 'מחסן' }], [{ id: 'e1', project_id: 'h4' }, { id: 'e2', project_id: 'h4' }, { id: 'e3', project_id: 's' }])
  assert.deepEqual(of({ place: 'גוש 6' }, null, m), ['h4', 'before', true]) // approved once, known from now on
  assert.equal(of({ place: 'מחסן' }, null, m), null)
  assert.match(nameTaken('פרויקט  ארזים 41', db.bud_projects), /כבר יש/)
  assert.equal(nameTaken('ארזים 43', db.bud_projects), '')
  // a scan of several projects, and a paper that names another project than the one that was chosen
  const R = (place, i) => ({ supplier: { name: 'ספק', vat_id: '', phone: '', email: '', address: '' }, kind: 'tax_invoice', invoice_no: `${i}`, date: '2026-12-01', net: 100, vat: 18, gross: 118, category: 'ברזל', invoice: true, unclear: [], place }),
    doc = (id, place, edits = {}) => ({ id, sort: 1, pages: [1], hash: id, doc_path: id, state: 'read', error: '', reading: R(place, id.charCodeAt(0)), edits })
  const mixed = review([doc('a', 'ארזים 41'), doc('b', 'וילה לדוגמה'), doc('c', ''), doc('d', '', { project: 'h4' })], db, TODAY)
  assert.deepEqual(mixed.map((r) => [r.d.project_id, r.level]), [['h41', 'ok'], ['s', 'ok'], [null, 'care'], ['h4', 'ok']])
  assert.deepEqual(commitRows(mixed.filter((r) => r.level === 'ok'), { db, today: TODAY, now: 'n', make: () => 'q' }).expenses.map((e) => e.project_id), ['h41', 's', 'h4'])
  const one = review([doc('a', 'ארזים 41'), doc('b', 'וילה לדוגמה'), doc('c', ''), doc('d', 'ארזים 41', { project: 's' })], db, TODAY, { project: 's' })
  assert.deepEqual(one.map((r) => [r.d.project_id, r.cares.join()]), [['s', 'place'], ['s', ''], ['s', ''], ['s', '']])
}
/* what a document says about its payment and its category, so that nobody types it */
{
  const { dueBy, methodOf } = await import('../src/pages/budget/lib/docs.js'),
    { inkOf } = await import('../src/pages/budget/lib/pages.js'),
    { review, commitRows } = await import('../src/pages/budget/lib/intake.js')
  assert.deepEqual(['שוטף + 30', 'שוטף+60', 'ש + 30', 'שוטף', '30 יום', 'מיידי', '', 'שוטף + 999'].map((t) => dueBy(t, '2026-11-08')), ['2026-12-30', '2027-01-29', '2026-12-30', '2026-11-30', '2026-12-08', '', '', ''])
  assert.equal(dueBy('שוטף + 30', ''), '')
  assert.deepEqual(['צ"ק 80021', "צ'ק", 'אשראי ****4410', 'העברה בנקאית', 'הוראת קבע', 'מזומן', 'אחר', ''].map(methodOf), ['צ׳ק', 'צ׳ק', 'כרטיס אשראי', 'העברה בנקאית', 'הוראת קבע', 'מזומן', '', ''])
  const page = (dark) => Uint8ClampedArray.from({ length: 40000 }, (_, i) => (i < dark * 4 ? 40 : 240))
  assert.ok(inkOf(page(0)) < 0.0006 && inkOf(page(30)) > 0.0006)
  const db = make({ bud_suppliers: [{ id: 's', name: 'ספק א', vat_id: '', phone: '', email: '' }], bud_expenses: [exp(700, { supplier_id: 's', category_id: 'b', date: '2026-03-01' })] }),
    R = (x) => ({ supplier: { name: 'ספק א', vat_id: '', phone: '', email: '', address: '' }, kind: 'tax_invoice', invoice_no: '1', date: '2026-05-01', net: 100, vat: 18, gross: 118, category: 'ברזל', category_2: 'ריצוף', category_sure: true, description: 'רשת פלדה', invoice: true, ...x }),
    look = (x, e = {}) => review([{ id: 'n', sort: 1, pages: [1], state: 'read', hash: '', reading: R(x), edits: e }], db, TODAY, { project: 'p' })[0]
  assert.deepEqual([look({}).d.category_id, look({}).level], ['a', 'ok']) // what is clear on the paper wins over the habit of the supplier
  assert.deepEqual([look({ category_sure: false }).d.category_id, look({ category_sure: false }).level], ['b', 'ok']) // not clear: the habit
  const guess = look({ category_sure: false, supplier: { name: 'אחר לגמרי', vat_id: '', phone: '', email: '', address: '' } })
  assert.deepEqual([guess.d.category_id, guess.d.kinds, guess.cares, guess.level], ['a', ['a', 'b'], ['kind'], 'care']) // a proposal, and a person looks
  assert.deepEqual(look({ category_sure: false }, { category_id: 'a' }).cares, [])
  const paid = look({ paid: true, paid_date: '2026-05-02', pay_method: 'צ׳ק' })
  assert.deepEqual(commitRows([paid], { db, today: TODAY, now: '', make: () => 'x' }).expenses.map((e) => [e.notes, e.pay_method, e.category_id]), [['רשת פלדה', 'צ׳ק', 'a']])
}
{
  const { knowsWhat, missedHand } = await import('../server/budget-brain.js'), homes = [{ id: 'p', name: 'מגרש 5' }]
  if (!missedHand({ quality: { handwritten: true }, project: '' }, homes) || missedHand({ quality: { handwritten: true }, project: 'מגרש 5' }, homes) || missedHand({ quality: { handwritten: false }, project: '' }, homes) || missedHand({ quality: { handwritten: true } }, [])) throw new Error('handwriting without a project is read again')
  if (knowsWhat({ category: 'אחר' }, ['ברזל']) || !knowsWhat({ category: 'ברזל' }, ['ברזל']) || knowsWhat({ category: 'ברזל', field_confidence: { category: 0.5 } }, ['ברזל'])) throw new Error('knowsWhat')
}
{
  // the card over a bar: its parts add up to the budget, and an overrun is named as one
  const { moneyRows } = await import('../src/pages/budget/lib/tip.js'), num = (r) => Number(r.n.replace(/[^0-9.-]/g, ''))
  const fine = moneyRows({ paid: 300, pending: 200, budget: 1000 }), by = Object.fromEntries(fine.filter(Boolean).map((r) => [r.k, r]))
  assert.deepEqual(fine.filter(Boolean).map((r) => r.k), ['paid', 'open', 'free', 'sum'])
  assert.equal(num(by.paid) + num(by.open) + num(by.free), num(by.sum))
  assert.deepEqual([by.paid.sub, by.open.sub, by.free.sub], ['30%', '20%', '50%'])
  const over = moneyRows({ paid: 900, pending: 300, budget: 1000 }).filter(Boolean)
  assert.deepEqual(over.map((r) => r.k), ['paid', 'open', 'over', 'sum'])
  assert.equal(num(over[2]), 200)
  assert.deepEqual(moneyRows({ paid: 50, pending: 0, budget: 0 }).filter(Boolean).map((r) => r.k), ['paid']) // no budget: only what was paid
}
console.log('budget control: all passed')
