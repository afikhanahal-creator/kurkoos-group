// The rules of the admin tab "סרטונים לסושיאל": exact publish times, one record per post, and matching a post to its video.
// The texts are what Kurkoos really published (read on 2026-12-23), shortened. Run: node scripts/social-videos-tests.mjs
import assert from 'node:assert/strict'
import { articles, coverFiles, coverName, driveView, factCheck, firstLine, groupPosts, isoToIsrael, mergedVideos, israelDate, israelToIso, matchPosts, netOfUrl, postKey, published, rewritePrompt, similar, toIso } from '../src/lib/socialVideos/core.js'
import { BRIDGE_RUNS, REC_HOURS, addDays, bridgeProblem, nextBridge, bridged, busyDays, canEdit, connected, googleImage, isFile, mcProblem, monthGrid, dayOf, parseTime, pending, plans, queueItems, reelProblem, scheduleProblem } from '../src/lib/socialVideos/schedule.js'
import { POSTS, VIDEOS } from '../src/lib/socialVideos/seed.js'

let n = 0
const test = async (name, fn) => { await fn(); n++; console.log('ok   ' + name) }
const S = 'https://www.kurkoos-group.co.il'
const REAL = {
  plot: `קניתם מגרש. יש תוכניות, יש אדריכל, כבר בחרתם מטבח ויודעים איפה תהיה הבריכה. \n\nאז אפשר להתחיל לבנות?\n\nעדיין לא.\n\nבין החלום לבין הטרקטור הראשון יש דרך שלמה:\n✔️ בדיקת זכויות בנייה ותיק מידע\nכי בית לא מתחילים לבנות עם טרקטור. מתחילים עם החלטות נכונות.\n\n${S}/constructions/heter-bniya-bayit-prati\n\nקבוצת קורקוס | מהקרקע ועד המפתח\n#קבוצתקורקוס`,
  villa: `בניית וילה היא הרבה יותר מבניית בית \n\nתכנון, בדיקת המגרש ותקציב. היתרים, עבודות עפר, יסודות, מרתף ושלד. מערכות, איטום, חלונות וגמר. ובמקביל בריכה ופיתוח החצר.\nכל שלב צריך תכנון מדויק, ניהול מקצועי ופיקוח צמוד, ואנשי מקצוע שעובדים בתיאום מלא.\n\nבקבוצת קורקוס אנחנו מרכזים את כל אנשי המקצוע ומלווים את הפרויקט לכל אורכו:\n👉 ${S}/bniyat-vila-sharon\n📞 055-981-1814`,
  budget: `מתכננים לבנות בית פרטי? יש משהו שחשוב שתדעו \n\nרוב החריגות בתקציב מתחילות הרבה לפני שהקבלן מגיע לאתר.\nמרתף, מספר מפלסים, חלונות גדולים, בריכה ומערכות מתקדמות: כל אלה משפיעים על עלות הבנייה, וההחלטות לגביהם מתקבלות כבר בשלב התכנון.\n👉 ${S}/constructions/tichnun-bayit-prati`,
  budgetYt: 'קבוצת קורקוס   תכנון בית פרטי בלי חריגה מהתקציב\n',
  beton: `בדיקת החוזק של הבטון מגיעה רק 28 יום אחרי היציקה 🏗️\n\nעד אז השלד כבר מתקדם, ואם מתגלה בעיה, התיקון מורכב ויקר הרבה יותר.\n${S}/construction-supervision/pikuach-yetzikat-beton`,
  kablan: 'בונים בית? לפני שחותמים, יש בדיקה אחת שאסור לדלג עליה 👇\n\n"קבלן רשום" זה לא רק תעודה על הקיר. ברישום יש גם ענף וסיווג, והם צריכים להתאים להיקף הפרויקט שלכם.\n🔗 kurkoos-group.co.il/constructions/livchor-chevrat-bniya-bayit-prati\n📞 055-981-1814',
  // 2026-12-23, the start of the text: the video went up and the tab still said it had not
  heitel: 'המגרש שלכם עלה בערך? יכול להיות שמחכה לכם חשבון\n\nכשתוכנית חדשה מוסיפה למגרש זכויות בנייה, חצי מעליית הערך שהיא יצרה הולכת לוועדה המקומית. קוראים לזה היטל השבחה, ומשלמים אותו כשמוכרים את הנכס או כשמקבלים היתר בנייה.\n\nלפני שחותמים על מגרש:\n✅ מבקשים משמאי מקרקעין אומדן של ההיטל\n✅ כותבים בחוזה מי משלם, אתם או המוכר\n✅ בודקים אם מגיע לכם פטור',
  // published, but not on the list
  pikuach: `יזמים מתחילים מנסים לחסוך בפיקוח: "אגיע לבדוק אחרי כל שלב".\nהבעיה: כשמגיעים, כבר מאוחר לתקן. בטון שנוצק לא חוזר לתבנית, ואיטום שכוסה לא נבדק בלי לפרק.\n${S}/madrich-yazamim/mefakeach-shave-revach`,
  concrete28: `28 ימים. זה פרק הזמן שבו בטון מגיע לחוזק שהמהנדס תכנן. אין כפתור להאיץ את זה.\n1. יום 7: בדיקת חוזק ראשונה מראה אם הבטון בכיוון הנכון.\n2. יום 28: החוזק לפי התכנון.\n${S}/divisions/execution`,
  price: `המחיר למטר לא מספר כמה הבית באמת יעלה. ארבע החלטות קובעות את העלות: כמה מטרים בונים, בכמה מפלסים, האם יש מרתף, ואיזו רמת גמר רוצים בפנים.\n${S}/constructions/kama-ole-livnot-bayit-prati`,
}
const P = (net, at, text, more = {}) => ({ net, at, url: 'https://x', text, video: null, how: 'auto', ...more })

await test('times: Israel clock in winter, in summer, and back again', () => {
  assert.equal(israelDate('2026-12-14T07:20:42Z'), '14.12.2026, 09:20')
  assert.equal(israelDate('2026-07-01T07:20:42Z'), '1.7.2026, 10:20')
  assert.equal(israelDate('2026-12-31T22:30:00Z', { dateOnly: true }), '1.1.2027')
  for (const l of ['2026-12-14T09:20', '2026-07-01T10:20', '2026-01-01T00:05']) assert.equal(israelDate(israelToIso(l)), `${+l.slice(8, 10)}.${+l.slice(5, 7)}.${l.slice(0, 4)}, ${l.slice(11)}`)
  assert.equal(israelToIso('nonsense'), '')
  assert.equal(israelDate(''), '')
})
await test('times: every shape the networks answer with is the same moment', () => {
  const want = '2026-12-14T07:20:42.000Z'
  assert.equal(toIso('2026-12-14T07:20:42+0000'), want)
  assert.equal(toIso('2026-12-14T07:20:42+00:00'), want)
  assert.equal(toIso({ dateTime: '2026-12-14T09:20:42', timezone: 'Asia/Jerusalem' }), want)
  assert.equal(toIso({ dateTime: '2026-12-14T08:20:42', timezone: 'Europe/Madrid' }), want)
  assert.equal(toIso({ dateTime: '2026-12-14T07:20:42', timezone: 'UTC' }), want)
  assert.equal(toIso(Date.parse(want) / 1000), want)
  assert.equal(toIso(''), ''); assert.equal(toIso('soon'), '')
})
await test('one post, one key, whichever way it arrives', () => {
  assert.equal(postKey('fb', 'https://www.facebook.com/reel/1436981541553473/'), 'fb:1436981541553473')
  assert.equal(postKey('fb', 'https://www.facebook.com/kurkoos/videos/some-title/1436981541553473/'), 'fb:1436981541553473')
  assert.equal(postKey('ig', 'https://www.instagram.com/reel/Dg655HDI_BL/'), 'ig:Dg655HDI_BL')
  assert.equal(postKey('tt', 'https://www.tiktok.com/@kurkoos_group/video/7719056511913282836?utm_source=x'), 'tt:7719056511913282836')
  assert.equal(postKey('yt', 'https://www.youtube.com/shorts/-BaKjYhOTkg'), postKey('yt', 'https://youtu.be/-BaKjYhOTkg'))
  assert.equal(netOfUrl('https://vm.tiktok.com/abc'), 'tt'); assert.equal(netOfUrl('https://evil-facebook.com/x'), ''); assert.equal(netOfUrl('javascript:alert(1)'), '')
})
await test('Drive links: every form becomes a view link, anything else is refused', () => {
  const id = '1pEYT9h9iCSN7hC67VGFpDKsuThniNqje'
  for (const u of [`https://drive.google.com/file/d/${id}/view?usp=sharing`, `https://drive.google.com/open?id=${id}`, `https://drive.google.com/file/u/0/d/${id}/edit`]) assert.equal(driveView(u), `https://drive.google.com/file/d/${id}/view`)
  assert.equal(driveView(`https://drive.google.com/drive/folders/${id}?usp=x`), `https://drive.google.com/drive/folders/${id}`)
  for (const u of ['', 'x', 'http://drive.google.com/file/d/' + id, 'https://drive.google.com.evil.com/file/d/' + id, 'javascript:alert(1)']) assert.equal(driveView(u), '')
})
await test('the cover download: the full file first, a cover replaced by hand as it is, and a clean Hebrew file name', () => {
  assert.deepEqual(coverFiles('/social-videos/mas-shevach.webp'), ['/social-videos/full/mas-shevach.webp', '/social-videos/mas-shevach.webp'])
  assert.deepEqual(coverFiles('https://x.supabase.co/storage/v1/a.webp'), ['https://x.supabase.co/storage/v1/a.webp'])
  assert.deepEqual(coverFiles(''), [])
  assert.equal(coverName('לפני שסוגרים את הקירות'), 'לפני שסוגרים את הקירות – קאבר.jpg')
  assert.equal(coverName('מה/מו: "למה"?'), 'מה מו למה – קאבר.jpg')
  assert.equal(coverName(' '), 'סרטון – קאבר.jpg')
})
await test('seed: every video has a cover, a Drive link, a caption with its article; every post has its key and its video', async () => {
  const { existsSync } = await import('node:fs')
  for (const [id, v] of Object.entries(VIDEOS)) {
    assert.ok(existsSync(new URL('../public' + v.cover, import.meta.url)), id)
    assert.ok(existsSync(new URL('../public' + coverFiles(v.cover)[0], import.meta.url)), `${id}: the full 1080x1920 cover for the download is missing in public/social-videos/full/`)
    assert.equal(driveView(v.drive), v.drive, id)
    assert.ok(v.caption.includes(v.article) && !v.caption.startsWith(v.title), id)
  }
  for (const [k, p] of Object.entries(POSTS)) { assert.equal(postKey(p.net, p.url), k); assert.ok(VIDEOS[p.video], k); assert.equal(new Date(p.at).toISOString().replace('.000', ''), p.at) }
  // a TikTok id holds the second of the upload: the recorded times are really UTC, and not Israel time
  for (const [k, p] of Object.entries(POSTS)) if (p.net === 'tt') assert.ok(Math.abs(Number(BigInt(k.slice(3)) >> 32n) * 1000 - Date.parse(p.at)) < 60_000, k)
})
await test('matching: what was really published finds its video, on every network', () => {
  const posts = {
    a: P('fb', '2026-12-14T07:20:42Z', REAL.plot), b: P('ig', '2026-12-10T10:36:05Z', REAL.villa), c: P('tt', '2026-12-09T07:11:11Z', REAL.budget.replace(/\n+/g, ' ')),
    d: P('yt', '2026-12-09T11:57:11Z', REAL.budgetYt), e: P('fb', '2026-12-08T07:38:16Z', REAL.beton), f: P('ig', '2026-12-06T09:11:38Z', REAL.kablan),
    g: P('ig', '2026-12-23T08:23:07Z', REAL.heitel), h: P('tt', '2026-12-23T08:23:15Z', REAL.heitel.replace(/\n+/g, ' ')),
  }
  assert.deepEqual(matchPosts(VIDEOS, posts), { a: 'plot-permit', b: 'villa-journey', c: 'tichnun-budget', e: 'beton-bdika', f: 'kablan-rashum', g: 'heitel-hashbacha', h: 'heitel-hashbacha' })   // d: five words are not enough to be sure
})
await test('matching: a similar subject is not the same video, and a video is never published before it was made', () => {
  const posts = { a: P('fb', '2026-10-16T14:21:45Z', REAL.concrete28), b: P('fb', '2026-12-16T14:21:45Z', REAL.concrete28), c: P('fb', '2026-12-03T13:02:00Z', REAL.pikuach), d: P('fb', '2026-12-01T12:04:55Z', REAL.price), e: P('fb', '2026-11-01T07:00:00Z', REAL.beton), f: P('fb', '2026-12-20T07:00:00Z', '') }
  assert.deepEqual(matchPosts(VIDEOS, posts), {})
})
await test('matching: what a person decided stays, also "not this video" and "ignore"', () => {
  const posts = { a: P('fb', '2026-12-14T07:20:42Z', REAL.plot, { how: 'hand' }), c: P('ig', '2026-12-14T07:20:42Z', REAL.plot, { how: 'skip' }), b: P('fb', '2026-12-14T07:20:42Z', REAL.plot, { how: 'hand', video: 'mas-shevach' }) }
  assert.deepEqual(matchPosts(VIDEOS, posts), {})
  assert.deepEqual(groupPosts(posts).map((g) => g.keys), [['a']])   // it can still be given to another video; the ignored one is gone
  assert.deepEqual(matchPosts({ ...VIDEOS, 'plot-permit': { ...VIDEOS['plot-permit'], hidden: true } }, { a: P('fb', '2026-12-14T07:20:42Z', REAL.plot) }), {})
})
await test('matching: a post that went up by hand with other words is found by the note that was written about it', () => {
  const note = (net, at, video = 'heitel-hashbacha') => ({ net, at, url: '', text: '', thumb: '', video, how: 'hand' })
  const own = P('fb', '2026-12-23T08:21:07Z', 'סרטון חדש, מוזמנים לצפות')
  assert.deepEqual(matchPosts(VIDEOS, { n: note('fb', '2026-12-23T08:20:00.000Z'), own }), { own: 'heitel-hashbacha' })
  assert.deepEqual(matchPosts(VIDEOS, { n: note('ig', '2026-12-23T08:20:00.000Z'), own }), {})                       // another network
  assert.deepEqual(matchPosts(VIDEOS, { n: note('fb', '2026-12-23T04:00:00.000Z'), own }), {})                       // hours apart
  assert.deepEqual(matchPosts(VIDEOS, { n: note('fb', '2026-12-23T08:20:00.000Z'), own, two: { ...own, at: '2026-12-23T08:40:00Z' } }), {})   // two candidates: a person decides
})
await test('dates on a card: the note written by hand gives way to the post itself, and only to it', () => {
  const note = { net: 'fb', at: '2026-12-23T08:20:00.000Z', url: '', video: 'v', how: 'hand' }
  const fb = P('fb', '2026-12-23T08:21:07Z', '', { video: 'v' }), ig = P('ig', '2026-12-23T08:23:07.000Z', '', { video: 'v' }), other = P('fb', '2026-12-23T08:21:07Z', '')
  const keys = (posts) => (published(posts).v || []).map((p) => p.key)
  assert.deepEqual(keys({ ig, note, fb, other }), ['fb', 'ig'])
  assert.deepEqual(keys({ ig, note, other }), ['note', 'ig'])
  assert.deepEqual(keys({ note, late: { ...fb, at: '2027-01-20T08:00:00Z' } }), ['note', 'late'])   // published again weeks later: two dates
  assert.deepEqual(published({ other }), {})
})
await test('posts that are not on the list: one line for a video on several networks', () => {
  const g = groupPosts({ a: P('fb', '2026-12-03T13:02:00Z', REAL.pikuach), b: P('fb', '2026-12-03T12:59:57Z', REAL.pikuach), c: P('tt', '2026-12-03T11:52:06Z', REAL.pikuach.replace(/\n/g, ' ')), d: P('ig', '2026-12-01T12:04:55Z', REAL.price), e: P('ig', '2026-12-01T12:04:55Z', REAL.price, { video: 'x' }) })
  assert.deepEqual(g.map((x) => x.keys.sort().join()), ['a,b,c', 'd'])
  assert.equal(g[0].at, '2026-12-03T11:52:06Z')
  assert.ok(firstLine(REAL.price).length <= 81)
})
await test('caption styles: the prompt keeps the facts, and the check says what changed', () => {
  const before = VIDEOS['mas-shevach'].caption
  const p = rewritePrompt({ title: 'x', caption: before, style: 'short', ask: 'בלי אימוג׳י' })
  assert.ok(p.includes(before) && p.includes('קצר מאוד') && p.includes('בלי אימוג׳י'))
  assert.deepEqual(factCheck(before, before), [])
  assert.equal(factCheck(before, 'תוך 45 יום').length, 3)
  assert.deepEqual(factCheck('עולה 1,000 ש״ח', 'רק 1,000 ש״ח'), [])
  assert.ok(similar('', '') === 0 && articles(`${S}/divisions/execution ${S}`).size === 0)
})

// ---------- the server, against a stand-in for Supabase and the networks ----------
process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service'
process.env.CRON_SECRET = 'cron'; delete process.env.METRICOOL_USER_TOKEN; delete process.env.METRICOOL_TOKEN
const world = { staff: true, accounts: [], mc: '', docs: {}, graph: 'ok', calls: [] }
const embed = (list) => `<html><script id="__FRONTITY_CONNECT_STATE__" type="application/json">${JSON.stringify({ source: { data: { '/embed/@kurkoos_group': { videoList: list } } } })}</script></html>`
const TT = [{ id: '7722412168095829249', desc: REAL.heitel.replace(/\n+/g, ' '), coverUrl: 'https://p16-common-sign.tiktokcdn-us.com/a.jpg', privateItem: false }, { id: '7719056511913282836', desc: REAL.plot, privateItem: false }, { id: '7700000000000000001', desc: 'x', privateItem: true }]
const ok = (body, type = 'application/json') => new Response(typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body), { headers: { 'content-type': type } })
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input)); world.calls.push(`${init.method || 'GET'} ${u.hostname}${u.pathname}`)
  if (u.hostname === 'db.test') {
    if (u.pathname === '/auth/v1/user') return ok({ id: 'u1' })
    if (u.pathname.endsWith('/is_site_staff')) return ok(world.staff)
    if (u.pathname.endsWith('/social_accounts')) { assert.equal(u.searchParams.get('brand'), 'eq.kurkoos'); return ok(world.accounts) }
    if (/\/ai_\w+$/.test(u.pathname)) return ok([])
    if (u.pathname.endsWith('/social_config')) return ok(world.mc ? [{ value: world.mc }] : [])
    if (u.pathname.startsWith('/storage/')) return ok({})
    if (u.pathname.endsWith('/social_queue')) return ok([])
    if (init.method === 'POST') { for (const r of JSON.parse(init.body)) world.docs[`${r.collection}/${r.id}`] = r.data; return new Response(null, { status: 201 }) }
    const c = u.searchParams.get('collection').slice(3)
    return ok(Object.entries(world.docs).filter(([k]) => k.startsWith(c + '/')).map(([k, data]) => ({ id: k.slice(c.length + 1), data })))
  }
  if (u.hostname === 'graph.facebook.com') {
    if (world.graph !== 'ok') return new Response(JSON.stringify({ error: { message: 'bad token access_token=SECRET1' } }), { status: 400 })
    if (u.pathname.endsWith('/video_reels')) return ok({ data: [{ id: '1436981541553473', description: REAL.plot, created_time: '2026-12-14T07:20:42+0000', permalink_url: '/reel/1436981541553473/', picture: 'https://scontent.fbcdn.net/a.jpg' }, { id: '5', description: REAL.pikuach, created_time: '2026-12-03T13:02:00+0000', permalink_url: '/reel/5/', picture: 'https://scontent.fbcdn.net/b.jpg' }] })
    if (u.pathname.endsWith('/videos')) return ok({ data: [{ id: '5', description: REAL.pikuach, created_time: '2026-12-03T13:02:00+0000', permalink_url: '/reel/5/', picture: 'https://scontent.fbcdn.net/b.jpg' }] })
    return ok({ data: [{ id: '9', media_type: 'IMAGE', caption: REAL.villa, timestamp: '2026-12-22T10:00:00+0000', permalink: 'https://www.instagram.com/p/AAAA/' }, { id: '10', media_type: 'VIDEO', caption: VIDEOS['heitel-hashbacha'].caption, timestamp: '2026-12-24T06:30:00+0000', permalink: 'https://www.instagram.com/reel/BBBB/', thumbnail_url: 'https://x.cdninstagram.com/t.jpg' }] })
  }
  if (u.hostname === 'app.metricool.com') {
    if (world.during) world.during()
    assert.equal(u.searchParams.get('blogId'), '7115159'); assert.equal(init.headers['X-Mc-Auth'], 'mc-key')
    return ok({ data: u.pathname.endsWith('tiktok') ? [{ videoId: '7719056511913282836', createTime: '2026-12-14T09:21:45', shareUrl: 'https://www.tiktok.com/@kurkoos_group/video/7719056511913282836?utm=1', videoDescription: REAL.plot }] : [] })
  }
  if (u.hostname === 'www.tiktok.com') { assert.equal(u.pathname, '/embed/@kurkoos_group'); return ok(world.tiktok ?? embed(TT), 'text/html') }
  if (u.hostname === 'www.youtube.com') return ok(`<feed><entry><yt:videoId>Q0fvQEauUhs</yt:videoId><title>מפקח בנייה &amp; קבלן</title><link rel="alternate" href="https://www.youtube.com/shorts/Q0fvQEauUhs"/><published>2026-12-03T11:49:53+00:00</published><media:description>${REAL.pikuach}</media:description></entry></feed>`, 'text/xml')
  return u.pathname.endsWith('.jpg') ? ok(new Uint8Array(900), 'image/jpeg') : new Response('', { status: 404 })
}
const { default: handler } = await import('../server/social-videos.js')
const ask = async (body, method = 'POST', authorization = 'Bearer a.b.c') => { const out = { code: 0 }; const res = { setHeader() {}, status(c) { out.code = c; return res }, json(b) { out.body = b } }; await handler({ method, headers: { authorization }, body }, res); return out }

await test('server: only site staff, only the two actions', async () => {
  world.staff = false; assert.equal((await ask({ a: 'sync' })).code, 401); world.staff = true
  assert.equal((await ask({ a: 'publish' })).code, 400); assert.equal((await ask({}, 'PUT')).code, 405)
})
await test('server: nothing connected: YouTube and TikTok are still read, and the rest say so', async () => {
  const r = await ask({ a: 'sync' })
  assert.equal(r.code, 200); assert.deepEqual(r.body.nets.fb, { ok: false, off: true }); assert.deepEqual(r.body.nets.yt, { ok: true, n: 1 })
  assert.equal(world.docs['social_posts/yt:Q0fvQEauUhs'].at, '2026-12-03T11:49:53.000Z')
  assert.deepEqual(r.body.nets.tt, { ok: true, n: 2 }); assert.equal(world.docs['social_posts/tt:7722412168095829249'].video, 'heitel-hashbacha')
  // the id gives the second of the upload (07:21:36); the publish time that is already recorded is the exact one and stays
  assert.equal(world.docs['social_posts/tt:7719056511913282836'].at, '2026-12-14T07:21:45Z')
  assert.ok(!Object.keys(world.docs).some((k) => k.includes('7700000000000000001')), 'a private video is not recorded')
})
await test('server: sync records each post once, with its exact time, and matches the new one to its video', async () => {
  world.accounts = [{ network: 'facebook', account_id: '1', token: 'SECRET1' }, { network: 'instagram', account_id: '2', token: 'SECRET1' }]; world.mc = 'mc-key'
  const r = await ask({ a: 'sync' })
  assert.deepEqual(r.body.nets, { fb: { ok: true, n: 2 }, ig: { ok: true, n: 1 }, tt: { ok: true, n: 1 }, yt: { ok: true, n: 1 } })
  assert.equal(world.docs['social_posts/ig:BBBB'].video, 'heitel-hashbacha')
  assert.equal(world.docs['social_posts/fb:1436981541553473'].video, 'plot-permit')
  assert.equal(world.docs['social_posts/tt:7719056511913282836'].at, '2026-12-14T07:21:36.000Z')   // no zone in the answer: the id decides
  assert.ok(!world.docs['social_posts/ig:AAAA'], 'a photo is not a video')
  const before = JSON.stringify(world.docs); const again = await ask({ a: 'sync' })
  assert.equal(again.body.added, 0); delete world.docs['social_sync/state']; const b = JSON.parse(before); delete b['social_sync/state']; assert.deepEqual(world.docs, b)
})
await test('server: a choice made by hand while the networks are being read is kept', async () => {
  const k = 'social_posts/fb:1436981541553473'; delete world.docs[k]
  world.during = () => { world.docs[k] = { net: 'fb', at: '2026-12-14T07:20:42.000Z', video: 'villa-journey', how: 'hand' }; world.during = null }
  await ask({ a: 'sync' })
  assert.equal(world.docs[k].video, 'villa-journey'); assert.equal(world.docs[k].how, 'hand')
  world.docs[k] = { ...world.docs[k], video: 'plot-permit', how: 'auto' }
})
await test('server: a published video that is not on the list is added with its cover, once', async () => {
  const keys = ['fb:5', 'yt:Q0fvQEauUhs']
  const r = await ask({ a: 'adopt', keys })
  assert.equal(r.code, 200); assert.ok(r.body.data.cover.startsWith('https://db.test/storage/v1/object/public/engine-media/social-videos/')); assert.equal(r.body.data.made, '2026-12-03')
  assert.deepEqual(keys.map((k) => world.docs['social_posts/' + k].video), [r.body.id, r.body.id])
  assert.equal((await ask({ a: 'adopt', keys })).code, 404)
})
await test('server: the check that runs by itself: only with the cron secret, and every cron is in the control center', async () => {
  world.staff = false
  assert.equal((await ask(undefined, 'GET')).code, 401); assert.equal((await ask(undefined, 'GET', '')).code, 401)
  const was = process.env.CRON_SECRET; delete process.env.CRON_SECRET; assert.equal((await ask(undefined, 'GET', 'Bearer undefined')).code, 401); process.env.CRON_SECRET = was
  const k = 'social_posts/ig:BBBB'; delete world.docs[k]
  const r = await ask(undefined, 'GET', 'Bearer cron')
  assert.equal(r.code, 200); assert.equal(world.docs[k].video, 'heitel-hashbacha'); assert.ok(world.docs['social_sync/state'].at)
  world.staff = true
  const { readFileSync } = await import('node:fs'); const { REGISTRY_BY_ID } = await import('../src/lib/aiControl/registry.js')
  const crons = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).crons.filter((c) => c.path.startsWith('/api/social-videos'))
  // the free plan of Vercel refuses a deployment with a cron that runs more than once a day: one entry per hour
  for (const c of crons) assert.match(c.schedule, /^\d+ \d+ \* \* \*$/)
  assert.equal(REGISTRY_BY_ID['KG-SOCIAL-VIDEOS'].trigger_schedule, `11 ${crons.map((c) => c.schedule.split(' ')[1]).join(',')} * * *`)
})
await test('server: a failing network is reported without its key, and Metricool takes over', async () => {
  world.graph = 'down'
  assert.deepEqual((await ask({ a: 'sync' })).body.nets.fb, { ok: true, n: 0 })
  world.mc = ''
  const r = await ask({ a: 'sync' })
  assert.equal(r.body.nets.fb.ok, false); assert.ok(r.body.nets.fb.error && !JSON.stringify(r.body).includes('SECRET1')); assert.deepEqual(r.body.nets.tt, { ok: true, n: 2 })
  world.tiktok = '<html>please verify</html>'; assert.equal((await ask({ a: 'sync' })).body.nets.tt.ok, false); delete world.tiktok
  assert.ok(!world.calls.some((c) => /^(POST|DELETE|PUT|PATCH) (graph|app\.metricool|www\.youtube|www\.tiktok)/.test(c)), 'the networks are only read')
})
// ---------- scheduling
const FILE = 'https://res.cloudinary.com/hb7875r8/video/upload/v1/kurkoos/social-videos/a.mp4'
const V = { title: 'סרטון', caption: 'כיתוב', article: S + '/x/y', file: FILE }, SOON = '2027-01-05T17:00:00.000Z', T0 = Date.parse('2027-01-05T10:00:00Z')
const q = (item, more = {}) => ({ ...item, status: 'queued', results: {}, last_error: null, ...more })
await test('schedule: the four networks get the video as one row, Google gets a picture and the link', () => {
  const [reel, g, ...rest] = queueItems('a-b', V, { nets: ['fb', 'ig', 'tt', 'yt', 'gmb'], at: SOON, base: 'sv-a-b-1' })
  assert.equal(rest.length, 0)
  assert.deepEqual([reel.nets, reel.media_kind, reel.media_url, reel.link], [['fb', 'ig', 'tt', 'yt'], 'video', FILE, V.article])
  assert.deepEqual([g.nets, g.media_kind, g.item_id], [['gmb'], 'image', 'sv-a-b-1-g']); assert.match(g.media_url, /so_0.*\.jpg$/)
  assert.equal(queueItems('a', V, { nets: ['gmb'], at: SOON }).length, 1)
})
await test('schedule: a plan can be changed only while no channel went out or was handed over', () => {
  const [reel, g] = queueItems('a', V, { nets: ['fb', 'yt', 'gmb'], at: SOON, base: 'sv-a-1' })
  const p = plans([q(reel), q(g)], T0).a
  assert.ok(p.edit && pending(p)); assert.deepEqual(p.nets.map((x) => x.state), ['wait', 'wait', 'wait'])
  const handed = plans([q(reel, { results: { yt: { id: '7', via: 'metricool', at: SOON } } }), q(g)], T0).a
  assert.equal(handed.edit, false); assert.equal(handed.nets.find((x) => x.net === 'yt').state, 'handed')
  const half = plans([q(reel, { status: 'partial', results: { fb: { id: '1' }, yt: { error: 'no' } } })], T0).a
  assert.equal(half.edit, false); assert.deepEqual(half.failed.map((x) => x.net), ['yt'])
  assert.equal(canEdit([q(reel, { status: 'publishing' })]), false)
  assert.deepEqual(plans([q(reel, { status: 'cancelled' }), { item_id: 'x', post_id: 'other', nets: ['fb'], at: SOON }], T0), {})
  assert.equal(pending(plans([q(reel, { status: 'done', results: { fb: { id: '1' }, yt: { id: '2', via: 'metricool', at: '2027-01-05T09:00:00Z' } } })], T0).a), false)
})
await test('schedule: connected channels, and what stops a schedule', () => {
  const st = { accounts: [{ network: 'facebook', brand: 'kurkoos' }, { network: 'instagram', brand: 'afik' }], mc: { networks: { tiktok: 'x', youtube: 'y' } } }
  assert.deepEqual(connected(st), { fb: true, ig: false, tt: true, yt: true, gmb: false }); assert.equal(connected(null).fb, false)
  const ok = { nets: ['ig'], at: SOON, caption: 'א', now: T0 }
  assert.equal(scheduleProblem(ok), '')
  for (const bad of [{ nets: [] }, { at: '' }, { at: '2027-01-05T09:00:00Z' }, { caption: ' ' }, { caption: 'א'.repeat(2201) }]) assert.ok(scheduleProblem({ ...ok, ...bad }))
  assert.equal(reelProblem({ width: 1080, height: 1920, duration: 42 }), '')
  for (const bad of [{ width: 1920, height: 1080, duration: 42 }, { width: 1080, height: 1920, duration: 95 }, {}]) assert.ok(reelProblem(bad))
  assert.equal(israelToIso(isoToIsrael('2026-07-01T07:20:00.000Z')), '2026-07-01T07:20:00.000Z')
})
await test('schedule: a new reel comes with its file on Cloudinary, and a saved row never hides it', () => {
  for (const [id, v] of Object.entries(VIDEOS)) if (v.file || v.made >= '2026-12-29') assert.ok(isFile(v.file), `${id}: a new reel needs "file", or it cannot be scheduled`)
  const m = mergedVideos({ a: { title: '1', file: FILE } }, [{ id: 'a', data: { title: '2' } }, { id: 'b', data: { title: '3' } }])
  assert.deepEqual([m.a.title, m.a.file, m.b.file], ['2', FILE, undefined]); assert.ok(googleImage(FILE).endsWith('.jpg'))
})
await test('schedule: Facebook gets a Reel, and once it may be out there is never a second post', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../supabase/functions/social/index.ts', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('async function pubFbReel('), src.indexOf('async function pubInstagram(')).replaceAll('(acc: Record<string, string>, q: Record<string, unknown>)', '(acc, q)')
  const start = { video_id: '9', upload_url: 'https://rupload.facebook.com/video-upload/9' }
  const go = async ({ up = true, fin = '', status = {} }) => {
    const calls = []
    const graph = async (path, p) => {
      calls.push(path + ' ' + (p.upload_phase || ''))
      if (p.upload_phase === 'start') return start
      if (p.upload_phase === 'finish') { if (fin) throw new Error(fin); return { success: true } }
      return path === '/9' ? { status } : { id: 'V' }
    }
    const pub = new Function('graph', 'fetch', 'setTimeout', body + '; return pubFacebook')(graph, async () => ({ ok: up, json: async () => ({ success: up }) }), (f) => f())
    try { return { r: await pub({ account_id: 'P', token: 't' }, { media_kind: 'video', media_url: FILE }), calls } } catch (err) { return { err, calls } }
  }
  const good = await go({ status: { publishing_phase: { status: 'complete' } } })
  assert.deepEqual(good.r, { id: '9', reel: true }); assert.ok(!good.calls.some((c) => c.includes('/videos')))
  assert.equal((await go({ up: false })).r.id, 'V'); assert.equal((await go({ status: { video_status: 'error' } })).r.id, 'V')
  const lost = await go({ fin: 'timeout' }); assert.ok(lost.err); assert.ok(!lost.calls.some((c) => c.includes('/videos')))
})
await test('picker: the recommended hours are the ones of the content engine', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../public/engine/index.html', import.meta.url), 'utf8')
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, `the engine moved: ${a}`); return src.slice(i, j) }
  const slots = new Function([cut('const HEAT={', '\n(function(){'), cut('const HOURS=(function(){', '\nwindow.__hours'), cut('function recSlots(){', '\nfunction recWhy')].join('\n') + '\nreturn recSlots()')()
  const by = {}
  for (const r of slots.slice(0, 12)) (by[r.d] = by[r.d] || []).push(r.h)
  for (const l of Object.values(by)) l.sort((a, b) => a - b)
  assert.deepEqual(REC_HOURS, by)
})
await test('engine: TikTok and YouTube use the same hand over hours, and old videos reach the queue', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../public/engine/index.html', import.meta.url), 'utf8')
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, `the engine moved: ${a}`); return src.slice(i, j) }
  const make = (st, rows = {}) => new Function('ST', cut('function accFor(net', '\nfunction anyConn') + "\nconst MCN={ig:'instagram',tt:'tiktok',yt:'youtube',gmb:'gmb'};\n" + cut('function routeOk(', '\nconst anyNet') + '\n' + cut('const reelUrl=', '\n// the brand of a scheduled')
    + '\nreturn {routeOk,bridge,bridgeFrom,reelUrl,handedOver,BRIDGE_RUNS}')({ st, q: new Map(Object.entries(rows)) })
  const e = make({ accounts: [], mc: { set: false } })
  assert.deepEqual(e.BRIDGE_RUNS, BRIDGE_RUNS)
  for (const t of ['2026-12-29T12:00:00Z', '2026-12-29T16:07:00Z', '2026-12-29T17:00:00Z', '2027-03-25T21:30:00Z', '2027-06-01T02:00:30Z']) assert.equal(e.bridgeFrom(Date.parse(t)), nextBridge(Date.parse(t)) + 3600000, t)
  assert.deepEqual([e.routeOk('tt', 'kurkoos', true), e.routeOk('yt', 'kurkoos', true), e.routeOk('tt', 'kurkoos', false), e.routeOk('tt', 'afik', true), e.routeOk('ig', 'kurkoos', true)], [true, true, false, false, false])
  assert.equal(make(null).routeOk('tt', 'kurkoos', true), false); assert.equal(make({ accounts: [], mc: { networks: { tiktok: 'x' } } }).bridge('tt', 'kurkoos'), false)
  const id = '84021e1ee001c68e06d58173d07396da', to = `https://filnzlnvujnlazwcxbuq.supabase.co/storage/v1/object/public/engine-media/blob/${id}`
  assert.equal(e.reelUrl({ reel: { file: `/_blob/${id}` } }), to); assert.equal(e.reelUrl({ reel: { file: `https://www.kurkoos-group.co.il/_blob/${id}` } }), to)
  assert.equal(e.reelUrl({ reel: { file: 'https://evil.example/_blob/' + id } }), ''); assert.equal(e.reelUrl({ reel: { file: '/_blob/../x' } }), '')
  const q = make({ accounts: [] }, { a: { status: 'done', nets: ['tt'], results: { tt: { id: '1', via: 'metricool' } } }, b: { status: 'cancelled', nets: ['tt'], results: { tt: { id: '1', via: 'metricool' } } } })
  assert.deepEqual([q.handedOver({ id: 'a' }, 'tt'), q.handedOver({ id: 'a' }, 'yt'), q.handedOver({ id: 'b' }, 'tt'), q.handedOver({ id: 'c' }, 'tt')], [true, false, false, false])
})
await test('picker: the month grid, typed hours, and what is already in the queue', () => {
  const g = monthGrid('2026-12'); assert.deepEqual([g.length, g[0], g[2], g[41]], [42, '2026-11-29', '2026-12-01', '2027-01-09'])
  assert.deepEqual([dayOf('2026-12-29'), addDays('2026-12-31', 1), addDays('2027-03-26', 1)], [2, '2027-01-01', '2027-03-27'])
  assert.deepEqual(['9', '930', '14.35', '1435', '24:00', '12:60', 'x', ''].map(parseTime), [[9, 0], [9, 30], [14, 35], [14, 35], null, null, null, null])
  const q = (item_id, at, nets, o) => ({ item_id, at, nets, label: item_id, brand: 'kurkoos', status: 'queued', ...o })
  const rows = [q('sv-a-1', '2026-12-30T17:00:00Z', ['fb']), q('sv-a-1-g', '2026-12-30T17:00:00Z', ['gmb']), q('p-g', '2026-12-30T07:00:00Z', ['ig']), q('n', '2026-12-30T22:30:00Z', ['fb']), q('c', '2026-12-30T07:00:00Z', ['fb'], { status: 'cancelled' }), q('f', '2026-12-30T07:00:00Z', ['fb'], { brand: 'afik' })]
  const by = busyDays(rows)
  assert.deepEqual(by['2026-12-30'].map((x) => [x.id, x.time, x.nets.join()]), [['p-g', '09:00', 'ig'], ['sv-a-1', '19:00', 'fb,gmb']])
  assert.deepEqual(by['2026-12-31'].map((x) => x.time), ['00:30']); assert.equal(busyDays(rows, 'sv-a-1')['2026-12-30'].length, 1)
})
await test('schedule: TikTok and YouTube without an API key go through the bridge', () => {
  const none = { accounts: [], mc: { set: false } }, now = Date.parse('2026-12-29T12:00:00Z')   // 14:00 in Israel
  assert.deepEqual(bridged(none), ['tt', 'yt']); assert.equal(connected(none).tt, true); assert.equal(connected(none).yt, true); assert.equal(connected(none).fb, false)
  assert.deepEqual(bridged(null), []); assert.equal(connected(null).yt, false); assert.equal(connected(null).tt, false)
  assert.deepEqual(bridged({ mc: { networks: { tiktok: 'x', youtube: 'y' } } }), [])
  assert.deepEqual(bridged({ accounts: [{ network: 'tiktok', brand: 'kurkoos' }] }), ['yt'])
  assert.equal(new Date(nextBridge(now)).toISOString(), '2026-12-29T16:07:00.000Z')
  assert.equal(new Date(nextBridge(Date.parse('2026-12-29T17:00:00Z'))).toISOString(), '2026-12-30T06:07:00.000Z')
  assert.match(bridgeProblem(['tt', 'yt'], '2026-12-29T17:00:00Z', now), /לטיקטוק וליוטיוב.*29\.12 בשעה 19:07/); assert.equal(bridgeProblem(['tt', 'yt'], '2026-12-29T17:07:00Z', now), '')
  const p = { at: '2026-12-29T15:00:00Z', caption: 'x', now }
  assert.notEqual(scheduleProblem({ ...p, nets: ['tt'], bridge: ['tt', 'yt'] }), ''); assert.equal(scheduleProblem({ ...p, nets: ['fb'], bridge: ['tt', 'yt'] }), ''); assert.equal(scheduleProblem({ ...p, nets: ['tt'] }), '')
  // handed over before the time: the server sees it as sent, and the screen locks it
  const r = { item_id: 'sv-a-1', post_id: 'sv:a', at: '2026-12-30T10:00:00Z', nets: ['tt'], status: 'done', results: { tt: { id: '1', via: 'metricool', at: '2026-12-30T10:00:00Z' } } }
  assert.equal(plans([r], now).a.nets[0].state, 'handed'); assert.equal(plans([r], now).a.edit, false)
})
await test('schedule: why TikTok and YouTube are not connected', () => {
  assert.equal(mcProblem(null), ''); assert.match(mcProblem({ mc: { set: false } }), /API/); assert.match(mcProblem({ mc: { set: true, error: 'boom' } }), /boom/); assert.match(mcProblem({ mc: { set: true, networks: {} } }), /לא מחובר/)
})
console.log(`\n${n} tests passed`)
