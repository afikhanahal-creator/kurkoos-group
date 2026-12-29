// ============================================================
// social: direct publishing from the content engine to Kurkoos' own pages.
// No outside scheduler: the engine queues a post, this function publishes it
// on time (called every 5 minutes by pg_cron).
//
// Routes (verify_jwt off; every route checks its own auth):
//   GET  /social/callback      Facebook OAuth redirect (signed state)
//   POST /social {a:'status'}  admin: is the Meta app set, connected pages (with their brand), queue
//   POST /social {a:'assign',id,brand} admin: which brand a page publishes for (kurkoos, afik, or none)
//   POST /social {a:'check',brand?}  admin: asks Facebook whether the connected pages can be published to right now
//   POST /social {a:'config'}  admin: save the Meta App ID / App Secret
//   POST /social {a:'start'}   admin: the Facebook login URL
//   POST /social {a:'disconnect'}
//   POST /social {a:'enqueue', items:[...]}   admin: queue or update posts
//   POST /social {a:'cancel', item_ids:[...]}
//   POST /social {a:'list'}    admin: queue rows for the engine to show
//   POST /social {a:'run'}     cron (x-cron-secret) or admin {only:item_id}
//   POST /social {a:'mc_config', token} admin: save the Metricool API token (kept server side, never sent back)
//
// Routing: Facebook goes straight to the brand's page. Instagram goes straight when the brand's page has an
// Instagram account linked, otherwise through Metricool. TikTok, YouTube and Google Business Profile go through
// Metricool: about 20 minutes before the time the post is handed to Metricool, scheduled for the exact time
// with automatic publishing. Until then a post can be moved or cancelled freely in the engine.
//
// Google Business Profile and TikTok also have a direct route (2026-12-22), used instead of Metricool once an account is connected:
//   POST /social {a:'g_config'|'tt_config', client_id, client_secret}   admin: save the OAuth client (kept server side)
//   POST /social {a:'g_start'|'tt_start'}    admin: the login URL. Both come back to /social/callback; the signed state says which
//   POST /social {a:'tt_mode', mode}         admin: 'inbox' (a draft waits in the TikTok app) or 'direct' (after TikTok's audit)
// Google: a picture post with a "Learn more" button to `link`. Its API access must be approved by Google first (0 QPM until then).
// TikTok: videos only. See docs/engine/google-tiktok.md.
//
// Only posts the person queued from the engine are ever published.
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'
import './yt-meta.js'

const SB_URL = Deno.env.get('SUPABASE_URL')!
const SB_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const db = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } })
const GRAPH = 'https://graph.facebook.com/' + (Deno.env.get('META_GRAPH_VERSION') || 'v23.0')
const FN_URL = SB_URL.replace(/\/$/, '') + '/functions/v1/social'
const REDIRECT = FN_URL + '/callback'
const HOME = 'https://www.kurkoos-group.co.il/engine/'
const ORIGINS = [/^https:\/\/(www\.)?kurkoos-group\.co\.il$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/]
const SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'business_management', 'instagram_basic', 'instagram_content_publish']

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ORIGINS.some((r) => r.test(origin)) ? origin : HOME.replace(/\/engine\/$/, ''),
  'Access-Control-Allow-Headers': 'authorization, content-type, x-cron-secret, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  Vary: 'Origin',
})
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(origin) } })

async function cfg(key: string): Promise<string> {
  const { data } = await db.from('social_config').select('value').eq('key', key).maybeSingle()
  return (data && data.value) || ''
}
async function setCfg(key: string, value: string) {
  await db.from('social_config').upsert({ key, value, updated_at: new Date().toISOString() })
}
async function app() {
  return { id: Deno.env.get('META_APP_ID') || (await cfg('meta_app_id')), secret: Deno.env.get('META_APP_SECRET') || (await cfg('meta_app_secret')), configId: await cfg('meta_config_id') }
}

// ---------- Metricool (Kurkoos brand only)
// deno-lint-ignore no-explicit-any
const ytMeta = (globalThis as any).ytMeta
const MC_API = 'https://app.metricool.com/api'
const MC_NET: Record<string, string> = { ig: 'instagram', tt: 'tiktok', yt: 'youtube', gmb: 'gmb' }
const HANDOFF_MS = 20 * 60 * 1000
async function mcCfg() {
  return { token: Deno.env.get('METRICOOL_USER_TOKEN') || (await cfg('metricool_token')), userId: (await cfg('metricool_user_id')) || '5500195', blogId: (await cfg('metricool_blog_id')) || '7115159' }
}
async function mcFetch(path: string, params: Record<string, string>, init?: RequestInit) {
  const M = await mcCfg()
  if (!M.token) throw new Error('Metricool לא מחובר: חסר מפתח API')
  const q = new URLSearchParams({ userId: M.userId, blogId: M.blogId, ...params })
  const r = await fetch(`${MC_API}${path}?${q}`, { ...(init || {}), headers: { 'X-Mc-Auth': M.token, 'Content-Type': 'application/json', Accept: 'application/json' } })
  const t = await r.text(); let d: any = t; try { d = JSON.parse(t) } catch { /* text */ }
  if (!r.ok) throw new Error(String((d && (d.message || d.error || d.detail)) || t || `Metricool HTTP ${r.status}`).slice(0, 300))
  return d
}
// which networks Metricool has connected for the brand
async function mcNetworks(): Promise<Record<string, string>> {
  const d = await mcFetch('/admin/simpleProfiles', {})
  const list = Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : [d])
  const M = await mcCfg()
  const b = list.find((x: any) => x && String(x.id || x.blogId) === M.blogId) || list[0] || {}
  const nd = b.networksData || {}
  const pick = (k: string, k2: string) => String(nd[k] || b[k2] || b[k2 + 'Account'] || '') || ''
  const out: Record<string, string> = {}
  const v: [string, string, string][] = [['instagram', 'instagramData', 'instagram'], ['tiktok', 'tiktokData', 'tiktok'], ['youtube', 'youtubeData', 'youtube'], ['gmb', 'gbpData', 'gmb'], ['facebook', 'facebookData', 'facebook']]
  v.forEach(([n, a, c]) => { const x = pick(a, c); if (x && x !== 'null' && x !== 'undefined') out[n] = x })
  return out
}
const jerusalem = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d).replace(' ', 'T')
async function pubMetricool(nets: string[], q: Record<string, unknown>, when: Date) {
  const video = q.media_kind === 'video'
  const providers = nets.map((n) => ({ network: MC_NET[n] }))
  const caption = String(q.text_ig || q.text_fb || '')
  // YouTube is handed over on its own (see run), so its description can carry the link
  const text = nets.length === 1 && nets[0] === 'yt' ? ytMeta.description(caption, q.link) : caption
  const info: Record<string, unknown> = {
    text: nets.length === 1 && nets[0] === 'gmb' ? text.slice(0, 1500) : text,
    providers, publicationDate: { dateTime: jerusalem(when), timezone: 'Asia/Jerusalem' },
    media: q.media_url ? [String(q.media_url)] : [], mediaAltText: [], autoPublish: true, draft: false, shortener: false,
    smartLinkData: { ids: [] }, descendants: [], firstCommentText: '', hasNotReadNotes: false,
  }
  if (nets.includes('ig')) info.instagramData = { type: video ? 'REEL' : 'POST', showReelOnFeed: true, collaborators: [] }
  if (nets.includes('tt')) info.tiktokData = { privacyOption: 'PUBLIC_TO_EVERYONE', title: String(q.title || '').slice(0, 90), disableComment: false, disableDuet: false, disableStitch: false, autoAddMusic: false }
  if (nets.includes('yt')) info.youtubeData = ytMeta.data({ name: q.label, text: caption, exact: q.title && q.title !== q.label ? q.title : '' }) // a title that differs from the label was written for YouTube
  if (nets.includes('gmb')) info.gmbData = { type: 'publication' }
  const d = await mcFetch('/v2/scheduler/posts', {}, { method: 'POST', body: JSON.stringify(info) })
  const x = (d && (d.data || d)) || {}
  return { id: String(x.id || x.uuid || ''), uuid: x.uuid ? String(x.uuid) : null }
}

async function admin(req: Request) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!t || t === SB_SERVICE) return null
  const { data } = await db.auth.getUser(t)
  return data && data.user ? data.user : null
}

// ---------- Google Business Profile (direct)
const SITE: Record<string, string> = { kurkoos: 'https://www.kurkoos-group.co.il', afik: 'https://www.afikhanahal.co.il' }
async function gApp() { return { id: Deno.env.get('GOOGLE_GBP_CLIENT_ID') || (await cfg('google_client_id')), secret: Deno.env.get('GOOGLE_GBP_CLIENT_SECRET') || (await cfg('google_client_secret')) } }
async function gToken(body: Record<string, string>) {
  const A = await gApp()
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: A.id, client_secret: A.secret, ...body }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) throw new Error(d.error === 'invalid_grant' ? 'החיבור לגוגל פג. מתחברים שוב בהגדרות' : String(d.error_description || d.error || `Google HTTP ${r.status}`).slice(0, 200))
  return d
}
async function gFetch(url: string, access: string, init?: RequestInit) {
  const r = await fetch(url, { ...(init || {}), headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' } })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = d.error || {}
    if (r.status === 429 || /quota/i.test(e.message || '')) throw new Error('גוגל עוד לא אישרה גישה ל-API (המכסה 0), או שהמכסה נגמרה')
    if (r.status === 403) throw new Error('גוגל חסמה את הבקשה: ה-API לא מופעל בפרויקט, או שאין הרשאה לפרופיל. ' + String(e.message || '').slice(0, 120))
    throw new Error(String(e.message || `Google HTTP ${r.status}`).slice(0, 240))
  }
  return d
}
// Google rejects posts with a phone number in the text; the button carries the link, so bare links and hashtags go too
export function googleText(t: string) {
  const out: string[] = []
  for (const raw of String(t || '').split('\n')) {
    const l = raw.replace(/https?:\/\/\S+/g, '').replace(/(^|\s)(www\.)?[a-z0-9-]+\.(co\.il|com)(\/\S*)?/gi, '$1').replace(/#[^\s#]+/g, '')
      .replace(/(?<![\d.,])(\+972|0)[\s-]?\d{1,2}[\s-]?\d{3}[\s-]?\d{3,4}(?!\d)/g, '').replace(/[ \t]+/g, ' ').trim()
    const cut = l !== raw.replace(/[ \t]+/g, ' ').trim()
    // a line that held only a link, a phone or hashtags disappears, together with the words that introduced it ("לכתבה המלאה:")
    if (cut && (/:$/.test(l) || !/[\p{L}\p{N}]/u.test(l))) continue
    out.push(l)
  }
  const s = out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return s.length <= 1500 ? s : s.slice(0, 1500).replace(/\s+\S*$/, '')
}
async function pubGoogle(acc: Record<string, string>, q: Record<string, unknown>) {
  if (q.media_kind === 'video') throw new Error('גוגל עסקים מקבל כאן תמונה בלבד')
  const t = await gToken({ grant_type: 'refresh_token', refresh_token: acc.token })
  const summary = googleText(String(q.text_fb || q.text_ig || ''))
  if (!summary) throw new Error('חסר טקסט')
  const body: Record<string, unknown> = { languageCode: 'he', summary, topicType: 'STANDARD', callToAction: { actionType: 'LEARN_MORE', url: String(q.link || SITE[String(q.brand)] || SITE.kurkoos) } }
  if (q.media_url) body.media = [{ mediaFormat: 'PHOTO', sourceUrl: String(q.media_url) }]
  const d = await gFetch(`https://mybusiness.googleapis.com/v4/${acc.page_id}/${acc.account_id}/localPosts`, t.access_token, { method: 'POST', body: JSON.stringify(body) })
  if (d.state === 'REJECTED') throw new Error('גוגל דחתה את הפוסט (מדיניות תוכן)')
  return { id: String(d.name || ''), url: d.searchUrl || null }
}

// ---------- TikTok (direct, videos only)
const TT = 'https://open.tiktokapis.com/v2'
async function ttApp() { return { key: Deno.env.get('TIKTOK_CLIENT_KEY') || (await cfg('tiktok_client_key')), secret: Deno.env.get('TIKTOK_CLIENT_SECRET') || (await cfg('tiktok_client_secret')), mode: (await cfg('tiktok_mode')) || 'inbox' } }
async function ttToken(body: Record<string, string>) {
  const A = await ttApp()
  const r = await fetch(TT + '/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_key: A.key, client_secret: A.secret, ...body }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) throw new Error(String(d.error_description || d.error || `TikTok HTTP ${r.status}`).slice(0, 200))
  return { a: d.access_token, r: d.refresh_token, e: Date.now() + (d.expires_in || 86400) * 1000, open_id: d.open_id }
}
async function ttFetch(path: string, access: string, body: unknown) {
  const r = await fetch(TT + path, { method: 'POST', headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  const c = d.error && d.error.code
  if (!r.ok || (c && c !== 'ok')) throw new Error(c === 'unaudited_client_can_only_post_to_private_accounts' ? 'טיקטוק עוד לא אישרה את האפליקציה לפרסום ציבורי. עוברים בהגדרות למצב טיוטה' : String((d.error && (d.error.message || c)) || `TikTok HTTP ${r.status}`).slice(0, 220))
  return d.data || {}
}
async function pubTikTok(acc: Record<string, string>, q: Record<string, unknown>) {
  if (q.media_kind !== 'video') throw new Error('טיקטוק מקבל כאן סרטון בלבד')
  let k = JSON.parse(acc.token)
  if (k.e < Date.now() + 120000) {
    // the refresh token can change with every refresh: the new one is saved before it is used
    k = await ttToken({ grant_type: 'refresh_token', refresh_token: k.r })
    await db.from('social_accounts').update({ token: JSON.stringify(k) }).eq('id', acc.id)
  }
  const { mode } = await ttApp()
  const f = await fetch(String(q.media_url)); if (!f.ok) throw new Error('הסרטון לא נטען')
  if (+(f.headers.get('content-length') || 0) > 60 * 1048576) throw new Error('הסרטון גדול מ-60MB')
  const buf = new Uint8Array(await f.arrayBuffer()); const n = buf.byteLength
  if (n > 60 * 1048576) throw new Error('הסרטון גדול מ-60MB')
  const source_info = { source: 'FILE_UPLOAD', video_size: n, chunk_size: n, total_chunk_count: 1 }
  let init
  if (mode === 'direct') {
    const c = await ttFetch('/post/publish/creator_info/query/', k.a, {})
    const opts = (c.privacy_level_options || []) as string[]
    if (!opts.includes('PUBLIC_TO_EVERYONE')) throw new Error('חשבון הטיקטוק לא מאפשר פרסום ציבורי כרגע')
    init = await ttFetch('/post/publish/video/init/', k.a, { post_info: { title: String(q.text_ig || q.text_fb || q.title || '').slice(0, 2200), privacy_level: 'PUBLIC_TO_EVERYONE', disable_comment: !!c.comment_disabled, disable_duet: !!c.duet_disabled, disable_stitch: !!c.stitch_disabled, brand_organic_toggle: true }, source_info })
  } else init = await ttFetch('/post/publish/inbox/video/init/', k.a, { source_info })
  const up = await fetch(init.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes 0-${n - 1}/${n}` }, body: buf })
  if (!up.ok) throw new Error('העלאת הסרטון לטיקטוק נכשלה: ' + up.status)
  return { id: String(init.publish_id || ''), draft: mode !== 'direct' }
}

// ---------- signed OAuth state
const enc = new TextEncoder()
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function hmac(secret: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg)))
}
async function stateFor(uid: string, back: string, provider = 'meta') {
  const s = await cfg('cron_secret')
  const p = b64u(enc.encode(JSON.stringify({ u: uid, b: back, p: provider, e: Date.now() + 15 * 60 * 1000 })))
  return p + '.' + (await hmac(s, p))
}
async function readState(st: string) {
  const [p, sig] = String(st || '').split('.')
  if (!p || !sig) return null
  if ((await hmac(await cfg('cron_secret'), p)) !== sig) return null
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))
    return o.e > Date.now() ? o : null
  } catch { return null }
}

async function graph(path: string, params: Record<string, string>, method = 'GET') {
  const q = new URLSearchParams(params)
  const r = method === 'GET'
    ? await fetch(`${GRAPH}${path}?${q}`)
    : await fetch(`${GRAPH}${path}`, { method, body: q })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || d.error) {
    const e = d.error || {}
    throw new Error(String(e.error_user_msg || e.message || `Graph HTTP ${r.status}`).slice(0, 300))
  }
  return d
}

// ---------- OAuth callback: store each page and its Instagram account
// a page belongs to one brand, or to none (never published to). Guessed from the name at connect time, changeable in settings.
const brandOf = (name: string) => /kurkoos|קורקוס/i.test(name) ? 'kurkoos' : /afik|אפיק/i.test(name) ? 'afik' : null

// keep the brand chosen in settings when the same account is connected again
async function saveAccounts(network: string, rows: Record<string, unknown>[]) {
  const { data: old } = await db.from('social_accounts').select('id,brand').eq('network', network)
  const kept = new Map((old || []).map((r) => [r.id, r.brand]))
  const used = new Set<string>()
  rows.forEach((r) => { if (kept.has(r.id as string)) r.brand = kept.get(r.id as string) ?? null; if (r.brand) { if (used.has(String(r.brand))) r.brand = null; else used.add(String(r.brand)) } })
  await db.from('social_accounts').delete().eq('network', network)
  const { error } = await db.from('social_accounts').insert(rows)
  if (error) throw new Error(error.message)
}
async function googleCallback(code: string, uid: string) {
  const t = await gToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT })
  if (!t.refresh_token) throw new Error('גוגל לא החזירה הרשאה קבועה. מנתקים את האפליקציה בחשבון גוגל ומתחברים שוב')
  const rows: Record<string, unknown>[] = []
  const acc = await gFetch('https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20', t.access_token)
  for (const a of acc.accounts || []) {
    const l = await gFetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title&pageSize=100`, t.access_token)
    for (const x of l.locations || []) if (!rows.some((r) => r.account_id === x.name)) rows.push({ id: 'gmb:' + x.name, network: 'google', brand: brandOf(x.title || ''), name: x.title, page_id: a.name, account_id: x.name, token: t.refresh_token, connected_by: uid, connected_at: new Date().toISOString() })
  }
  if (!rows.length) throw new Error('לא נמצא פרופיל עסק בחשבון הזה')
  await saveAccounts('google', rows)
  return rows.length
}
async function tiktokCallback(code: string, uid: string) {
  const k = await ttToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT })
  const r = await fetch(TT + '/user/info/?fields=open_id,display_name,avatar_url', { headers: { Authorization: 'Bearer ' + k.a } })
  const u = ((await r.json().catch(() => ({}))).data || {}).user || {}
  await saveAccounts('tiktok', [{ id: 'tt:' + k.open_id, network: 'tiktok', brand: brandOf(u.display_name || '') || 'kurkoos', name: u.display_name || 'TikTok', account_id: k.open_id, token: JSON.stringify(k), picture: u.avatar_url || null, connected_by: uid, connected_at: new Date().toISOString() }])
  return 1
}

async function callback(url: URL) {
  const st = await readState(url.searchParams.get('state') || '')
  const back = (st && st.b) || HOME
  const go = (q: string) => Response.redirect(back + (back.includes('?') ? '&' : '?') + q, 302)
  if (!st) return go('social=error&m=' + encodeURIComponent('פג תוקף ההתחברות. נסו שוב'))
  if (url.searchParams.get('error')) return go('social=error&m=' + encodeURIComponent('ההתחברות בוטלה'))
  const code = url.searchParams.get('code') || ''
  try {
    if (st.p === 'google') return go('social=ok&n=' + (await googleCallback(code, st.u)))
    if (st.p === 'tiktok') return go('social=ok&n=' + (await tiktokCallback(code, st.u)))
    const A = await app()
    const short = await graph('/oauth/access_token', { client_id: A.id, client_secret: A.secret, redirect_uri: REDIRECT, code })
    const long = await graph('/oauth/access_token', { grant_type: 'fb_exchange_token', client_id: A.id, client_secret: A.secret, fb_exchange_token: short.access_token })
    const pages = await graph('/me/accounts', { access_token: long.access_token, fields: 'id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}', limit: '50' })
    const rows: Record<string, unknown>[] = []
    for (const p of pages.data || []) {
      rows.push({ id: 'fb:' + p.id, network: 'facebook', brand: brandOf(p.name || ''), name: p.name, page_id: p.id, account_id: p.id, token: p.access_token, picture: p.picture?.data?.url || null, connected_by: st.u, connected_at: new Date().toISOString() })
      const ig = p.instagram_business_account
      if (ig && ig.id) rows.push({ id: 'ig:' + ig.id, network: 'instagram', brand: brandOf(p.name || ''), name: ig.name || p.name, username: ig.username || null, page_id: p.id, account_id: ig.id, token: p.access_token, picture: ig.profile_picture_url || null, connected_by: st.u, connected_at: new Date().toISOString() })
    }
    if (!rows.length) return go('social=error&m=' + encodeURIComponent('לא נמצא עמוד פייסבוק. ודאו שסימנתם את העמודים בחלון ההרשאות של פייסבוק'))
    // Only the pages that came back are written. The pages of the other brand may belong to another Facebook user, so connecting one never removes them
    const { data: old } = await db.from('social_accounts').select('id,network,brand').in('network', ['facebook', 'instagram'])
    const seen = new Set(rows.map((r) => r.id)), kept = new Map((old || []).map((r) => [r.id, r.brand]))
    // one page per brand and network. A brand chosen in settings wins; an unset one falls back to the page name, when the brand has no page yet
    const used = new Set((old || []).filter((r) => r.brand && !seen.has(r.id)).map((r) => r.network + ':' + r.brand))
    rows.forEach((r) => { const k = kept.get(r.id as string); if (k) { r.brand = k; used.add(r.network + ':' + k) } })
    rows.forEach((r) => { if (kept.get(r.id as string) || !r.brand) return; const k = r.network + ':' + r.brand; if (used.has(k)) r.brand = null; else used.add(k) })
    const { error } = await db.from('social_accounts').upsert(rows)
    if (error) throw new Error(error.message)
    return go('social=ok&n=' + rows.length)
  } catch (e) {
    return go('social=error&m=' + encodeURIComponent(String((e as Error).message || e).slice(0, 200)))
  }
}

// ---------- publishing
// A Page Reel. null when Facebook does not take the file as a Reel (not 9:16, over 90 seconds): nothing was published then
async function pubFbReel(acc: Record<string, string>, q: Record<string, unknown>) {
  let id = ''
  try {
    const s = await graph(`/${acc.account_id}/video_reels`, { upload_phase: 'start', access_token: acc.token }, 'POST')
    if (!s.video_id || !/^https:\/\/rupload\.facebook\.com\//.test(String(s.upload_url || ''))) return null
    const up = await fetch(s.upload_url, { method: 'POST', headers: { Authorization: 'OAuth ' + acc.token, file_url: String(q.media_url) } })
    const u = await up.json().catch(() => ({}))
    if (!up.ok || !u.success) return null
    id = String(s.video_id)
  } catch { return null }
  // from here on the Reel may be out, so an error is reported and never followed by a second post
  await graph(`/${acc.account_id}/video_reels`, { upload_phase: 'finish', video_id: id, video_state: 'PUBLISHED', description: String(q.text_fb || ''), title: String(q.title || '').slice(0, 250), access_token: acc.token }, 'POST')
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 2500))
    const st = (await graph(`/${id}`, { fields: 'status', access_token: acc.token }).catch(() => ({}))).status || {}
    if (st.video_status === 'error' || st.video_status === 'expired') return null
    if (st.publishing_phase && st.publishing_phase.status === 'complete') break
  }
  return { id, reel: true }
}
async function pubFacebook(acc: Record<string, string>, q: Record<string, unknown>) {
  if (q.media_kind === 'video') {
    const reel = await pubFbReel(acc, q)
    if (reel) return reel
    const v = await graph(`/${acc.account_id}/videos`, { file_url: String(q.media_url), description: String(q.text_fb || ''), title: String(q.title || '').slice(0, 250), access_token: acc.token }, 'POST')
    return { id: v.id }
  }
  const d = await graph(`/${acc.account_id}/photos`, { url: String(q.media_url), caption: String(q.text_fb || ''), published: 'true', access_token: acc.token }, 'POST')
  return { id: d.post_id || d.id }
}
async function pubInstagram(acc: Record<string, string>, q: Record<string, unknown>) {
  const video = q.media_kind === 'video'
  const c = await graph(`/${acc.account_id}/media`, video ? { media_type: 'REELS', video_url: String(q.media_url), caption: String(q.text_ig || q.text_fb || ''), access_token: acc.token } : { image_url: String(q.media_url), caption: String(q.text_ig || q.text_fb || ''), access_token: acc.token }, 'POST')
  for (let i = 0; i < (video ? 20 : 6); i++) {
    const s = await graph(`/${c.id}`, { fields: 'status_code', access_token: acc.token })
    if (s.status_code === 'FINISHED') break
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('אינסטגרם לא הצליח לעבד את התמונה')
    await new Promise((r) => setTimeout(r, 2500))
  }
  const d = await graph(`/${acc.account_id}/media_publish`, { creation_id: c.id, access_token: acc.token }, 'POST')
  return { id: d.id }
}

async function run(only?: string) {
  const now = Date.now()
  // a run that died midway leaves rows in 'publishing': after 10 minutes they become retryable
  await db.from('social_queue').update({ status: 'error', last_error: 'הפרסום נקטע, ינסה שוב' }).eq('status', 'publishing').lt('updated_at', new Date(now - 10 * 60 * 1000).toISOString())
  // due now, or due soon with a channel that goes through Metricool (handed over before its time)
  let sel = db.from('social_queue').select('*').in('status', ['queued', 'partial', 'error']).lt('attempts', 3).order('at').limit(8)
  sel = only ? sel.eq('item_id', only) : sel.lte('at', new Date(now + HANDOFF_MS).toISOString())
  const { data: due, error } = await sel
  if (error) throw new Error(error.message)
  const { data: accs } = await db.from('social_accounts').select('*')
  const by = (n: string, brand: string) => (accs || []).find((a) => a.network === n && a.brand === brand)
  let mcNets: Record<string, string> | null = null
  const mcHas = async (net: string) => { if (mcNets === null) { try { mcNets = await mcNetworks() } catch { mcNets = {} } } return !!mcNets[net] }
  const out = []
  for (const q of due || []) {
    const at = only ? now : new Date(q.at).getTime()
    const brand = String(q.brand || 'kurkoos')
    const results = { ...(q.results || {}) } as Record<string, Record<string, unknown>>
    const todo = (q.nets as string[]).filter((n) => !(results[n] && results[n].id))
    // which way each channel goes
    const direct: string[] = [], viaMc: string[] = [], errs: string[] = []
    for (const n of todo) {
      if (n === 'fb') { direct.push(n); continue }
      if (n === 'ig' && by('instagram', brand)) { direct.push(n); continue }
      if (n === 'gmb' && q.media_kind !== 'video' && by('google', brand)) { direct.push(n); continue }
      if (n === 'tt' && q.media_kind === 'video' && by('tiktok', brand)) { direct.push(n); continue }
      if (MC_NET[n] && brand === 'kurkoos' && (await mcHas(MC_NET[n]))) { viaMc.push(n); continue }
      const m = `${({ ig: 'אינסטגרם', tt: 'טיקטוק', yt: 'יוטיוב', gmb: 'גוגל עסקים' } as Record<string, string>)[n] || n}: לא מחובר ${brand === 'afik' ? 'לאפיק הנחל' : 'ב-Metricool'}`
      errs.push(m); results[n] = { error: m }
    }
    const directDue = at <= now
    const mcDue = viaMc.length && at - now <= HANDOFF_MS
    if (!(directDue && direct.length) && !mcDue && !errs.length) continue
    // claim the row so two runs never publish twice
    const { data: claimed } = await db.from('social_queue').update({ status: 'publishing', updated_at: new Date().toISOString() }).eq('item_id', q.item_id).eq('status', q.status).select('item_id')
    if (!claimed || !claimed.length) continue
    if (directDue) for (const n of direct) {
      const net = ({ fb: 'facebook', ig: 'instagram', gmb: 'google', tt: 'tiktok' } as Record<string, string>)[n]
      const acc = by(net, brand)
      if (!acc) { const m = `אין חשבון ${({ facebook: 'פייסבוק', instagram: 'אינסטגרם', google: 'גוגל עסקים', tiktok: 'טיקטוק' } as Record<string, string>)[net]} של ${brand === 'afik' ? 'אפיק הנחל' : 'קבוצת קורקוס'}`; errs.push(m); results[n] = { error: m }; continue }
      if (!q.media_url) { errs.push(`${net}: חסרה תמונה`); results[n] = { error: 'חסרה תמונה' }; continue }
      try {
        const r: Record<string, unknown> = net === 'facebook' ? await pubFacebook(acc, q) : net === 'instagram' ? await pubInstagram(acc, q) : net === 'google' ? await pubGoogle(acc, q) : await pubTikTok(acc, q)
        results[n] = { ...r, at: new Date().toISOString() }
      } catch (e) { const m = String((e as Error).message || e).slice(0, 240); errs.push(`${net}: ${m}`); results[n] = { error: m } }
    }
    if (mcDue) {
      const nets = viaMc.filter((n) => !(n === 'yt' && q.media_kind !== 'video'))
      viaMc.filter((n) => !nets.includes(n)).forEach((n) => { const m = 'יוטיוב: מקבל רק סרטון'; errs.push(m); results[n] = { error: m } })
      if (nets.length) {
        if (!q.media_url && nets.some((n) => n !== 'gmb')) nets.forEach((n) => { const m = `${MC_NET[n]}: חסרה תמונה או סרטון`; errs.push(m); results[n] = { error: m } })
        // YouTube goes as a post of its own: its own description, and a refusal there never stops the other channels
        else for (const group of [nets.filter((n) => n !== 'yt'), nets.filter((n) => n === 'yt')]) {
          if (!group.length) continue
          try {
            const when = new Date(Math.max(at, now + 5 * 60 * 1000))
            const r = await pubMetricool(group, q, when)
            group.forEach((n) => { results[n] = { id: r.id || 'metricool', uuid: r.uuid, via: 'metricool', at: when.toISOString() } })
          } catch (e) { const m = 'Metricool: ' + String((e as Error).message || e).slice(0, 220); errs.push(m); group.forEach((n) => { results[n] = { error: m } }) }
        }
      }
    }
    const nets = q.nets as string[]
    const okN = nets.filter((n) => results[n] && results[n].id).length
    const waiting = direct.length && !directDue
    const status = okN === nets.length ? 'done' : waiting ? 'queued' : okN ? 'partial' : 'error'
    await db.from('social_queue').update({ status, results, attempts: waiting ? (q.attempts || 0) : (q.attempts || 0) + 1, last_error: errs.join(' · ') || null, updated_at: new Date().toISOString() }).eq('item_id', q.item_id)
    out.push({ item_id: q.item_id, status, errors: errs })
  }
  return out
}

// our own storage, and our own Cloudinary account (the project videos live there)
const MEDIA_OK = /^https:\/\/(filnzlnvujnlazwcxbuq\.supabase\.co\/storage\/v1\/object\/public|res\.cloudinary\.com\/hb7875r8)\//
function clean(items: unknown[], uid: string) {
  const ok: Record<string, unknown>[] = []
  for (const x of (Array.isArray(items) ? items : []).slice(0, 50) as Record<string, unknown>[]) {
    const at = new Date(String(x.at || ''))
    const nets = (Array.isArray(x.nets) ? x.nets : []).filter((n: unknown) => n === 'fb' || n === 'ig' || n === 'tt' || n === 'yt' || n === 'gmb') as string[]
    const media = String(x.media_url || '')
    if (!x.item_id || isNaN(at.getTime()) || !nets.length) continue
    if (media && !MEDIA_OK.test(media)) continue
    const link = String(x.link || '').trim()
    ok.push({ item_id: String(x.item_id).slice(0, 80), post_id: x.post_id ? String(x.post_id).slice(0, 80) : null, label: String(x.label || '').slice(0, 140), at: at.toISOString(), nets, text_fb: String(x.text_fb || '').slice(0, 63000), text_ig: String(x.text_ig || '').slice(0, 2200), media_url: media || null, brand: x.brand === 'afik' ? 'afik' : 'kurkoos', media_kind: x.media_kind === 'video' ? 'video' : 'image', link: /^https:\/\/[^\s]{4,500}$/.test(link) ? link : null, title: x.title ? String(x.title).slice(0, 120) : null, status: 'queued', attempts: 0, last_error: null, results: {}, created_by: uid, updated_at: new Date().toISOString() })
  }
  return ok
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) })
  const url = new URL(req.url)
  if (req.method === 'GET' && url.pathname.endsWith('/callback')) return callback(url)
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin)

  let body: Record<string, unknown> = {}
  try { body = await req.json() } catch { body = {} }
  const a = String(body.a || '')

  if (a === 'run') {
    const secret = req.headers.get('x-cron-secret') || ''
    const isCron = secret && secret === (await cfg('cron_secret'))
    const user = isCron ? null : await admin(req)
    if (!isCron && !user) return json({ error: 'unauthorized' }, 401, origin)
    try { return json({ ran: await run(user ? String(body.only || '') || undefined : undefined) }, 200, origin) }
    catch (e) { return json({ error: String((e as Error).message) }, 500, origin) }
  }

  const user = await admin(req)
  if (!user) return json({ error: 'צריך להתחבר לאדמין', code: 'not_signed_in' }, 401, origin)

  try {
    if (a === 'status') {
      const A = await app(), G = await gApp(), T = await ttApp()
      const { data: accs } = await db.from('social_accounts').select('id,network,name,username,picture,connected_at,brand')
      const { data: q } = await db.from('social_queue').select('status')
      const counts: Record<string, number> = {}
      ;(q || []).forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1 })
      const M = await mcCfg(); let mc: Record<string, unknown> = { set: !!M.token }
      if (M.token) { try { mc = { set: true, networks: await mcNetworks() } } catch (e) { mc = { set: true, error: String((e as Error).message).slice(0, 200) } } }
      return json({ app: !!(A.id && A.secret), appId: A.id ? A.id.slice(0, 4) + '…' : '', google: !!(G.id && G.secret), tiktok: !!(T.key && T.secret), tiktokMode: T.mode, redirect: REDIRECT, accounts: accs || [], queue: counts, mc }, 200, origin)
    }
    if (a === 'check') {
      // nothing is published: the name of the page is read with its own key, and the permissions of that key are listed
      const A = await app()
      let sel = db.from('social_accounts').select('*').in('network', ['facebook', 'instagram']).not('brand', 'is', null)
      if (body.brand === 'afik' || body.brand === 'kurkoos') sel = sel.eq('brand', body.brand)
      const { data: accs, error } = await sel
      if (error) throw new Error(error.message)
      const out = await Promise.all((accs || []).map(async (x) => {
        const ig = x.network === 'instagram', r = { id: x.id, network: x.network, brand: x.brand, name: ig && x.username ? '@' + x.username : x.name, ok: false, error: '' }
        try {
          await graph(`/${x.account_id}`, { fields: ig ? 'username' : 'name', access_token: x.token })
          const d = (await graph('/debug_token', { input_token: x.token, access_token: `${A.id}|${A.secret}` })).data || {}
          if (!d.is_valid) r.error = 'ההרשאה פגה. מתחברים שוב'
          else if (!(d.scopes || []).includes(ig ? 'instagram_content_publish' : 'pages_manage_posts')) r.error = 'חסרה הרשאה לפרסם. מתחברים שוב ומאשרים את כל ההרשאות'
          else r.ok = true
        } catch (e) { r.error = String((e as Error).message || e).slice(0, 200) }
        return r
      }))
      return json({ checked: out, at: new Date().toISOString() }, 200, origin)
    }
    if (a === 'config') {
      const id = String(body.app_id || '').trim(), sec = String(body.app_secret || '').trim(), conf = String(body.config_id || '').trim()
      if (!/^\d{6,20}$/.test(id)) return json({ error: 'מזהה האפליקציה (App ID) הוא מספר בלבד' }, 400, origin)
      if (!/^[a-f0-9]{32}$/i.test(sec)) return json({ error: 'הסוד של האפליקציה (App Secret) לא נראה תקין: 32 תווים' }, 400, origin)
      await setCfg('meta_app_id', id); await setCfg('meta_app_secret', sec)
      if (conf) await setCfg('meta_config_id', conf)
      return json({ ok: true }, 200, origin)
    }
    if (a === 'start') {
      const A = await app()
      if (!A.id || !A.secret) return json({ error: 'קודם שומרים את פרטי האפליקציה של פייסבוק', code: 'no_app' }, 400, origin)
      const back = String(body.back || HOME)
      const safeBack = ORIGINS.some((r) => { try { return r.test(new URL(back).origin) } catch { return false } }) ? back : HOME
      const p = new URLSearchParams({ client_id: A.id, redirect_uri: REDIRECT, state: await stateFor(user.id, safeBack), response_type: 'code' })
      if (A.configId) p.set('config_id', A.configId); else p.set('scope', SCOPES.join(','))
      return json({ url: 'https://www.facebook.com/' + (Deno.env.get('META_GRAPH_VERSION') || 'v23.0') + '/dialog/oauth?' + p }, 200, origin)
    }
    if (a === 'g_config' || a === 'tt_config') {
      const id = String(body.client_id || '').trim(), sec = String(body.client_secret || '').trim()
      if (a === 'g_config' && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) return json({ error: 'ה-Client ID של גוגל מסתיים ב-apps.googleusercontent.com' }, 400, origin)
      if (!/^[\w-]{8,80}(\.apps\.googleusercontent\.com)?$/.test(id) || !/^[\w-]{10,120}$/.test(sec)) return json({ error: 'הפרטים לא נראים תקינים' }, 400, origin)
      if (a === 'g_config') { await setCfg('google_client_id', id); await setCfg('google_client_secret', sec) } else { await setCfg('tiktok_client_key', id); await setCfg('tiktok_client_secret', sec) }
      return json({ ok: true }, 200, origin)
    }
    if (a === 'tt_mode') { await setCfg('tiktok_mode', body.mode === 'direct' ? 'direct' : 'inbox'); return json({ ok: true }, 200, origin) }
    if (a === 'g_start' || a === 'tt_start') {
      const g = a === 'g_start', G = await gApp(), T = await ttApp()
      if (g ? !(G.id && G.secret) : !(T.key && T.secret)) return json({ error: 'קודם שומרים את פרטי האפליקציה', code: 'no_app' }, 400, origin)
      const back = String(body.back || HOME)
      const safe = ORIGINS.some((r) => { try { return r.test(new URL(back).origin) } catch { return false } }) ? back : HOME
      const state = await stateFor(user.id, safe, g ? 'google' : 'tiktok')
      const p = g ? new URLSearchParams({ client_id: G.id, redirect_uri: REDIRECT, response_type: 'code', scope: 'https://www.googleapis.com/auth/business.manage', access_type: 'offline', prompt: 'consent', state })
        : new URLSearchParams({ client_key: T.key, redirect_uri: REDIRECT, response_type: 'code', scope: 'user.info.basic,video.upload' + (T.mode === 'direct' ? ',video.publish' : ''), state })
      return json({ url: (g ? 'https://accounts.google.com/o/oauth2/v2/auth?' : 'https://www.tiktok.com/v2/auth/authorize/?') + p }, 200, origin)
    }
    if (a === 'mc_config') {
      const t = String(body.token || '').trim()
      if (!/^[A-Za-z0-9._-]{16,200}$/.test(t)) return json({ error: 'המפתח של Metricool לא נראה תקין' }, 400, origin)
      await setCfg('metricool_token', t)
      try { const n = await mcNetworks(); return json({ ok: true, networks: n }, 200, origin) } catch (e) { return json({ error: 'המפתח נשמר, אבל Metricool לא ענה: ' + String((e as Error).message).slice(0, 160) }, 400, origin) }
    }
    if (a === 'assign') {
      const id = String(body.id || ''), brand = body.brand === 'kurkoos' || body.brand === 'afik' ? body.brand : null
      if (!id) return json({ error: 'חסר עמוד' }, 400, origin)
      // one page per brand and network: giving a page a brand takes it from any other page of the same network
      const { data: acc } = await db.from('social_accounts').select('network').eq('id', id).maybeSingle()
      if (!acc) return json({ error: 'העמוד לא נמצא' }, 404, origin)
      if (brand) await db.from('social_accounts').update({ brand: null }).eq('network', acc.network).eq('brand', brand)
      await db.from('social_accounts').update({ brand }).eq('id', id)
      return json({ ok: true }, 200, origin)
    }
    if (a === 'disconnect') {
      await db.from('social_accounts').delete().in('network', body.network === 'google' ? ['google'] : body.network === 'tiktok' ? ['tiktok'] : ['facebook', 'instagram'])
      return json({ ok: true }, 200, origin)
    }
    if (a === 'enqueue') {
      const rows = clean(body.items as unknown[], user.id)
      if (!rows.length) return json({ error: 'אין פוסטים תקינים לתור', code: 'empty' }, 400, origin)
      // a post that already went out is never queued again
      const { data: done } = await db.from('social_queue').select('item_id').in('item_id', rows.map((r) => r.item_id as string)).in('status', ['done', 'publishing'])
      const skip = new Set((done || []).map((r) => r.item_id))
      const fresh = rows.filter((r) => !skip.has(r.item_id as string))
      // a channel already handed to Metricool stays handed over: saving again never sends it twice
      const { data: prev } = await db.from('social_queue').select('item_id,results').in('item_id', fresh.map((r) => r.item_id as string))
      const handed = new Map((prev || []).map((r) => [r.item_id, Object.fromEntries(Object.entries((r.results || {}) as Record<string, Record<string, unknown>>).filter(([, v]) => v && v.via === 'metricool' && v.id))]))
      fresh.forEach((r) => { const h = handed.get(r.item_id as string); if (h && Object.keys(h).length) r.results = h })
      if (fresh.length) { const { error } = await db.from('social_queue').upsert(fresh); if (error) throw new Error(error.message) }
      return json({ queued: fresh.map((r) => r.item_id), skipped: [...skip] }, 200, origin)
    }
    if (a === 'cancel') {
      const ids = (Array.isArray(body.item_ids) ? body.item_ids : []).map(String).slice(0, 100)
      if (ids.length) await db.from('social_queue').update({ status: 'cancelled', updated_at: new Date().toISOString() }).in('item_id', ids).in('status', ['queued', 'error', 'partial'])
      return json({ ok: true }, 200, origin)
    }
    if (a === 'list') {
      const { data } = await db.from('social_queue').select('item_id,post_id,label,at,nets,status,results,attempts,last_error,updated_at,brand,media_kind').order('at', { ascending: false }).limit(300)
      return json({ items: data || [] }, 200, origin)
    }
    return json({ error: 'פעולה לא מוכרת' }, 400, origin)
  } catch (e) {
    return json({ error: String((e as Error).message || e).slice(0, 300) }, 500, origin)
  }
})
