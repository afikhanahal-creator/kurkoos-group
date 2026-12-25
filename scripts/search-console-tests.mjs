// The search rankings screen: the rules (src/lib/searchConsole/core.js), who may read, and the setup states.
// Run: node scripts/search-console-tests.mjs
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { build, competing, compare, movers, pagesByQuery, pathOf, pickSite, rangeOf } from '../src/lib/searchConsole/core.js'
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name) }
const row = (keys, impressions, position, clicks = 0) => ({ keys: [].concat(keys), impressions, position, clicks, ctr: clicks / impressions })
const S = 'https://www.kurkoos-group.co.il'

await t('S1 the periods touch, have equal length and end three days ago', () => {
  assert.deepEqual(rangeOf(28, Date.parse('2027-01-02T10:00:00Z')), { start: '2026-12-03', end: '2026-12-30', prevStart: '2026-11-05', prevEnd: '2026-12-02' })
})
await t('S2 only a property of this site that the account may open', () => {
  assert.equal(pickSite([{ siteUrl: 'https://other.co.il/', permissionLevel: 'siteOwner' }]), null)
  assert.equal(pickSite([{ siteUrl: S + '/', permissionLevel: 'siteUnverifiedUser' }]), null)
  assert.equal(pickSite([{ siteUrl: S + '/', permissionLevel: 'siteRestrictedUser' }]), S + '/')
  assert.equal(pickSite(undefined), null)
})
await t('S3 a search that was not there before has no previous value, not zero', () => {
  const [a, b] = compare([row('חדש', 5, 9), row('ישן', 50, 12)], [row('ישן', 40, 20)])
  assert.equal(a.key, 'ישן'); assert.equal(a.prev.position, 20); assert.equal(b.prev, null)
})
await t('S4 a lower position is an improvement; small searches are ignored', () => {
  const m = movers(compare([row('עלה', 50, 8), row('ירד', 50, 30), row('קטן', 3, 1)], [row('עלה', 50, 20), row('ירד', 50, 12), row('קטן', 3, 40)]))
  assert.deepEqual(m.up.map((x) => x.key), ['עלה']); assert.deepEqual(m.down.map((x) => x.key), ['ירד'])
})
await t('S5 two pages that share a search are reported, a minor one is not', () => {
  const c = competing(pagesByQuery([row(['א', S + '/a'], 60, 9), row(['א', S + '/b/'], 40, 12), row(['ב', S + '/a'], 95, 9), row(['ב', S + '/b'], 5, 30)]))
  assert.equal(c.length, 1); assert.deepEqual(c[0].pages.map((p) => p.path), ['/a', '/b'])
})
await t('S6 money searches: the page that ranks, a wrong page, and one that did not appear', () => {
  const d = build({ totals: [row([], 100, 10, 5)], queries: [row('פיקוח בנייה', 53, 42), row('קבלן  וילות', 50, 17)], queryPages: [row(['פיקוח בנייה', S + '/divisions/supervision'], 53, 42), row(['קבלן וילות', S + '/divisions/execution'], 50, 17)], ai: null })
  const get = (q) => d.money.find((m) => m.query === q)
  assert.equal(get('פיקוח בנייה').wrongPage, false); assert.equal(get('קבלן וילות').wrongPage, true); assert.equal(get('וילות בהוד השרון').hit, null)
  assert.equal(d.ai, null); assert.equal(d.totals.prev, null); assert.equal(d.near.length, 1)
})
await t('S7 page addresses', () => { assert.equal(pathOf(S + '/'), '/'); assert.equal(pathOf(S + '/a/'), '/a') })

// the handler, against a pretend Google and a pretend database
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
const { default: handler } = await import('../server/search-console.js')
let mode, asked
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const J = (status, b) => ({ ok: status < 300, status, json: async () => b })
  const who = String(o.headers?.Authorization || '').slice(7)
  if (url.endsWith('/auth/v1/user')) return ['staff', 'other'].includes(who) ? J(200, { id: who }) : J(401, {})
  if (url.endsWith('/rpc/is_site_staff')) return J(200, who === 'staff')
  if (url.includes('oauth2.googleapis.com')) { asked.scope = Buffer.from(new URLSearchParams(o.body).get('assertion').split('.')[1], 'base64url').toString(); return J(200, { access_token: 'g' }) }
  if (mode === 'off') return J(403, { error: { message: 'Google Search Console API has not been used in project 1 before or it is disabled.' } })
  if (url.endsWith('/sites')) return J(200, mode === 'noaccess' ? {} : { siteEntry: [{ siteUrl: S + '/', permissionLevel: 'siteFullUser' }] })
  if (url.endsWith('/sitemaps')) return J(200, {})
  const b = JSON.parse(o.body); if (b.scope === 'GENERATIVE_AI') return J(400, { error: { message: 'not available' } })
  return J(200, { rows: b.dimensions ? [] : [{ clicks: 5, impressions: 100, ctr: 0.05, position: 12 }] })
}
const call = async (tok, body = {}, method = 'POST') => { asked = {}; const out = {}; await handler({ method, headers: tok ? { authorization: 'Bearer ' + tok } : {}, body }, { setHeader() {}, status(c) { out.code = c; return this }, json(b) { out.body = b } }); return out }
await t('S8 no account, and an account that is not site staff, are refused', async () => { assert.equal((await call('')).code, 401); assert.equal((await call('other')).code, 401) })
await t('S9 without the service account the screen asks for it', async () => assert.equal((await call('staff')).body.missing, 'credentials'))
process.env.GA_SA_CLIENT_EMAIL = 'reader@my-proj.iam.gserviceaccount.com'
process.env.GA_SA_PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' })
await t('S10 the API is off: says so, with the project', async () => { mode = 'off'; const r = await call('staff'); assert.equal(r.code, 200); assert.equal(r.body.missing, 'api'); assert.equal(r.body.project, 'my-proj'); assert.match(asked.scope, /webmasters\.readonly/) })
await t('S11 the account was not added to the property: says so, with the email', async () => { mode = 'noaccess'; const r = await call('staff'); assert.equal(r.body.missing, 'access'); assert.match(r.body.email, /^reader@/) })
await t('S12 a report, and an AI block Google refused does not break it', async () => { mode = 'ok'; const r = await call('staff', { days: 28 }); assert.equal(r.body.configured, true); assert.equal(r.body.totals.cur.clicks, 5); assert.equal(r.body.ai, null) })
console.log(`${n}/12 passed`)
