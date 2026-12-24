// What the content engine costs in Supabase traffic, measured on public/engine/bridge.js against a fake server that holds
// collections of the real sizes (2026-12-24: one open tab went through the free plan's 5 GB). Also checks that sync still works.
// node scripts/engine-traffic-test.mjs [path to another bridge.js to measure]   Needs Playwright with Chromium.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const file = process.argv[2] || 'public/engine/bridge.js'
const measureOnly = !!process.argv[2]
// [collection, rows, rows written together at the newest time, bytes a row]
const SIZES = [['posts', 11483, 1, 1900], ['photos', 229, 1, 400], ['competitors', 109, 7, 3200], ['drafts', 112, 112, 2400], ['videos', 19, 1, 2800], ['schedule', 33, 1, 500], ['meta_ads', 5963, 8, 700], ['meta_scans', 25, 1, 3400], ['meta_favorites', 0, 0, 0], ['comp_posts', 57, 12, 1950], ['comp_shots', 2458, 12, 1500]]
// 'posts' is asked for by the bridge itself as soon as it runs (prefetch)
const ts = (ms) => new Date(ms).toISOString().replace('Z', '000+00:00')
const T0 = Date.parse('2026-12-01T00:00:00Z')
const db = new Map(SIZES.map(([c, n, last, len]) => [c, new Map(Array.from({ length: n }, (_, i) => [`${c}-${String(i).padStart(5, '0')}`, { data: { n: i, t: 'x'.repeat(len) }, at: ts(i >= n - last ? T0 : T0 - (n - i) * 1000) }]))]))
let clock = Date.parse('2026-12-24T08:00:00Z'), stat = { n: 0, bytes: 0, posts: 0 }
const write = (c, id, data) => db.get(c).set(id, { data, at: ts(clock += 5) })
function serve(req) {
  const u = new URL(req.url()), q = u.searchParams, m = req.method()
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Content-Range' }
  if (m === 'OPTIONS') return { status: 200, headers: H }
  if (m === 'POST') { stat.posts++; const b = JSON.parse(req.postData()); write(b.collection, b.id, b.data); return { status: 201, headers: H } }
  let rows = []
  const take = (c, op, t) => [...db.get(c)].filter(([, r]) => !op || (op === 'gt' ? r.at > t : r.at >= t)).map(([id, r]) => ({ collection: c, id, data: r.data, updated_at: r.at }))
  if (q.get('or')) for (const x of q.get('or').matchAll(/collection\.eq\."([^"]+)",updated_at\.gt\."([^"]+)"/g)) rows.push(...take(x[1], 'gt', x[2]))
  else { const f = /^(gte?)\.(.+)$/.exec(q.get('updated_at') || ''); rows = take(q.get('collection').slice(3), f && f[1], f && f[2]); const ids = /^in\.\((.*)\)$/.exec(q.get('id') || ''); if (ids) { const w = new Set(JSON.parse('[' + ids[1] + ']')); rows = rows.filter((r) => w.has(r.id)) } }
  const total = rows.length, off = +(q.get('offset') || 0); rows = rows.slice(off, off + +(q.get('limit') || 1e9))
  const cols = q.get('select').split(','); const body = m === 'HEAD' ? '' : JSON.stringify(rows.map((r) => Object.fromEntries(cols.map((k) => [k, r[k]]))))
  stat.n++; stat.bytes += body.length
  return { status: 200, headers: { ...H, 'content-type': 'application/json', 'content-range': `0-0/${total}` }, body }
}
const br = await chromium.launch(); const page = await br.newPage()
page.on('pageerror', (e) => { console.log('page error', e.message); process.exitCode = 1 })
await page.clock.install({ time: new Date('2026-12-24T08:00:00Z') })
await page.route('**/*', (r) => (r.request().url().includes('/rest/v1/') ? r.fulfill(serve(r.request())) : r.fulfill({ contentType: 'text/html', body: '<!doctype html><body>x</body>' })))
await page.goto('https://engine.test/')
await page.evaluate(() => { localStorage.setItem('engine_epoch', '2026-10-05-import'); localStorage.setItem('sb-filnzlnvujnlazwcxbuq-auth-token', JSON.stringify({ access_token: 't', expires_at: 4e9 })) })
const src = readFileSync(file, 'utf8')
async function open() {
  await page.goto('https://engine.test/'); await page.evaluate(src)
  await page.evaluate((cols) => { window.seen = {}; window.size = {}; cols.forEach((c) => __engineBridge.db.collection(c).onSnapshot((s) => { size[c] = s.size; s.docChanges().forEach((x) => (seen[c] = seen[c] || []).push(x.type + ':' + x.doc.id)) })) }, SIZES.map((x) => x[0]))
  await run(20)
  for (let i = 0; i < 100; i++) { if (await page.evaluate((n) => Object.keys(size).length >= n, SIZES.length)) break; await run(2) }
  await page.evaluate(() => { seen = {} })
}
const real = (ms) => new Promise((r) => setTimeout(r, ms))
async function run(sec, step = 2) { for (let t = 0; t < sec; t += step) { await page.clock.runFor(step * 1000); await real(12) } }
const cost = async (name, f) => { stat = { n: 0, bytes: 0, posts: 0 }; await f(); await real(60); console.log(`${name.padEnd(46)} ${String(stat.n).padStart(6)} requests  ${(stat.bytes / 1048576).toFixed(3).padStart(9)} MB`); return { ...stat } }
const ok = (c, m) => { console.log((c ? 'ok    ' : 'FAIL  ') + m); if (!c) process.exitCode = 1 }

await cost('first opening (empty browser)', open); await run(20)
const again = await cost('opening again (browser has a copy)', open)
const work = await cost('10 minutes of work, nothing changes', async () => { for (let i = 0; i < 10; i++) { await page.keyboard.press('a'); await run(60) } })
const night = await cost('the tab left open and visible, 8 hours', async () => { await run(measureOnly ? 600 : 8 * 3600, measureOnly ? 2 : 60) })
if (measureOnly) { console.log(`(the 8 hours are 48 times the 10 minutes measured: ${night.n * 48} requests, ${(night.bytes * 48 / 1048576).toFixed(0)} MB)`); await br.close(); process.exit() }
ok(again.bytes < 20000, 'opening again brings only what changed')
ok(work.n < 90 && work.bytes < 20000, 'working costs under 90 small requests in ten minutes')
ok(night.n < 80 && night.bytes < 20000, 'a forgotten tab goes quiet')
const get = (c) => page.evaluate((x) => (seen[x] || []).join(' '), c)
// coming back, and changes made on another device
write('schedule', 'schedule-00003', { n: 1, moved: true }); write('photos', 'new-photo', { n: 2 })
await page.keyboard.press('a'); await run(4)
ok((await get('schedule')) === 'modified:schedule-00003' && (await get('photos')) === 'added:new-photo', 'after a night, the first touch brings what changed elsewhere')
write('drafts', 'drafts-00001', { n: 9 }); await run(14)
ok((await get('drafts')) === 'modified:drafts-00001', 'a change made elsewhere arrives within about 10 seconds')
db.get('videos').delete('videos-00002')
for (let i = 0; i < 6; i++) { await page.keyboard.press('a'); await run(60) }
ok((await get('videos')) === 'removed:videos-00002', 'a deletion made elsewhere arrives within about 5 minutes')
db.get('comp_posts').set('late', { data: { n: 5 }, at: ts(T0 - 5e6) })
for (let i = 0; i < 6; i++) { await page.keyboard.press('a'); await run(60) }
ok((await get('comp_posts')) === 'added:late', 'a row that was missed is found by the count')
await page.evaluate(() => __engineBridge.db.collection('schedule').doc('mine').set({ a: 1 })); await run(4)
ok((await get('schedule')).endsWith('added:mine') && db.get('schedule').get('mine').data.a === 1, 'a save goes up and shows at once')
// hidden tab
await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { get: () => window.vis || 'visible', configurable: true }); window.vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange')) })
const hid = await cost('hidden tab, 1 hour', () => run(3600, 30)); ok(hid.n <= 1, 'a hidden tab asks nothing')
write('schedule', 'schedule-00004', { n: 4 })
await page.evaluate(() => { window.vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')) }); await run(4)
ok((await get('schedule')).endsWith('modified:schedule-00004'), 'returning to the tab brings what changed')
await br.close()
