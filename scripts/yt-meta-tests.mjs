// YouTube uploads: never "made for kids", with a searchable title, a link and tags. Run: node scripts/yt-meta-tests.mjs
// The second half runs the real publishing function (supabase/functions/social/index.ts) against a fake database and a fake Metricool.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { transform } from 'esbuild'
import '../supabase/functions/social/yt-meta.js'
import { VIDEOS } from '../src/lib/socialVideos/seed.js'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const Y = globalThis.ytMeta
let n = 0
const test = async (name, f) => { await f(); n++; console.log('ok  ', name) }

await test('the engine page has the same rules as the server', () => assert.equal(read('public/engine/yt-meta.js'), read('supabase/functions/social/yt-meta.js')))
await test('yt-post.mjs gives the scheduled task the same details as the server', () => {
  const v = Object.values(VIDEOS)[0], ask = (x) => JSON.parse(execFileSync('node', [new URL('./yt-post.mjs', import.meta.url).pathname], { input: JSON.stringify(x), encoding: 'utf8' }))
  assert.deepEqual(ask({ label: v.title, title: v.title, text: v.caption, link: v.article }), { text: Y.description(v.caption, v.article), youtubeData: Y.data({ name: v.title, text: v.caption }) })
  assert.equal(ask({ label: 'a', title: 'כותרת שלי', text: 'x' }).youtubeData.title, 'כותרת שלי')
})
await test('nothing in the repository marks a video as made for kids', () => {
  let hits = ''
  try { hits = execFileSync('git', ['grep', '-nIiE', '(selfDeclaredMadeForKids|madeForKids)["\']?\\s*[:=]\\s*(true|1|!0)', '--', '.', ':!.claude', ':!scripts/yt-meta-tests.mjs'], { encoding: 'utf8', cwd: new URL('..', import.meta.url) }) } catch (e) { if (e.status !== 1) throw e }
  assert.equal(hits, '')
})
await test('every real video gets a full set of details', () => {
  for (const v of Object.values(VIDEOS)) {
    const d = Y.data({ name: v.title, text: v.caption })
    assert.equal(d.madeForKids, false); assert.equal(d.privacy, 'public'); assert.equal(d.category, 'EDUCATION')
    assert.ok([...d.title].length <= 100 && !/[<>–—]/.test(d.title), d.title)
    assert.ok(d.tags.length >= 4 && d.tags.join(',').length < 500)
    assert.ok(/https:\/\//.test(Y.description(v.caption, v.article)))
  }
})
await test('titles', () => {
  assert.equal(Y.title('החשבון שמחכה למגרש שלכם', '#קבוצתקורקוס #היטלהשבחה'), 'היטל השבחה: החשבון שמחכה למגרש שלכם')
  assert.equal(Y.title('מסע בניית וילה', '#בנייתוילה'), 'מסע בניית וילה')
  assert.equal(Y.title('רילס', 'בונים בית? יש בדיקה 👇\nעוד'), 'בונים בית? יש בדיקה')
  assert.equal(Y.title('final_3.mp4', ''), 'קבוצת קורקוס')
  assert.equal(Y.data({ name: 'x', text: '#היטלהשבחה', exact: 'הכותרת שלי' }).title, 'הכותרת שלי')
  assert.ok([...Y.title('מילה '.repeat(60), '#היטלהשבחה')].length <= 100)
})
await test('descriptions keep the text, add a link only when it is missing, and fit in 5,000 bytes', () => {
  assert.equal(Y.description('טקסט https://a.co.il/x', 'https://b.co.il'), 'טקסט https://a.co.il/x')
  assert.equal(Y.description('טקסט\n\n#א #ב', 'https://b.co.il/c'), 'טקסט\n\nלפרטים נוספים:\nhttps://b.co.il/c\n\n#א #ב')
  assert.ok(Buffer.byteLength(Y.description('שלום עולם '.repeat(900), '')) <= 5000)
})

// ---------- the real function
const dir = mkdtempSync(join(tmpdir(), 'yt-')), sent = []
const now = Date.now(), row = (o) => ({ item_id: 'a', brand: 'kurkoos', at: new Date(now + 600000).toISOString(), status: 'queued', attempts: 0, results: {}, media_kind: 'video', media_url: 'https://res.cloudinary.com/hb7875r8/v.mp4', label: 'החשבון שמחכה למגרש שלכם', title: 'החשבון שמחכה למגרש שלכם', text_ig: 'טקסט #היטלהשבחה', text_fb: 'טקסט', link: 'https://www.kurkoos-group.co.il/x', ...o })
const world = { queue: [], refuse: null }
globalThis.__db = { from: (t) => {
  const st = { op: 'select' }
  const done = () => {
    if (t === 'social_config') return { data: { value: ({ metricool_token: 'T', cron_secret: 'C' })[st.key] || '' } }
    if (t === 'social_accounts') return { data: [] }
    if (st.op === 'update') { if (st.id) Object.assign(world.queue.find((q) => q.item_id === st.id), st.v); return { data: [{ item_id: st.id }] } }
    return { data: world.queue.map((q) => ({ ...q })) }
  }
  const q = new Proxy({}, { get: (_, k) => k === 'then' ? (ok) => ok(done()) : (...a) => { if (k === 'update') { st.op = 'update'; st.v = a[0] } if (k === 'eq' && a[0] === 'key') st.key = a[1]; if (k === 'eq' && a[0] === 'item_id') st.id = a[1]; return q } })
  return q
} }
globalThis.Deno = { env: { get: () => undefined }, serve: (h) => { globalThis.__serve = h } }
globalThis.Deno.env.get = (k) => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'S' })[k]
globalThis.fetch = async (u, init = {}) => {
  if (String(u).includes('simpleProfiles')) return Response.json([{ id: 7115159, networksData: { instagramData: 'k', tiktokData: 'k', youtubeData: 'UC' } }])
  if (!String(u).includes('/v2/scheduler/posts')) throw new Error('unexpected ' + u)
  const b = JSON.parse(init.body); sent.push(b)
  return b.providers.some((p) => p.network === world.refuse) ? Response.json({ message: 'refused' }, { status: 400 }) : Response.json({ data: { id: sent.length } })
}
writeFileSync(join(dir, 'yt-meta.js'), read('supabase/functions/social/yt-meta.js'))
writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
const ts = read('supabase/functions/social/index.ts').replace(/import \{ createClient \}[^\n]+/, 'const createClient = () => globalThis.__db')
writeFileSync(join(dir, 'index.js'), (await transform(ts, { loader: 'ts', format: 'esm', target: 'es2022' })).code)
await import(pathToFileURL(join(dir, 'index.js')))
const run = async (rows, refuse = null) => { world.queue = rows; world.refuse = refuse; sent.length = 0; const r = await globalThis.__serve(new Request('https://x/social', { method: 'POST', headers: { 'x-cron-secret': 'C' }, body: '{"a":"run"}' })); const d = await r.json(); assert.equal(r.status, 200, JSON.stringify(d)); return d.ran }

await test('server: YouTube goes on its own, not for kids, with title, link and tags', async () => {
  await run([row({ nets: ['ig', 'tt', 'yt'] })])
  assert.deepEqual(sent.map((s) => s.providers.map((p) => p.network)), [['instagram', 'tiktok'], ['youtube']])
  assert.equal(sent[0].text, 'טקסט #היטלהשבחה'); assert.equal(sent[0].youtubeData, undefined)
  const y = sent[1]; assert.equal(y.youtubeData.madeForKids, false); assert.equal(y.youtubeData.title, 'היטל השבחה: החשבון שמחכה למגרש שלכם')
  assert.ok(y.text.includes('https://www.kurkoos-group.co.il/x')); assert.ok(y.youtubeData.tags.includes('היטל השבחה'))
  assert.equal(world.queue[0].status, 'done')
})
await test('server: a title written by hand is sent as it is', async () => { await run([row({ nets: ['yt'], title: 'הכותרת שלי' })]); assert.equal(sent[0].youtubeData.title, 'הכותרת שלי') })
await test('server: a refusal on YouTube keeps the other channels, and a retry sends only YouTube', async () => {
  await run([row({ nets: ['ig', 'yt'] })], 'youtube')
  const q = world.queue[0]; assert.equal(q.status, 'partial'); assert.ok(q.results.ig.id && q.results.yt.error)
  await run([q]); assert.deepEqual(sent.map((s) => s.providers[0].network), ['youtube']); assert.equal(world.queue[0].status, 'done')
})
await test('server: a picture never goes to YouTube', async () => { await run([row({ nets: ['ig', 'yt'], media_kind: 'image' })]); assert.equal(sent.length, 1); assert.equal(sent[0].providers[0].network, 'instagram') })
rmSync(dir, { recursive: true, force: true })
console.log(`\n${n} tests passed`)
