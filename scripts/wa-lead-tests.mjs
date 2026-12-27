// An inquiry from a WhatsApp button of the site becomes a lead (server/wa-lead.js, src/lib/waMark.js). Run: node scripts/wa-lead-tests.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { withMark, withoutMark, WA_MARK } from '../src/lib/waMark.js'
import { planLead } from '../server/wa-lead.js'
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name) }
const NOW = Date.parse('2026-12-27T10:00:00Z'), open = (x = {}) => ({ kind: 'open', phone: '972501112233', name: 'דנה', text: withMark(), ...x }), lead = (x = {}) => ({ id: '1', phone: '050-1112233', message: '', status: 'new', created_at: '2026-12-26T10:00:00Z', ...x })
await t('W1 every opening text carries the mark once, and the board shows what the person said', () => {
  assert.equal(withMark('שלום, הגעתי דרך האתר של קבוצת קורקוס וברצוני ליצור קשר.'), 'שלום, הגעתי דרך האתר של קבוצת קורקוס וברצוני ליצור קשר.'); const x = withMark('שלום, אשמח לדבר על מגרש'); assert.equal(x.split(WA_MARK).length, 2); assert.equal(withMark(x), x); assert.equal(withoutMark(x), 'שלום, אשמח לדבר על מגרש'); assert.equal(withoutMark(withMark()), ''); assert.equal(withoutMark('שלום, הגעתי דרך האתר של קבוצת קורקוס וברצוני ליצור קשר.'), '')
})
await t('W2 no public button opens the office chat without the mark', () => {
  const bad = []; const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${f.name}`; if (f.isDirectory()) { if (!/admin|finance|quotes|budget/.test(f.name)) walk(p) } else if (/\.jsx?$/.test(f.name) && /wa\.me\/\$\{(site|wa\b|CONTACT)/.test(readFileSync(p, 'utf8')) && !p.endsWith('lib/contact.js')) bad.push(p) } }; walk(new URL('../src', import.meta.url).pathname); assert.deepEqual(bad, [])
})
await t('W3 a new person is a new lead', () => assert.deepEqual(planLead(open({ text: withMark('שלום, אשמח לדבר על מגרש') }), [], NOW).insert, { name: 'דנה', phone: '0501112233', message: 'שלום, אשמח לדבר על מגרש', source: 'whatsapp', status: 'new' }))
await t('W4 the same person is the same lead, whatever way the phone was typed; a repeat adds nothing', () => { const p = planLead(open({ text: 'שלום, אשמח לדבר על מגרש' }), [lead({ message: 'מהטופס' })], NOW); assert.equal(p.id, '1'); assert.match(p.patch.message, /^מהטופס\nכתבו בוואטסאפ: /); assert.equal(planLead(open({ text: 'שלום, אשמח לדבר על מגרש' }), [lead({ message: p.patch.message })], NOW).skip, 'known') })
await t('W5 a tap is added once, and is the topic when there was none', () => { const c = { kind: 'choice', phone: '972501112233', text: 'פיקוח בנייה' }; const p = planLead(c, [lead()], NOW); assert.deepEqual(p.patch, { message: 'בחרו: פיקוח בנייה', project: { he: 'פיקוח בנייה' } }); assert.equal(planLead(c, [lead({ message: p.patch.message })], NOW).skip, 'known'); assert.equal(planLead(c, [], NOW).skip, 'no lead'); assert.ok(!planLead(c, [lead({ project: 'x' })], NOW).patch.project) })
await t('W6 someone whose inquiry was closed and who writes again another day is a new lead; a retry on the same day is not', () => { const m = planLead(open(), [], NOW).insert.message; assert.ok(planLead(open(), [lead({ status: 'lost', message: m, created_at: '2026-12-20T10:00:00Z' })], NOW).insert); assert.equal(planLead(open(), [lead({ status: 'lost', message: m, created_at: '2026-12-27T09:58:00Z' })], NOW).skip, 'known') })
await t('W7 the handler: only with the shared token, and a bad body is refused', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 's', FINANCE_WHATSAPP_WEBHOOK_TOKEN: 'tok' }); const wrote = []; globalThis.fetch = async (u, o = {}) => { if (o.method) wrote.push([o.method, JSON.parse(o.body)]); return { ok: true, status: o.method ? 201 : 200, json: async () => [] } }
  const { default: h } = await import('../server/wa-lead.js'); const call = async (tok, body) => { const r = {}; await h({ method: 'POST', headers: { authorization: 'Bearer ' + tok }, body }, { setHeader() {}, status(c) { r.code = c; return this }, json(b) { r.body = b } }); return r }
  assert.equal((await call('', open())).code, 401); assert.equal((await call('nope', open())).code, 401); assert.equal((await call('tok', { kind: 'x', phone: '972501112233' })).code, 400); assert.equal((await call('tok', { ...open(), phone: '12' })).code, 400); assert.equal(wrote.length, 0)
  assert.equal((await call('tok', open())).body.did, 'added'); assert.equal(wrote[0][1].source, 'whatsapp')
})
console.log(`${n}/7 passed`)
