/* The quotes system's arithmetic and the comparison of two handwriting readings (from HYW Smart Quote's tests).
   Run: node scripts/quotes-tests.mjs  (after changing src/pages/quotes/lib/money.js, reconcile.js or model.js) */
import assert from 'node:assert/strict'
import { computeTotals, formatMoney, lineTotal, parseNumber, sumLines } from '../src/pages/quotes/lib/money.js'
import { compareSum, needsCheck, reconcilePage, similarity, totalMismatch } from '../src/pages/quotes/lib/reconcile.js'
import { legalVatRate } from '../src/pages/quotes/lib/model.js'

let failed = 0,
  passed = 0
const it = (name, fn) => {
  try {
    fn()
    passed++
  } catch (e) {
    failed++
    console.error('✗', name, '\n ', e.message)
  }
}
const describe = (_name, fn) => fn()
const expect = (a) => ({
  toBe: (b) => assert.strictEqual(a, b),
  toEqual: (b) => assert.deepStrictEqual(a, b),
  toBeNull: () => assert.strictEqual(a, null),
  toMatchObject: (b) => {
    for (const k of Object.keys(b)) assert.deepStrictEqual(a[k], b[k], k)
  },
  toBeTruthy: () => assert.ok(a),
  toBeFalsy: () => assert.ok(!a),
  toContain: (b) => assert.ok(a.includes(b), `${JSON.stringify(a)} does not contain ${JSON.stringify(b)}`),
  toHaveLength: (n) => assert.strictEqual(a.length, n),
  toBeGreaterThan: (n) => assert.ok(a > n, `${a} > ${n}`),
  toBeLessThan: (n) => assert.ok(a < n, `${a} < ${n}`),
  get not() {
    return {
      toBe: (b) => assert.notStrictEqual(a, b),
      toContain: (b) => assert.ok(!a.includes(b)),
      toEqual: (b) => assert.notDeepStrictEqual(a, b),
    }
  },
})

// ---- money ----

const item = (qty, price) => ({ kind: 'item', qty, price, id: 'x', text: '' })

describe('money', () => {
  it('multiplies and sums without floating point errors', () => {
    expect(lineTotal(item(3, 0.1))).toBe(0.3)
    expect(lineTotal(item(2.5, 19.99))).toBe(49.98)
    expect(sumLines([item(1, 0.1), item(1, 0.2)])).toBe(0.3)
  })
  it('treats a missing quantity as one price for the job, and ignores rows without a price', () => {
    expect(lineTotal(item(null, 6500))).toBe(6500)
    expect(lineTotal(item(3, null))).toBeNull()
    expect(lineTotal({ kind: 'heading', qty: 2, price: 100 })).toBeNull()
  })
  it('adds VAT only when asked', () => {
    const lines = [item(1, 113250)]
    expect(computeTotals({ lines, vatMode: 'add', vatRate: 18 })).toEqual({ subtotal: 113250, vat: 20385, total: 133635 })
    expect(computeTotals({ lines, vatMode: 'before', vatRate: 18 }).total).toBe(113250)
  })
  it('reads what people type and refuses to guess', () => {
    expect(parseNumber('₪ 1,500')).toBe(1500)
    expect(parseNumber('12.')).toBe(12)
    for (const bad of ['', '12a', '1.2.3', '--4', 'אלף']) expect(parseNumber(bad)).toBeNull()
  })
  it('puts the minus before the sign', () => expect(formatMoney(-200)).toBe('-₪200'))
})

// ---- reconcile ----
const row = (text, qty, price, total, position, c = 'high') => ({
  kind: 'item',
  text,
  text_confidence: 'high',
  quantity: { value: qty, confidence: 'high' },
  unit_price: { value: price, confidence: c },
  written_total: { value: total, confidence: 'high' },
  position,
})
const page = (rows, total = null) => ({
  client_name: { value: 'לקוח', confidence: 'high' },
  date: { iso: '2026-12-08', confidence: 'high' },
  subject: { value: 'נושא', confidence: 'high' },
  rows,
  page_total: { value: total, confidence: 'high' },
  document_total: { value: null, confidence: 'high' },
  total_is_before_vat: false,
})
const read = (a, b, total = null) =>
  reconcilePage([
    { engine: 'A', reading: page(a, total) },
    { engine: 'B', reading: page(b, total) },
  ])

describe('two readings of one page', () => {
  it('does not bother the person when both agree', () => {
    const r = read([row('שקע כפול', 2, 300, 600, 100)], [row('שקע כפול', 2, 300, 600, 102)], 600)
    expect(r.rows).toHaveLength(1)
    expect(needsCheck(r.rows[0])).toBe(false)
    expect(compareSum(r.rows, r.pageTotal).matches).toBe(true)
  })
  it('flags a different price', () => {
    const r = read([row('הגדלת חיבור', null, 6500, 6500, 100)], [row('הגדלת חיבור', null, 650, 650, 100)])
    expect(r.rows[0].flags.price.length).toBeGreaterThan(0)
    expect(needsCheck(r.rows[0])).toBe(true)
  })
  it('flags a number an engine is unsure of, even when both agree', () => {
    const r = read([row('שקע', 1, 300, 300, 100, 'low')], [row('שקע', 1, 300, 300, 100)])
    expect(needsCheck(r.rows[0])).toBe(true)
  })
  it('keeps and flags a row that only one reading found', () => {
    const a = row('שקע כפול במטבח', 1, 300, 300, 100)
    const r = read([a, row('גוף תאורה בסלון', 4, 250, 1000, 200)], [a])
    expect(r.rows).toHaveLength(2)
    expect(r.rows.map(needsCheck)).toEqual([false, true])
  })
  it('reports arithmetic that does not add up, without changing the numbers', () => {
    const wrong = row('נקודה', 4, 300, 1500, 100)
    const r = read([wrong], [wrong], 1500)
    expect(r.rows[0]).toMatchObject({ qty: 4, price: 300, writtenTotal: 1500 })
    expect(totalMismatch(r.rows[0])).toBeTruthy()
    expect(compareSum(r.rows, r.pageTotal)).toEqual({ sum: 1200, written: 1500, matches: false })
  })
})

// ---- VAT rate from the tax rules ----
it('the VAT rate comes from the dated tax rules', () => {
  expect(legalVatRate('2026-12-08')).toBe(18)
  expect(legalVatRate('2024-06-01')).toBe(17)
  expect(legalVatRate('2013-07-01')).toBe(18)
})

console.log(failed ? `✗ ${failed} failed, ${passed} passed` : `✓ quotes: ${passed} checks passed`)
process.exit(failed ? 1 : 0)
