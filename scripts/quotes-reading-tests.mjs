// The rules that turn handwriting readings into a quote. Run: node scripts/quotes-reading-tests.mjs
// The numbers repeat the mistakes of the first real scan (2026-12-08): a lost zero, rows counted twice, pixel positions.
import assert from 'node:assert/strict'
import { alignRows, compareSum, explainGap, mergeField, reasons, reconcilePage, rowsToCheck, settleTotals } from '../src/pages/quotes/lib/reconcile.js'
import { learnedPrompt, learnFrom } from '../src/pages/quotes/lib/reading.js'
import { moveBefore, moveLine } from '../src/pages/quotes/lib/model.js'

const f = (value, confidence = 'high') => ({ value, confidence })
const row = (kind, text, position, q = null, p = null, t = null) => ({ kind, text, position, text_confidence: 'medium', quantity: f(q), unit_price: f(p), written_total: f(t) })
const page = (rows, total, extra = {}) => ({ engine: 'x', reading: { client_name: f('דנה כהן'), subject: f('בית'), date: { iso: '2026-12-08', confidence: 'high' }, rows, page_total: f(total), document_total: f(null), page_sums: [], total_is_before_vat: false, ...extra } })

const a = page([
  row('heading', 'מרתף', 525), row('item', 'שקע נפרד למזגן', 670, 3, 300, 900), row('item', 'נקודה משאבת ניקוז', 955, 1, 800, 800), row('heading', 'כללי', 1010),
  row('item', 'הגדלת חיבור ראשי', 1018, null, 650, 650), row('item', 'התאמת לוחות חשמל לחדש ונקיונות', 1110, null, 9000, 9000), row('item', 'הפרדה כולל קווי תקשורת', 1385, null, 2500, 2500),
], 21700)
const b = page([
  row('heading', 'גג', 300), row('item', 'שקע נפרד למאגר חם', 400, 3, 300, 900), row('item', 'הזנה חום נוסף', 585, 1, 880, 880), row('heading', 'כללי', 610),
  row('item', 'הארכת חיבור לוח ראשי', 640, null, 650, 650), row('item', 'הרכבה בכל הבית', 690, null, 900, 900), row('item', 'הפרש כרוז מתחת', 820, null, 250, 250),
], 1970)

// a row read in two very different ways is one row, never two
assert.equal(alignRows(a.reading.rows, b.reading.rows).length, 7)
const two = reconcilePage([a, b])
assert.equal(two.rows.length, 7)
// a list on another scale never points below the page
assert.ok(two.rows.every((r, i) => r.position <= 1000 && (!i || r.position > two.rows[i - 1].position)))

// the third look gets no numbers, and its vote decides
const asked = rowsToCheck([a, b])
assert.ok(!/\b(650|9000|2500)\b/.test(JSON.stringify(asked)))
const look = (price) => ({
  page_total: '19700', missing: [],
  rows: [['מרתף'], ['שקע נפרד למזגן', '3', '300', '900'], ['נקודה מטבח נוסף', '1', '800', '800'], ['כללי'], ['הגדלת חיבור ראשי', null, price, price], ['הגדלת לוחות חשמל', null, '9000', '9000'], ['ריכוז קווי תקשורת', null, '2500', '2500']]
    .map(([text, quantity = null, unit_price = null, written_total = null], i) => ({ row: i + 1, found: true, text, quantity, unit_price, written_total })),
})
const voted = reconcilePage([a, b], look('6500'))
assert.deepEqual(voted.rows.filter((r) => r.kind === 'item').map((r) => r.price), [300, 800, 650, 9000, 2500])

// which sum is written: the choice that adds up to the grand total
const last = reconcilePage([page([row('item', 'נקודות', 700, 210, 300, 63000)], 82700, { document_total: f(82700), page_sums: [{ page: 1, value: 19700 }, { page: 2, value: 63000 }] })])
const [p1, p2] = settleTotals([voted, last])
assert.deepEqual([p1.pageTotal, p2.pageTotal, p1.documentTotal], [19700, 63000, 82700])
assert.deepEqual(p1.pageTotalFlags, [])

// the lost zero is offered, not applied
const gap = explainGap(p1.rows, p1.pageTotal)
assert.deepEqual(gap.map((g) => [p1.rows.find((r) => r.id === g.id).text, g.price, g.sure]), [['הגדלת חיבור ראשי', 6500, true]])
assert.equal(explainGap(two.rows, 19700 - 0)[0].price, 6500) // also when no reading saw it
const fixed = p1.rows.map((r) => (r.id === gap[0].id ? { ...r, price: 6500, writtenTotal: 6500 } : r))
assert.equal(compareSum(fixed, p1.pageTotal).matches, true)
// once the page adds up, only the words are left to check
assert.ok(p1.rows.some((r) => reasons(r, false).some((x) => x.startsWith('מחיר'))))
assert.ok(fixed.every((r) => reasons(r, true).every((x) => x.startsWith('תיאור'))))
// a row that does not multiply to its own total is never hidden by a matching page
assert.equal(reasons({ ...fixed[1], qty: 2 }, true).length > 0, true)

// a row that one reading made up is dropped only when the third look does not find it
const extra = page([...a.reading.rows, row('item', 'שורה מומצאת לגמרי', 1500, 2, 70, 140)], 19700)
const none = { row: 8, found: false, text: '', quantity: null, unit_price: null, written_total: null }
assert.equal(reconcilePage([extra, b]).rows.length, 8)
assert.equal(reconcilePage([extra, b], { ...look('6500'), rows: [...look('6500').rows, none] }).rows.length, 7)
// a priced row that both missed is added, with a flag
const missing = [{ after_row: 2, text: 'טרמוסטט', quantity: '2', unit_price: '200', written_total: '400' }]
const added = reconcilePage([a, b], { ...look('6500'), missing }).rows
assert.deepEqual([added[2].text, added[2].price, reasons(added[2], false).length], ['טרמוסטט', 200, 1])
// unreadable is not a vote
assert.equal(reconcilePage([a, b], look('?')).rows[4].price, 650)

// names: the reading most pages agree on; no majority means a person checks
const name = (...v) => v.map((value) => ({ value, sure: false }))
assert.deepEqual(mergeField([name('דנה כהן', 'דנה כהן'), name('דנה כהן', 'דנה כחן'), name('רנה כהן', 'דנה כהן')]), { value: 'דנה כהן', flags: [] })
assert.equal(mergeField([name('דנה כהן', 'דנה כחן')]).flags.length, 1)
assert.equal(mergeField([{ value: 'ישן', flags: ['x'] }]).value, 'ישן')
assert.deepEqual(mergeField([[]]), { value: '', flags: [] })

// moving: a heading takes its rows along; a row moves one step
const L = (s) => s.split(' ').map((id) => ({ id, kind: /[A-Z]/.test(id) ? 'heading' : 'item' }))
const ids = (l) => l.map((x) => x.id).join(' ')
assert.equal(ids(moveLine(L('A a b B c'), 'B', -1)), 'B c A a b')
assert.equal(ids(moveLine(L('A a b B c'), 'A', 1)), 'B c A a b')
assert.equal(ids(moveLine(L('x A a'), 'A', -1)), 'A x a')
assert.equal(ids(moveLine(L('A a b'), 'b', -1)), 'A b a')
assert.equal(ids(moveLine(L('A a'), 'A', -1)), 'A a')
assert.equal(ids(moveLine(L('A a'), 'A', 1)), 'A a')

// moving by hand: to a chosen place; a heading takes its rows along
assert.equal(ids(moveBefore(L('A a b B c C d'), 'C', 'A')), 'C d A a b B c')
assert.equal(ids(moveBefore(L('A a b B c C d'), 'A', 'C')), 'B c A a b C d')
assert.equal(ids(moveBefore(L('A a b B c C d'), 'A', null)), 'B c C d A a b')
assert.equal(ids(moveBefore(L('A a b B c'), 'c', 'b')), 'A a c b B')
assert.equal(ids(moveBefore(L('A a b B c'), 'a', 'B')), 'A b a B c')
for (const [id, to] of [['A', 'A'], ['A', 'b'], ['A', 'B'], ['a', 'b'], ['c', null], ['z', 'a'], ['a', 'z']]) { const l = L('A a b B c'); assert.equal(moveBefore(l, id, to), l) }

// words: one digit of a wire size, or a word read as another one, is a doubt even when the letters are nearly the same
const words = (...texts) => {
  const [x, y, z] = texts.map((t) => (typeof t === 'string' ? [t] : t))
  const one = ([text, c = 'medium']) => page([{ ...row('item', text, 500, 1, 300, 300), text_confidence: c }], 300)
  return reconcilePage([one(x), one(y)], z && { page_total: '300', missing: [], rows: [{ row: 1, found: true, text: z[0], quantity: '1', unit_price: '300', written_total: '300' }] }).rows[0]
}
const wire = words('שקע נפרד למרכזיית חימום רצפה חוטים 2.5', 'שקע נפרד למרכזיית חימום רצפה חוטים 1.5', 'שקע נפרד למרכזיית חימום רצפה חוטים 1.5')
assert.ok(wire.text.endsWith('1.5') && wire.flags.text.length === 1 && wire.flags.text[0].endsWith('2.5'))
assert.equal(words('שקע נוסף מלבד 3 פזות', 'שקע נוסף מלוח 3 פזות').flags.text.length, 1)
assert.deepEqual(words('טרמוסטט למיזוג אויר חוטים 1,5', 'טרמוסטט למיזוג אוויר, חוטים 1.5').flags.text, [])
assert.deepEqual(words('צינור לחיישן רצפה', 'צינור לחיישן ברצפה').flags.text, [])
assert.equal(words(['נקודה משאבת ניקוז', 'low'], ['נקודה משאבת ניקוז', 'low'], 'נקודה משאבת ניקוז').flags.text.length, 1) // two guesses that agree
assert.deepEqual(words(['נקודה מטבח נוסף', 'low'], 'נקודה מטבח נוסף').flags.text, [])

// learning from corrections: work rows only, by their own id, and never a row that was written anew
const learnt = learnFrom(
  [{ scan_id: 's', lines: [{ id: '1', kind: 'item', text: 'מזגן עם מפסק פוקט' }, { id: '2', kind: 'item', text: 'שקע למזגן' }, { id: '3', kind: 'item', text: 'משהו אחר לגמרי' }, { id: '4', kind: 'note', text: 'הערה' }, { id: '9', kind: 'item', text: 'נוספה ביד' }] }],
  [{ scan_id: 's', rows: [{ id: '1', text: 'מזגן עם מפסק פקט' }, { id: '2', text: 'שקע למזגן' }, { id: '3', text: 'הזנה ראשית' }, { id: '4', text: 'הערות' }] }, { scan_id: 'other', rows: null }],
)
assert.deepEqual(learnt.corrections, [['מזגן עם מפסק פקט', 'מזגן עם מפסק פוקט']])
assert.equal(learnt.phrases.length, 3)
assert.ok(learnedPrompt(learnt).includes('"מזגן עם מפסק פקט" was really "מזגן עם מפסק פוקט"'))
assert.equal(learnedPrompt(learnFrom([], [])), '')
console.log('quotes reading: all passed')
