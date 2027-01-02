// Google Search Console for the admin tab "דירוגים בגוגל" (src/pages/admin/SearchTab.jsx). Reads only, for site staff; the daily agent also submits the sitemap.
// Official Search Console API, two ways in:
//   1. "Sign in with Google" from the screen: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, the client the finance system
//      already uses, with its registered return address /api/finance-oauth (api/[fn].js sends a state that starts with
//      "gsc." here). Only webmasters.readonly is asked for. The refresh token is kept encrypted in social_config
//      (RLS on, no policies: the service role only).
//   2. The service account that reads Analytics, when it was added as a user of the property.
// Google keeps 16 months, so no report is saved in Supabase. Answers are kept in memory for an hour.
//   POST { type: 'dashboard', days: 7 | 28 | 90 }   { type: 'index', from }   { type: 'bing' }   { type: 'connect' }   { type: 'disconnect' }
import crypto from 'node:crypto'
import { adminUser } from './_auth.js'
import { googleToken } from './analytics.js'
import { submit } from './indexnow.js'
import { build, MONEY, pickSite, rangeOf, SITE_HOST } from '../src/lib/searchConsole/core.js'
import { FOCUS, record, remember } from '../src/lib/searchConsole/focus.js'
import { CHANGES } from '../src/lib/searchConsole/changes.js'
import { judge, plan, windowsOf } from '../src/lib/searchConsole/engine.js'
import { one } from '../src/lib/searchConsole/core.js'

const API = 'https://searchconsole.googleapis.com'
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'

/* ---------- the Google sign-in ---------- */
const KEY = 'google_search_console', COOKIE = 'gsc_state', MINUTES = 15
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const derived = (use) => crypto.createHash('sha256').update(`${use}:${secret()}`).digest()
const canSignIn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && secret())
const origin = (req) => String(process.env.SITE_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`).replace(/\/$/, '')
const returnTo = (req) => `${origin(req)}/api/finance-oauth`

function lock(text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derived('gsc-token'), iv)
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}
function unlock(text) {
  const b = Buffer.from(text, 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', derived('gsc-token'), b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}
const mac = (p) => crypto.createHmac('sha256', derived('gsc-state')).update(p).digest('base64url')
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }

async function db(path, init = {}) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: secret(), Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw new Error(`database: HTTP ${r.status}`)
  return init.method ? null : r.json()
}
async function connection() {
  if (!canSignIn()) return null
  const row = (await db(`social_config?key=eq.${KEY}&select=value`))[0]
  if (!row) return null
  const v = JSON.parse(row.value)
  try { return { email: v.email, rt: unlock(v.rt) } } catch { return { email: v.email, rt: null } }   // the server key was replaced: sign in again
}
async function oauthToken(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...params }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) { const e = new Error(d.error_description || d.error || `HTTP ${r.status}`); e.expired = d.error === 'invalid_grant'; throw e }
  return d
}

function startSignIn(req, res, user) {
  const nonce = crypto.randomBytes(18).toString('base64url')
  const p = Buffer.from(JSON.stringify({ u: user.id, n: nonce, t: Date.now() })).toString('base64url')
  // the cookie ties the way back to the browser that started, so a copied link cannot attach another account
  res.setHeader('Set-Cookie', `${COOKIE}=${nonce}; Path=/api/finance-oauth; Max-Age=${MINUTES * 60}; HttpOnly; Secure; SameSite=Lax`)
  // no include_granted_scopes: this token must not also open the mailbox or the Drive of the finance system
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: returnTo(req), response_type: 'code', scope: `${SCOPE} openid email`, access_type: 'offline', prompt: 'select_account consent', state: `gsc.${p}.${mac(p)}` })
  res.status(200).json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` })
}

/** Google sends the person back here after consent (GET /api/finance-oauth?state=gsc.…) */
export async function signInReturn(req, res) {
  const url = new URL(req.url, 'http://x')
  const back = (result) => { res.statusCode = 302; res.setHeader('Set-Cookie', `${COOKIE}=; Path=/api/finance-oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax`); res.setHeader('Location', `${origin(req)}/admin?tab=seo&gsc=${result}`); res.end() }
  try {
    const [, p = '', sig = ''] = String(url.searchParams.get('state') || '').split('.')
    if (!canSignIn() || !same(sig, mac(p))) return back('state')
    const st = JSON.parse(Buffer.from(p, 'base64url').toString())
    const cookie = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(String(req.headers.cookie || ''))?.[1] || ''
    if (Date.now() - st.t > MINUTES * 60_000 || !same(cookie, st.n)) return back('state')
    // still on the site staff list
    if (!(await db(`site_staff?user_id=eq.${encodeURIComponent(st.u)}&select=user_id`)).length) return back('staff')
    if (url.searchParams.get('error')) return back('declined')
    const t = await oauthToken({ grant_type: 'authorization_code', code: url.searchParams.get('code') || '', redirect_uri: returnTo(req) })
    if (!String(t.scope || '').split(' ').includes(SCOPE) || !t.refresh_token) return back('scope')   // the box for Search Console was left empty
    let email = ''
    try { email = String(JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString()).email || '') } catch { /* shown on the screen only */ }
    await db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KEY, value: JSON.stringify({ email, rt: lock(t.refresh_token), by: st.u }), updated_at: new Date().toISOString() }) })
    access = null; kept.clear()
    return back('ok')
  } catch { return back('failed') }
}

/* Two ways in, in two Google Cloud projects: the signed-in Google account, and the service account that reads Analytics. Each
   is tried, and the first that sees the site reads (2026-12-27: after a sign-in only its own project was asked, so an API
   turned on in the other one did not help). states: what each way is missing, with the project Google itself names */
let access = null
async function signedIn() {
  const c = await connection()
  if (!c) return null
  if (access && access.rt === c.rt && Date.now() < access.until) return { via: 'google', email: c.email, token: access.token }
  if (!c.rt) throw Object.assign(new Error('sign in again'), { expired: true, email: c.email })
  try {
    const t = await oauthToken({ grant_type: 'refresh_token', refresh_token: c.rt })
    access = { rt: c.rt, token: t.access_token, until: Date.now() + ((t.expires_in || 3600) - 120) * 1000 }
    return { via: 'google', email: c.email, token: t.access_token }
  } catch (e) { e.email = c.email; throw e }
}
async function serviceAccount() {
  const email = (process.env.GA_SA_CLIENT_EMAIL || '').trim()
  return email && process.env.GA_SA_PRIVATE_KEY ? { via: 'service', email, token: await googleToken(SCOPE) } : null
}
/* The list can lag behind a user who was just added: ask for the property itself, in both shapes it can have */
async function directSite(token) {
  for (const siteUrl of [`sc-domain:${SITE_HOST}`, `https://www.${SITE_HOST}/`]) {
    const e = await google(token, `/webmasters/v3/sites/${encodeURIComponent(siteUrl)}`).catch(() => null)
    const site = e?.permissionLevel && pickSite([{ ...e, siteUrl }])   // no level in the answer = no permission
    if (site) return site
  }
  return null
}
async function reader() {
  const states = {}
  for (const [via, open] of [['google', signedIn], ['service', serviceAccount]]) {
    let r = null
    try {
      r = await open()
      if (!r) continue
      const list = (await google(r.token, '/webmasters/v3/sites')).siteEntry || []
      const site = pickSite(list) || await directSite(r.token)
      if (site) return { ...r, site, states }
      // others: this account sees properties, but not this site (added to the wrong one)
      states[via] = { missing: 'property', email: r.email, others: list.length }
    } catch (e) {
      states[via] = { missing: e.off ? 'api' : e.expired ? 'expired' : 'error', email: r?.email || e.email || null, project: e.project || null, status: e.status || null }
    }
  }
  return { site: null, states }
}

const kept = new Map()
function keep(key, ms, fn) {
  const hit = kept.get(key)
  if (hit && Date.now() - hit.t < ms) return hit.p
  const p = fn(); p.catch(() => kept.delete(key))
  if (kept.size > 50) kept.clear()
  kept.set(key, { t: Date.now(), p })
  return p
}

async function google(token, path, body) {
  const r = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new Error(d.error?.message || `HTTP ${r.status}`)
    e.status = r.status
    e.off = (d.error?.details || []).some((x) => x.reason === 'SERVICE_DISABLED') || /has not been used in project|is disabled/i.test(e.message)
    // the project Google charges the call to, in its own words: the one whose API must be on
    const consumer = (d.error?.details || []).map((x) => x.metadata?.consumer).find(Boolean) || e.message
    e.project = /projects?[/ ](\d{6,})/.exec(consumer)?.[1] || null
    throw e
  }
  return d
}

async function dashboard(token, site, days) {
  const R = rangeOf(days)
  const ask = (x, prev) => google(token, `/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
    startDate: prev ? R.prevStart : R.start, endDate: prev ? R.prevEnd : R.end, type: 'WEB', dataState: 'FINAL', ...x,
  }).then((d) => d.rows || [])
  const soft = (p) => p.catch(() => null)   // extra blocks: a failure hides the block, never the report
  const AI = { scope: 'GENERATIVE_AI' }
  /* who looked for the company by name, and who looked for a service: Google's own split (the field its MCP server shows too) */
  const named = (v) => ({ dimensionFilterGroups: [{ filters: [{ dimension: 'BRANDED_CLASSIFICATION', operator: 'EQUALS', expression: v }] }] })
  const names = {
    totals: ask({}), totalsPrev: ask({}, 1),
    days: ask({ dimensions: ['DATE'] }), daysPrev: ask({ dimensions: ['DATE'] }, 1),
    queries: ask({ dimensions: ['QUERY'], rowLimit: 5000 }), queriesPrev: ask({ dimensions: ['QUERY'], rowLimit: 5000 }, 1),
    pages: ask({ dimensions: ['PAGE'], rowLimit: 1000 }), pagesPrev: ask({ dimensions: ['PAGE'], rowLimit: 1000 }, 1),
    queryPages: ask({ dimensions: ['QUERY', 'PAGE'], rowLimit: 10000 }),
    devices: soft(ask({ dimensions: ['DEVICE'] })),
    ai: soft(ask(AI)), aiPrev: soft(ask(AI, 1)), aiPages: soft(ask({ ...AI, dimensions: ['PAGE'], rowLimit: 50 })),
    brand: soft(ask(named('BRANDED'))), brandPrev: soft(ask(named('BRANDED'), 1)), service: soft(ask(named('NON_BRANDED'))), servicePrev: soft(ask(named('NON_BRANDED'), 1)),
    sitemaps: soft(google(token, `/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`).then((d) => d.sitemap || [])),
  }
  const keys = Object.keys(names), vals = await Promise.all(Object.values(names))
  return { site, range: R, days, ...build(Object.fromEntries(keys.map((k, i) => [k, vals[i]]))) }
}

/* Every address in the live sitemap: the fixed pages, the projects from the CMS and the articles */
const sitePages = () => keep('pages', 3600e3, async () => {
  const xml = await Promise.all(['pages', 'articles'].map(async (m) => {
    const r = await fetch(`https://www.${SITE_HOST}/sitemap-${m}.xml`, { signal: AbortSignal.timeout(15_000) })
    if (!r.ok) throw new Error(`sitemap-${m}: HTTP ${r.status}`)
    return r.text()
  }))
  return [...new Set(xml.flatMap((x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((l) => l[1])))]
})

/* Is each page in Google's index: a group at a time, so the screen shows progress and no call runs long. Google allows 2,000
   checks a day; an answer is kept for six hours */
const GROUP = 20, checked = new Map()
async function indexState(token, site, from) {
  const all = await sitePages()
  return { site, pages: await inspect(token, site, all.slice(from, from + GROUP)), total: all.length, next: from + GROUP < all.length ? from + GROUP : null }
}
/* The daily index agent (scripts/index-agent.mjs, .github/workflows/index-agent.yml): its scan is kept for the screen, and the
   sitemap is handed to Google again. Google has no API that asks for one ordinary page, so that click stays with a person.
   Submitting a sitemap is the only thing here that writes to Google, through the service account */
const LAST = 'seo_index_last'
async function agentSave(pages) {
  const keep = pages.slice(0, 1000).map((p) => ({ path: String(p.path || '').slice(0, 300), verdict: p.verdict || null, state: String(p.state || '').slice(0, 160) || null, crawled: p.crawled || null, error: p.error ? String(p.error).slice(0, 160) : undefined }))
  const { site } = await reader()
  await db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: LAST, value: JSON.stringify({ at: new Date().toISOString(), site, pages: keep }), updated_at: new Date().toISOString() }) })
  let sitemap = 'skipped'
  if (site && process.env.GA_SA_PRIVATE_KEY) {
    const token = await googleToken('https://www.googleapis.com/auth/webmasters')
    const r = await fetch(`${API}/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(`https://www.${SITE_HOST}/sitemap.xml`)}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` } })
    sitemap = r.ok ? 'submitted' : `HTTP ${r.status}`
  }
  return { saved: keep.length, sitemap }
}
async function lastScan() {
  const row = (await db(`social_config?key=eq.${LAST}&select=value`))[0]
  if (!row) return { pages: [] }
  const v = JSON.parse(row.value)
  return { ...v, pages: v.pages.map((p) => ({ ...p, url: `https://www.${SITE_HOST}${p.path}` })) }
}
/* The agent of the ten searches (src/lib/searchConsole/focus.js): one record a day, kept for the screen. It answers with counts only, because its log is public */
const RANKS = 'seo_rank_agent'
/* every change whose three weeks are over, next to the three weeks before it. What was measured once is kept and not asked again */
async function measure(token, site, kept = []) {
  const known = new Map(kept.map((r) => [`${r.day} ${r.path}`, r])), out = []
  for (const c of CHANGES.slice(0, 200)) {
    const old = known.get(`${c.day} ${c.path}`), w = !old && windowsOf(c); if (old) { out.push(old); continue } if (!w || out.length - known.size >= 12) continue
    const ask = ([startDate, endDate]) => google(token, `/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, { startDate, endDate, type: 'WEB', dataState: 'FINAL', dimensionFilterGroups: [{ filters: [{ dimension: 'PAGE', operator: 'EQUALS', expression: `https://www.${SITE_HOST}${c.path}` }] }] }).then((d) => one(d.rows?.[0]))
    try { const [before, after] = await Promise.all([ask(w.before), ask(w.after)]); out.push({ ...c, before, after, verdict: judge(before, after) }) } catch { /* asked again tomorrow */ }
  }
  return out
}
async function rankRun() {
  const { site, token } = await reader(); if (!site) return { configured: false }
  const d = await keep(`d:${site}:28:${rangeOf(28).end}`, 3600e3, () => dashboard(token, site, 28)), paths = [...new Set(FOCUS.map((m) => m[1]))], html = {}
  await Promise.all(paths.map(async (p) => { try { const r = await fetch(`https://www.${SITE_HOST}${p}`, { signal: AbortSignal.timeout(15_000) }); if (r.ok) html[p] = await r.text() } catch { /* one page that did not answer does not stop the rest */ } }))
  const index = Object.fromEntries((await inspect(token, site, paths.map((p) => `https://www.${SITE_HOST}${p}`))).map((x) => [x.path, x.error ? null : { verdict: x.verdict, state: x.state, crawled: x.crawled }]))
  const old = (await db(`social_config?key=eq.${RANKS}&select=value`))[0], was = old ? JSON.parse(old.value) : null, rec = remember(was, record({ money: d.money, html, index, at: new Date().toISOString() }))
  rec.results = await measure(token, site, was?.results); rec.engine = plan({ D: d, scan: (await lastScan().catch(() => ({ pages: [] }))).pages, ranks: rec.ranks, changes: CHANGES, results: rec.results })
  await db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: RANKS, value: JSON.stringify(rec), updated_at: new Date().toISOString() }) })
  const r = Object.values(rec.ranks), work = rec.engine.agent.filter((x) => !x.hold).slice(0, 6).map((x) => ({ path: x.path, kind: x.kind })); return { work, held: rec.engine.agent.length - rec.engine.agent.filter((x) => !x.hold).length, measured: rec.results.length, rose: rec.results.filter((x) => x.verdict === 'up').length, configured: true, searches: r.length, shown: r.filter(Boolean).length, first: r.filter((x) => x && x[0] <= 10).length, top: r.filter((x) => x && x[0] <= 3).length, pages: rec.pages.length, read: rec.pages.filter((p) => p.page).length }
}
const rankLast = async () => { const row = (await db(`social_config?key=eq.${RANKS}&select=value`))[0]; return row ? JSON.parse(row.value) : { pages: [] } }
function inspect(token, site, urls) {
  return Promise.all(urls.map(async (url) => {
    const hit = checked.get(url)
    if (hit && Date.now() - hit.t < 6 * 3600e3) return hit.v
    const path = new URL(url).pathname
    try {
      const d = await google(token, '/v1/urlInspection/index:inspect', { inspectionUrl: url, siteUrl: site, languageCode: 'he' })
      const x = d.inspectionResult?.indexStatusResult || {}
      const v = { path, url, verdict: x.verdict || null, state: x.coverageState || null, crawled: x.lastCrawlTime || null, canonical: x.googleCanonical || null }
      checked.set(url, { t: Date.now(), v })
      return v
    } catch (e) { return { path, url, error: String(e.message || e).slice(0, 160) } }
  }))
}

const isAgent = (req) => {
  const want = String(process.env.AI_CONTROL_SECRET || ''), given = String(req.headers.authorization || '').replace(/^Bearer /, '')
  return want.length >= 16 && same(given, want)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  // the weekly article agents (scripts/search-demand.mjs): the searches worth an article, nothing else
  if (req.method === 'GET' && new URL(req.url, 'http://x').searchParams.get('topics')) {
    if (!isAgent(req)) { res.status(401).json({ error: 'unauthorized' }); return }
    try {
      const { site, token, states } = await reader()
      // what each way in is missing, in codes only: the check's log is public
      if (!site) { res.status(200).json({ configured: false, topics: [], reason: ['google', 'service'].map((v) => `${v}_${states[v]?.missing || 'none'}${states[v]?.others ? `_sees_${states[v].others}_other` : ''}`).join(' ') }); return }
      const ask = new URL(req.url, 'http://x').searchParams
      if (ask.get('topics') === 'scan') { res.status(200).json({ configured: true, ...await indexState(token, site, Math.max(0, Math.floor(+ask.get('from')) || 0)) }); return }
      const d = await keep(`d:${site}:28:${rangeOf(28).end}`, 3600e3, () => dashboard(token, site, 28))
      // ?topics=index: are the pages of the money searches in Google's index. Public addresses only, no searches
      const pages = new URL(req.url, 'http://x').searchParams.get('topics') === 'index' && await inspect(token, site, [...new Set(MONEY.map((m) => `https://www.${SITE_HOST}${m[1]}`))])
      res.status(200).json({ configured: true, topics: d.topics, ...(pages ? { index: pages.map((p) => ({ path: p.path, verdict: p.verdict || null, state: p.state || p.error || null, crawled: p.crawled || null })) } : {}) })
    } catch (e) { res.status(200).json({ configured: false, topics: [], reason: 'error', google: e.status || null }) }
    return
  }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  body = body || {}
  if (body.type === 'agent-save') {
    if (!isAgent(req)) { res.status(401).json({ error: 'unauthorized' }); return }
    try { res.status(200).json(await agentSave(Array.isArray(body.pages) ? body.pages : [])) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) }
    return
  }
  if (body.type === 'rank-run') {
    if (!isAgent(req) && !(await adminUser(req))) { res.status(401).json({ error: 'unauthorized' }); return }
    try { res.status(200).json(await rankRun()) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) }
    return
  }
  const user = await adminUser(req)
  if (!user) { res.status(401).json({ error: 'unauthorized' }); return }
  if (body.type === 'rank-last') { try { res.status(200).json(await rankLast()) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) } return }
  if (body.type === 'index-last') {
    try { res.status(200).json(await lastScan()) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) }
    return
  }
  if (body.type === 'bing') {
    try { const urls = await sitePages(); res.status(200).json({ sent: urls.length, status: await submit(urls) }) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) }
    return
  }
  if (body.type === 'connect') {
    if (!canSignIn()) { res.status(503).json({ error: 'חסרים GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET ב-Vercel' }); return }
    startSignIn(req, res, user); return
  }
  if (body.type === 'disconnect') {
    // only our copy is deleted. Telling Google to revoke would cancel the whole app for that account, Gmail and Drive of
    // the finance system included
    try { await db(`social_config?key=eq.${KEY}`, { method: 'DELETE' }) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }); return }
    access = null; kept.clear(); res.status(200).json({ ok: true }); return
  }
  try {
    const { site, token, via, email, states } = await reader()
    if (!site) {
      const service = (process.env.GA_SA_CLIENT_EMAIL || '').trim(), g = states.google, sa = states.service
      res.status(200).json({
        configured: false, signIn: canSignIn(), service,
        missing: g ? g.missing : 'connect', via: g ? 'google' : null, account: g?.email || null,
        project: g?.project || (canSignIn() ? /^(\d+)-/.exec(process.env.GOOGLE_CLIENT_ID)?.[1] : null) || null,
        // the second way: 'property' = its API is on, and only adding its address in Search Console is left
        second: sa ? { missing: sa.missing, others: sa.others || 0, project: sa.project || /@([a-z0-9-]+)\.iam\./.exec(service)?.[1] || null } : null,
      }); return
    }
    if (body.type === 'index') { res.status(200).json({ configured: true, ...await indexState(token, site, Math.max(0, Math.floor(+body.from) || 0)) }); return }
    const days = [7, 28, 90].includes(+body.days) ? +body.days : 28
    res.status(200).json({ configured: true, via, account: email, ...await keep(`d:${site}:${days}:${rangeOf(days).end}`, 3600e3, () => dashboard(token, site, days)) })
  } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 300) }) }
}
