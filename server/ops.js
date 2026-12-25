// "מאחורי הקלעים" in the admin overview (src/pages/admin/OpsPanel.jsx): the free plan's storage, posts that went out or
// failed, what AI cost this month and the articles written. Read only, site staff only, a few small rows, kept ten minutes.
import { adminUser } from './_auth.js'
import PATHS from './_content-paths.js'

const DAY = 86400e3
const israelDay = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(t)
let kept = { t: 0, p: null }

async function db(path, body) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('database not configured')
  const r = await fetch(`${url}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

export async function collect(now = Date.now()) {
  const soft = (p) => p.catch(() => null)   // one source that fails shows "no data" on its own line only
  const at = (ms) => encodeURIComponent(new Date(ms).toISOString())
  const month = `${israelDay(now).slice(0, 7)}-01`
  const [use, posts, next, ai] = await Promise.all([
    soft(db('rpc/storage_usage', {})),
    soft(db(`social_queue?at=gte.${at(now - 7 * DAY)}&at=lte.${at(now)}&select=label,at,status,last_error&order=at.desc&limit=200`)),
    soft(db(`social_queue?at=gt.${at(now)}&status=eq.queued&select=label,at&order=at&limit=100`)),
    soft(db(`ai_usage_day?day=gte.${month}&select=cost_usd,errors&limit=5000`)),
  ])
  const count = (s) => posts.filter((p) => s.includes(p.status)).length
  const since = israelDay(now - 6 * DAY), today = israelDay(now)
  const written = PATHS.filter((p) => p.date && p.date <= today)
  return {
    storage: use && { used: use.storage_bytes, quota: use.quota_bytes, db: use.db_bytes, buckets: use.buckets || {} },
    posts: posts && {
      done: count(['done']), failed: count(['error', 'partial']), stuck: posts.filter((p) => p.status === 'queued' && now - Date.parse(p.at) > 3600e3).length,
      problems: posts.filter((p) => ['error', 'partial'].includes(p.status)).slice(0, 3).map((p) => ({ label: p.label, at: p.at, why: String(p.last_error || '').slice(0, 140) })),
    },
    next: next && { count: next.length, at: next[0]?.at || null, label: next[0]?.label || null },
    ai: ai && { usd: ai.reduce((a, r) => a + (+r.cost_usd || 0), 0), errors: ai.reduce((a, r) => a + (+r.errors || 0), 0) },
    articles: { week: written.filter((p) => p.date >= since).length, all: written.length, last: written.map((p) => p.date).sort().pop() || null },
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  if (!(await adminUser(req))) { res.status(401).json({ error: 'unauthorized' }); return }
  if (!kept.p || Date.now() - kept.t > 600e3) { kept = { t: Date.now(), p: collect() }; kept.p.catch(() => { kept = { t: 0, p: null } }) }
  try { res.status(200).json(await kept.p) } catch (e) { res.status(502).json({ error: String(e.message || e).slice(0, 200) }) }
}
