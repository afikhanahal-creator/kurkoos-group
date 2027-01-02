// The search rankings screen: the rules (src/lib/searchConsole/core.js), who may read, and the setup states.
// Run: node scripts/search-console-tests.mjs
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { build, competing, compare, movers, pagesByQuery, pathOf, pickSite, reportText, rangeOf } from '../src/lib/searchConsole/core.js'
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
  const d = build({ totals: [row([], 100, 10, 5)], queries: [row('פיקוח בנייה', 53, 42), row('קבלן  וילות', 50, 17)], queryPages: [row(['פיקוח בנייה', S + '/divisions/supervision'], 53, 42), row(['קבלן וילות', S + '/kablan-bniya-bayit-prati'], 50, 17)], ai: null })
  const get = (q) => d.money.find((m) => m.query === q)
  assert.equal(get('פיקוח בנייה').wrongPage, false); assert.equal(get('קבלן וילות').wrongPage, true); assert.equal(get('וילות בהוד השרון').hit, null)
  assert.equal(d.ai, null); assert.equal(d.totals.prev, null); assert.equal(d.near.length, 1)
})
await t('S6b the copied text: every part that has rows, with the page and the previous position', () => {
  const d = { range: { start: '2026-11-27', end: '2026-12-24' }, ...build({ totals: [row([], 100, 10, 5)], queries: [row('קבלן וילות', 50, 17), row('אחר', 40, 12)], queriesPrev: [row('קבלן וילות', 40, 30)], queryPages: [row(['קבלן וילות', S + '/kablan-bniya-bayit-prati'], 50, 17), row(['אחר', S + '/a'], 40, 12)], ai: null }) }
  const x = reportText(d); assert.match(x, /קבלן וילות \| מיקום 17\.0 .*50 חשיפות/); assert.match(x, /אמור להיות \/divisions\/execution/); assert.match(x, /קרובים לעמוד הראשון\n.*\/a/s); assert.ok(!/undefined|NaN/.test(x))
})
await t('S7 page addresses', () => { assert.equal(pathOf(S + '/'), '/'); assert.equal(pathOf(S + '/a/'), '/a') })

// the handler, against a pretend Google and a pretend database
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
const { default: handler, signInReturn } = await import('../server/search-console.js')
let mode, asked, saved = null, staffRow = true, scope = 'openid email https://www.googleapis.com/auth/webmasters.readonly', refreshDead = false
const revoked = []
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const J = (status, b) => ({ ok: status < 300, status, json: async () => b })
  const who = String(o.headers?.Authorization || '').slice(7)
  if (url.endsWith('/auth/v1/user')) return ['staff', 'other'].includes(who) ? J(200, { id: who }) : J(401, {})
  if (url.endsWith('/rpc/is_site_staff')) return J(200, who === 'staff')
  if (url.includes('/revoke')) { revoked.push(url); return J(200, {}) }
  if (url.includes('/site_staff?')) return J(200, staffRow ? [{ user_id: 'staff' }] : [])
  if (url.includes('/social_config')) { if (o.method === 'POST') { saved = JSON.parse(o.body); return J(201, null) } if (o.method === 'DELETE') { saved = null; return J(204, null) } return J(200, saved ? [saved] : []) }
  if (url.includes('oauth2.googleapis.com') && new URLSearchParams(o.body).get('client_id')) {
    const b = new URLSearchParams(o.body); asked.grant = b.get('grant_type'); asked.rt = b.get('refresh_token')
    if (asked.grant === 'refresh_token') return refreshDead ? J(400, { error: 'invalid_grant' }) : J(200, { access_token: 'user-token', expires_in: 3600 })
    return J(200, { access_token: 'x', refresh_token: 'rt-SECRET', scope, id_token: `a.${Buffer.from('{"email":"owner@test"}').toString('base64url')}.b` })
  }
  if (url.includes('oauth2.googleapis.com')) { asked.scope = Buffer.from(new URLSearchParams(o.body).get('assertion').split('.')[1], 'base64url').toString(); return J(200, { access_token: 'g' }) }
  // two projects: the service account's token is 'g', the signed-in one 'user-token'
  if (mode === 'service only') { if (who === 'user-token') return J(403, { error: { message: 'x', details: [{ reason: 'SERVICE_DISABLED', metadata: { consumer: 'projects/777777' } }] } }); if (url.endsWith('/sites')) return J(200, { siteEntry: [{ siteUrl: S + '/', permissionLevel: 'siteFullUser' }] }) }
  if (mode === 'list lags') return who === 'user-token' || !url.endsWith(encodeURIComponent(S + '/')) && !url.includes('/query') && !url.endsWith('/sites') ? J(403, { error: { message: 'no' } }) : url.endsWith('/sites') ? J(200, {}) : url.includes('/query') ? J(200, { rows: [] }) : J(200, { siteUrl: S + '/', permissionLevel: 'siteFullUser' })
  if (mode === 'other site') return who === 'user-token' ? J(403, { error: { message: 'no' } }) : url.endsWith('/sites') ? J(200, { siteEntry: [{ siteUrl: 'https://other.co.il/', permissionLevel: 'siteFullUser' }] }) : J(403, { error: { message: 'no' } })
  if (mode === 'service lacks user') return who === 'user-token' ? J(403, { error: { message: 'API has not been used in project 777777 before or it is disabled.' } }) : J(200, {})
  if (mode === 'off') return J(403, { error: { message: 'Google Search Console API has not been used in project 1 before or it is disabled.' } })
  if (url.endsWith('/sites')) return J(200, mode === 'noaccess' ? {} : { siteEntry: [{ siteUrl: S + '/', permissionLevel: 'siteFullUser' }] })
  if (url.endsWith('/sitemaps')) return J(200, {})
  const b = JSON.parse(o.body); if (b.scope === 'GENERATIVE_AI') return J(400, { error: { message: 'not available' } })
  return J(200, { rows: b.dimensions ? [] : [{ clicks: 5, impressions: 100, ctr: 0.05, position: 12 }] })
}
const call = async (tok, body = {}, method = 'POST') => { asked = {}; const out = {}; await handler({ method, headers: tok ? { authorization: 'Bearer ' + tok } : {}, body }, { setHeader(k, v) { (out.h = out.h || {})[k] = v }, status(c) { out.code = c; return this }, json(b) { out.body = b } }); return out }
await t('S8 no account, and an account that is not site staff, are refused', async () => { assert.equal((await call('')).code, 401); assert.equal((await call('other')).code, 401) })
await t('S9 nothing set up: asks to connect, and says no sign-in is possible', async () => { const r = await call('staff'); assert.equal(r.body.missing, 'connect'); assert.equal(r.body.signIn, false) })
process.env.GA_SA_CLIENT_EMAIL = 'reader@my-proj.iam.gserviceaccount.com'
process.env.GA_SA_PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' })
await t('S10 the API is off: says so, with the project', async () => { mode = 'off'; const r = await call('staff'); assert.equal(r.code, 200); assert.equal(r.body.missing, 'connect'); assert.equal(r.body.second.missing, 'api'); assert.equal(r.body.second.project, 'my-proj'); assert.match(asked.scope, /webmasters\.readonly/) })
await t('S11 the service account was not added to the property: asks to connect, with its address', async () => { mode = 'noaccess'; const r = await call('staff'); assert.equal(r.body.missing, 'connect'); assert.match(r.body.service, /^reader@/) })
await t('S12 a report, and an AI block Google refused does not break it', async () => { mode = 'ok'; const r = await call('staff', { days: 28 }); assert.equal(r.body.configured, true); assert.equal(r.body.totals.cur.clicks, 5); assert.equal(r.body.ai, null) })

// the official Google sign-in
process.env.GOOGLE_CLIENT_ID = '123456-abc.apps.googleusercontent.com'; process.env.GOOGLE_CLIENT_SECRET = 'cs'; process.env.SITE_URL = 'https://www.kurkoos-group.co.il'
const start = async () => { const r = await call('staff', { type: 'connect' }); const u = new URL(r.body.url); return { u, state: u.searchParams.get('state'), cookie: r.h['Set-Cookie'].split(';')[0], set: r.h['Set-Cookie'] } }
const ret = async (state, cookie, extra = '&code=c') => { asked = {}; const h = {}; const res = { setHeader(k, v) { h[k] = v }, end() {} }; await signInReturn({ url: `/api/finance-oauth?state=${encodeURIComponent(state)}${extra}`, headers: { cookie } }, res); return new URL(h.Location).searchParams.get('gsc') }
await t('G1 asks for read only, the registered return address, and not for the finance permissions', async () => {
  const { u, state, set } = await start(); const q = u.searchParams
  assert.equal(u.origin, 'https://accounts.google.com'); assert.equal(q.get('scope'), 'https://www.googleapis.com/auth/webmasters.readonly openid email')
  assert.equal(q.get('redirect_uri'), 'https://www.kurkoos-group.co.il/api/finance-oauth'); assert.equal(q.get('include_granted_scopes'), null); assert.match(state, /^gsc\./); assert.match(set, /HttpOnly; Secure; SameSite=Lax/)
  assert.equal((await call('other', { type: 'connect' })).code, 401)
})
await t('G2 a changed state, another browser, and no cookie attach nothing', async () => {
  const { state, cookie } = await start(); const [g, p, m] = state.split('.')
  assert.equal(await ret(`${g}.${p}A.${m}`, cookie), 'state'); assert.equal(await ret(state, 'gsc_state=other'), 'state'); assert.equal(await ret(state, ''), 'state'); assert.equal(await ret('gsc.', cookie), 'state'); assert.equal(saved, null)
})
await t('G3 declined, the permission box left empty, and a person removed from staff', async () => {
  let s = await start(); assert.equal(await ret(s.state, s.cookie, '&error=access_denied'), 'declined')
  const full = scope; scope = 'openid email'; s = await start(); assert.equal(await ret(s.state, s.cookie), 'scope'); scope = full
  staffRow = false; s = await start(); assert.equal(await ret(s.state, s.cookie), 'staff'); staffRow = true; assert.equal(saved, null)
})
await t('G4 a good sign-in is kept encrypted, and is the one that reads', async () => {
  const s = await start(); assert.equal(await ret(s.state, s.cookie), 'ok'); assert.ok(!saved.value.includes('SECRET'))
  mode = 'ok'; const r = await call('staff', { days: 7 }); assert.equal(r.body.configured, true); assert.equal(r.body.via, 'google'); assert.equal(r.body.account, 'owner@test'); assert.equal(asked.rt, 'rt-SECRET'); assert.ok(!JSON.stringify(r.body).includes('SECRET'))
})
await t('G5 signed in: the API is off (with the sign-in project), or the account does not see the site', async () => {
  mode = 'off'; let r = await call('staff'); assert.equal(r.body.missing, 'api'); assert.equal(r.body.via, 'google'); assert.equal(r.body.project, '123456')
  mode = 'noaccess'; r = await call('staff'); assert.equal(r.body.missing, 'property'); assert.equal(r.body.account, 'owner@test')
})
await t('G5b the API is off in the sign-in project but on in the other: the service account reads, or only adding it is left, and Google names the project', async () => {
  const s = await start(); await ret(s.state, s.cookie); mode = 'service only'; let r = await call('staff', { days: 90 }); assert.equal(r.body.configured, true); assert.equal(r.body.via, 'service')
  mode = 'list lags'; r = await call('staff', { days: 7 }); assert.equal(r.body.configured, true); mode = 'other site'; r = await call('staff'); assert.equal(r.body.second.others, 1)
  mode = 'service lacks user'; r = await call('staff'); assert.equal(r.body.missing, 'api'); assert.equal(r.body.project, '777777'); assert.equal(r.body.second.missing, 'property'); mode = 'noaccess'
})
await t('G6 the permission ended: asks to sign in again, not an error', async () => {
  const s = await start(); await ret(s.state, s.cookie); refreshDead = true; const r = await call('staff'); assert.equal(r.code, 200); assert.equal(r.body.missing, 'expired'); assert.equal(r.body.account, 'owner@test'); refreshDead = false
})
await t('G7 disconnect deletes our copy and never revokes at Google (it would disconnect the finance mailbox)', async () => { const r = await call('staff', { type: 'disconnect' }); assert.equal(r.body.ok, true); assert.equal(saved, null); assert.equal(revoked.length, 0) })
await t('G8 the shared return address: gsc states come here, the others stay with finance', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../api/[fn].js', import.meta.url), 'utf8'); const re = new RegExp(/if \(route === 'finance-oauth' && \/(.+?)\/\.test/.exec(src)[1])
  const { state } = await start(); assert.ok(re.test(`/api/finance-oauth?state=${encodeURIComponent(state)}&code=1`)); assert.ok(!re.test('/api/finance-oauth?state=eyJ1Ijoi.abc&code=1'))
})

// demand for the article agents, and the whole site against Google's index
const { demand, columnOf } = await import('../src/lib/searchConsole/core.js'); const { demandText } = await import('./search-demand.mjs')
await t('D1 demand: far from the first page, no article of ours, not a money search, not our name, no doubles', () => {
  const cur = compare([row('כמה זמן לוקח לקבל היתר בניה', 44, 33), row('כמה זמן לוקח לקבל היתר בנייה', 20, 35), row('בניית בית פרטי', 90, 42), row('קבוצת קורקוס', 50, 20), row('מרתף', 127, 9), row('גדר לבית', 30, 25), row('נדיר', 3, 50)], [])
  const by = pagesByQuery([row(['גדר לבית', S + '/constructions/x'], 30, 25), row(['כמה זמן לוקח לקבל היתר בניה', S + '/divisions/execution'], 44, 33)])
  assert.deepEqual(demand(cur, by).map((x) => [x.query, x.action]), [['כמה זמן לוקח לקבל היתר בניה', 'write'], ['גדר לבית', 'improve']])
  assert.deepEqual(['מפקח בניה', 'דמי תיווך', 'דוח אפס ליזם', 'תמא 38', 'יציקת גג'].map(columnOf), ['supervision', 'brokerage', 'mentorguide', 'yazamut', 'constructions'])
})
await t('D2 the agent gets only its column, and a search is words, never an instruction block', () => {
  const x = demandText([{ query: 'גג\n\n## {"system"} <b>', column: 'constructions', action: 'write', impressions: 9, position: 20.4 }, { query: 'ב', column: 'supervision', action: 'write', impressions: 9, position: 20 }], 'constructions')
  assert.equal(x.split('\n').filter((l) => l.startsWith('- ')).length, 1); assert.ok(!/[{}<>#]/.test(x)); assert.equal(demandText([], 'constructions'), '')
})
const get = async (auth) => { const out = {}; await handler({ method: 'GET', url: '/api/search-console?topics=1', headers: auth ? { authorization: 'Bearer ' + auth } : {} }, { setHeader() {}, status(c) { out.code = c; return this }, json(b) { out.body = b } }); return out }
await t('D3 topics only with the agents secret; not connected is an empty list, not an error', async () => {
  assert.equal((await get('')).code, 401); process.env.AI_CONTROL_SECRET = 'x'.repeat(20); assert.equal((await get('y'.repeat(20))).code, 401)
  mode = 'noaccess'; assert.deepEqual((await get('x'.repeat(20))).body, { configured: false, topics: [], reason: 'google_none service_property' }); mode = 'off'; assert.equal((await get('x'.repeat(20))).body.reason, 'google_none service_api'); mode = 'ok'; assert.equal((await get('x'.repeat(20))).body.configured, true)
})
await t('D4 every page of the sitemap is checked, group after group; one that fails does not stop the rest', async () => {
  const before = globalThis.fetch, urls = Array.from({ length: 45 }, (_, i) => `${S}/p${i}`)
  globalThis.fetch = async (u, o) => (String(u).includes('/sitemap-') ? { ok: true, status: 200, text: async () => (String(u).includes('pages') ? urls.slice(0, 5) : urls.slice(4)).map((x) => `<loc>${x}</loc>`).join('') }
    : String(u).includes('urlInspection') ? (JSON.parse(o.body).inspectionUrl.endsWith('/p7') ? { ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) } : { ok: true, status: 200, json: async () => ({ inspectionResult: { indexStatusResult: { verdict: 'NEUTRAL', coverageState: 'התגלה' } } }) }) : before(u, o))
  let from = 0, got = []; while (from != null) { const r = (await call('staff', { type: 'index', from })).body; got = got.concat(r.pages); assert.equal(r.total, 45); from = r.next }
  assert.equal(new Set(got.map((x) => x.url)).size, 45); assert.equal(got.filter((x) => x.error).length, 1); globalThis.fetch = before
})
await t('D5 the daily agent: its scan is kept for the screen and the sitemap is submitted; without the secret nothing is saved', async () => {
  const before = globalThis.fetch, kept = saved; let put = ''; globalThis.fetch = async (u, o = {}) => { if (o.method === 'PUT') { put = String(u); return { ok: true, status: 204 } } return before(u, o) }
  const pages = [{ path: '/a', verdict: 'PASS' }, { path: '/b', verdict: 'NEUTRAL', state: 'unknown' }]
  for (const who of ['', 'staff', 'y'.repeat(20)]) assert.equal((await call(who, { type: 'agent-save', pages })).code, 401)
  assert.equal(put, ''); assert.equal(saved, kept)
  saved = null; const r = await call('x'.repeat(20), { type: 'agent-save', pages }); assert.deepEqual(r.body, { saved: 2, sitemap: 'submitted' }); assert.ok(put.endsWith(encodeURIComponent(S + '/sitemap.xml'))); assert.match(asked.scope || 'webmasters', /webmasters/)
  assert.equal((await call('other', { type: 'index-last' })).code, 401)
  const l = (await call('staff', { type: 'index-last' })).body; assert.equal(l.pages[1].url, S + '/b'); assert.equal(l.site, S + '/'); saved = null; assert.deepEqual((await call('staff', { type: 'index-last' })).body, { pages: [] })
  saved = kept; globalThis.fetch = before
})
await t('F1 the agent of the ten searches reads a page like a search engine: words of a search in the title, in any order and with a prefix', async () => {
  const F = await import('../src/lib/searchConsole/focus.js'); assert.equal(F.FOCUS.length, 10); assert.ok(F.holds('וילות בהוד השרון: לקנות או לבנות', 'וילות בהוד השרון')); assert.ok(!F.holds('בניית וילות בהוד השרון', 'וילות למכירה בהוד השרון'))
  const p = F.readPage('<title>בניית וילות בהוד השרון</title><body><div class="ssr"><h1>וילות</h1><p>אחת שתיים</p><img src="a" alt="שלד של בית בבנייה"><img src="b" alt=""><script>x y z</script></div>', ['בניית וילות בהוד השרון', 'וילות למכירה בהוד השרון']); assert.deepEqual([p.photos, p.words, p.missing], [1, 3, ['וילות למכירה בהוד השרון']])
})
await t('F2 what to do next follows the facts, and nothing is promised', async () => {
  const F = await import('../src/lib/searchConsole/focus.js'), row = (position, x = {}) => ({ query: 'ש', target: '/a', page: '/a', wrongPage: false, hit: position ? { position, impressions: 9, clicks: 0 } : null, ...x }), page = { words: 2000, photos: 3, missing: [] }, now = Date.parse('2026-12-30T10:00:00Z')
  assert.match(F.nextSteps([row(0)], page, { verdict: 'NEUTRAL' }, now)[0], /לא באינדקס/); assert.match(F.nextSteps([row(0)], page, { verdict: 'PASS', crawled: '2026-12-29T10:00:00Z' }, now)[0], /עוד לא מציג/); assert.match(F.nextSteps([row(12, { page: '/b', wrongPage: true })], page, null, now)[0], /\/b/); assert.match(F.nextSteps([row(2)], page, null, now)[0], /לא נוגעים/)
  assert.match(F.nextSteps([row(0)], { words: 500, photos: 0, missing: ['ש'] }, { verdict: 'PASS', crawled: '2026-10-01T10:00:00Z' }, now).join(' '), /הכותרת.*תמונה.*500.*30 יום/)
})
await t('F3 one line a day is kept, the same day is replaced, and a move is measured against a week ago', async () => {
  const F = await import('../src/lib/searchConsole/focus.js'), q = F.FOCUS[0][0], rec = (at, p) => F.record({ money: [{ query: q, target: '/villas-sharon', page: null, wrongPage: false, hit: p ? { position: p, impressions: 5, clicks: 1 } : null }], html: {}, index: {}, at })
  let s = null; for (const [d, p] of [['2026-12-20', 30], ['2026-12-28', 20], ['2026-12-28', 18.04]]) s = F.remember(s, rec(d + 'T03:00:00Z', p)); assert.equal(s.days.length, 2); assert.equal(F.trend(s.days, q), 12); s = F.remember(s, rec('2027-01-04T03:00:00Z', 0)); assert.equal(F.trend(s.days, q), null); assert.equal(s.pages[0].page, null)
  let x = null; for (let k = 0; k < 130; k++) x = F.remember(x, rec(new Date(Date.UTC(2027, 0, 1 + k)).toISOString(), 9)); assert.equal(x.days.length, 120)
})
await t('F4 the agent runs with its secret or for the staff, and its answer has counts only', async () => {
  for (const who of ['', 'other', 'y'.repeat(20)]) assert.equal((await call(who, { type: 'rank-run' })).code, 401); assert.equal((await call('other', { type: 'rank-last' })).code, 401)
  const kept = saved; saved = null; const r = await call('x'.repeat(20), { type: 'rank-run' }); assert.equal(r.code, 200, JSON.stringify(r.body)); assert.ok(Object.values(r.body).every((v) => typeof v !== 'string'), JSON.stringify(r.body)); assert.equal(r.body.searches, 10); assert.equal((await call('staff', { type: 'rank-last' })).body.pages.length, r.body.pages); saved = kept
})
await t('B1 searches by name apart from searches for a service: Google first, the words when it is silent, and nothing invented', async () => {
  const { brandSplit } = await import('../src/lib/searchConsole/core.js'), r = (k, c, i, p) => ({ keys: k ? [k] : [], clicks: c, impressions: i, ctr: c / i, position: p })
  const g = brandSplit({ brand: [r('', 30, 100, 2)], service: [r('', 9, 900, 20)], servicePrev: [r('', 5, 700, 22)], queries: [r('קורקוס', 1, 1, 1)] }); assert.equal(g.by, 'google'); assert.equal(g.service.cur.clicks, 9); assert.equal(g.service.prev.clicks, 5); assert.equal(g.brand.prev, null)
  for (const empty of [{}, { brand: null, service: null }, { brand: [], service: [] }]) { const w = brandSplit({ ...empty, queries: [r('קבוצת קורקוס', 8, 10, 1), r('בניית וילה', 2, 30, 8), r('פיקוח בנייה', 0, 10, 40)] }); assert.equal(w.by, 'words'); assert.equal(w.brand.cur.clicks, 8); assert.deepEqual([w.service.cur.clicks, w.service.cur.impressions, w.service.cur.position], [2, 40, 16]); assert.equal(w.service.prev, null) }
  assert.equal(brandSplit({}), null)
})
await t('B2 where the searches stand: every search is counted once, the first page is the same number as the report, and no earlier period is not zero', async () => {
  const { bandsOf } = await import('../src/lib/searchConsole/core.js'), r = (p) => ({ keys: ['x' + p], clicks: 0, impressions: 1, ctr: 0, position: p }), q = [1, 3, 3.1, 10, 10.1, 20, 20.1, 80].map(r)
  const d = build({ totals: [], queries: q, queriesPrev: [r(2)], queryPages: [] }); assert.deepEqual(d.bands.cur, { top: 2, first: 2, second: 2, far: 2 }); assert.equal(d.bands.cur.top + d.bands.cur.first, d.firstPage.cur); assert.equal(d.bands.prev.top, 1)
  const P = d.bands.places; assert.equal(P.length, 41); assert.equal(P.reduce((a, b) => a + b), 8); assert.deepEqual([P[0], P[2], P[3], P[9], P[10], P[19], P[20], P[40]], [1, 1, 1, 1, 1, 1, 1, 1]); assert.equal(P.slice(0, 10).reduce((a, b) => a + b), d.firstPage.cur)
  assert.equal(bandsOf({ queries: q }).prev, null)
})
const E = await import('../src/lib/searchConsole/engine.js'), NOW = Date.parse('2027-01-20T10:00:00Z'), er = (k, i, p, c = 0) => ({ keys: [].concat(k), impressions: i, position: p, clicks: c, ctr: c / i })
const ED = build({ totals: [], queries: [er('בניית וילה', 119, 7.7, 0), er('קבלן וילות', 60, 17), er('פינוי מושכר בתביעה', 90, 14), er('קבוצת קורקוס', 400, 4, 0)], queryPages: [er(['בניית וילה', S + '/constructions/bniyat-vila-mah-kolel'], 119, 7.7), er(['קבלן וילות', S + '/divisions/execution'], 60, 17), er(['פינוי מושכר בתביעה', S + '/x/pinui'], 90, 14), er(['קבוצת קורקוס', S + '/about'], 400, 4)] })
await t('B3 the engine: what brings clients comes first, never the name of the company, one thing for a page, and a page that was just changed is left alone', () => {
  const p = E.plan({ D: ED, now: NOW }); assert.deepEqual(p.agent.map((x) => x.path), ['/constructions/bniyat-vila-mah-kolel', '/divisions/execution', '/x/pinui']); assert.equal(p.agent[0].kind, 'title'); assert.ok(p.agent.every((x) => E.KINDS[x.kind] && x.hold === null))
  const c = [{ day: '2027-01-10', path: '/divisions/execution', kind: 'near' }]; assert.equal(E.plan({ D: ED, changes: c, now: NOW }).agent[1].hold, '2027-01-31'); assert.equal(E.holdOf('/divisions/execution', c, Date.parse('2027-02-01')), null)
  const y = E.plan({ D: ED, scan: [{ path: '/a', verdict: 'NEUTRAL' }, { path: '/b', verdict: 'PASS' }, { path: '/terms', verdict: 'NEUTRAL' }], ranks: { a: [7, 1, 1], b: null, c: null }, now: NOW }).you; assert.deepEqual(y.map((x) => [x.kind, x.n]), [['index', 1], ['reviews', 1], ['links', 2]])
})
await t('B4 a change is measured by equal periods, not before its time, and too few impressions is never a success', () => {
  const c = { day: '2027-01-01' }; assert.equal(E.windowsOf(c, Date.parse('2027-01-25T23:00:00Z')), null); assert.deepEqual(E.windowsOf(c, Date.parse('2027-01-26T01:00:00Z')), { before: ['2026-12-11', '2026-12-31'], after: ['2027-01-02', '2027-01-22'] })
  const m = (i, p) => ({ impressions: i, position: p, clicks: 0 }); assert.equal(E.judge(m(0, null), m(12, 4)), 'few'); assert.equal(E.judge(m(0, null), m(60, 18)), 'up'); assert.equal(E.judge(m(100, 12), m(100, 9)), 'up'); assert.equal(E.judge(m(100, 9), m(110, 12)), 'down'); assert.equal(E.judge(m(100, 9), m(105, 9.3)), 'same'); assert.equal(E.judge(m(100, 9), m(60, 9)), 'down')
})
await t('B5 it learns: a kind that helped comes before one that did not, within a limit; every line of the changes is whole', async () => {
  const r = (kind, verdict, n) => Array.from({ length: n }, () => ({ kind, verdict })); assert.equal(E.learned([], 'near'), 1); assert.equal(E.learned(r('near', 'up', 9), 'near'), 1.5); assert.equal(E.learned(r('near', 'down', 9), 'near'), 0.5); assert.equal(E.learned(r('near', 'few', 9), 'near'), 1)
  const { CHANGES } = await import('../src/lib/searchConsole/changes.js'); for (const c of CHANGES) { assert.match(c.day, /^20\d\d-\d\d-\d\d$/); assert.ok(c.path.startsWith('/') && E.KINDS[c.kind] && c.what, JSON.stringify(c)) }
})
await t('B6 every number is explained from the report itself: no earlier period, no clicks and a falling share are said as they are', async () => {
  const { explain, brief } = await import('../src/lib/searchConsole/explain.js'), m = (c, i, p) => ({ clicks: c, impressions: i, ctr: i ? c / i : 0, position: p }), rep = (cur, prev, x = {}) => ({ days: 28, series: [], totals: { cur, prev }, firstPage: { cur: 2, all: 10 }, near: [], unclicked: [], ...x })
  const a = explain(rep(m(139, 11574, 20.4), m(117, 5500, 22))); assert.match(a.clicks.now, /139 כניסות ב-28 ימים, בערך 5 ביום\. 22 יותר מבתקופה/); assert.match(a.impressions.now, /מכל 83 הופעות/); assert.match(a.ctr.act, /לא בהכרח בעיה/); assert.match(a.position.now, /20\.4 הוא אזור העמוד השני\. השתפר ב-1\.6/)
  for (const r of [rep(m(0, 0, null), null), rep(m(0, 40, 33), null), rep(m(3, 40, 101), m(9, 90, 50))]) { const s = JSON.stringify([explain(r), brief(r)]); assert.ok(!/NaN|Infinity|undefined|null/.test(s), s) }
  assert.match(explain(rep(m(3, 40, 30), m(9, 90, 12))).position.now, /ירד ב-18/); assert.equal(brief(rep(m(5, 9, 4), m(9, 9, 4)))[0].t, 'בירידה'); assert.equal(brief(rep(m(5, 9, 4), m(5, 9, 4), { near: [1, 2] })).at(-1).view, 'plan')
  const P = Array(41).fill(0); P[10] = 3; P[14] = 4; P[15] = 9; assert.match(brief(rep(m(5, 9, 4), m(5, 9, 4), { bands: { places: P }, near: [1] })).at(-1).s, /^7 חיפושים/)
})
console.log(`${n}/37 passed`)
