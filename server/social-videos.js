// ============================================================
// Vercel serverless: the admin tab "סרטונים לסושיאל" (src/pages/admin/SocialVideosTab.jsx).
// POST /api/social-videos { a: 'sync' }             reads what Kurkoos published on its own pages and records every video
//                                                    post with its exact time, then matches it to a video on the list
// POST /api/social-videos { a: 'adopt', keys: [] }  adds a published video that is not on the list (cover = its thumbnail)
//
// Read only towards the networks: nothing is ever published, edited or deleted there.
//   Facebook, Instagram  the pages connected in the content engine (social_accounts, brand kurkoos), else Metricool
//   TikTok               Metricool (its key is kept in social_config by the content engine, or METRICOOL_USER_TOKEN)
//   YouTube              the channel's public feed: the last 15 videos, no key
// The rules (keys, times, matching) are in src/lib/socialVideos/core.js. Tests: node scripts/social-videos-tests.mjs
// ============================================================
import { adminUser } from './_auth.js'
import { NET_IDS, cleanUrl, firstLine, matchPosts, merged, postKey, toIso } from '../src/lib/socialVideos/core.js'
import { POSTS, VIDEOS } from '../src/lib/socialVideos/seed.js'

const BRAND = 'kurkoos'
const YT_CHANNEL = 'UCz9rcqOLpEcei551pYby7qg'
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
    db(`social_accounts?brand=eq.${BRAND}&network=in.(facebook,instagram)&select=network,account_id,token`),
    db('social_config?key=eq.metricool_token&select=value'),
  ])
  const acc = (n) => accs.find((a) => a.network === n && a.token)
  const mc = process.env.METRICOOL_USER_TOKEN || process.env.METRICOOL_TOKEN || (conf[0] && conf[0].value) || ''
  const ways = {
    fb: [acc('facebook') && (() => facebook(acc('facebook'))), mc && (() => metricool('fb', mc))],
    ig: [acc('instagram') && (() => instagram(acc('instagram'))), mc && (() => metricool('ig', mc))],
    tt: [mc && (() => metricool('tt', mc))],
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
  return { nets, posts }
}

// ---------- actions ----------
export async function sync() {
  const [{ nets, posts: found }, vRows, pRows] = await Promise.all([readAll(), docs('social_videos'), docs('social_posts')])
  const videos = merged(VIDEOS, vRows), known = merged(POSTS, pRows), stored = new Set(pRows.map((r) => r.id))
  const all = { ...known }, changed = new Set()
  for (const { key: k, ...p } of found) {
    const old = known[k]
    all[k] = { ...(old || { video: null, how: 'auto' }), ...p }
    if (!old || !stored.has(k) || old.at !== p.at || old.url !== p.url || old.text !== p.text || (!old.video && old.thumb !== p.thumb)) changed.add(k)
  }
  for (const [k, id] of Object.entries(matchPosts(videos, all))) { all[k] = { ...all[k], video: id, how: 'auto' }; changed.add(k) }
  const at = new Date().toISOString()
  // someone may have assigned a post by hand while the networks were being read: that choice stays
  for (const { id, data } of await docs('social_posts')) if (all[id] && (data.how === 'hand' || data.how === 'skip')) all[id] = { ...all[id], video: data.video, how: data.how }
  await save([...changed].map((id) => ({ collection: 'social_posts', id, data: all[id] })))
  await save([{ collection: 'social_sync', id: 'state', data: { at, nets } }])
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
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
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
