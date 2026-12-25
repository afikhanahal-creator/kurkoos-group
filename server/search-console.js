// Google Search Console for the admin tab "דירוגים בגוגל" (src/pages/admin/SearchTab.jsx). Read only, site staff only.
// Uses the service account that already reads Analytics (GA_SA_CLIENT_EMAIL, GA_SA_PRIVATE_KEY): the owner turns on the
// Search Console API in the same Google Cloud project and adds that email as a user of the property. No new key.
// Google keeps 16 months, so nothing is saved in Supabase. Answers are kept in memory for an hour.
//   POST { type: 'dashboard', days: 7 | 28 | 90 }   POST { type: 'index' }  (is each money page in Google's index)
import { adminUser } from './_auth.js'
import { googleToken } from './analytics.js'
import { build, MONEY, pickSite, rangeOf, SITE_HOST } from '../src/lib/searchConsole/core.js'

const API = 'https://searchconsole.googleapis.com'
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly'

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
  if (!(await adminUser(req))) { res.status(401).json({ error: 'unauthorized' }); return }
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  body = body || {}
  const email = (process.env.GA_SA_CLIENT_EMAIL || '').trim()
  const setup = (missing) => res.status(200).json({ configured: false, missing, email, project: /@([a-z0-9-]+)\.iam\./.exec(email)?.[1] || null })
  if (!email || !process.env.GA_SA_PRIVATE_KEY) { setup('credentials'); return }
  try {
    const token = await googleToken(SCOPE)
    const site = pickSite((await google(token, '/webmasters/v3/sites')).siteEntry)
    if (!site) { setup('access'); return }
    if (body.type === 'index') { res.status(200).json({ configured: true, pages: await keep(`i:${site}`, 6 * 3600e3, () => indexState(token, site)) }); return }
    const days = [7, 28, 90].includes(+body.days) ? +body.days : 28
    res.status(200).json({ configured: true, ...await keep(`d:${site}:${days}:${rangeOf(days).end}`, 3600e3, () => dashboard(token, site, days)) })
  } catch (e) {
    if (e.off) { setup('api'); return }
    res.status(502).json({ error: String(e.message || e).slice(0, 300) })
  }
}
