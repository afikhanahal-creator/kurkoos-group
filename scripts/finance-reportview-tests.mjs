// The accountant report's list: the order, the months, the date tile, the chip counts (src/pages/finance/reportView.js)
import { countBy, dateParts, monthGroups, orderLines } from '../src/pages/finance/reportView.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }
const L = (id, date, total, supplier, x = {}) => ({ id, date, total, supplier, cur: 'ILS', counted: true, ...x })
const rows = [L('a', '2026-12-10', 295, 'סימפלקס'), L('b', '2026-11-23', 16083.7, 'עיריית הוד השרון'), L('c', '2026-12-03', 414795, 'ע.ג. שפע'), L('d', '', 50, 'אביב'), L('e', '2026-12-03', -9900, 'רמות', { typeKey: 'credit' }), L('f', '2026-12-01', 100, 'Meta', { cur: 'USD' })]
const ids = (ls) => ls.map((l) => l.id).join('')
ok(ids(orderLines(rows, 'date-desc')) === 'acefbd', 'date: newest first, no date last', ids(orderLines(rows, 'date-desc')))
ok(ids(orderLines(rows, 'date-asc')) === 'bfcead', 'date: oldest first, the same day by supplier, no date last', ids(orderLines(rows, 'date-asc')))
ok(ids(orderLines(rows, 'total-desc')).startsWith('cba') && ids(orderLines(rows, 'total-desc')).endsWith('f'), 'amount: high to low, a foreign sum last', ids(orderLines(rows, 'total-desc')))
ok(ids(orderLines(rows, 'total-asc')).startsWith('e') && ids(orderLines(rows, 'total-asc')).endsWith('f'), 'amount: low to high (a credit is lowest)', ids(orderLines(rows, 'total-asc')))
ok(orderLines(rows, 'supplier-asc')[0].id === 'd' && orderLines(rows, 'supplier-asc').at(-1).id === 'f', 'supplier: א to ת, Latin after', ids(orderLines(rows, 'supplier-asc')))
const g = monthGroups(orderLines(rows, 'date-desc'))
ok(g.map((x) => x.label).join('|') === 'דצמבר 2026|נובמבר 2026|בלי תאריך', 'months in order, no date at the end', g.map((x) => x.label).join('|'))
ok(g[0].count === 4 && Math.abs(g[0].total - (295 + 414795 - 9900)) < 0.001, 'a month: its count, and its total in shekels only', JSON.stringify([g[0].count, g[0].total]))
ok(monthGroups([L('x', '2026-12-01', 10, 's', { counted: false })])[0].total === 0, 'a payment confirmation is not added to the month')
const p = dateParts('2026-12-03')
ok(p.day === '3' && p.month === 'דצמבר' && p.year === '2026' && p.weekday === 'יום חמישי' && p.full === 'יום חמישי, 3 בדצמבר 2026', 'the date tile', JSON.stringify(p))
ok(dateParts('') === null && dateParts('2026-12') === null, 'no date, no tile')
ok(countBy([{ t: 'a' }, { t: 'a' }, { t: 'b' }], 't').get('a') === 2, 'chip counts')
console.log(`report view: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
