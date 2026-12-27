// ============================================================
// /api/ai-control — the AI Usage & Cost Control Center (docs/ai-control/README.md)
//
// Site staff (a signed-in admin, server/_auth.js):
//   POST { action: 'overview' }                     everything the screen shows: jobs, usage per day/week/month, runs,
//                                                   alerts, recommendations, budget, forecast, unassigned operations
//   POST { action: 'log', from, to, job, provider, status, q, page }   the activity log (one row per call)
//   POST { action: 'update-job', id, patch, note }  status / frequency / quotas / budget / project. Applied to the REAL
//                                                   scheduler where one can be reached: pg_cron jobs through cron.alter_job,
//                                                   every other automatic job through the gate it passes before it runs.
//   POST { action: 'settings', budget, alerts, projects, fixed, manualBill, billImport }   budgets, the over-budget policy, alert thresholds,
//        monthly subscriptions, and this month's Claude bill as copied by hand when Anthropic does not send it
// Other systems (Authorization: Bearer AI_CONTROL_SECRET, else CRON_SECRET):
//   POST { action: 'ingest', events: [...], runs: [...] }   usage from GitHub Actions, the Afik site, the office computer
//   GET  ?action=gate&job=ID                                may this automatic job run now? { run, why } (fail open)
//   GET  ?action=desired                                    the local jobs' wanted state, for scripts/ai-usage-collector.mjs
// Nothing here changes a job by itself: every change comes from a person pressing a button (the owner's rule).
// ============================================================
import { adminUser } from './_auth.js'
import { rest, gate, usageRow, runEffect } from './_ai-usage.js'
import { bill, spendMonth, spendSince, spendDetail } from './_ai-billing.js'
import { REGISTRY, REGISTRY_BY_ID, RETIRED, CONNECTED } from '../src/lib/aiControl/registry.js'
import { aggregate, connections, creditsState, withBill, importedBill, mergeCostFile, alertsFor, recommend, monthForecast, combinedSaving, cleanCadence, israelParts, firstSpendMonth, daysBetween, spendOps, DETAIL_MAX_DAYS } from '../src/lib/aiControl/logic.js'

const secretOk = (req) => {
  const given = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim()
  const want = [process.env.AI_CONTROL_SECRET, process.env.CRON_SECRET].filter(Boolean)
  return given.length >= 16 && want.some((w) => w.length === given.length && timingSafe(w, given))
}
function timingSafe(a, b) { let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0 }
const body = (req) => { let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch { b = {} } } return b || {} }
const rpc = (fn, args = {}) => rest(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, 8000)

/* ---------------- seeding: the registry's jobs that the table does not have yet (never overwrites the owner's changes) ---------------- */
let seededAt = 0
const JOB_DEFAULTS = { system: 'לא משויך', project: 'לא משויך', kind: 'on_demand', trigger: 'on_demand', cadence: { mode: 'trigger' }, status: 'active', critical: false, monitored: 'yes', alert_factor: 2 }
export const seedRows = (defs) => { const keys = [...new Set([...Object.keys(JOB_DEFAULTS), ...defs.flatMap(Object.keys)])]; return defs.map((r) => Object.fromEntries(keys.map((k) => [k, k in r ? r[k] : (k in JOB_DEFAULTS ? JOB_DEFAULTS[k] : null)]))) }
async function seed() {
  if (Date.now() - seededAt < 10 * 60_000) return
  const have = await rest('ai_jobs?select=id,status,trigger')
  if (!Array.isArray(have)) return
  const rows = Object.fromEntries(have.map((r) => [r.id, r]))
  const def = ({ gap, ...j }) => ({ cadence: { mode: 'trigger' }, status: 'active', ...j, description: [j.description, gap ? `לא מנוטר: ${gap}` : ''].filter(Boolean).join(' · ') || null })
  // PostgREST takes a bulk insert only when every object has the same keys: fill each row up to the union of keys,
  // with the table's own defaults (a null would break the not-null columns)
  const defs = REGISTRY.filter((j) => !rows[j.id]).map(def)
  const missing = seedRows(defs)
  if (missing.length) await rest('ai_jobs?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(missing) })
  // a known job whose usage arrived before its first seeding was registered as "unassigned" by the trigger: give it its definition.
  // Only rows the trigger made (trigger 'unknown'); a job the owner assigned or changed is never touched.
  for (const j of REGISTRY) {
    const r = rows[j.id]
    if (r && r.status === 'unassigned' && r.trigger === 'unknown') await rest(`ai_jobs?id=eq.${encodeURIComponent(j.id)}&status=eq.unassigned&trigger=eq.unknown`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(def(j)) })
  }
  // the finance history (once an hour at most; idempotent)
  await rpc('ai_backfill_finance').catch(() => null)
  seededAt = Date.now()
}

const DAY = 86400_000
const ROWS_MAX = 1000   // PostgREST returns no more than this at once
/** which projects really report, by Anthropic's bill. null when the bill cannot say it */
async function readConnections(claudeBill, jobs, now = Date.now()) {
  if (claudeBill?.status !== 'ok' || claudeBill.source) return null   // only the analytics report knows the hours and the keys
  const from = now - 7 * DAY, ids = [...new Set([israelParts(from).month, israelParts(now).month])]
  const [rows, ...got] = await Promise.all([
    rest(`ai_usage?provider=eq.anthropic&source=neq.backfill&at=gte.${encodeURIComponent(new Date(from).toISOString())}&select=at,job_id,cost_usd&order=at.desc&limit=${ROWS_MAX}`, {}, 10000),
    ...ids.map((m) => spendMonth(m)),
  ])
  const project = Object.fromEntries(jobs.map((j) => [j.id, j.project]))
  // a full page may miss older rows: compare only from its oldest row on, or a cut list would look like missing reports
  const oldest = rows?.length >= ROWS_MAX ? Date.parse(rows[rows.length - 1].at) + 3600_000 : 0
  return connections({
    list: CONNECTED.map((x) => (oldest > Date.parse(x.since) ? { ...x, since: new Date(oldest).toISOString() } : x)),
    months: Object.fromEntries(ids.map((m, i) => [m, got[i]])), rows: Array.isArray(rows) ? rows : null,
    projectOf: (id) => project[id], until: Date.parse(claudeBill.refreshedAt) || null, now,
  })
}

async function overview() {
  await seed()
  const since62 = israelParts(Date.now() - 62 * DAY).date
  const since30 = new Date(Date.now() - 30 * DAY).toISOString()
  const [jobs, days, runs, cronRuns, cronJobs, settingsRows, log, recent, prompts, pcRows, claudeBill] = await Promise.all([
    rest('ai_jobs?select=*&order=id'),
    rest(`ai_usage_day?day=gte.${since62}&select=*&limit=50000`, {}, 10000),
    rest(`ai_runs?at=gte.${encodeURIComponent(since30)}&select=job_id,outcome,effect,at,why&order=at.desc&limit=50000`, {}, 10000),
    rpc('ai_cron_runs', { p_days: 31 }),
    rpc('ai_cron_jobs'),
    rest('ai_settings?select=key,value'),
    rest('ai_job_log?select=*&order=at.desc&limit=40'),
    rest(`ai_usage?at=gte.${encodeURIComponent(new Date(Date.now() - 7 * DAY).toISOString())}&select=job_id,status,at,error&order=at.desc&limit=5000`),
    rest(`ai_usage?at=gte.${encodeURIComponent(since30)}&prompt_hash=not.is.null&select=job_id,prompt_hash&limit=50000`, {}, 10000),
    // Claude Code by folder: the day view has no folder, and the folder is what tells one project from another
    rest(`ai_usage?source=eq.collector&at=gte.${encodeURIComponent(new Date(Date.now() - 40 * DAY).toISOString())}&select=at,job_id,feature,model,calls,in_tokens,out_tokens,cache_read,cache_write,cost_usd&order=at.desc&limit=5000`, {}, 10000),
    bill(),   // Anthropic's own bill; never rejects
  ])
  if (!Array.isArray(jobs)) return { installed: false, registry: REGISTRY }

  const linked = await readConnections(claudeBill, jobs).catch(() => null)
  const settings = Object.fromEntries((settingsRows || []).map((r) => [r.key, r.value]))
  const c = settings.credits   // a balance the owner copied once; the bill takes the rest off it
  const credits = c ? creditsState(c, await spendSince(Math.min(Date.parse(c.at), Date.now() - 7 * DAY)).catch(() => null)) : null
  const agg = aggregate(days || [])
  // Anthropic refuses its bill to an individual account: then the cost file the owner uploaded stands in, in the same shape
  const imported = claudeBill?.status === 'ok' ? null : importedBill(settings.bill_import)
  delete settings.bill_import   // hundreds of rows, and the screen asks every 20 seconds
  const billing = withBill(agg, imported ? { ...imported, auto: claudeBill?.status === 'error' ? claudeBill : { status: 'off' } } : claudeBill, aggregate((days || []).filter((r) => r.provider === 'anthropic')).total)
  agg.folders = Object.fromEntries(Object.entries(aggregate((pcRows || []).map((r) => ({
    ...r, day: israelParts(new Date(r.at).getTime()).date, job_id: `${r.job_id}::${r.feature || ''}`, sub_usd: r.cost_usd, cost_usd: 0,
  }))).jobs).map(([k, v]) => [k, { today: v.today, week: v.week, month: v.month }]))

  // runs per job: the gate's records, and pg_cron's own history for the jobs it fires
  const runStats = {}
  const stat = (id) => (runStats[id] = runStats[id] || { ran30: 0, skipped30: 0, failed30: 0, effect30: null, withEffect30: 0, failStreak: 0, lastSkipWhy: null })
  for (const r of runs || []) {
    const s = stat(r.job_id)
    if (r.outcome === 'ran') { s.ran30++; if (r.effect != null) { s.effect30 = (s.effect30 || 0) + 1; if (r.effect > 0) s.withEffect30++ } }
    else if (r.outcome === 'skipped') { s.skipped30++; if (!s.lastSkipWhy) s.lastSkipWhy = r.why }
    else s.failed30++
  }
  const byRef = Object.fromEntries((jobs || []).filter((j) => j.trigger === 'pg_cron' && j.trigger_ref).map((j) => [j.trigger_ref, j.id]))
  const cronToday = {}
  const cronCounted = new Set()
  for (const c of Array.isArray(cronRuns) ? cronRuns : []) {
    const id = byRef[c.jobname]; if (!id) continue
    const s = stat(id)
    // a pg_cron job's runs are pg_cron's ticks; rows in ai_runs (the checks imported for it) only carry their results
    if (!cronCounted.has(id)) { cronCounted.add(id); s.ran30 = 0 }
    s.ran30 += Number(c.runs) || 0; s.failed30 += Number(c.failed) || 0
    if (String(c.day) === israelParts().date) cronToday[id] = { runs: Number(c.runs) || 0, failed: Number(c.failed) || 0 }
  }
  // the latest calls: how many failed in a row
  const streakDone = new Set()
  for (const r of recent || []) {
    if (!r.job_id || streakDone.has(r.job_id)) continue
    if (r.status === 'error') stat(r.job_id).failStreak++
    else streakDone.add(r.job_id)
  }
  // the same request again and again
  const promptStats = {}
  for (const r of prompts || []) {
    const p = promptStats[r.job_id] || (promptStats[r.job_id] = { total: 0, seen: new Set(), repeats: 0 })
    p.total++; if (p.seen.has(r.prompt_hash)) p.repeats++; else p.seen.add(r.prompt_hash)
  }
  for (const p of Object.values(promptStats)) delete p.seen

  // the live schedule of the pg_cron jobs, as cron.job has it now
  const liveCron = Object.fromEntries((Array.isArray(cronJobs) ? cronJobs : []).map((c) => [c.jobname, c]))
  const enriched = jobs.filter((j) => !RETIRED.has(j.id)).map((j) => {
    const live = j.trigger === 'pg_cron' && j.trigger_ref ? liveCron[j.trigger_ref] : null
    return { ...j, model: j.model || REGISTRY_BY_ID[j.id]?.model || null, gap: REGISTRY_BY_ID[j.id]?.gap || null,
      // whether a job reports is a fact of the code, so the registry wins over the row written when the job was first seen
      monitored: REGISTRY_BY_ID[j.id]?.monitored || j.monitored, description: REGISTRY_BY_ID[j.id]?.monitored === 'yes' ? String(j.description || '').replace(/(^| · )לא מנוטר: .*$/, '') || null : j.description, live_schedule: live ? live.schedule : null, live_active: live ? live.active : null, control: controlOf(j), runs: runStats[j.id] || null, cron_today: cronToday[j.id] || null }
  })
  const alerts = alertsFor({ agg, jobs: enriched, budget: { ...(settings.budget || {}), projects: settings.project_budgets || {} }, runs: runStats, settings: settings.alerts })
  const recs = recommend({ agg, jobs: enriched, runs: runStats, prompts: promptStats })
  const unassignedUsage = agg.jobs.__unassigned__ || null
  return {
    installed: true,
    now: new Date().toISOString(),
    jobs: enriched,
    usage: agg,
    billing, credits,
    connections: linked,
    alerts,
    recommendations: recs,
    settings,
    forecast: { month: monthForecast(agg.total.month.cost) },
    saving: combinedSaving(recs, agg),
    unassigned: { usage: unassignedUsage, jobs: enriched.filter((j) => j.status === 'unassigned').map((j) => j.id) },
    log: log || [],
  }
}

/** how a job's frequency is controlled in reality, for the screen to say it plainly */
export function controlOf(j) {
  // Solaya only reports: nothing there asks our gate before it runs
  if (String(j.id).startsWith('SO-')) return { how: 'manual', text: `סולאיה רק מדווחת לכאן: השהיה ותדירות משתנות בקוד שלה${j.trigger_ref ? ` (${j.trigger_ref})` : ''}. מה שנקבע כאן נשמר אבל לא עוצר אותה` }
  if (j.trigger === 'pg_cron') return { how: 'live', text: 'שינוי ישיר במתזמן (pg_cron) + שער לפני כל הפעלה' }
  if (j.trigger === 'vercel_cron') return { how: 'gate', text: 'המתזמן של Vercel ממשיך לפעול לפי הקוד; השער מדלג על הפעלות לפי ההגדרה כאן (אפשר רק להפחית)' }
  if (j.trigger === 'github_actions') return { how: 'gate', text: 'GitHub Actions שואל את השער לפני שהוא כותב מאמר (דורש AI_CONTROL_SECRET ב-GitHub)' }
  if (j.trigger === 'windows_task') return { how: 'local', text: 'המחשב המקומי מפעיל/מכבה את המשימה ב-Windows כשהאוסף רץ (scripts/ai-usage-collector.mjs)' }
  if (j.trigger === 'claude_scheduled') return { how: 'manual', text: 'משימה מתוזמנת באפליקציית Claude: ההשהיה והתדירות משתנות שם (או לבקש מ-Claude Code). המצב כאן נשמר ומוצג בדוח האוסף' }
  if (j.trigger === 'unknown') return { how: 'manual', text: 'רץ מחוץ למערכות שלנו (למשל Make): משהים ומשנים תדירות שם' }
  if (j.trigger === 'webhook') return { how: 'gate-soft', text: 'מופעל מבחוץ (Webhook): אפשר להגדיר מכסות ותקציב; עצירה מלאה דורשת ניתוק ה-Webhook' }
  return { how: 'none', text: 'מופעל ע״י אדם: אין תזמון לשלוט בו. אפשר להגדיר מכסה ותקציב להתראות' }
}

/* ---------------- changes ---------------- */
const PATCHABLE = ['approved_until', 'status', 'cadence', 'quota_calls_day', 'quota_tokens_day', 'budget_usd_month', 'critical', 'run_condition', 'alert_factor', 'project', 'system', 'name', 'description']
function cleanPatch(p = {}) {
  const out = {}
  for (const k of PATCHABLE) if (k in p) out[k] = p[k]
  if ('status' in out && !['active', 'paused', 'stopped', 'system'].includes(out.status)) throw Object.assign(new Error('סטטוס לא תקין'), { status: 400 })
  if ('cadence' in out) out.cadence = cleanCadence(out.cadence)
  for (const k of ['quota_calls_day', 'quota_tokens_day', 'budget_usd_month', 'alert_factor']) {
    if (!(k in out)) continue
    if (out[k] === '' || out[k] === null) { out[k] = k === 'alert_factor' ? 2 : null; continue }
    const n = Number(out[k]); if (!Number.isFinite(n) || n < 0 || n > 1e12) throw Object.assign(new Error('מספר לא תקין'), { status: 400 })
    out[k] = k === 'budget_usd_month' ? Math.round(n * 100) / 100 : k === 'alert_factor' ? Math.max(1.1, Math.min(20, n)) : Math.round(n)
  }
  for (const k of ['project', 'system', 'name', 'description', 'run_condition']) if (k in out) out[k] = out[k] == null ? null : String(out[k]).slice(0, k === 'description' ? 500 : 120).trim() || null
  if ('critical' in out) out.critical = !!out.critical
  if ('approved_until' in out) { const t = Date.parse(out.approved_until); out.approved_until = Number.isFinite(t) && t > Date.now() && t < Date.now() + 8 * 86400_000 ? new Date(t).toISOString() : null }
  return out
}

/** a cadence → a pg_cron schedule (UTC). Israel hours are turned into UTC at today's offset (DST moves it by an hour;
    the gate still applies the Israel hour, so a job never runs earlier than chosen). null = keep the trigger as it is. */
export function cadenceToCron(c, base, now = Date.now()) {
  const x = cleanCadence(c)
  const off = israelParts(now).hour - new Date(now).getUTCHours()
  const utc = (h) => (((h - off) % 24) + 24) % 24
  const dow = (days, h) => { const shift = h - off < 0 ? -1 : h - off >= 24 ? 1 : 0; return days.map((d) => (d + shift + 7) % 7).sort().join(',') }
  if (x.mode === 'trigger') return base
  if (x.mode === 'every') {
    if (x.hours < 1) return `*/${Math.max(1, Math.round(x.hours * 60))} * * * *`
    if (x.hours < 24) return `0 */${Math.round(x.hours)} * * *`
    return `0 ${utc(7)} */${Math.max(1, Math.round(x.hours / 24))} * *`
  }
  if (x.mode === 'daily') return `0 ${utc(x.hour)} * * *`
  if (x.mode === 'weekly') return `0 ${utc(x.hour)} * * ${dow(x.days, x.hour)}`
  if (x.mode === 'monthly') return `0 ${utc(x.hour)} ${x.dom} * *`
  return `0 ${x.hours.map(utc).join(',')} * * ${dow(x.days, x.hours[0])}`
}

async function updateJob({ id, patch, note, confirm_critical }, user) {
  if (!/^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(String(id || ''))) throw Object.assign(new Error('מזהה לא תקין'), { status: 400 })
  const rows = await rest(`ai_jobs?id=eq.${encodeURIComponent(id)}&select=*`)
  const before = Array.isArray(rows) ? rows[0] : null
  if (!before) throw Object.assign(new Error('הפעולה לא נמצאה'), { status: 404 })
  const p = cleanPatch(patch)
  if (before.status === 'unassigned' && !('status' in p) && (p.project || p.system)) p.status = 'active'
  // a critical job (documents, invoices) is turned off only with an explicit confirmation, never by a stray click
  if (before.critical && ['paused', 'stopped'].includes(p.status) && before.status !== p.status && confirm_critical !== true) {
    throw Object.assign(new Error('זו פעולה קריטית: כדי להשהות או לעצור אותה צריך לאשר במפורש.'), { status: 409 })
  }
  const applied = []
  let undo = null
  // the real scheduler of a pg_cron job
  if (before.trigger === 'pg_cron' && before.trigger_ref && ('status' in p || 'cadence' in p)) {
    const liveBefore = await rpc('ai_cron_jobs')
    const status = p.status || before.status
    const schedule = 'cadence' in p ? cadenceToCron(p.cadence, before.trigger_schedule) : null
    const done = await rpc('ai_set_pg_cron', { p_jobname: before.trigger_ref, p_schedule: schedule, p_active: status === 'active' })
    if (done == null) throw Object.assign(new Error('לא הצלחתי לעדכן את pg_cron. השינוי לא נשמר.'), { status: 502 })
    applied.push(`pg_cron ${before.trigger_ref}: ${done}`)
    // if saving fails below, pg_cron goes back to what it was, so the screen and the scheduler never disagree
    const live = Array.isArray(liveBefore) ? liveBefore.find((c) => c.jobname === before.trigger_ref) : null
    if (live) undo = () => rpc('ai_set_pg_cron', { p_jobname: before.trigger_ref, p_schedule: live.schedule, p_active: live.active })
  }
  const after = { ...p, updated_at: new Date().toISOString(), updated_by: user?.email || null }
  const saved = await rest(`ai_jobs?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(after) })
  if (!Array.isArray(saved) || !saved[0]) {
    if (undo) await undo().catch(() => null)
    throw Object.assign(new Error(undo ? 'השמירה נכשלה. pg_cron הוחזר למצב הקודם.' : 'השמירה נכשלה'), { status: 502 })
  }
  const pick = (o) => Object.fromEntries(Object.keys(p).map((k) => [k, o[k] ?? null]))
  await rest('ai_job_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ job_id: id, by_email: user?.email || null, action: 'update', before: pick(before), after: pick(saved[0]), note: [note, ...applied].filter(Boolean).join(' · ').slice(0, 500) || null }) })
  return { job: saved[0], applied }
}

async function saveSettings({ budget, alerts, projects, fixed, manualBill, billImport, credits }, user) {
  const n = (v, max = 1e6) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 100) / 100) : null }
  const out = {}
  if (budget) out.budget = { day_usd: n(budget.day_usd), week_usd: n(budget.week_usd), month_usd: n(budget.month_usd), policy: ['alert', 'approve', 'pause'].includes(budget.policy) ? budget.policy : 'alert', steps: [70, 85, 100] }
  if (projects && typeof projects === 'object') out.project_budgets = Object.fromEntries(Object.entries(projects).slice(0, 100).map(([k, v]) => [String(k).slice(0, 120), n(v)]).filter(([, v]) => v != null && v > 0))
  // monthly subscriptions (the Claude plan, Metricool …): money paid whatever the use, shown per project
  if (Array.isArray(fixed)) out.fixed_costs = fixed.slice(0, 40).map((f) => ({ name: String(f?.name || '').trim().slice(0, 80), usd: n(f?.usd, 1e5), project: String(f?.project || '').trim().slice(0, 120) || null })).filter((f) => f.name && f.usd > 0)
  if (credits && typeof credits === 'object') {
    const usd = credits.usd === '' ? null : n(credits.usd, 1e5), monthly = n(credits.plan?.monthly, 1e5), day = Math.round(Number(credits.plan?.day))
    if (usd == null) throw Object.assign(new Error('חסרה היתרה'), { status: 400 })
    if (credits.plan && (!(monthly > 0) || !(day >= 1 && day <= 31))) throw Object.assign(new Error('חסרים הסכום החודשי או יום החידוש'), { status: 400 })
    out.credits = { at: new Date().toISOString(), usd, plan: credits.plan ? { left: Math.min(monthly, n(credits.plan.left, 1e5) ?? 0), monthly, day } : null }
  }
  if (Array.isArray(manualBill)) {
    const rows = manualBill.slice(0, 20).map((r) => ({ project: String(r?.project || '').trim().slice(0, 120), usd: r?.usd === '' || r?.usd == null ? null : n(r.usd, 1e5) })).filter((r) => r.project && r.usd != null)
    out.manual_bill = { month: israelParts().month, at: new Date().toISOString(), rows }
  }
  if (Array.isArray(billImport)) {
    const text = (v) => (v == null || v === '' ? null : String(v).slice(0, 120))
    const rows = billImport.slice(0, 8000).filter((r) => Array.isArray(r) && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) && Number.isFinite(r[4]) && r[4] > 0 && r[4] < 1e5)
      .map((r) => [r[0], text(r[1]), text(r[2]), text(r[3]), r[4]]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
    if (!rows.length) throw Object.assign(new Error('לא נמצאו עלויות בקובץ'), { status: 400 })
    const old = await rest('ai_settings?key=eq.bill_import&select=value')
    out.bill_import = mergeCostFile(old?.[0]?.value, rows, new Date().toISOString())
  }
  if (alerts) out.alerts = { spike_factor: Math.max(1.2, n(alerts.spike_factor, 50) || 2), fail_streak: Math.max(1, Math.round(n(alerts.fail_streak, 100) || 3)), calls_spike_factor: Math.max(1.2, n(alerts.calls_spike_factor, 50) || 3) }
  for (const [key, value] of Object.entries(out)) {
    await rest('ai_settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, value, updated_at: new Date().toISOString(), updated_by: user?.email || null }) })
    await rest('ai_job_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ job_id: null, by_email: user?.email || null, action: `settings:${key}`, after: key === 'bill_import' ? { from: value.from, to: value.to, rows: value.rows.length } : value }) })
  }
  return out
}

async function activityLog({ from, to, job, provider, status, q, page = 0 }) {
  const f = [`select=*`, `order=at.desc`, `limit=101`, `offset=${Math.max(0, Math.min(100000, Number(page) || 0)) * 100}`]
  const iso = (d, end) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? `${d}T${end ? '23:59:59' : '00:00:00'}+02:00` : null)
  if (iso(from)) f.push(`at=gte.${encodeURIComponent(iso(from))}`)
  if (iso(to, true)) f.push(`at=lte.${encodeURIComponent(iso(to, true))}`)
  if (job === '__unassigned__') f.push('job_id=is.null')
  else if (/^[A-Z0-9_-]{3,64}$/.test(String(job || ''))) f.push(`job_id=eq.${job}`)
  if (/^[a-z0-9_.-]{2,40}$/.test(String(provider || ''))) f.push(`provider=eq.${provider}`)
  if (['ok', 'error', 'skipped'].includes(status)) f.push(`status=eq.${status}`)
  if (q && String(q).trim()) { const s = String(q).trim().replace(/[,()*]/g, ' ').slice(0, 60); f.push(`or=(model.ilike.*${encodeURIComponent(s)}*,feature.ilike.*${encodeURIComponent(s)}*,reason.ilike.*${encodeURIComponent(s)}*,run_id.ilike.*${encodeURIComponent(s)}*)`) }
  const rows = await rest(`ai_usage?${f.join('&')}`, {}, 10000)
  if (!Array.isArray(rows)) return { rows: [], more: false }
  return { rows: rows.slice(0, 100), more: rows.length > 100 }
}

/* ---------------- ingest from the other systems ---------------- */
const ID = /^[A-Z0-9][A-Z0-9_-]{2,63}$/
async function ingest({ events = [], runs = [] }) {
  await seed()   // known jobs exist before their first call arrives, so none of them lands under "unassigned"
  const ev = (Array.isArray(events) ? events : []).slice(0, 1000).map((e) => {
    const row = usageRow({
      job: ID.test(String(e.job || '')) ? e.job : null, provider: e.provider, model: e.model, usage: e.usage, units: e.units, unit: e.unit,
      ms: e.ms, status: ['ok', 'error', 'skipped'].includes(e.status) ? e.status : 'ok', error: e.error, feature: e.feature, reason: e.reason,
      runId: e.run_id, source: ['github', 'afik', 'solaya', 'video', 'collector'].includes(e.source) ? e.source : 'collector',
      at: Number.isFinite(Date.parse(e.at)) ? new Date(e.at).toISOString() : undefined, calls: Number.isFinite(Number(e.calls)) ? Math.max(0, Math.round(e.calls)) : 1,
      meta: e.dedupe ? { dedupe: String(e.dedupe).slice(0, 120), ...(e.meta && typeof e.meta === 'object' ? e.meta : {}) } : (e.meta && typeof e.meta === 'object' ? e.meta : null),
    })
    if (e.cost_usd != null && Number.isFinite(Number(e.cost_usd))) { row.cost_usd = Number(e.cost_usd); row.cost_basis = e.cost_basis || 'reported' }
    if (e.cost_basis === 'subscription') row.cost_basis = 'subscription'
    return row
  })
  let inserted = 0
  // rows with a dedupe key are sent one batch with ignore-duplicates; the collector sends the same day again as it grows
  if (ev.length) {
    const plain = ev.filter((x) => !x.meta?.dedupe)
    if (plain.length && await rest('ai_usage', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(plain) }, 10000)) inserted += plain.length
    // a re-sent aggregate replaces the old one (the day's total grew). In batches: row by row, a month of Claude Code took
    // longer than the function may run. The last one wins when a key comes twice.
    const keyed = [...new Map(ev.filter((y) => y.meta?.dedupe).map((x) => [x.meta.dedupe, x])).values()]
    const single = []
    for (let i = 0; i < keyed.length; i += 40) {
      const part = keyed.slice(i, i + 40)
      const list = part.map((x) => `"${x.meta.dedupe.replace(/["\\]/g, '\\$&')}"`).join(',')
      const cleared = await rest(`ai_usage?meta->>dedupe=in.(${encodeURIComponent(list)})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, 10000)
      if (cleared && await rest('ai_usage', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(part) }, 10000)) inserted += part.length
      else single.push(...part)
    }
    for (const x of single) {
      await rest(`ai_usage?meta->>dedupe=eq.${encodeURIComponent(x.meta.dedupe)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
      if (await rest('ai_usage', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(x) })) inserted++
    }
  }
  // outcome 'effect': what the run the gate already recorded produced (the GitHub agents report it at the end)
  for (const r of (Array.isArray(runs) ? runs : []).filter((x) => x.outcome === 'effect' && ID.test(String(x.job || ''))).slice(0, 50)) await runEffect(r.job, r.effect)
  const rr = (Array.isArray(runs) ? runs : []).slice(0, 500).filter((r) => r.outcome !== 'effect' && ID.test(String(r.job || ''))).map((r) => ({ job_id: r.job, at: Number.isFinite(Date.parse(r.at)) ? new Date(r.at).toISOString() : new Date().toISOString(), outcome: ['ran', 'skipped', 'failed'].includes(r.outcome) ? r.outcome : 'ran', why: r.why ? String(r.why).slice(0, 200) : null, effect: Number.isFinite(Number(r.effect)) ? Math.round(r.effect) : null, duration_ms: Number.isFinite(Number(r.ms)) ? Math.round(r.ms) : null }))
  if (rr.length) await rest('ai_runs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rr) })
  return { inserted, runs: rr.length }
}

async function desired() {
  const rows = await rest('ai_jobs?trigger=in.(windows_task,claude_scheduled)&select=id,trigger,trigger_ref,status,cadence')
  return { jobs: Array.isArray(rows) ? rows : [] }
}

/** the balance as Anthropic's Billing page shows it, sent by scripts/ai-control/send-balance.mjs. Replaces the one before it */
export function creditsReading(b, old, now = Date.now()) {
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e5 ? Math.round(v * 100) / 100 : null)
  const usd = n(b.usd), left = b.plan_left == null ? null : n(b.plan_left)
  if (usd == null || (b.plan_left != null && left == null)) return null   // an unreadable page must not become a balance
  return { at: new Date(now).toISOString(), usd, plan: left == null ? null : { left, monthly: old?.plan?.monthly ?? null, day: old?.plan?.day ?? null }, auto: true }
}
async function takeBalance(b) {
  const old = await rest('ai_settings?key=eq.credits&select=value')
  const value = creditsReading(b, old?.[0]?.value)
  if (!value) throw Object.assign(new Error('bad balance'), { status: 400 })
  await rest('ai_settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: 'credits', value, updated_at: value.at, updated_by: 'balance-reader' }) })
  return { ok: true, usd: value.usd, plan_left: value.plan?.left ?? null }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const url = new URL(req.url, 'http://x')
  const b = req.method === 'POST' ? body(req) : {}
  const action = url.searchParams.get('action') || b.action
  try {
    // machine routes
    if (action === 'gate' || action === 'ingest' || action === 'desired' || action === 'balance') {
      if (!secretOk(req)) { res.status(401).json({ error: 'unauthorized' }); return }
      if (action === 'gate') {
        const job = url.searchParams.get('job') || b.job
        if (!ID.test(String(job || ''))) { res.status(400).json({ error: 'bad job' }); return }
        res.status(200).json(await gate(job)); return
      }
      if (action === 'desired') { res.status(200).json(await desired()); return }
      if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
      res.status(200).json(action === 'balance' ? await takeBalance(b) : await ingest(b)); return
    }
    if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
    const user = await adminUser(req)
    if (!user) { res.status(401).json({ error: 'צריך להתחבר לאדמין' }); return }
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) { res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY לא הוגדר ב-Vercel' }); return }
    if (action === 'overview') { res.status(200).json(await overview()); return }
    if (action === 'spend') {
      const month = String(b.month || ''), today = israelParts().date
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month < firstSpendMonth(today) || month > today.slice(0, 7)) { res.status(400).json({ error: 'bad month' }); return }
      res.status(200).json(await spendMonth(month)); return
    }
    if (action === 'spend-detail') {
      const from = String(b.from || ''), to = String(b.to || ''), today = israelParts().date
      const day = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toString() !== 'Invalid Date'
      if (!day(from) || !day(to) || from > to || from < `${firstSpendMonth(today)}-01` || to > today || daysBetween(from, to) > DETAIL_MAX_DAYS) { res.status(400).json({ error: 'bad span' }); return }
      const [detail, rows] = await Promise.all([
        spendDetail(from, to),
        rest(`ai_usage_day?day=gte.${from}&day=lte.${to}&provider=eq.anthropic&select=*&limit=50000`, {}, 10000).catch(() => null),
      ])
      res.status(200).json({ ...detail, ops: Array.isArray(rows) ? spendOps(rows) : null }); return
    }
    if (action === 'log') { res.status(200).json(await activityLog(b)); return }
    if (action === 'update-job') { res.status(200).json(await updateJob(b, user)); return }
    if (action === 'settings') { res.status(200).json(await saveSettings(b, user)); return }
    res.status(400).json({ error: 'unknown action' })
  } catch (e) {
    res.status(e.status || 500).json({ error: String((e && e.message) || e) })
  }
}

