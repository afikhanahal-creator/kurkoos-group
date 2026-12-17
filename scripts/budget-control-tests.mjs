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
import { budgetSheets, lineNotes, templateSheets } from '../src/pages/budget/lib/excel.js'
import { applySync, doubles, planSync, readSuppliers, sameSupplier } from '../src/pages/budget/lib/suppliers.js'
import { parseDay, sixWeeks } from '../src/pages/budget/lib/day.js'
import { ANIMS } from '../src/pages/budget/lib/anims.js'
import { ARTS, moment } from '../src/pages/budget/lib/moments.js'
import { weekOf } from '../src/pages/budget/lib/week.js'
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
console.log('budget control: all passed')
