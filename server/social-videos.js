// ============================================================
// Vercel serverless: the admin tab "סרטונים לסושיאל" (src/pages/admin/SocialVideosTab.jsx).
// POST /api/social-videos { a: 'sync' }             reads what Kurkoos published on its own pages and records every video
//                                                    post with its exact time, then matches it to a video on the list
// GET  /api/social-videos                            the same check by itself, a few times a day (crons in vercel.json,
//                                                    Authorization: Bearer CRON_SECRET), so a post that went up by hand is
//                                                    recorded even when nobody opens the tab. Job KG-SOCIAL-VIDEOS
// POST /api/social-videos { a: 'adopt', keys: [] }  adds a published video that is not on the list (cover = its thumbnail)
//
// POST /api/social-videos { a: 'handoff', ... }     the scheduled task that hands TikTok and YouTube to Metricool, and the WhatsApp
//                                                    alert when something did not go up: server/_social-handoff.js
//
// Read only towards the networks: nothing is ever published, edited or deleted there.
//   Facebook, Instagram  the pages connected in the content engine (social_accounts, brand kurkoos), else Metricool
//   TikTok               Metricool when it has a key (social_config or METRICOOL_USER_TOKEN), else TikTok's own public
//                        embed of the channel: the last 10 videos, no key
//   YouTube              the channel's public feed: the last 15 videos, no key
// The rules (keys, times, matching) are in src/lib/socialVideos/core.js. Tests: node scripts/social-videos-tests.mjs
// ============================================================
import { adminUser } from './_auth.js'
import { NET_IDS, cleanUrl, firstLine, matchPosts, merged, postKey, toIso } from '../src/lib/socialVideos/core.js'
import { alertMissing, handoff, isTask } from './_social-handoff.js'
import { POSTS, VIDEOS } from '../src/lib/socialVideos/seed.js'

const BRAND = 'kurkoos'
const YT_CHANNEL = 'UCz9rcqOLpEcei551pYby7qg'
const TT_USER = 'kurkoos_group'
const MC = { api: 'https://app.metricool.com/api', user: '5500195', blog: '7115159' }
const GRAPH = 'https://graph.facebook.com/v23.0'
const SINCE = 120 * 86400000   // how far back Metricool is asked
const WAIT = 20_000

const base = () => String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
async function db(path, init = {}) {
  const r = await fetch(`${base()}/rest/v1/${path}`, { ...init, signal: AbortSignal.timeout(WAIT), headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })
  if (!r.ok) throw new Error(`database ${r.status}`)
  return r.status === 204 || init.method === 'POST' ? null : r.json()
}
const docs = (collection) => db(`engine_docs?collection=eq.${collection}&select=id,data&limit=2000`)
const save = (rows) => (rows.length ? db('engine_docs?on_conflict=collection,id', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }) : null)

/** never let a key reach the screen or the log through an error text */
const plain = (e) => String((e && e.message) || e).replace(/(access_token|X-Mc-Auth|key)=[^&\s"]+/gi, '$1=…').slice(0, 180)
async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(WAIT) })
  const d = await r.json().catch(() => null)
  if (!r.ok || !d || d.error) throw new Error((d && ((d.error && (d.error.error_user_msg || d.error.message)) || d.message || d.detail)) || `HTTP ${r.status}`)
  return d
}

// ---------- reading each network ----------
const post = (net, url, id, at, text, thumb) => ({ key: postKey(net, url, id), net, at: toIso(at), url: cleanUrl(net, url), text: String(text || '').trim().slice(0, 4000), thumb: String(thumb || '') })

async function facebook(acc) {
  const ask = (edge) => getJson(`${GRAPH}/${acc.account_id}/${edge}?${new URLSearchParams({ fields: 'id,description,created_time,permalink_url,picture', limit: '50', access_token: acc.token })}`)
  // reels and longer videos are two lists; a video that is in both has the same id
  const got = await Promise.allSettled([ask('video_reels'), ask('videos')])
  if (got.every((g) => g.status === 'rejected')) throw got[0].reason
  return got.flatMap((g) => (g.status === 'fulfilled' ? g.value.data || [] : [])).map((v) => {
    const link = String(v.permalink_url || `/reel/${v.id}/`)
    return post('fb', link.startsWith('http') ? link : `https://www.facebook.com${link}`, v.id, v.created_time, v.description, v.picture)
  })
}
async function instagram(acc) {
  const d = await getJson(`${GRAPH}/${acc.account_id}/media?${new URLSearchParams({ fields: 'id,caption,media_type,timestamp,permalink,thumbnail_url', limit: '60', access_token: acc.token })}`)
  return (d.data || []).filter((m) => m.media_type === 'VIDEO').map((m) => post('ig', m.permalink, m.id, m.timestamp, m.caption, m.thumbnail_url))
}
async function metricool(net, token) {
  const path = { fb: 'reels/facebook', ig: 'reels/instagram', tt: 'posts/tiktok' }[net]
  const day = (t) => new Date(t).toISOString().slice(0, 19)
  const q = new URLSearchParams({ from: day(Date.now() - SINCE), to: day(Date.now() + 86400000), timezone: 'UTC', userId: MC.user, blogId: MC.blog })
  const d = await getJson(`${MC.api}/v2/analytics/${path}?${q}`, { 'X-Mc-Auth': token })
  return (d.data || []).map((v) => (net === 'fb' ? post(net, v.reelUrl, v.reelId, v.created, v.description, v.thumbnailUrl)
    : net === 'ig' ? post(net, v.url, v.reelId, v.publishedAt, v.content, v.imageUrl)
      // the id of a TikTok video holds the second it was uploaded, in UTC: used when the date comes without a time zone
      : post(net, v.shareUrl, v.videoId, tiktokTime(v), v.videoDescription || v.title, v.coverImageUrl)))
}
const tiktokTime = (v) => {
  const s = v.createTime
  if (s && (typeof s === 'object' || typeof s === 'number' || /Z$|[+-]\d\d:?\d\d$|^\d+$/.test(s))) return s
  return /^\d{15,20}$/.test(String(v.videoId || '')) ? Number(BigInt(v.videoId) >> 32n) : s
}
/** the page TikTok gives any site that embeds a channel. It has no publish time, so the second of the upload is read from
    the id (`rough`: it never replaces a time that is already recorded) */
async function tiktok() {
  const ask = () => fetch(`https://www.tiktok.com/embed/@${TT_USER}`, { headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(WAIT) })
  let r = await ask()
  if (r.status === 429) { await new Promise((go) => setTimeout(go, 4000)); r = await ask() }   // "too many requests": once more, a little later
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const m = /<script[^>]*id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/.exec(await r.text())
  const list = m && JSON.parse(m[1])?.source?.data?.[`/embed/@${TT_USER}`]?.videoList
  if (!Array.isArray(list)) throw new Error('TikTok answered without the list of videos')
  return list.filter((v) => /^\d{15,20}$/.test(String(v.id)) && !v.privateItem)
    .map((v) => ({ ...post('tt', `https://www.tiktok.com/@${TT_USER}/video/${v.id}`, v.id, tiktokTime({ videoId: v.id }), v.desc, v.coverUrl), rough: true }))
}
const unXml = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
async function youtube() {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL}`, { signal: AbortSignal.timeout(WAIT) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const xml = await r.text()
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const g = (re) => unXml((re.exec(e) || [])[1])
    const id = g(/<yt:videoId>(.*?)</), title = g(/<title>([\s\S]*?)<\/title>/), about = g(/<media:description>([\s\S]*?)<\/media:description>/)
    return post('yt', g(/<link rel="alternate" href="(.*?)"/) || `https://www.youtube.com/watch?v=${id}`, id, g(/<published>(.*?)</), `${title}\n${about}`, `https://i.ytimg.com/vi/${id}/oardefault.jpg`)
  })
}

/** every network on its own: one that fails or is not connected never hides the others */
async function readAll() {
  const [accs, conf] = await Promise.all([
    db(`social_accounts?brand=eq.${BRAND}&network=in.(facebook,instagram,tiktok)&select=network,account_id,token`),
    db('social_config?key=eq.metricool_token&select=value'),
  ])
  const acc = (n) => accs.find((a) => a.network === n && a.token)
  const mc = process.env.METRICOOL_USER_TOKEN || process.env.METRICOOL_TOKEN || (conf[0] && conf[0].value) || ''
  const ways = {
    fb: [acc('facebook') && (() => facebook(acc('facebook'))), mc && (() => metricool('fb', mc))],
    ig: [acc('instagram') && (() => instagram(acc('instagram'))), mc && (() => metricool('ig', mc))],
    tt: [mc && (() => metricool('tt', mc)), tiktok],
    yt: [youtube],
  }
  const nets = {}, posts = []
  await Promise.all(NET_IDS.map(async (n) => {
    const go = ways[n].filter(Boolean)
    if (!go.length) { nets[n] = { ok: false, off: true }; return }
    let err
    for (const read of go) {
      try {
        const got = (await read()).filter((p) => p.key && p.at)
        posts.push(...got)
        nets[n] = { ok: true, n: new Set(got.map((p) => p.key)).size }
        return
      } catch (e) { err = err || e }
    }
    nets[n] = { ok: false, error: plain(err) }
  }))
  return { nets, posts, bridge: !mc && !accs.some((a) => a.network === 'tiktok') }
}

// ---------- actions ----------
export async function sync(seen) {
  const [{ nets, posts: found, bridge }, vRows, pRows] = await Promise.all([readAll(), docs('social_videos'), docs('social_posts')])
  const videos = merged(VIDEOS, vRows), known = merged(POSTS, pRows), stored = new Set(pRows.map((r) => r.id))
  const all = { ...known }, changed = new Set()
  for (const { key: k, rough, ...p } of found) {
    const old = known[k]
    if (rough && old && old.at) p.at = old.at
    all[k] = { ...(old || { video: null, how: 'auto' }), ...p }
    if (!old || !stored.has(k) || old.at !== p.at || old.url !== p.url || old.text !== p.text || (!old.video && old.thumb !== p.thumb)) changed.add(k)
  }
  for (const [k, id] of Object.entries(matchPosts(videos, all))) { all[k] = { ...all[k], video: id, how: 'auto' }; changed.add(k) }
  const at = new Date().toISOString()
  // someone may have assigned a post by hand while the networks were being read: that choice stays
  for (const { id, data } of await docs('social_posts')) if (all[id] && (data.how === 'hand' || data.how === 'skip')) all[id] = { ...all[id], video: data.video, how: data.how }
  await save([...changed].map((id) => ({ collection: 'social_posts', id, data: all[id] })))
  await save([{ collection: 'social_sync', id: 'state', data: { at, nets } }])
  if (seen) Object.assign(seen, { nets, posts: found, bridge })
  return { at, nets, added: [...changed].filter((k) => !known[k]).length }
}

// thumbnails are copied only from the networks' own image servers
const IMG_HOST = /(^|\.)(fbcdn\.net|cdninstagram\.com|ytimg\.com|tiktokcdn(-\w+)?\.com|metricool\.com)$/
async function copyCover(url, id) {
  let u
  try { u = new URL(url) } catch { return '' }
  if (u.protocol !== 'https:' || !IMG_HOST.test(u.hostname)) return ''
  const r = await fetch(u, { signal: AbortSignal.timeout(WAIT), redirect: 'error' }).catch(() => null)
  const type = r && r.ok ? String(r.headers.get('content-type') || '').split(';')[0] : ''
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type]
  if (!ext) return ''
  const body = Buffer.from(await r.arrayBuffer())
  if (!body.length || body.length > 1_500_000) return ''
  const path = `engine-media/social-videos/${id}.${ext}`
  const up = await fetch(`${base()}/storage/v1/object/${path}`, { method: 'POST', body, signal: AbortSignal.timeout(WAIT), headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': type, 'cache-control': 'max-age=31536000', 'x-upsert': 'true' } })
  return up.ok ? `${base()}/storage/v1/object/public/${path}` : ''
}
export async function adopt(keys) {
  const known = merged(POSTS, await docs('social_posts'))
  const mine = [...new Set(keys)].filter((k) => known[k] && !known[k].video).slice(0, 12)
  if (!mine.length) return null
  const list = mine.map((k) => known[k]).sort((a, b) => (a.at < b.at ? -1 : 1))
  const text = list.map((p) => p.text || '').sort((a, b) => b.length - a.length)[0]
  const id = `post-${mine[0].replace(/[^\w-]/g, '-')}`
  let cover = ''
  for (const n of ['ig', 'tt', 'yt', 'fb']) {
    const p = list.find((x) => x.net === n && x.thumb)
    if (p && (cover = await copyCover(p.thumb, id))) break
  }
  const data = { title: firstLine(text) || 'סרטון', drive: '', cover, caption: text, article: '', made: list[0].at.slice(0, 10) }
  await save([{ collection: 'social_videos', id, data }, ...mine.map((k) => ({ collection: 'social_posts', id: k, data: { ...known[k], video: id, how: 'hand' } }))])
  return { id, data, keys: mine }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET') {
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) { res.status(401).json({ error: 'unauthorized' }); return }
    const { gate, runEffect } = await import('./_ai-usage.js')
    const g = await gate('KG-SOCIAL-VIDEOS')
    if (!g.run) { res.status(200).json({ ok: true, skipped: g.why }); return }
    try {
      const seen = {}, r = await sync(seen)
      await runEffect('KG-SOCIAL-VIDEOS', r.added)
      r.alerts = await alertMissing(seen, db).catch((e) => { console.error('social-videos alert', plain(e)); return { error: true } })
      res.status(200).json(r)
    } catch (e) { console.error('social-videos', plain(e)); res.status(502).json({ error: 'sync failed' }) }
    return
  }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  if (isTask(req)) {
    const b = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body) } catch { return {} } })() : req.body || {}
    if (b.a !== 'handoff') { res.status(403).json({ error: 'forbidden' }); return }
    try { res.status(200).json(await handoff(b, db)) } catch (e) { if (!e.code) console.error('social-videos handoff', plain(e)); res.status(Number.isInteger(e.code) ? e.code : 502).json({ error: Number.isInteger(e.code) ? e.message : 'failed' }) }
    return
  }
  if (!(await adminUser(req))) { res.status(401).json({ error: 'צריך להתחבר לאדמין' }); return }
  if (!base() || !key()) { res.status(503).json({ error: 'חסר מפתח השרת של Supabase ב-Vercel' }); return }
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  try {
    if (body && body.a === 'sync') { res.status(200).json(await sync()); return }
    if (body && body.a === 'adopt' && Array.isArray(body.keys)) {
      const out = await adopt(body.keys.map(String))
      res.status(out ? 200 : 404).json(out || { error: 'הפוסט כבר ברשימה' })
      return
    }
    res.status(400).json({ error: 'פעולה לא מוכרת' })
  } catch (e) {
    console.error('social-videos', plain(e))
    res.status(502).json({ error: 'הבדיקה מול הרשתות נכשלה. נסו שוב בעוד דקה' })
  }
}
