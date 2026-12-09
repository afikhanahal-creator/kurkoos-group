import test from 'node:test'
import assert from 'node:assert/strict'
import { waDecision, notFinancialAfterRead, mayReply } from './wa-filter.js'
import { gate } from './triage.js'

test('a file name that says what it is decides without asking the model', () => {
  assert.equal(waDecision({ gate: gate({ name: 'מצגת זרובבל 15.pdf' }), fromOffice: true }).keep, false)
  assert.equal(waDecision({ gate: gate({ name: 'הסכם שיווק.pdf' }) }).keep, false)
  assert.equal(waDecision({ gate: gate({ name: 'חשבונית 1042.pdf' }), fromOffice: true }).keep, true)
  assert.equal(waDecision({ gate: gate({ name: 'receipt.jpg' }) }).keep, true)
})

test('the short check: a file the office sent is judged strictly', () => {
  const unsure = { verdict: 'unsure', lean: 'no', cls: 'marketing', conf: 0.6 }
  assert.equal(waDecision({ gate: { verdict: 'unsure' }, triage: unsure, fromOffice: true }).keep, false)
  assert.equal(waDecision({ gate: { verdict: 'unsure' }, triage: unsure, fromOffice: false }).keep, true)
  assert.equal(waDecision({ gate: { verdict: 'unsure' }, triage: { verdict: 'unsure', lean: 'yes' }, fromOffice: true }).keep, true)
  const sure = waDecision({ gate: { verdict: 'unsure' }, triage: { verdict: 'skip', cls: 'contract', conf: 0.95 } })
  assert.deepEqual([sure.keep, sure.cls], [false, 'contract'])
  assert.equal(waDecision({ gate: { verdict: 'unsure' }, triage: { verdict: 'keep', cls: 'receipt', conf: 0.9 }, fromOffice: true }).keep, true)
})

test('a check that could not run never drops a file by itself', () => {
  assert.equal(waDecision({ gate: { verdict: 'unsure' }, triage: null, fromOffice: true }).keep, true)
})

test('after the reading, and the replies', () => {
  assert.equal(notFinancialAfterRead({ issues: [{ code: 'not_financial' }] }), true)
  assert.equal(notFinancialAfterRead({ issues: [{ code: 'low_confidence' }] }), false)
  assert.equal(notFinancialAfterRead(null), false)
  assert.equal(mayReply({ fromOffice: true }), false)
  assert.equal(mayReply({ fromOffice: false }), true)
})
