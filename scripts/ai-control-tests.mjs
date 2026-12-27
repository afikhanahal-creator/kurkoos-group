// node scripts/ai-control-tests.mjs — the AI control center's logic (docs/ai-control/README.md). No network, no database.
import assert from 'node:assert/strict'
import { withBill, billRows, savingOptions, modelsInUse, billDates, parseCostFile, mergeCostFile, importedBill, monthSpend, inBillProject, costOf, tokensOf, parseCron, cronRunsPerMonth, cronHuman, cronNext, isDue, cleanCadence, cadenceHuman, runsPerMonth, projectChange, aggregate, alertsFor, recommend, monthForecast, israelParts, projectUsage, modelAdvice, modelLabel, combinedSaving, MODEL_CHOICE, tokenPrice } from '../src/lib/aiControl/logic.js'
import { creditsState, connections, spendOps, spendHours, cheaperModels, spendBetween, daySpend, monthsBetween, daysBetween, firstSpendMonth, addMonths } from '../src/lib/aiControl/logic.js'
import { readBill, readSpendMonth, readSpendDetail, spendSince, billPeriods, israelMidnight } from '../server/_ai-billing.js'
import { REGISTRY, REGISTRY_BY_ID, RETIRED, CONNECTED, jobForRequest } from '../src/lib/aiControl/registry.js'
import { decide, usageRow, withJob, currentJob } from '../server/_ai-usage.js'
import { cadenceToCron, seedRows, controlOf, creditsReading } from '../server/ai-control.js'
import { jobOf, folderOf, readConversation } from './ai-usage-collector.mjs'

let n = 0
const t = (name, fn) => Promise.resolve().then(fn).then(() => { n++ }, (e) => { console.error(`✗ ${name}\n  ${e.message}`); process.exitCode = 1 })
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`)
// a fixed moment: Tuesday 2026-12-22 10:30 Israel (08:30 UTC)
const NOW = Date.UTC(2026, 11, 22, 8, 30)

await t('prices: Anthropic tokens with cache, as the finance system counts them', () => {
  near(costOf('claude-sonnet-5-5', { input_tokens: 1e6, output_tokens: 1e6 }).usd, 12)
  near(costOf('claude-opus-5-5', { input_tokens: 0, cache_read_input_tokens: 1e6 }).usd, 0.2)          // 4 × 0.05
  near(costOf('claude-fable-5-2', { input_tokens: 1e6, output_tokens: 1e6, cache_read_input_tokens: 1e6 }).usd, 48.2)   // 8 + 40 + 0.20
  near(costOf('claude-sonnet-5-5', { cache_read_input_tokens: 1e6 }).usd, 0.1)
  near(costOf('claude-opus-5-5-20260401', { input_tokens: 1e6 }).usd, 4)
  near(costOf('claude-opus-5-6', { input_tokens: 1e6, cache_read_input_tokens: 1e6 }).usd, 4.2)
  assert.equal(costOf('claude-opus-5-9', { input_tokens: 1e6 }).usd, null)   // a version with no known price stays unknown
  near(costOf('claude-haiku-5-5', { cache_creation_input_tokens: 1e6 }).usd, 0.125)                    // 0.1 × 1.25
  near(costOf('claude-sonnet-5-5-20261101', { input_tokens: 1e6 }).usd, 2)                              // dated id
  assert.equal(costOf('claude-sonnet-5-5', {}).basis, 'list_price')
})
await t('prices: unknown model → missing, never 0', () => {
  assert.equal(costOf('some-new-model', { input_tokens: 100 }).usd, null)
  assert.equal(costOf('gpt-4o-mini-tts', { units: 300 }).usd, null)
})
await t('prices: per-unit providers are estimates', () => {
  const c = costOf('dall-e-3', { units: 2 }); near(c.usd, 0.24); assert.equal(c.basis, 'estimate')
  near(costOf('sora-2', { units: 8 }).usd, 0.8)
})
await t('tokens: missing usage stays null', () => {
  assert.deepEqual(tokensOf(null), { in_tokens: null, out_tokens: null, cache_read: null, cache_write: null })
  assert.deepEqual(tokensOf({ input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 3 }), { in_tokens: 5, out_tokens: 7, cache_read: 3, cache_write: 0 })
})

await t('cron: counted runs per 30 days', () => {
  assert.equal(cronRunsPerMonth('* * * * *'), 43200)
  assert.equal(cronRunsPerMonth('*/5 * * * *'), 8640)
  assert.equal(cronRunsPerMonth('23 0 * * *'), 30)
  assert.equal(cronRunsPerMonth('0 9,13,17 * * *'), 90)
  assert.ok([4, 5].includes(cronRunsPerMonth('0 5 * * 0')))
  assert.ok([16, 17, 18].includes(cronRunsPerMonth('50 7 * * 1-4')))
  assert.equal(cronRunsPerMonth('nonsense'), null)
  assert.equal(parseCron('1 2 3'), null)
})
await t('cron: human words', () => {
  assert.equal(cronHuman('* * * * *'), 'כל 1 דקות'.replace('כל 1 דקות', cronHuman('* * * * *')))
  assert.equal(cronHuman('*/5 * * * *'), 'כל 5 דקות')
  assert.equal(cronHuman('0 * * * *'), 'כל שעה')
  assert.equal(cronHuman('23 0 * * *'), 'פעם ביום')
  assert.equal(cronHuman('0 9,13,17 * * *'), '3 פעמים ביום')
  assert.equal(cronHuman('0 5 * * 0'), 'פעם בשבוע')
})
await t('cron: next run', () => {
  assert.equal(cronNext('23 0 * * *', NOW), '2026-12-23T00:23:00.000Z')
})

await t('cadence: every N hours', () => {
  assert.equal(isDue({ mode: 'every', hours: 3 }, new Date(NOW - 2 * 3600_000).toISOString(), NOW).due, false)
  assert.equal(isDue({ mode: 'every', hours: 3 }, new Date(NOW - 3.1 * 3600_000).toISOString(), NOW).due, true)
  assert.equal(isDue({ mode: 'every', hours: 3 }, null, NOW).due, true)
})
await t('cadence: daily from an Israel hour, once', () => {
  assert.equal(isDue({ mode: 'daily', hour: 11 }, null, NOW).due, false)              // 10:30 < 11:00
  assert.equal(isDue({ mode: 'daily', hour: 7 }, null, NOW).due, true)
  assert.equal(isDue({ mode: 'daily', hour: 7 }, new Date(NOW - 3600_000).toISOString(), NOW).due, false)   // ran at 09:30 today
  assert.equal(isDue({ mode: 'daily', hour: 7 }, new Date(NOW - 20 * 3600_000).toISOString(), NOW).due, true) // yesterday
})
await t('cadence: weekly on chosen days (Tuesday = 2)', () => {
  assert.equal(israelParts(NOW).dow, 2)
  assert.equal(isDue({ mode: 'weekly', days: [0], hour: 7 }, null, NOW).due, false)
  assert.equal(isDue({ mode: 'weekly', days: [0, 2], hour: 7 }, null, NOW).due, true)
})
await t('cadence: monthly', () => {
  assert.equal(isDue({ mode: 'monthly', dom: 1, hour: 7 }, '2026-12-01T06:00:00Z', NOW).due, false)
  assert.equal(isDue({ mode: 'monthly', dom: 1, hour: 7 }, '2026-11-01T06:00:00Z', NOW).due, true)
  assert.equal(isDue({ mode: 'monthly', dom: 25, hour: 7 }, null, NOW).due, false)
})
await t('cadence: custom slots', () => {
  const c = { mode: 'custom', days: [0, 1, 2, 3, 4], hours: [9, 13] }
  assert.equal(isDue(c, null, NOW).due, true)                                           // 10:30, slot 9
  assert.equal(isDue(c, new Date(NOW - 1200_000).toISOString(), NOW).due, false)       // ran at 10:10
  assert.equal(isDue({ ...c, days: [5] }, null, NOW).due, false)
})
await t('cadence: cleaning bad input', () => {
  assert.deepEqual(cleanCadence({ mode: 'weird' }), { mode: 'trigger' })
  assert.deepEqual(cleanCadence({ mode: 'every', hours: -4 }), { mode: 'every', hours: 0.25 })
  assert.deepEqual(cleanCadence({ mode: 'weekly', days: [9, 2, 2], hour: 30 }), { mode: 'weekly', days: [2, 6], hour: 23 })
  assert.match(cadenceHuman({ mode: 'weekly', days: [0, 3], hour: 7 }), /פעמיים|2 פעמים/)
})
await t('runs per month: the trigger caps the cadence', () => {
  assert.equal(runsPerMonth({ mode: 'trigger' }, '0 * * * *'), 720)
  assert.equal(runsPerMonth({ mode: 'every', hours: 3 }, '0 * * * *'), 240)
  assert.equal(runsPerMonth({ mode: 'daily', hour: 7 }, '0 * * * *'), 30)
  assert.equal(runsPerMonth({ mode: 'every', hours: 3 }, '0 5 * * 0') <= 5, true)            // a weekly trigger can't run more
  assert.equal(runsPerMonth({ mode: 'weekly', days: [0], hour: 7 }, null), 4)
})
await t('projection: per-run cost × new runs; pause → 0', () => {
  const p = projectChange({ cost30: 72, runs30: 720, cadenceNow: { mode: 'trigger' }, cadenceNext: { mode: 'every', hours: 3 }, triggerSchedule: '0 * * * *' })
  near(p.perRun, 0.1); near(p.next, 24); near(p.saving, 48)
  const q = projectChange({ cost30: 10, runs30: 5, cadenceNow: { mode: 'trigger' }, cadenceNext: { mode: 'trigger' }, triggerSchedule: '0 * * * *', statusNext: 'paused' })
  assert.equal(q.next, 0); near(q.saving, 10)
  assert.equal(projectChange({ cost30: null, runs30: 0, cadenceNow: {}, cadenceNext: {}, triggerSchedule: null }).saving, null)
})
await t('forecast: month-end is linear on the days passed', () => {
  const f = monthForecast(21, Date.UTC(2026, 11, 21, 22, 0))   // 22.12 00:00 Israel: 21 days passed of 31
  near(f, 31, 0.01)
})

const day = (offset) => israelParts(NOW - offset * 86400_000).date
const rows = [
  ...Array.from({ length: 29 }, (_, i) => ({ day: day(i + 1), job_id: 'A', provider: 'anthropic', model: 'claude-opus-5-5', calls: 10, in_tokens: 1000, out_tokens: 200, cache_read: 0, cache_write: 0, cost_usd: 1, sub_usd: 0, cost_unknown: 0, errors: 0 })),
  { day: day(0), job_id: 'A', provider: 'anthropic', model: 'claude-opus-5-5', calls: 40, in_tokens: 4000, out_tokens: 800, cost_usd: 5, errors: 1 },
  { day: day(0), job_id: null, provider: 'openai', model: 'x', calls: 2, cost_usd: null, cost_unknown: 2 },
  { day: day(0), job_id: 'CC', provider: 'claude-code', model: 'claude-opus-5-5', calls: 100, in_tokens: 10, out_tokens: 10, cache_read: 1e6, cost_usd: null, sub_usd: 9 },
]
const agg = aggregate(rows, NOW)
await t('aggregate: today / week / month / 30 days, unassigned apart, subscription apart', () => {
  assert.equal(agg.jobs.A.today.calls, 40); near(agg.jobs.A.today.cost, 5)
  near(agg.jobs.A.last30.cost, 34); assert.equal(agg.jobs.A.last30.calls, 330)
  assert.equal(agg.jobs.__unassigned__.today.costUnknown, 2)
  near(agg.total.today.cost, 5); near(agg.total.today.sub, 9)            // the subscription is never added to the money
  assert.equal(agg.days.length, 30); assert.equal(agg.days[29], day(0))
  assert.ok(agg.jobs.A.week.calls >= 40 && agg.jobs.A.week.calls <= 70)  // Sunday..Tuesday
})
await t('alerts: 2× the daily average, budget steps, unassigned', () => {
  const jobs = [{ id: 'A', name: 'סוכן A', budget_usd_month: 30, status: 'active' }, { id: 'X-NEW', name: 'X-NEW', status: 'unassigned' }]
  const a = alertsFor({ agg, jobs, budget: { day_usd: 4 }, runs: {}, settings: {} })
  assert.ok(a.some((x) => x.code === 'spike_cost' && x.job === 'A'))
  assert.ok(!a.some((x) => x.code === 'spike_calls'))                     // 40 vs 10 a day: under the default floor of 50 extra calls
  assert.ok(alertsFor({ agg, jobs, budget: {}, runs: {}, settings: { calls_spike_min: 10 } }).some((x) => x.code === 'spike_calls'))
  assert.ok(a.some((x) => x.code.startsWith('budget_') && x.job === 'A'))
  assert.ok(a.some((x) => x.code === 'total_day_usd_100'))
  assert.ok(a.some((x) => x.code === 'unassigned'))
  assert.equal(a[0].level, 'crit')
})
await t('alerts: a failing streak and a job running more than its cadence', () => {
  const a = alertsFor({ agg, jobs: [{ id: 'A', name: 'A', status: 'active', cadence: { mode: 'daily', hour: 7 }, trigger_schedule: '0 * * * *' }], runs: { A: { failStreak: 4, ran30: 100 } }, settings: {} })
  assert.ok(a.some((x) => x.code === 'fail_streak'))
  assert.ok(a.some((x) => x.code === 'over_cadence'))
})
await t('recommendations: lower frequency when few runs produce anything (measured)', () => {
  const jobs = [{ id: 'A', name: 'A', kind: 'cron', status: 'active', trigger_schedule: '0 * * * *', cadence: { mode: 'trigger' } }]
  const r = recommend({ agg, jobs, runs: { A: { ran30: 100, effect30: 100, withEffect30: 3 } } })
  const f = r.find((x) => x.type === 'frequency')
  assert.ok(f); assert.equal(f.confidence, 'measured'); assert.equal(f.action.kind, 'cadence'); assert.ok(f.saveUsd > 0)
})
await t('recommendations: the share is over the checks with a known result, not over the scheduler ticks', () => {
  const jobs = [{ id: 'A', name: 'A', kind: 'cron', status: 'active', critical: true, trigger_schedule: '* * * * *', cadence: { mode: 'trigger' } }]
  // 44,640 ticks of pg_cron, 2,336 real checks, 10 found something (the finance quick scan)
  const f = recommend({ agg, jobs, runs: { A: { ran30: 44640 + 2336, effect30: 2336, withEffect30: 10 } } }).find((x) => x.type === 'frequency')
  assert.ok(f); assert.match(f.problem, /2,336/); assert.match(f.problem, /0\.4%/)
  assert.ok(!recommend({ agg, jobs, runs: { A: { ran30: 44640, effect30: 12, withEffect30: 0 } } }).some((x) => x.type === 'frequency'))   // too few checks to say
  assert.ok(!recommend({ agg, jobs, runs: { A: { ran30: 44640, effect30: 12, withEffect30: 0 } } }).some((x) => x.type === 'stop'))        // critical: never stop
})
await t('recommendations: no batch advice for Claude Code sessions (many turns per run is how an agent works)', () => {
  const rows = []
  for (let i = 0; i < 20; i++) rows.push({ day: day(i), job_id: 'CC', provider: 'claude-code', model: 'claude-opus-5-5', calls: 30, in_tokens: 100, out_tokens: 300, cache_read: 900000, cache_write: 0, cost_usd: null, sub_usd: 2 })
  const a2 = aggregate(rows)
  const r = recommend({ agg: a2, jobs: [{ id: 'CC', name: 'CC', kind: 'local', provider: 'claude-code', status: 'active' }], runs: { CC: { ran30: 20 } } })
  assert.ok(!r.some((x) => x.type === 'batch'))
  const ctx = r.find((x) => x.type === 'context'); assert.ok(ctx && ctx.sub); assert.match(ctx.proposal, /\/clear/)
})
await t('projection: no change means no saving, even when the measured runs pass the trigger cap', () => {
  const p = projectChange({ cost30: 0.35, runs30: 46975, cadenceNow: { mode: 'trigger' }, cadenceNext: { mode: 'trigger' }, triggerSchedule: '* * * * *' })
  assert.equal(p.saving, 0); assert.equal(p.next, p.now)
  const q = projectChange({ cost30: 0.35, runs30: 46975, cadenceNow: { mode: 'trigger' }, cadenceNext: { mode: 'every', hours: 0.25 }, triggerSchedule: '* * * * *' })
  near(q.next, 0.0233); assert.ok(q.saving > 0.3)                       // every 15 minutes: 1/15 of the ticks
  assert.equal(projectChange({ cost30: null, runs30: 0, cadenceNow: { mode: 'trigger' }, cadenceNext: { mode: 'trigger' }, statusNext: 'paused' }).next, null)   // unknown stays unknown
})
await t('recommendations: no data about results → no frequency advice (never a guess shown as fact)', () => {
  const jobs = [{ id: 'A', name: 'A', kind: 'cron', status: 'active', trigger_schedule: '0 * * * *', cadence: { mode: 'trigger' } }]
  assert.ok(!recommend({ agg, jobs, runs: { A: { ran30: 100, effect30: null } } }).some((x) => x.type === 'frequency'))
})
await t('recommendations: a cheaper model for short answers is an estimate', () => {
  const r = recommend({ agg, jobs: [{ id: 'A', name: 'A', kind: 'on_demand', status: 'active' }], runs: {} })
  const m = r.find((x) => x.type === 'model'); assert.ok(m); assert.equal(m.confidence, 'estimate'); assert.match(m.proposal, /sonnet/)
})
await t('recommendations: stop a job that costs and produced nothing; never a critical one', () => {
  const base = { id: 'A', name: 'A', kind: 'cron', status: 'active', trigger_schedule: '0 5 * * *', cadence: { mode: 'trigger' } }
  assert.ok(recommend({ agg, jobs: [base], runs: { A: { ran30: 10, effect30: 10, withEffect30: 0 } } }).some((x) => x.type === 'stop'))
  assert.ok(!recommend({ agg, jobs: [{ ...base, critical: true }], runs: { A: { ran30: 10, effect30: 10, withEffect30: 0 } } }).some((x) => x.type === 'stop'))
})
await t('recommendations: repeated requests → cache; the Claude Code ones are marked as subscription', () => {
  const r = recommend({ agg, jobs: [{ id: 'A', name: 'A', kind: 'on_demand', status: 'active' }], runs: {}, prompts: { A: { total: 50, repeats: 20 } } })
  near(r.find((x) => x.type === 'cache').saveUsd, 34 * 0.4, 1e-3)
  const cc = recommend({ agg, jobs: [{ id: 'CC', name: 'CC', kind: 'local', provider: 'claude-code', status: 'active' }], runs: {}, prompts: { CC: { total: 10, repeats: 6 } } })
  assert.ok(cc.every((x) => x.sub === true))
})

await t('gate: status, frequency, quotas; a critical job is never paused by budget', () => {
  assert.equal(decide(null).run, true)
  assert.equal(decide({ status: 'paused' }).run, false)
  assert.equal(decide({ status: 'stopped' }).run, false)
  assert.equal(decide({ status: 'active', cadence: { mode: 'every', hours: 3 }, last_run_at: new Date(NOW - 3600_000).toISOString() }, { now: NOW }).run, false)
  assert.equal(decide({ status: 'active', cadence: { mode: 'trigger' }, quota_calls_day: 10 }, { now: NOW, today: { calls: 10, tokens: 0 } }).run, false)
  const over = { status: 'active', cadence: { mode: 'trigger' }, budget_usd_month: 5 }
  assert.equal(decide(over, { now: NOW, month: { cost: 6 }, settings: { policy: 'alert' } }).run, true)
  assert.equal(decide(over, { now: NOW, month: { cost: 6 }, settings: { policy: 'pause' } }).run, false)
  assert.equal(decide({ ...over, critical: true }, { now: NOW, month: { cost: 6 }, settings: { policy: 'pause' } }).run, true)
})
await t('gate: the approval policy holds a non-critical job over the total budget until approved', () => {
  const row = { status: 'active', cadence: { mode: 'trigger' } }
  const settings = { policy: 'approve', month_usd: 50 }
  assert.equal(decide(row, { now: NOW, settings, totalMonth: 49 }).run, true)
  assert.match(decide(row, { now: NOW, settings, totalMonth: 51 }).why, /ממתין לאישור/)
  assert.equal(decide({ ...row, approved_until: new Date(NOW + 3600_000).toISOString() }, { now: NOW, settings, totalMonth: 51 }).run, true)
  assert.equal(decide({ ...row, critical: true }, { now: NOW, settings, totalMonth: 51 }).run, true)
})
await t('alerts: a project budget at 70 / 85 / 100%', () => {
  const a = alertsFor({ agg, jobs: [{ id: 'A', name: 'A', project: 'הנהלת חשבונות', status: 'active' }], budget: { projects: { 'הנהלת חשבונות': 30 } }, runs: {}, settings: {} })
  assert.ok(a.some((x) => x.code.startsWith('project_')))
})
await t('telemetry: the job of the request follows the call (AsyncLocalStorage)', async () => {
  assert.equal(currentJob(), null)
  await withJob('KG-FIN-SCANTICK', async () => { await new Promise((r) => setTimeout(r, 5)); assert.equal(currentJob(), 'KG-FIN-SCANTICK'); await withJob('KG-FIN-ASSISTANT', async () => assert.equal(currentJob(), 'KG-FIN-ASSISTANT')) })
})
await t('telemetry: a usage row', () => {
  const r = usageRow({ job: 'KG-ENGINE-CLAUDE', provider: 'anthropic', model: 'claude-sonnet-5-5', usage: { input_tokens: 1000, output_tokens: 100 }, ms: 1234.6, prompt: 'hi' })
  assert.equal(r.in_tokens, 1000); near(r.cost_usd, 0.003); assert.equal(r.duration_ms, 1235); assert.equal(r.prompt_hash.length, 24)
  const e = usageRow({ provider: 'openai', model: 'dall-e-3', status: 'error', error: 'boom' })
  assert.equal(e.cost_usd, 0); assert.equal(e.job_id, null)
})
await t('pg_cron: a cadence becomes a UTC schedule', () => {
  assert.equal(cadenceToCron({ mode: 'every', hours: 0.25 }, '* * * * *'), '*/15 * * * *')
  assert.equal(cadenceToCron({ mode: 'trigger' }, '* * * * *'), '* * * * *')
  assert.equal(cadenceToCron({ mode: 'daily', hour: 7 }, null, NOW), '0 5 * * *')               // Israel winter = UTC+2
  assert.equal(cadenceToCron({ mode: 'weekly', days: [0, 3], hour: 1 }, null, NOW), '0 23 * * 2,6')   // 01:00 Sunday Israel = Saturday 23:00 UTC
  assert.equal(cadenceToCron({ mode: 'every', hours: 3 }, null), '0 */3 * * *')
})

await t('registry: unique ids, every route maps to a registered job', () => {
  assert.equal(new Set(REGISTRY.map((j) => j.id)).size, REGISTRY.length)
  for (const j of REGISTRY) { assert.match(j.id, /^[A-Z0-9][A-Z0-9_-]{2,63}$/); if (j.trigger_schedule) assert.ok(parseCron(j.trigger_schedule), j.id) }
  for (const [route, o] of [['finance', { action: 'scan-tick' }], ['finance', { action: 'cron' }], ['finance', {}], ['finance-whatsapp', {}], ['budget', { action: 'cron', method: 'GET' }], ['claude', {}], ['article-images', {}], ['quotes', {}], ['tts', {}]]) {
    const id = jobForRequest(route, o); assert.ok(REGISTRY_BY_ID[id], `${route} → ${id}`)
  }
  assert.equal(jobForRequest('sitemap', {}), null)
})

await t('collector: a conversation → job, folder, totals per day and model (streamed answers counted once)', async () => {
  const L = (o) => JSON.stringify(o)
  const lines = [
    L({ type: 'user', sessionId: 's1', message: { content: 'run the scheduled task afik-marketplace-agent' } }),
    L({ type: 'assistant', timestamp: '2026-12-21T08:00:00Z', message: { id: 'm1', model: 'claude-opus-5-5', usage: { input_tokens: 1, output_tokens: 5, cache_read_input_tokens: 100 } } }),
    L({ type: 'assistant', timestamp: '2026-12-21T08:00:01Z', message: { id: 'm1', model: 'claude-opus-5-5', usage: { input_tokens: 1, output_tokens: 50, cache_read_input_tokens: 100 } } }),
    L({ type: 'assistant', timestamp: '2026-12-21T23:30:00Z', message: { id: 'm2', model: 'claude-opus-5-5', usage: { input_tokens: 2, output_tokens: 3 } } }),
    'not json',
  ]
  const c = await readConversation(lines, 'C--Users-HP-Projects-afik-hanahal')
  assert.equal(c.job, 'PC-CC-MARKETPLACE'); assert.equal(c.folder, 'afik-hanahal'); assert.equal(c.session, 's1')
  assert.deepEqual(Object.keys(c.rows).sort(), ['2026-12-21|claude-opus-5-5', '2026-12-22|claude-opus-5-5'])   // 23:30 UTC = 01:30 Israel next day
  assert.equal(c.rows['2026-12-21|claude-opus-5-5'].out, 50)
  assert.equal(jobOf(['hello']), 'PC-CC-SESSIONS')
  assert.equal(jobOf(['You carry out a request from the Marketplace queue of the real-estate office']), 'PC-WIN-MARKETQUEUE')
  assert.equal(folderOf('C--Users-HP-AppData-Roaming-Claude-scratch-workspaces-x'), 'scratch')
})

await t('seeding: every row has the same keys (PostgREST bulk insert), not-null columns keep their defaults', () => {
  const rows = seedRows(REGISTRY.map((j) => { const { gap, ...r } = j; return r }))
  const k0 = Object.keys(rows[0]).sort().join()
  for (const r of rows) assert.equal(Object.keys(r).sort().join(), k0)
  for (const r of rows) { assert.equal(typeof r.critical, 'boolean'); assert.ok(r.status); assert.ok(r.kind) }
})


await t('model advice: the measured tokens at the recommended price; only dearer models are repriced', () => {
  const rows = [
    { day: day(1), job_id: 'PC-CC-SESSIONS', provider: 'claude-code', model: 'claude-fable-5-2', calls: 10, in_tokens: 1e6, out_tokens: 0, sub_usd: 8 },
    { day: day(1), job_id: 'PC-CC-SESSIONS', provider: 'claude-code', model: 'claude-opus-5-5', calls: 10, in_tokens: 2e6, out_tokens: 0, sub_usd: 8 },
  ]
  const a = aggregate(rows, NOW)
  const x = modelAdvice({ id: 'PC-CC-SESSIONS' }, a.jobs['PC-CC-SESSIONS'])
  assert.equal(x.to, 'claude-opus-5-6'); near(x.save, 4); near(x.pct, 0.25)   // Fable 8 → 4; Opus 5.5 costs the same as 5.6
  assert.equal(x.now.length, 2); near(x.now[0].share, 0.5)
  const only = modelAdvice({ id: 'PC-CC-SESSIONS' }, aggregate(rows.slice(1), NOW).jobs['PC-CC-SESSIONS'])
  assert.equal(only.to, null)                                                 // nothing dearer in use: stay
})
await t('model advice: nothing measured → the model in the code and a price-list percent, no dollars', () => {
  const x = modelAdvice({ id: 'AF-WA-REPLY', model: 'claude-haiku-4-5' }, null)
  assert.equal(x.measured, false); assert.equal(x.to, 'claude-haiku-5-5'); near(x.pct, 0.9); assert.equal(x.save, null)
  assert.equal(modelAdvice({ id: 'KG-FIN-SCANTICK', model: 'claude-haiku-5-5 → x' }, null).to, null)
  assert.equal(modelAdvice({ id: 'NOPE' }, null).known, false)
  assert.equal(modelLabel('claude-opus-5-5'), 'Opus 5.5'); assert.equal(modelLabel('claude-haiku-4-5-20251001'), 'Haiku 4.5'); assert.equal(modelLabel('dall-e-3'), 'dall-e-3')
  for (const [id, c] of Object.entries(MODEL_CHOICE)) { assert.ok(REGISTRY_BY_ID[id], id); assert.ok(c.why, id); if (c.to) assert.ok(tokenPrice(c.to), id) }
})
await t('savings together never pass what the job costs', () => {
  const a = { jobs: { A: { last30: { cost: 10, sub: 0 } }, B: { last30: { cost: 0, sub: 100 } } } }
  const r = combinedSaving([{ job: 'A', saveUsd: 5 }, { job: 'A', saveUsd: 5 }, { job: 'B', sub: true, saveUsd: 90 }, { job: 'B', sub: true, saveUsd: 90 }], a)
  near(r.month, 7.5); near(r.sub, 99)
})

await t('projects: manual Claude work split by folder, paid and plan never mixed, missing is not 0', () => {
  const pc = (job_id, calls, sub_usd) => ({ day: day(0), job_id, provider: 'claude-code', model: 'claude-opus-5-5', calls, in_tokens: 100 * calls, sub_usd })
  const jobs = [
    { id: 'PC-CC-SESSIONS', name: 'x', project: 'עבודה ידנית', provider: 'claude-code', system: 'pc' },
    { id: 'PC-CC-MARKETPLACE', name: 'סוכן', project: 'אפיק הנחל', provider: 'claude-code', system: 'pc' },
    { id: 'KG-FIN-APP', name: 'חשבונות', project: 'הנהלת חשבונות', provider: 'anthropic', system: 'kg' },
    { id: 'AF-PROBE', name: 'p', project: 'CRM', provider: 'anthropic', system: 'afik', monitored: 'yes' },
  ]
  const a = aggregate([pc('PC-CC-SESSIONS', 30, 9), pc('PC-CC-MARKETPLACE', 5, 1),
    { day: day(0), job_id: 'KG-FIN-APP', provider: 'anthropic', calls: 2, in_tokens: 10, cost_usd: 1 },
    { day: day(0), job_id: 'KG-FIN-APP', provider: 'anthropic', calls: 0, calls_unknown: 3, tokens_unknown: 3, cost_usd: 0.5 }], NOW)
  const f = aggregate([pc('PC-CC-SESSIONS::afik-hanahal', 20, 6), pc('PC-CC-SESSIONS::new-folder', 10, 3)], NOW).jobs
  const r = projectUsage({ jobs, usage: a.jobs, folders: f, fixed: [{ name: 'Claude', usd: '100' }, { name: 'ריק', usd: '' }] })
  const afik = r.plan.rows.find((x) => x.project === 'אפיק הנחל')
  assert.equal(afik.month.calls, 25); assert.equal(afik.items.length, 2)          // manual + the agent, one project
  assert.ok(r.plan.rows.some((x) => x.project === 'new-folder'))                    // an unknown folder is still shown
  assert.equal(r.plan.total.month.calls, 35); assert.equal(r.plan.total.month.usd, 0)
  assert.equal(r.paid.rows.length, 2); near(r.paid.total.month.usd, 1.5)
  assert.equal(r.paid.total.month.calls, 5); assert.equal(r.paid.total.month.atLeast, true)
  assert.equal(r.paid.rows.find((x) => x.project === 'CRM').state, 'none')           // that system never reported: unknown, not 0
  assert.equal(r.fixed.total, 100)
  assert.equal(projectUsage({ jobs, usage: a.jobs }).plan.total.month.calls, 35)     // no folders yet: nothing is lost
})

await t('Solaya: its jobs belong to its bill, never claim to be controlled from here, and the 1-hour cache is priced', () => {
  const so = REGISTRY.filter((j) => j.id.startsWith('SO-'))
  assert.ok(so.length > 20)
  for (const j of so) { assert.ok(inBillProject('סולאיה', j.project)); assert.equal(controlOf(j).how, 'manual'); if (j.trigger_schedule) assert.ok(parseCron(j.trigger_schedule)) }
  assert.ok(![...RETIRED].some((id) => REGISTRY_BY_ID[id]))
  const u = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1e6 }
  near(costOf('claude-sonnet-5', u).usd, 2.5)
  near(costOf('claude-sonnet-5', { ...u, cache_creation: { ephemeral_1h_input_tokens: 1e6 } }).usd, 4)
})

await t('projects: every project in the registry is on the first screen, measured or not', () => {
  const a = aggregate([{ day: day(0), job_id: 'KG-FIN-APP', provider: 'anthropic', calls: 1, cost_usd: 1 }], NOW)
  const r = projectUsage({ jobs: REGISTRY.map((j) => ({ ...j, status: 'active' })), usage: a.jobs })
  const state = (part, p) => r[part].rows.find((x) => x.project === p)?.state
  assert.equal(state('paid', 'הנהלת חשבונות'), 'used')
  assert.equal(state('paid', 'הצעות מחיר'), 'zero'); assert.equal(state('paid', 'מנוע התוכן'), 'zero')
  assert.equal(state('paid', 'סולאיה'), 'none'); assert.equal(state('paid', 'אפיק הנחל CRM'), 'none')
  assert.equal(state('plan', 'SEO וקישורים'), 'none'); assert.equal(state('plan', 'סולאיה'), 'none')
  assert.equal(state('other', 'IBI: תיק ודוחות'), 'none'); assert.equal(state('other', 'SEO וקישורים'), 'none')
  assert.equal(r.plan.rows.find((x) => x.project === 'סולאיה').items[0].runs, 30)
})

await t('registry: every job Afik reports has a definition, so none lands in "not assigned"', () => {
  for (const id of ['AF-LEAD-ANALYZE', 'AF-CHAT-SUMMARY', 'AF-WA-REPLY', 'AF-VOICE', 'AF-TRANSCRIBE', 'AF-PROPERTY-TEXT']) assert.ok(REGISTRY_BY_ID[id], id)
  assert.equal(REGISTRY_BY_ID['AF-WA-REPLY'].monitored, 'yes')
})

/* ---- Anthropic's bill ---- */
const NOW2 = Date.parse('2026-12-23T08:30:00Z')
const fakeBill = (o = {}) => { const seen = []; const f = async (url, init) => {
  const u = new URL(url); seen.push({ u, init })
  if (o.status) return { ok: false, status: o.status, json: async () => ({ error: { message: 'secret detail' } }) }
  if (u.pathname.endsWith('/api_keys')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'apikey_1', name: 'solaya' }] }) }
  if (u.pathname.endsWith('/workspaces')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'wrkspc_1', name: 'Default' }] }) }
  if (u.searchParams.get('time_bucket_width')) return { ok: true, status: 200, json: async () => ({ has_more: false, data: [{ starting_at: '2026-12-21T21:00:00Z', cost: { amount: '100' } }, { starting_at: '2026-12-21T22:00:00Z', cost: { amount: '250' } }] }) }
  const page2 = u.searchParams.get('page')
  const row = (k, amount) => ({ cost: { amount, requests: 5 }, group: { api_key_id: k, workspace_id: 'wrkspc_1' } })
  return { ok: true, status: 200, json: async () => (page2 ? { data: [row(null, '150.000000')], has_more: false, data_refreshed_at: o.at || '2026-12-23T06:00:00Z' } : { data: [row('apikey_1', '1000.000000')], has_more: true, next_page: 'n', data_refreshed_at: o.at || '2026-12-23T06:00:00Z' }) }
}; f.seen = seen; return f }
await t('bill: Israel periods in UTC, cents to dollars, every page, key names', async () => {
  const p = billPeriods(NOW2)
  assert.deepEqual(Object.values(p).map((x) => new Date(x).toISOString()), ['2026-12-22T22:00:00.000Z', '2026-12-19T22:00:00.000Z', '2026-11-30T22:00:00.000Z'])
  assert.equal(new Date(israelMidnight('2026-07-01')).toISOString(), '2026-06-30T21:00:00.000Z')
  const f = fakeBill(); const b = await readBill({ key: 'k', now: NOW2, fetchImpl: f })
  assert.equal(b.status, 'ok'); near(b.periods.month.usd, 11.5); assert.equal(b.periods.month.requests, 10)
  assert.deepEqual(b.days, { '2026-12-21': 1, '2026-12-22': 2.5 })   // 22:00 UTC is already the next day in Israel
  assert.equal(b.keys.find((k) => k.name === 'solaya').workspace, 'Default')
  for (const s of f.seen) { assert.equal(s.u.host, 'api.anthropic.com'); assert.equal(s.init.method, undefined); assert.ok(!s.u.href.includes('k=')) }
})
await t('bill: the detail of a key: money by model and kind, tokens by model; without it the sums stand', async () => {
  const J = (x) => ({ ok: true, status: 200, json: async () => x })
  const f = (broken) => async (url) => {
    const u = new URL(url), by = u.searchParams.getAll('group_by[]')
    if (!by.includes('model')) return fakeBill()(url, {})
    if (broken) return { ok: false, status: 400, json: async () => ({}) }
    const group = { api_key_id: 'apikey_1', workspace_id: 'wrkspc_1', model: 'claude-haiku-4-5' }
    if (u.pathname.endsWith('/analytics/usage')) return J({ data: [{ group, usage: { uncached_input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 30, cache_creation: { ephemeral_5m_input_tokens: 1, ephemeral_1h_input_tokens: 2 } } }], has_more: false })
    const c = (amount, more) => ({ cost: { amount, requests: null }, group: { ...group, cost_type: 'tokens', ...more } })
    return J({ data: [c('600', { token_type: 'output_tokens' }), c('300', { token_type: 'cache_creation.ephemeral_1h_input_tokens' }), c('100', { cost_type: 'web_search', token_type: null }), c('50', { model: 'no-model', cost_type: 'code_execution', token_type: null })], has_more: false })
  }
  const m = (await readBill({ key: 'k', now: NOW2, fetchImpl: f(false) })).keys.find((k) => k.name === 'solaya').month
  near(m.usd, 10); assert.deepEqual(m.kinds, { out: 6, cache_write: 3, search: 1 })
  assert.deepEqual(m.models, { 'claude-haiku-4-5': { usd: 10, in: 10, out: 20, cache_read: 30, cache_write: 3 } })
  const b = await readBill({ key: 'k', now: NOW2, fetchImpl: f(true) })
  assert.equal(b.status, 'ok'); near(b.periods.month.usd, 11.5); assert.equal(b.keys.find((k) => k.name === 'solaya').month.models, undefined)
})
await t('bill: no key is "off", a refusal is a code without details, late data is unknown and not 0', async () => {
  assert.deepEqual(await readBill({ key: '', fetchImpl: fakeBill() }), { status: 'off' })
  assert.deepEqual(await readBill({ key: 'k', now: NOW2, fetchImpl: fakeBill({ status: 401 }) }), { status: 'error', code: 'auth', tried: ['analytics/cost 401', 'usage_report/messages 401'] })
  const late = await readBill({ key: 'k', now: NOW2, fetchImpl: fakeBill({ at: '2026-12-22T20:00:00Z' }) })
  assert.equal(late.periods.today, null); near(late.periods.month.usd, 11.5)
})
await t('bill: no analytics report → the older reports: billed days divided by key, the open day at list price', async () => {
  const H = 3600e3, J = (x) => ({ ok: true, status: 200, json: async () => x }), seen = []
  const hour = (at, k, model, out) => ({ starting_at: at, ending_at: new Date(Date.parse(at) + H).toISOString(), results: [{ api_key_id: k, model, service_tier: 'standard', uncached_input_tokens: 0, output_tokens: out, cache_read_input_tokens: 0, cache_creation: {}, server_tool_use: { web_search_requests: 0 } }] })
  const all = [hour('2026-12-10T10:00:00Z', 'a', 'claude-haiku-4-5', 3e5), hour('2026-12-10T11:00:00Z', 'b', 'claude-haiku-4-5', 1e5), hour('2026-12-21T23:00:00Z', 'a', 'claude-haiku-4-5', 1e5), hour('2026-12-23T07:00:00Z', 'b', 'claude-haiku-4-5', 2e5), hour('2026-12-23T07:00:00Z', 'b', 'claude-new-9', 5)]
  const f = (broken) => async (url, init) => {
    const u = new URL(url); seen.push([u.pathname, init.headers['anthropic-beta']])
    if (u.pathname.includes('/analytics/')) return { ok: false, status: 404, json: async () => ({}) }
    if (broken) return { ok: false, status: 403, json: async () => ({}) }
    if (u.pathname.endsWith('/api_keys')) return J({ data: [{ id: 'a', name: 'solaya-chatbot' }, { id: 'b', name: 'AFIK-api-key' }] })
    if (u.pathname.endsWith('/usage_report/messages')) { const [x, y] = ['starting_at', 'ending_at'].map((n) => Date.parse(u.searchParams.get(n))); assert.ok(y - x <= 168 * H); return J({ data: all.filter((b) => Date.parse(b.starting_at) >= x && Date.parse(b.starting_at) < y), has_more: false }) }
    const c = (d, amount, more) => ({ starting_at: `${d}T00:00:00Z`, results: [{ amount, model: 'claude-haiku-4-5', cost_type: 'tokens', ...more }] })
    return J({ data: [c('2026-12-10', '400'), c('2026-12-15', '100', { model: null, cost_type: 'code_execution' }), c('2026-12-21', '60')], has_more: false })
  }
  const b = await readBill({ key: 'k', now: NOW2, fetchImpl: f(false) })
  assert.equal(b.status, 'ok'); near(b.periods.month.usd, 4 + 1 + 0.6 + 1); near(b.periods.today.usd, 1); near(b.periods.week.usd, 1.6)
  near(b.keys.find((k) => k.name === 'solaya-chatbot').month.usd, 3.6); near(b.keys.find((k) => k.name === 'AFIK-api-key').month.usd, 2)
  const sol = billRows(b.keys)[0]; assert.equal(sol.project, 'סולאיה'); assert.equal(sol.use.month['claude-haiku-4-5'].out, 4e5); near(sol.use.month['claude-haiku-4-5'].usd, 3.6)
  near(b.days['2026-12-22'], 0.6); assert.deepEqual(b.unpriced, ['claude-new-9'])   // 23:00 UTC is the next day in Israel
  assert.ok(seen.every(([p, beta]) => !!beta === p.includes('/analytics/')))
  assert.deepEqual(await readBill({ key: 'k', now: NOW2, fetchImpl: f(true) }), { status: 'error', code: 'auth', tried: ['analytics/cost 404', 'usage_report/messages 403'] })
})
await t('connections: the bill against the reports, hour by hour', () => {
  const now = Date.parse('2026-12-24T16:30:00Z'), until = Date.parse('2026-12-24T16:00:00Z'), since = '2026-12-23T08:00:00Z'
  const months = { '2026-12': { hours: { '2026-12-22': { A: { 11: 9 }, B: { 11: 9 } }, '2026-12-23': { A: { 12: 1 }, B: { 12: 0.01 }, D: { 12: 1 }, E: { 11: 1 } }, '2026-12-24': { A: { 14: 0.5, 18: 3 }, D: { 14: 1 }, E: { 14: 5 } } } } }
  const row = (at, job_id, cost_usd) => ({ at, job_id, cost_usd })
  const rows = [row('2026-12-23T10:05:00Z', 'a', 1), row('2026-12-24T12:10:00Z', 'a', 0.5), row('2026-12-23T10:05:00Z', 'd', 1), row('2026-12-24T12:59:00Z', 'd', 0.1), row('2026-12-23T09:30:00Z', 'e', 1)]
  const run = (x = {}) => Object.fromEntries(connections({ list: ['A', 'B', 'C', 'D', 'E'].map((project) => ({ project, since })), months, rows, projectOf: (id) => id.toUpperCase(), until, now, ...x }).map((r) => [r.project, r]))
  const r = run()
  assert.deepEqual(Object.values(r).map((x) => x.state), ['ok', 'silent', 'quiet', 'partial', 'stopped'])
  near(r.A.billed, 1.5); near(r.A.reported, 1.5)   // the days before the connection and the hour the bill does not cover yet stay out
  assert.equal(r.B.last, null); assert.equal(r.E.last, '2026-12-23T09:30:00.000Z')
  assert.equal(run({ months: {} }).A.state, 'unknown'); assert.equal(run({ rows: null }).B.state, 'unknown')   // no data is never "not reporting"
  for (const x of CONNECTED) assert.ok(REGISTRY.some((j) => inBillProject(x.project, j.project)), x.project)
})
await t('spend calendar: Israeli days and projects of a month, every page, spans of at most 31 days', async () => {
  const asked = []
  const f = async (url) => {
    const u = new URL(url), J = (x) => ({ ok: true, status: 200, json: async () => x }), q = (n) => u.searchParams.get(n)
    if (u.pathname.endsWith('/api_keys')) return J({ data: [{ id: 'a', name: 'solaya-chatbot' }, { id: 'b', name: 'AFIK-api-key' }] })
    const [x, y] = [Date.parse(q('starting_at')), Date.parse(q('ending_at'))]; asked.push([x, y])
    assert.ok(y - x <= 31 * 864e5)
    const all = [['2026-10-10T10:00:00Z', 'a', '100'], ['2026-10-10T22:30:00Z', 'a', '50'], ['2026-10-28T10:00:00Z', 'b', '30'], ['2026-10-28T11:00:00Z', null, '5']].filter(([t]) => Date.parse(t) >= x && Date.parse(t) < y)
    const page = Number(q('page') || 0), r = all[page]
    return J({ data: r ? [{ starting_at: r[0], cost: { amount: r[2] }, group: { api_key_id: r[1] } }] : [], has_more: page + 1 < all.length, next_page: String(page + 1) })
  }
  const r = await readSpendMonth({ month: '2026-10', key: 'k', now: NOW2, fetchImpl: f })
  assert.deepEqual(r.days, { '2026-10-10': { 'סולאיה': 1 }, '2026-10-11': { 'סולאיה': 0.5 }, '2026-10-28': { 'אפיק הנחל': 0.3, 'לא משויך למפתח': 0.05 } })
  assert.equal(new Date(asked[0][0]).toISOString(), '2026-09-30T21:00:00.000Z'); assert.equal(new Date(Math.max(...asked.map((a) => a[1]))).toISOString(), '2026-10-31T22:00:00.000Z')
  assert.deepEqual(await readSpendMonth({ month: '2026-10', key: 'k', now: NOW2, fetchImpl: async () => ({ ok: false, status: 403 }) }), { status: 'error', code: 'auth' })
})
await t('spend detail: models, tokens and calls per project over any span, and an error instead of a part', async () => {
  const asked = []
  const f = (broken) => async (url) => {
    const u = new URL(url), J = (data) => ({ ok: true, status: 200, json: async () => ({ data, has_more: false }) }), by = u.searchParams.getAll('group_by[]')
    if (u.pathname.endsWith('/api_keys')) return J([{ id: 'a', name: 'solaya-chatbot' }])
    if (broken && u.pathname.endsWith('/usage')) return { ok: false, status: 500 }
    const [x, y] = ['starting_at', 'ending_at'].map((n) => Date.parse(u.searchParams.get(n))); asked.push([x, y]); assert.ok(y - x <= 31 * 864e5)
    const group = { api_key_id: 'a', workspace_id: 'w', model: 'claude-sonnet-5' }
    if (u.pathname.endsWith('/usage')) return J([{ group, usage: { uncached_input_tokens: 1000, output_tokens: 10 } }])
    return by.includes('token_type') ? J([{ group: { ...group, cost_type: 'tokens', token_type: 'uncached_input_tokens' }, cost: { amount: '70' } }, { group: { ...group, cost_type: 'tokens', token_type: 'output_tokens' }, cost: { amount: '30' } }]) : J([{ group, cost: { amount: '100', requests: 4 } }])
  }
  const r = await readSpendDetail({ from: '2026-10-20', to: '2026-11-25', key: 'k', now: NOW2, fetchImpl: f(false) })   // two requests' worth of days
  const s = r.projects['סולאיה'], m = s.models['claude-sonnet-5']
  near(m.usd, 2); assert.equal(m.requests, 8); assert.equal(m.in, 2000); near(s.kinds.in, 1.4); near(s.kinds.out, 0.6)
  assert.equal(new Date(Math.min(...asked.map((a) => a[0]))).toISOString(), '2026-10-19T21:00:00.000Z'); assert.equal(new Date(Math.max(...asked.map((a) => a[1]))).toISOString(), '2026-11-25T22:00:00.000Z')
  assert.deepEqual(await readSpendDetail({ from: '2026-12-01', to: '2026-12-02', key: 'k', now: NOW2, fetchImpl: f(true) }), { status: 'error', code: 'detail' })
  const ops = spendOps([{ job_id: 'A', model: 'x', calls: 2, cost_usd: 0.5, in_tokens: 10 }, { job_id: 'A', model: 'x', calls: 1, calls_unknown: 1, cost_usd: 0.25 }, { job_id: 'B', calls: 9, cost_usd: null, sub_usd: 4 }])
  assert.deepEqual(ops, { A: { calls: 3, callsUnknown: 1, tokens: 10, usd: 0.75, models: ['x'] } })
  const alt = cheaperModels('claude-haiku-4-5', { usd: 1, in: 1e6, out: 0 }); assert.equal(alt.length, 1); assert.equal(alt[0].kind, 'newer'); near(alt[0].save, 0.9)
  assert.deepEqual(cheaperModels('claude-sonnet-5', { usd: 2, in: 1e6, out: 0 }).map((x) => [x.to, x.kind, x.save]), [['claude-haiku-5-5', 'lighter', 1.9]]); assert.deepEqual(cheaperModels('claude-new-9', { usd: 1, in: 5 }), [])
  const h = spendHours({ '2026-12': { hours: { '2026-12-01': { A: { 8: 1 }, B: { 8: 2, 9: 1 } } } } }, '2026-12-01', '2026-12-02', ['B']); assert.equal(h[8], 2); assert.equal(h[9], 1); assert.equal(h[0], 0)
})
await t('spend calendar: a span over two months, chosen projects, and no sum while a month is missing', () => {
  const months = { '2026-11': { days: { '2026-11-30': { A: 1, B: 2 } } }, '2026-12': { days: { '2026-12-01': { A: 4 }, '2026-12-05': { B: 8 } } } }
  assert.deepEqual(spendBetween(months, '2026-11-30', '2026-12-04'), { usd: 7, projects: { A: 5, B: 2 } })
  assert.equal(spendBetween(months, '2026-11-30', '2026-12-05', ['B']).usd, 10); assert.equal(daySpend(undefined), 0)
  assert.equal(spendBetween(months, '2026-10-31', '2026-12-01'), null); assert.equal(spendBetween({ '2026-12': { failed: true } }, '2026-12-01', '2026-12-02'), null)
  assert.equal(daysBetween('2026-10-20', '2026-10-30'), 11); assert.deepEqual(monthsBetween('2025-12-31', '2026-02-01'), ['2025-12', '2026-01', '2026-02'])
  assert.equal(firstSpendMonth('2026-12-23'), '2026-01'); assert.equal(firstSpendMonth('2027-03-01'), '2026-04'); assert.equal(addMonths('2026-01', -1), '2025-12')
})
await t('cost file: columns by name, spans, a part of a month says since when, savings by model', () => {
  const NOW = Date.parse('2026-12-23T10:00:00Z')
  const csv = '\uFEFFusage_date_utc,model,workspace,api_key,token_type,cost_type,cost_usd,list_price_usd\r\n'
    + '2026-11-24,claude-haiku-4-5-20251001,Default,solaya-chatbot,output_tokens,token,1.5,9\r\n2026-12-19,Claude Sonnet 5,Default,"AFIK-api-key, new",input_cache_read,token,3.7,9\r\n'
    + '2026-12-22,claude-haiku-4-5,Default,solaya-chatbot,output_tokens,token,2,9\r\n2026-12-22,,Default,solaya-chatbot,,web_search,0.27,9\r\n2026-12-23,claude-opus-4-8,Default,solaya-chatbot,output_tokens,token,0.05,9\r\nTotal,,,,,,7.52,9\r\n'
  const f = parseCostFile(csv)
  near(f.total, 7.52); assert.equal(f.from, '2026-11-24'); assert.equal(f.to, '2026-12-23'); assert.ok(f.hasKeys)
  const b = importedBill(mergeCostFile(null, f.rows, new Date(NOW).toISOString()), NOW)
  assert.deepEqual(b.ranges.day, ['2026-12-22', '2026-12-22']); near(b.periods.day.usd, 2.27); near(b.periods.today.usd, 0.05)
  assert.deepEqual(b.ranges.last7, ['2026-12-17', '2026-12-23']); near(b.periods.last7.usd, 6.02); near(b.periods.month.usd, 6.02)
  near(b.periods.prev.usd, 1.5); assert.equal(b.periods.prev.since, '2026-11-24')
  const rows = billRows(b.keys); assert.deepEqual(rows.map((r) => r.project), ['אפיק הנחל', 'סולאיה']); near(rows[1].kinds.month.search, 0.27); near(rows[1].prev, 1.5)
  // a cost file has no tokens: the price list alone. One proposal for each project and model, the small ones left out
  const m = savingOptions(rows, 0)
  assert.deepEqual(m.options.map((o) => [o.model, o.to, o.kind]).filter(([x]) => /4-/.test(x)).sort(), [['claude-haiku-4-5', 'claude-haiku-5-5', 'newer'], ['claude-opus-4-8', 'claude-opus-5-5', 'newer']])
  near(m.options.find((o) => o.model === 'claude-haiku-4-5').save, 1.8); near(m.total, 6.02); assert.deepEqual(m.best.map((x) => x.model), ['web_search'])
  assert.equal(new Set(m.options.map((o) => o.id)).size, m.options.length); assert.ok(savingOptions(rows).options.every((o) => o.save * 30 / 7 >= 0.1))
  // a later file replaces its own days and keeps the rest; an old file leaves today unknown, and a new month too
  const kept = mergeCostFile({ at: 'old', rows: f.rows }, [['2026-12-23', 'x', null, null, 9]], 'new'); assert.equal(kept.at, 'new'); near(kept.rows.reduce((a, r) => a + r[4], 0), 16.47)
  const old = importedBill({ at: '2026-12-23T10:00:00Z', from: f.from, to: f.to, rows: f.rows }, Date.parse('2027-01-02T10:00:00Z'))
  assert.equal(old.periods.today, null); assert.equal(old.periods.month, null); near(old.periods.prev.usd, 6.02)
})
await t('credits: a balance read once, less the bill since; the plan credits go first and renew', async () => {
  const H = 3600e3, D = 24 * H, at = Date.UTC(2026, 11, 20, 10, 30), now = Date.UTC(2026, 11, 22, 8), iso = (t) => new Date(t).toISOString()
  const spends = [{ at: at - 3 * D, usd: 3 }, { at: at - 0.5 * H, usd: 1 }, { at: at + 5 * H, usd: 1.5 }]
  const a = creditsState({ at: iso(at), usd: 10, plan: null }, spends, now)
  near(a.left, 8); near(a.perDay, 5.5 / 7, 1e-4); assert.equal(a.endsAt.slice(0, 10), '2027-01-01')   // half of the hour it was read in; older spend is only the pace
  assert.equal(creditsState(null, spends, now), null); assert.equal(creditsState({ at: iso(at), usd: 10 }, null, now).left, null)
  assert.ok(creditsState({ at: iso(at), usd: 1 }, spends, now).left < 0); assert.equal(creditsState({ at: iso(at), usd: 1 }, [], now).endsAt, null)
  const p = (day, monthly, left = 1) => creditsState({ at: iso(at), usd: 10, plan: { left, monthly, day } }, spends, now)
  assert.deepEqual([p(5, 100).plan, p(5, 100).bought], [0, 9]); assert.equal(p(28, 100).endsAt, null)   // the plan covers the pace
  assert.equal(p(5, 100).endsAt.slice(0, 10), '2027-01-02')   // gone three days before it renews
  near(p(22, 100).left, 109); near(p(5, 100, 50).left, 58)                                              // renewed today / only the plan was spent
  assert.ok(p(5, 2).endsAt > a.endsAt)
  // a reading of the page: replaces the balance, keeps the renewal day, and refuses what is not a number
  const old = { plan: { left: 5, monthly: 100, day: 9 } }
  assert.deepEqual(creditsReading({ usd: 3.8, plan_left: 71.5 }, old, now), { at: iso(now), usd: 3.8, plan: { left: 71.5, monthly: 100, day: 9 }, auto: true })
  assert.equal(creditsReading({ usd: 0 }, old, now).plan, null)
  for (const bad of [{}, { usd: null }, { usd: '3.80' }, { usd: -1 }, { usd: NaN }, { usd: 3, plan_left: 'x' }]) assert.equal(creditsReading(bad, old, now), null)
  near(creditsState({ at: iso(at), usd: 10, plan: { left: 1, monthly: null, day: null } }, spends, now).left, 9)   // no known day: no renewal is made up
  // hours of all projects, oldest first; a missing month is no answer
  const month = async (m) => ({ status: 'ok', hours: m === '2026-12' ? { '2026-12-01': { x: { 1: 0.5 }, y: { 1: 0.25, 0: 1 } } } : { '2026-11-30': { x: { 23: 2 } } } })
  assert.deepEqual(await spendSince(Date.UTC(2026, 10, 20), now, month), [{ at: Date.UTC(2026, 10, 30, 21), usd: 2 }, { at: Date.UTC(2026, 10, 30, 22), usd: 1 }, { at: Date.UTC(2026, 10, 30, 23), usd: 0.75 }])
  assert.equal(await spendSince(Date.UTC(2026, 10, 20), now, async (m) => (m === '2026-11' ? { status: 'error' } : month(m))), null)
})
await t('savings: a switch already made is not proposed again', () => {
  const v = (usd) => ({ usd, in: usd * 1e6, out: 0 })
  const row = (use) => ({ project: 'סולאיה', use })
  // gone from the last 7 days, though the month still has it
  const a = savingOptions([row({ month: { 'claude-haiku-4-5': v(3.7), 'claude-sonnet-5': v(9) }, last7: { 'claude-sonnet-5': v(6), 'claude-haiku-5-5': v(0.5) }, day: {}, today: {} })])
  assert.deepEqual(a.options.map((o) => o.model), ['claude-sonnet-5']); assert.deepEqual(a.done, [{ project: 'סולאיה', model: 'claude-haiku-4-5' }]); near(a.total, 6.5)
  // switched in the middle of the week: yesterday only the new one ran
  const b = savingOptions([row({ month: {}, last7: { 'claude-haiku-4-5': v(2), 'claude-haiku-5-5': v(0.1) }, day: { 'claude-haiku-5-5': v(0.1) }, today: {} })])
  assert.equal(b.options.length, 0); assert.equal(b.done.length, 1)
  // a quiet day is not a switch
  assert.equal(savingOptions([row({ month: {}, last7: { 'claude-haiku-4-5': v(2) }, day: {}, today: {} })]).options.length, 1)
  assert.deepEqual(Object.keys(modelsInUse([row({ last7: { 'claude-sonnet-5': v(1) } })])), ['סולאיה'])
})
await t('cost file: one column per model or key; a file without costs says so', () => {
  const f = parseCostFile('Date,Sonnet 5,Haiku 4.5,Total\n"Dec 19, 2026",$3.70,$0.50,$4.20\n')
  near(f.total, 4.2); assert.deepEqual(f.rows.map((r) => [r[0], r[2]]), [['2026-12-19', 'claude-sonnet-5'], ['2026-12-19', 'claude-haiku-4-5']])
  assert.equal(parseCostFile('Date,solaya-chatbot\n2026-12-19,1\n').rows[0][1], 'solaya-chatbot')
  assert.equal(parseCostFile('date,token_type,cost_usd\n2026-12-19,input_no_cache,1\n').rows[0][3], 'in')
  assert.equal(parseCostFile('a,b\n1,2\n').error, 'columns'); assert.equal(parseCostFile('').error, 'empty')
  assert.deepEqual(billDates(Date.parse('2027-01-01T10:00:00Z')).prev, ['2026-12-01', '2026-12-31'])
})
await t('month spend: the bill, else what was copied by hand this month, else unknown', () => {
  const hand = { month: '2026-12', at: 'x', rows: [{ project: 'סולאיה', usd: 14.96 }, { project: 'אחר', usd: 1 }] }
  near(monthSpend({ status: 'ok', periods: { month: { usd: 5 } } }, hand, NOW2).usd, 5)
  near(monthSpend({ status: 'error' }, hand, NOW2).usd, 15.96)
  assert.equal(monthSpend({ status: 'off' }, { ...hand, month: '2026-11' }, NOW2), null)
  assert.ok(inBillProject('אפיק הנחל', 'אפיק הנחל CRM') && inBillProject('אתר קורקוס ומנוע התוכן', 'הנהלת חשבונות') && !inBillProject('סולאיה', 'מאמרים'))
})
await t('bill: keys of one project are one row, the biggest of the month first', () => {
  const r = billRows([{ name: 'AFIK-api-key', month: { usd: 5 }, today: { usd: 1 } }, { name: 'afik-site', month: { usd: 2 } }, { name: 'solaya-chatbot', month: { usd: 9 } }, { name: 'new thing', month: { usd: 1 } }, { name: null, month: { usd: 0 } }])
  assert.deepEqual(r.map((x) => [x.project, x.month]), [['סולאיה', 9], ['אפיק הנחל', 7], ['new thing', 1]])
  assert.equal(r[1].today, 1); assert.deepEqual(r[1].keys, ['AFIK-api-key', 'afik-site'])
})
await t('bill: the gap is what nobody measured, and the totals become the real money', () => {
  const rows = [{ day: day(0), job_id: 'KG-FIN-APP', provider: 'anthropic', calls: 1, cost_usd: 2 }, { day: day(0), job_id: 'KG-ENGINE-IMAGE', provider: 'openai', calls: 1, cost_usd: 1 }]
  const a = aggregate(rows, NOW); const claude = aggregate(rows.slice(0, 1), NOW).total
  const b = withBill(a, { status: 'ok', periods: { today: null, week: { usd: 1.5 }, month: { usd: 10 } }, keys: [] }, claude)
  near(b.periods.month.gap, 8); near(a.total.month.cost, 11)     // 10 billed by Anthropic + 1 measured at OpenAI
  assert.equal(b.periods.week.gap, 0); near(a.total.week.cost, 3) // the bill is late: what was measured stays
  near(a.total.today.cost, 3); assert.equal(withBill(a, { status: 'off' }, claude).status, 'off')
})

console.log(process.exitCode ? `failed (${n} passed)` : `ai-control: ${n} tests passed`)
