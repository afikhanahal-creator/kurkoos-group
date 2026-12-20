// The guardian's rules (server/finance/guardian.js): what is a problem, when to tell, what may be filled in by itself.
// Run: node scripts/finance-guardian-tests.mjs
import assert from 'node:assert/strict'
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
const { findProblems, fillFromHistory, whatToSend, OUTAGE, outageKind, pickRecipients } = await import('../server/finance/guardian.js')
const { isOutage, explainFailure } = await import('../server/finance/pipeline.js')

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok', name) }
const NOW = Date.parse('2026-11-30T12:00:00Z')
const ago = (h) => new Date(NOW - h * 3600_000).toISOString()
const credit = (id, extra = {}) => ({ id, status: 'failed', created_at: ago(2), next_retry_at: ago(-12), issues: [{ message: `הקריאה נכשלה (ניסיון 1): ${explainFailure(new Error('Your credit balance is too low to access the Anthropic API'))}` }], ...extra })

t('G1 no credit and a bad key wait without using attempts; an overload and a bad file do not', () => {
  for (const m of ['Your credit balance is too low', 'invalid x-api-key']) assert.ok(isOutage(explainFailure(new Error(m))), m)
  for (const m of ['Overloaded 529', 'PDF is encrypted']) assert.ok(!isOutage(explainFailure(new Error(m))), m)
  assert.equal(outageKind(explainFailure(new Error('credit balance is too low'))), 'credit')
  assert.ok(OUTAGE.test('ממתין לקריאה: אין יתרה בחשבון Claude (Anthropic).'))
})
t('G2 no credit: one critical problem with every waiting document and the billing link', () => {
  const p = findProblems({ docs: [credit('a'), credit('b'), { id: 'c', status: 'approved', created_at: ago(5) }], mailboxes: [], now: NOW })
  const c = p.find((x) => x.key === 'credit')
  assert.equal(c.level, 'crit'); assert.deepEqual(c.ids, ['a', 'b']); assert.match(c.text, /console\.anthropic\.com\/settings\/billing/)
})
t('G3 a mailbox in error or silent for six hours is a problem; one scanned an hour ago is not', () => {
  const p = findProblems({ docs: [], mailboxes: [{ id: 'm1', email: 'a@x', status: 'error', last_error: 'token revoked' }, { id: 'm2', email: 'b@x', status: 'active', last_success_at: ago(7) }, { id: 'm3', email: 'c@x', status: 'active', last_success_at: ago(1) }, { id: 'm4', email: 'd@x', status: 'revoked' }], now: NOW })
  assert.deepEqual(p.map((x) => x.key).sort(), ['mailbox:m1', 'mailbox:m2'])
})
t('G4 failed for good, stuck, waiting three days and missing company are each listed', () => {
  const docs = [
    { id: 'd', status: 'failed', created_at: ago(30), next_retry_at: null, issues: [{ message: 'הקריאה נכשלה 3 פעמים: PDF is encrypted' }] },
    { id: 's', status: 'processing', created_at: ago(3), stage_at: ago(2) },
    { id: 'w', status: 'review', created_at: ago(80), business_id: 'b', category: 'x' },
    { id: 'n', status: 'review', created_at: ago(1), business_id: null, category: 'x' },
  ]
  const keys = findProblems({ docs, mailboxes: [], now: NOW }).map((x) => x.key)
  for (const k of ['dead', 'stuck', 'waiting', 'bare']) assert.ok(keys.includes(k), k)
})
t('G5 tell once, again only after a day, and once when solved; info stays on the screen', () => {
  const p = [{ key: 'credit', level: 'crit' }, { key: 'bare', level: 'info' }]
  const a = whatToSend(p, {}, NOW); assert.deepEqual(a.send.map((x) => x.key), ['credit']); assert.equal(a.solved.length, 0)
  const b = whatToSend(p, a.next, NOW + 3600_000); assert.equal(b.send.length, 0)
  const c = whatToSend(p, b.next, NOW + 25 * 3600_000); assert.deepEqual(c.send.map((x) => x.key), ['credit'])
  const d = whatToSend([], c.next, NOW + 26 * 3600_000); assert.deepEqual(d.solved, ['credit'])
  assert.equal(whatToSend([], d.next, NOW + 27 * 3600_000).solved.length, 0)
})
t('G6 the supplier history fills a gap only when it is unanimous, and never overwrites', () => {
  const doc = { id: 'x', supplier_id: 's1', business_id: null, category: null }
  const hist = [{ id: 'h1', status: 'approved', supplier_id: 's1', business_id: 'B', category: 'תקשורת', category_id: 'c1' }, { id: 'h2', status: 'sent', supplier_id: 's1', business_id: 'B', category: 'תקשורת', category_id: 'c1' }, { id: 'h3', status: 'review', supplier_id: 's1', business_id: 'Z', category: 'אחר' }]
  assert.deepEqual(fillFromHistory(doc, hist), { business_id: 'B', category: 'תקשורת', category_id: 'c1' })
  assert.equal(fillFromHistory(doc, [...hist, { id: 'h4', status: 'approved', supplier_id: 's1', business_id: 'C', category: 'תקשורת' }]).business_id, undefined)
  assert.equal(fillFromHistory({ ...doc, business_id: 'Q', category: 'ביטוח' }, hist), null)
  assert.equal(fillFromHistory({ ...doc, supplier_id: 's9' }, hist), null)
})
t('G7 the control alerts go only to the people in guardian_to, else every admin and the report numbers', () => {
  const members = [{ email: 'Yogev@x.co' }, { email: 'shlomi@x.co' }, { email: 'yaacov@x.co' }]
  const senders = [{ id: 'S1', phone: '9721' }, { id: 's2', phone: '9722' }, { id: 's3', phone: '9723' }]
  const all = pickRecipients({ members, senders, reportIds: ['S1', 's2', 's3'] })
  assert.deepEqual(all, { emails: ['Yogev@x.co', 'shlomi@x.co', 'yaacov@x.co'], phones: ['9721', '9722', '9723'] })
  assert.deepEqual(pickRecipients({ members, senders, reportIds: ['S1', 's2', 's3'], only: { emails: ['yogev@x.co'], senders: ['s1'] } }), { emails: ['Yogev@x.co'], phones: ['9721'] })
  // a name in the setting who is no longer an active member gets nothing; an empty list sends nothing that way
  assert.deepEqual(pickRecipients({ members, senders, reportIds: [], only: { emails: ['gone@x.co'], senders: [] } }), { emails: [], phones: [] })
})
console.log(`${n}/7 passed`)
