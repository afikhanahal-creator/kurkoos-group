// Google Search Console for the admin tab "דירוגים בגוגל" (src/pages/admin/SearchTab.jsx). Read only, site staff only.
// Official Search Console API, two ways in:
//   1. "Sign in with Google" from the screen: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, the client the finance system
//      already uses, with its registered return address /api/finance-oauth (api/[fn].js sends a state that starts with
//      "gsc." here). Only webmasters.readonly is asked for. The refresh token is kept encrypted in social_config
//      (RLS on, no policies: the service role only).
//   2. The service account that reads Analytics, when it was added as a user of the property.
// Google keeps 16 months, so no report is saved in Supabase. Answers are kept in memory for an hour.
//   POST { type: 'dashboard', days: 7 | 28 | 90 }   { type: 'index' }   { type: 'connect' }   { type: 'disconnect' }
import crypto from 'node:crypto'
import { adminUser } from './_auth.js'
import { googleToken } from './analytics.js'
import { build, MONEY, pickSite, rangeOf, SITE_HOST } from '../src/lib/searchConsole/core.js'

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
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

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

/* Which account reads: the signed-in Google account first, else the service account */
let access = null
async function reader() {
  const c = await connection()
  if (c) {
    if (access && access.rt === c.rt && Date.now() < access.until) return { via: 'google', email: c.email, token: access.token }
    if (!c.rt) throw Object.assign(new Error('sign in again'), { expired: true, email: c.email })
    try {
      const t = await oauthToken({ grant_type: 'refresh_token', refresh_token: c.rt })
      access = { rt: c.rt, token: t.access_token, until: Date.now() + ((t.expires_in || 3600) - 120) * 1000 }
      return { via: 'google', email: c.email, token: t.access_token }
    } catch (e) { e.email = c.email; throw e }
  }
  const email = (process.env.GA_SA_CLIENT_EMAIL || '').trim()
  return email && process.env.GA_SA_PRIVATE_KEY ? { via: 'service', email, token: await googleToken(SCOPE) } : null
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
    e.off = (d.error?.details || []).some((x) => x.reason === 'SERVICE_DISABLED') || /has not been used in project|is disabled/i.test(e.message)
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
  const names = {
    totals: ask({}), totalsPrev: ask({}, 1),
    days: ask({ dimensions: ['DATE'] }), daysPrev: ask({ dimensions: ['DATE'] }, 1),
    queries: ask({ dimensions: ['QUERY'], rowLimit: 5000 }), queriesPrev: ask({ dimensions: ['QUERY'], rowLimit: 5000 }, 1),
    pages: ask({ dimensions: ['PAGE'], rowLimit: 1000 }), pagesPrev: ask({ dimensions: ['PAGE'], rowLimit: 1000 }, 1),
    queryPages: ask({ dimensions: ['QUERY', 'PAGE'], rowLimit: 10000 }),
    devices: soft(ask({ dimensions: ['DEVICE'] })),
    ai: soft(ask(AI)), aiPrev: soft(ask(AI, 1)), aiPages: soft(ask({ ...AI, dimensions: ['PAGE'], rowLimit: 50 })),
    sitemaps: soft(google(token, `/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`).then((d) => d.sitemap || [])),
  }
  const keys = Object.keys(names), vals = await Promise.all(Object.values(names))
  return { site, range: R, days, ...build(Object.fromEntries(keys.map((k, i) => [k, vals[i]]))) }
}

async function indexState(token, site) {
  const paths = ['/', ...new Set(MONEY.map((m) => m[1])), '/migrashim-vekarkaot', '/divisions/execution']
  return Promise.all(paths.map(async (path) => {
    try {
      const d = await google(token, '/v1/urlInspection/index:inspect', { inspectionUrl: `https://www.${SITE_HOST}${path}`, siteUrl: site, languageCode: 'he' })
      const x = d.inspectionResult?.indexStatusResult || {}
      return { path, verdict: x.verdict || null, state: x.coverageState || null, crawled: x.lastCrawlTime || null, canonical: x.googleCanonical || null }
    } catch (e) { return { path, error: String(e.message || e).slice(0, 160) } }
  }))
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  const user = await adminUser(req)
  if (!user) { res.status(401).json({ error: 'unauthorized' }); return }
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  body = body || {}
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
  const service = (process.env.GA_SA_CLIENT_EMAIL || '').trim()
  const setup = (missing, r) => res.status(200).json({
    configured: false, missing, signIn: canSignIn(), service, account: r?.email || null, via: r?.via || null,
    // the Google Cloud project whose Search Console API must be on
    project: r?.via === 'service' || !canSignIn() ? /@([a-z0-9-]+)\.iam\./.exec(service)?.[1] || null : /^(\d+)-/.exec(process.env.GOOGLE_CLIENT_ID)?.[1] || null,
  })
  let r = null
  try {
    r = await reader()
    if (!r) { setup('connect'); return }
    const site = pickSite((await google(r.token, '/webmasters/v3/sites')).siteEntry)
    if (!site) { setup(r.via === 'google' ? 'property' : 'connect', r); return }
    if (body.type === 'index') { res.status(200).json({ configured: true, pages: await keep(`i:${site}`, 6 * 3600e3, () => indexState(r.token, site)) }); return }
    const days = [7, 28, 90].includes(+body.days) ? +body.days : 28
    res.status(200).json({ configured: true, via: r.via, account: r.email, ...await keep(`d:${site}:${days}:${rangeOf(days).end}`, 3600e3, () => dashboard(r.token, site, days)) })
  } catch (e) {
    if (e.off) { setup('api', r); return }
    if (e.expired) { setup('expired', { via: 'google', email: e.email }); return }
    res.status(502).json({ error: String(e.message || e).slice(0, 300) })
  }
}
