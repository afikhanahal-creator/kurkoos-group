// The telemetry layer of the AI control center (docs/ai-control/README.md).
//
//   withJob(id, fn)      every call made inside fn belongs to that job (AsyncLocalStorage). api/[fn].js wraps each request
//                        in the job of its route (registry.jobForRequest); a module can narrow it (the finance assistant).
//   track(info)          records one call in ai_usage: tokens, computed cost, duration, status. Waits at most 1.5 s and never
//                        throws: a recording problem never breaks the work it records.
//   trackFetch(p, info)  wraps a provider fetch: times it, reads the usage from a clone of the answer, records it.
//   gate(id, opts)       before an AUTOMATIC run: is the job active, due by the owner's frequency, inside its quota and
//                        budget? → { run: true } or { run: false, why }. Writes the decision to ai_runs. A job that is not
//                        in the table yet, or a database that cannot be read, always runs (fail open: the control center
//                        must never stop the business by being down).
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { costOf, tokensOf, isDue } from '../src/lib/aiControl/logic.js'

const als = new AsyncLocalStorage()
export const withJob = (job, fn, extra = {}) => als.run({ ...(als.getStore() || {}), ...extra, job }, fn)
export const currentJob = () => als.getStore()?.job || null
export const currentCtx = () => als.getStore() || {}

const SB = () => ({ url: String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, ''), key: process.env.SUPABASE_SERVICE_ROLE_KEY || '' })
const H = (key) => ({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' })
let disabled = 0   // the tables are not installed (404): stop trying for 10 minutes

export async function rest(path, init = {}, timeoutMs = 4000) {
  const { url, key } = SB()
  if (!url || !key || Date.now() < disabled) return null
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...H(key), ...(init.headers || {}) }, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null)
  if (!r) return null
  if (r.status === 404 && /ai_/.test(path)) { disabled = Date.now() + 600_000; return null }
  if (!r.ok) return null
  const t = await r.text().catch(() => '')
  try { return t ? JSON.parse(t) : true } catch { return true }
}

export const hashPrompt = (x) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x ?? '')).digest('hex').slice(0, 24)

/** one row for ai_usage, from what a call returned (pure, exported for the tests) */
export function usageRow({ job, provider, model, usage, units, unit, ms, status = 'ok', error, feature, reason, runId, source = 'server', prompt, at, calls = 1, meta }) {
  const tok = tokensOf(usage)
  const price = costOf(model, units != null ? { units } : usage)
  return {
    at: at || new Date().toISOString(),
    job_id: job || null,
    provider: String(provider || 'unknown').slice(0, 40),
    model: model ? String(model).slice(0, 80) : null,
    feature: feature ? String(feature).slice(0, 60) : null,
    calls,
    ...tok,
    units: units ?? null,
    unit: unit || null,
    cost_usd: status === 'error' && !usage ? 0 : price.usd,
    cost_basis: status === 'error' && !usage ? 'list_price' : price.basis,
    duration_ms: ms != null ? Math.round(ms) : null,
    status,
    error: error ? String(error).slice(0, 300) : null,
    run_id: runId || null,
    reason: reason ? String(reason).slice(0, 200) : null,
    source,
    prompt_hash: prompt != null ? hashPrompt(prompt) : null,
    meta: meta || null,
  }
}

/** record one call (never throws; waits at most 1.5 s) */
export async function track(info) {
  try {
    const ctx = currentCtx()
    const row = usageRow({ job: info.job || ctx.job, runId: info.runId || ctx.runId, reason: info.reason || ctx.reason, ...info, job: info.job || ctx.job })
    await rest('ai_usage', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }, 1500)
  } catch {}
}

/** wrap a provider fetch → the same Response; the usage is read from a clone and recorded */
export async function trackFetch(promise, { provider, model, feature, prompt, units, unit, job } = {}) {
  const t0 = Date.now()
  let r
  try { r = await promise } catch (e) { await track({ provider, model, feature, prompt, job, ms: Date.now() - t0, status: 'error', error: e?.message || e }); throw e }
  const ms = Date.now() - t0
  const ct = String(r.headers?.get?.('content-type') || '')
  let usage = null, error = null, gotModel = model
  if (ct.includes('json')) {
    const d = await r.clone().json().catch(() => null)
    usage = d?.usage || null
    gotModel = d?.model || model
    if (!r.ok) error = d?.error?.message || `${provider} ${r.status}`
  } else if (!r.ok) error = `${provider} ${r.status}`
  await track({ provider, model: gotModel, feature, prompt, job, usage, units: r.ok ? units : undefined, unit, ms, status: r.ok ? 'ok' : 'error', error })
  return r
}

/* ---------------- the gate ---------------- */
const jobCache = new Map()   // id → { at, row }
export async function jobRow(id, { fresh = false } = {}) {
  const c = jobCache.get(id)
  if (!fresh && c && Date.now() - c.at < 30_000) return c.row
  const rows = await rest(`ai_jobs?id=eq.${encodeURIComponent(id)}&select=*`)
  const row = Array.isArray(rows) ? rows[0] || null : undefined
  if (row !== undefined) jobCache.set(id, { at: Date.now(), row })
  return row ?? null
}

/** the decision alone (pure): job row + today's use + budget → { run, why } */
export function decide(row, { now = Date.now(), today = null, month = null, settings = null, totalMonth = null } = {}) {
  if (!row) return { run: true, why: 'לא רשום עדיין' }
  if (row.status === 'stopped') return { run: false, why: 'הפעולה נעצרה במרכז הבקרה' }
  if (row.status === 'paused') return { run: false, why: 'הפעולה מושהית במרכז הבקרה' }
  const due = isDue(row.cadence, row.last_run_at, now)
  if (!due.due) return { run: false, why: due.why }
  if (today) {
    if (row.quota_calls_day != null && today.calls >= row.quota_calls_day) return { run: false, why: `הגיע למכסת הקריאות היומית (${row.quota_calls_day})` }
    if (row.quota_tokens_day != null && today.tokens >= row.quota_tokens_day) return { run: false, why: `הגיע למכסת הטוקנים היומית (${row.quota_tokens_day})` }
  }
  // the over-budget policy, chosen by the owner in advance: 'alert' never stops anything; 'approve' holds a non-critical job
  // until someone approves more runs (approved_until); 'pause' holds it until the next month. A critical job always runs.
  const policy = settings?.policy || 'alert'
  if (policy !== 'alert' && !row.critical) {
    const overJob = month && row.budget_usd_month != null && month.cost >= row.budget_usd_month
    const overAll = totalMonth != null && settings?.month_usd > 0 && totalMonth >= settings.month_usd
    if (overJob || overAll) {
      const what = overJob ? `התקציב החודשי של הפעולה ($${row.budget_usd_month})` : `התקציב החודשי הכולל ($${settings.month_usd})`
      if (policy === 'approve') return row.approved_until && new Date(row.approved_until).getTime() > now ? { run: true, why: '' } : { run: false, why: `עבר את ${what}: ממתין לאישור במרכז הבקרה` }
      return { run: false, why: `עבר את ${what}: מושהה עד החודש הבא (מדיניות השהיה)` }
    }
  }
  return { run: true, why: '' }
}

async function usedSince(id, sinceIso) {
  const rows = await rest(`ai_usage?job_id=eq.${encodeURIComponent(id)}&at=gte.${encodeURIComponent(sinceIso)}&select=calls,in_tokens,out_tokens,cache_read,cache_write,cost_usd&limit=20000`)
  if (!Array.isArray(rows)) return null
  return rows.reduce((a, r) => ({ calls: a.calls + (r.calls || 0), tokens: a.tokens + (r.in_tokens || 0) + (r.out_tokens || 0) + (r.cache_read || 0) + (r.cache_write || 0), cost: a.cost + Number(r.cost_usd || 0) }), { calls: 0, tokens: 0, cost: 0 })
}
const israelMidnight = (kind) => {
  const now = new Date()
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]))
  const local = Date.UTC(+p.year, +p.month - 1, kind === 'month' ? 1 : +p.day)
  const offset = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(now.getTime() / 60_000) * 60_000
  return new Date(local - offset).toISOString()
}

let settingsCache = null, totalCache = null
async function budgetSettings() {
  if (settingsCache && Date.now() - settingsCache.at < 60_000) return settingsCache.v
  const x = await rest('ai_settings?key=eq.budget&select=value')
  const v = Array.isArray(x) ? x[0]?.value || null : null
  settingsCache = { at: Date.now(), v }
  return v
}
/** the money billed this Israel month, all jobs (the subscription value of Claude Code is not money) — cached 5 minutes */
async function monthTotal() {
  if (totalCache && Date.now() - totalCache.at < 300_000) return totalCache.v
  const day0 = israelMidnight('month').slice(0, 10)
  const rows = await rest(`ai_usage_day?day=gte.${day0}&select=cost_usd&limit=20000`)
  const v = Array.isArray(rows) ? rows.reduce((s, r) => s + Number(r.cost_usd || 0), 0) : null
  totalCache = { at: Date.now(), v }
  return v
}

/** before an automatic run. { run, why }; records the decision. A run that goes ahead marks last_run_at.
    runRow false: a job that fires every minute (its runs are counted by pg_cron's own history) writes only skips. */
export async function gate(id, { record = true, runRow = true } = {}) {
  try {
    const row = await jobRow(id)
    if (!row) return { run: true, why: '' }
    const needUse = row.quota_calls_day != null || row.quota_tokens_day != null
    const settings = row.critical ? null : await budgetSettings()
    const needMonth = row.budget_usd_month != null && settings && settings.policy !== 'alert'
    const needTotal = settings && settings.policy !== 'alert' && settings.month_usd > 0
    const [today, month, totalMonth] = await Promise.all([
      needUse ? usedSince(id, israelMidnight('day')) : null,
      needMonth ? usedSince(id, israelMidnight('month')) : null,
      needTotal ? monthTotal() : null,
    ])
    const d = decide(row, { today, month, settings, totalMonth })
    if (record) {
      const at = new Date().toISOString()
      await Promise.all([
        // a skip repeated for the same reason within the hour is not written again (a paused minute job would write 1,440 a day)
        (d.run && !runRow) || (!d.run && row.last_skip_reason === d.why && row.last_skip_at && Date.now() - new Date(row.last_skip_at).getTime() < 3600_000) ? null : rest('ai_runs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ job_id: id, at, outcome: d.run ? 'ran' : 'skipped', why: d.why || null }) }, 1500),
        rest(`ai_jobs?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(d.run ? { last_run_at: at } : { last_skip_at: at, last_skip_reason: d.why }) }, 1500),
      ])
      jobCache.delete(id)
    }
    return d
  } catch { return { run: true, why: '' } }
}

/** what a run produced (documents read, articles written …): the "ran without effect" detection */
export async function runEffect(id, effect) {
  try {
    const rows = await rest(`ai_runs?job_id=eq.${encodeURIComponent(id)}&outcome=eq.ran&select=id&order=at.desc&limit=1`)
    if (Array.isArray(rows) && rows[0]) await rest(`ai_runs?id=eq.${rows[0].id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ effect: Math.max(0, Math.round(Number(effect) || 0)) }) }, 1500)
  } catch {}
}
