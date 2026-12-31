// The entrance of the scheduled task (TikTok and YouTube to Metricool) and the alert when a video did not go up.
// Run: node scripts/social-handoff-tests.mjs
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { alertMissing, alertText, dueNow, lastRun, missing } from '../server/_social-handoff.js'
import { onlyBridge, plans } from '../src/lib/socialVideos/schedule.js'
import { ready, seal, unseal } from './social-handoff.mjs'

let n = 0
const test = async (name, fn) => { await fn(); n++; console.log('ok   ' + name) }
const FILE = 'https://res.cloudinary.com/hb7875r8/video/upload/v1/kurkoos/a.mp4', KEY = 'k'.repeat(32), H = 3600e3
const T = Date.parse('2026-12-31T06:10:00Z')          // 08:10 in Israel, the morning run has just started
const row = (o = {}) => ({ item_id: 'sv-a-1', label: 'הכתם שחזר', title: 'הכתם שחזר', at: '2026-12-31T17:00:00+00:00', nets: ['fb', 'tt', 'yt'], status: 'queued', results: {}, brand: 'kurkoos', media_kind: 'video', media_url: FILE, text_ig: 'כיתוב', text_fb: 'פייס', link: null, last_error: null, created_at: '2026-12-30T10:00:00+00:00', updated_at: '2026-12-30T10:00:00+00:00', ...o })
const mc = (id) => ({ id, uuid: '-5473400141478738110', via: 'metricool', at: '2026-12-31T17:00:00Z' })

/* a stand-in for the database that obeys the filters of the address, as PostgREST does */
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'; process.env.AI_CONTROL_SECRET = KEY
const w = { rows: [], calls: [], race: null }
const reply = (b, status = 200) => new Response(JSON.stringify(b), { status })
const pass = (r, k, f) => { const [, op, v] = /^(\w+)\.(.*)$/s.exec(f), x = r[k], t = (s) => (/^(at|updated_at)$/.test(k) ? Date.parse(s) : s); return op === 'eq' ? t(x) === t(v) : op === 'neq' ? x !== v : op === 'in' ? v.slice(1, -1).split(',').includes(x) : op === 'gt' ? t(x) > t(v) : op === 'gte' ? t(x) >= t(v) : t(x) <= t(v) }
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url)); w.calls.push(`${init.method || 'GET'} ${u.pathname}`)
  if (!u.pathname.endsWith('/social_queue')) return reply({}, 401)
  if (init.method === 'PATCH' && w.race) { w.race(); w.race = null }
  const hit = w.rows.filter((r) => [...u.searchParams].every(([k, f]) => ['select', 'order'].includes(k) || pass(r, k, f)))
  if (init.method === 'PATCH') hit.forEach((r) => Object.assign(r, JSON.parse(init.body)))
  return reply(structuredClone(hit))
}
const { default: handler } = await import('../server/social-videos.js')
const ask = async (body, secret = KEY) => { const out = {}; const res = { setHeader() {}, status(c) { out.code = c; return res }, json(b) { out.body = b } }; await handler({ method: 'POST', headers: { authorization: `Bearer ${secret}` }, body }, res); return out }
const done = (o = {}) => ask({ a: 'handoff', do: 'done', item_id: 'sv-a-1', net: 'tt', id: '494989695', uuid: '-5473400141478738110', ...o })

await test('the door: only with the secret, and the secret opens nothing else', async () => {
  w.rows = [row()]
  for (const s of ['', 'x', 'j'.repeat(32), KEY + 'k']) assert.equal((await ask({ a: 'handoff', do: 'due' }, s)).code, 401, s)
  delete process.env.AI_CONTROL_SECRET; assert.equal((await ask({ a: 'handoff', do: 'due' }, '')).code, 401); process.env.AI_CONTROL_SECRET = KEY
  for (const a of ['sync', 'adopt', undefined]) assert.equal((await ask({ a, keys: ['x'] })).code, 403)
  for (const d of ['delete', undefined]) assert.equal((await ask({ a: 'handoff', do: d, item_id: 'sv-a-1', net: 'tt' })).code, 400)
})
await test('due: only a waiting Kurkoos video, only TikTok and YouTube, only until after the next run', () => {
  assert.deepEqual(dueNow([row()], T).map((x) => x.net), ['tt', 'yt']); assert.equal(dueNow([row()], T)[0].text, 'כיתוב')
  assert.deepEqual(dueNow([row({ results: { tt: mc('1') } })], T).map((x) => x.net), ['yt'])
  for (const o of [{ brand: 'afik' }, { media_kind: 'image' }, { status: 'cancelled' }, { status: 'done' }, { status: 'publishing' }, { nets: ['fb', 'ig'] }, { at: '2026-12-31T06:20:00Z' }, { at: '2027-01-01T07:00:00Z' }]) assert.equal(dueNow([row(o)], T).length, 0, JSON.stringify(o))
})
await test('done: writes one channel, and the row is finished only when every channel is', async () => {
  w.rows = [row({ status: 'partial', results: { fb: { id: '9' }, yt: { error: 'x' } }, last_error: 'x' }), row({ item_id: 'sv-b-1' })]; const other = structuredClone(w.rows[1])
  assert.deepEqual((await done()).body, { ok: true, status: 'partial' })
  assert.deepEqual(w.rows[0].results, { fb: { id: '9' }, yt: { error: 'x' }, tt: { id: '494989695', uuid: '-5473400141478738110', via: 'metricool', at: row().at } }); assert.equal(w.rows[0].last_error, 'x')
  assert.equal((await done({ id: '7' })).body.same, true); assert.equal(w.rows[0].results.tt.id, '494989695')
  assert.equal((await done({ net: 'yt', id: '494989753' })).body.status, 'done'); assert.equal(w.rows[0].last_error, null)
  assert.deepEqual(w.rows[1], other); assert.ok(!w.calls.some((c) => /^(POST|DELETE|PUT)/.test(c)))
})
await test('done: anything that is not a Metricool id, or not this video, is refused', async () => {
  w.rows = [row(), row({ item_id: 'sv-c-1', status: 'cancelled' }), row({ item_id: 'afik1', brand: 'afik' }), row({ item_id: 'fb1', nets: ['fb'] })]
  for (const o of [{ net: 'fb' }, { id: 'x' }, { id: '' }, { uuid: '' }, { uuid: "a' or 1" }, { item_id: 'a&status=eq.x' }, { item_id: '' }]) assert.equal((await done(o)).code, 400, JSON.stringify(o))
  assert.equal((await done({ item_id: 'sv-c-1' })).code, 409); for (const id of ['afik1', 'fb1', 'none']) assert.equal((await done({ item_id: id })).code, 404)
  assert.deepEqual(w.rows[0].results, {})
})
await test('done: the publishing server wrote the row in between, and nothing of it is lost', async () => {
  w.rows = [row()]; w.race = () => Object.assign(w.rows[0], { status: 'partial', results: { fb: { id: '5' } }, updated_at: '2026-12-31T17:00:09+00:00' })
  assert.equal((await done()).code, 200); assert.equal(w.rows[0].results.fb.id, '5'); assert.equal(w.rows[0].results.tt.id, '494989695')
})
await test('fail: the reason is kept, and a channel that is already handed over stays so', async () => {
  w.rows = [row()]; const fail = (net, error) => ask({ a: 'handoff', do: 'fail', item_id: 'sv-a-1', net, error })
  assert.equal((await fail('yt', '')).code, 400); await fail('yt', 'המכסה <b>נגמרה</b>\n'); assert.equal(w.rows[0].results.yt.error, 'Metricool: המכסה  b נגמרה /b'); assert.equal(w.rows[0].status, 'queued')
  await done(); await fail('tt', 'x'); assert.equal(w.rows[0].results.tt.id, '494989695')
})

await test('alert: what did not go up, what was not handed over in time, and what is not on the channel', () => {
  const at = (iso) => Date.parse(iso), kinds = (r, o) => missing([r], { bridge: true, ...o }).map((x) => `${x.net}:${x.kind}`)
  assert.equal(new Date(lastRun(T)).toISOString(), '2026-12-31T06:07:00.000Z'); assert.equal(new Date(lastRun(at('2026-12-31T03:00:00Z'))).toISOString(), '2026-12-30T16:07:00.000Z')
  assert.equal(new Date(lastRun(at('2026-07-01T05:30:00Z'))).toISOString(), '2026-07-01T05:07:00.000Z')
  assert.deepEqual(kinds(row(), { now: T }), [], 'the run is still working')
  assert.deepEqual(kinds(row(), { now: T + H }), ['tt:waiting', 'yt:waiting']); assert.deepEqual(kinds(row(), { now: T + H, bridge: false }), [])
  assert.deepEqual(kinds(row({ updated_at: '2026-12-31T06:30:00Z' }), { now: T + H }), [], 'scheduled after the run: the next one takes it')
  assert.deepEqual(kinds(row({ at: '2027-01-01T10:00:00Z' }), { now: T + H }), [], 'the evening run takes it')
  assert.deepEqual(kinds(row(), { now: at('2026-12-31T17:10:00Z') }), [], 'a few minutes late is not a failure')
  assert.deepEqual(kinds(row({ results: { fb: { id: '1' } } }), { now: at('2026-12-31T17:30:00Z') }), ['tt:late', 'yt:late']); assert.deepEqual(kinds(row({ status: 'cancelled' }), { now: at('2026-12-31T18:00:00Z') }), [])
  const sent = row({ status: 'done', results: { fb: { id: '1' }, tt: mc('1'), yt: mc('2') } }), o = { now: at('2026-12-31T19:00:00Z'), nets: { tt: { ok: true }, yt: { ok: true } } }
  assert.deepEqual(kinds(sent, { ...o, posts: [{ net: 'tt', at: '2026-12-31T16:59:40Z' }, { net: 'yt', at: '2026-12-30T21:35:00Z' }] }), ['yt:unseen'])
  assert.deepEqual(kinds(sent, { ...o, nets: { tt: { ok: false } } }), [], 'a network that did not answer says nothing'); assert.deepEqual(kinds(row(), { now: at('2027-01-03T19:00:00Z') }), [])
})
await test('alert: told once, and told again when the message did not go out', async () => {
  const docs = {}, out = [], rows = [row(), row({ item_id: 'x', label: 'דירה', nets: ['ig'], brand: 'afik' })], now = Date.parse('2026-12-31T17:30:00Z')
  const db = async (p, init) => { if (p.startsWith('social_queue')) return rows; if (init) { docs.v = JSON.parse(init.body)[0].data; return null } return docs.v ? [{ id: 'alerts', data: docs.v }] : [] }
  const go = (up) => alertMissing({ bridge: true, now }, db, async (t) => { out.push(t); return up })
  assert.equal((await go(false)).told, 0); assert.equal((await go(true)).told, 4); assert.equal((await go(true)).told, 0); assert.equal(out.length, 2)
  assert.match(out[1], /\*לא עלה:\*\n• הכתם שחזר, 31\.12\.2026, 19:00: פייסבוק, טיקטוק, יוטיוב\n• דירה \(אפיק הנחל\), 31\.12\.2026, 19:00: אינסטגרם/)
  assert.ok(!/[–—]/.test(alertText(['late', 'waiting', 'unseen'].map((kind) => ({ kind, net: 'yt', label: 'א', at: row().at })))))
})
await test('screen: says what happened, and does not offer a retry that cannot work', () => {
  const st = { accounts: [{ network: 'facebook', brand: 'kurkoos' }], mc: { set: false } }, m = 'טיקטוק: לא מחובר ב-Metricool'
  const p = plans([row({ post_id: 'sv:a', status: 'partial', results: { fb: { id: '1' }, tt: { error: m }, yt: mc('2') } })], T).a
  assert.equal(p.failed[0].error, 'לא נמסר ל-Metricool לפני המועד'); assert.equal(onlyBridge(p, st), true); assert.equal(onlyBridge(p, { ...st, mc: { networks: { tiktok: 'x', youtube: 'y' } } }), false)
  assert.equal(onlyBridge(plans([row({ post_id: 'sv:a', status: 'partial', results: { fb: { error: 'x' }, tt: { error: m }, yt: mc('2') } })], T).a, st), false); assert.equal(onlyBridge(null, st), false)
})
await test('script: the public log holds only a box this run can open, and the post is ready to send', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), text = JSON.stringify({ t: 'כיתוב ארוך '.repeat(900) })
  const box = seal(text, publicKey.export({ format: 'der', type: 'spki' }).toString('base64')); assert.match(box, /^[A-Za-z0-9+/=.]+$/); assert.equal(unseal(box, privateKey), text)
  const [tt, yt] = dueNow([row()], T).map(ready)
  assert.deepEqual([tt.network, tt.israelTime, tt.text, tt.tiktokData.title], ['tiktok', '2026-12-31T19:00', 'כיתוב', 'הכתם שחזר']); assert.ok(yt.text.includes('כיתוב') && yt.youtubeData && !tt.youtubeData && !tt.skip); assert.notEqual(yt.youtubeData.madeForKids, true)
  assert.ok(ready({ ...dueNow([row({ media_url: 'https://evil.example/a.mp4' })], T)[0] }).skip)
  const flow = readFileSync(new URL('../.github/workflows/social-handoff.yml', import.meta.url), 'utf8'); assert.ok(!/run:.*\$\{\{/.test(flow), 'an input never enters a shell line')
})
console.log(`\n${n} tests passed`)
