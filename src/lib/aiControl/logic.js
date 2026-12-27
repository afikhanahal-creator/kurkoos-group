// The AI control center's pure logic, shared by the server (gate, ingest, overview) and the screen (projections, filters).
// No I/O here: scripts/ai-control-tests.mjs tests every function.
//
// Three kinds of numbers are kept apart everywhere (the owner asked for it):
//   actual     what was counted (calls, tokens, runs) — from ai_usage / ai_runs / cron history
//   computed   a cost from those counts and the price list below (cost_basis list_price / reported)
//   estimate   a projection or a saving (always labelled; null when there is not enough data)

/* ---------------- prices ----------------
   Anthropic: the same list as server/finance/env.js and the Afik site's lib/ai-usage.js (per million tokens: input, output).
   Cache writes cost 1.25x input, cache reads 0.1x (0.05x on Opus 5.5, as finance counts it).
   OpenAI / Google: per unit, marked `estimate` — check the provider's pricing page before relying on them (PRICE_AS_OF). */
export const PRICE_AS_OF = '2026-12-23'
export const TOKEN_PRICES = {
  'claude-fable-5-2': [8, 40], 'claude-fable-5-1': [10, 50], 'claude-fable-5': [10, 50],
  'claude-opus-5-6': [4, 20], 'claude-opus-5-5': [4, 20], 'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25], 'claude-opus-4-7': [5, 25], 'claude-opus-4-6': [5, 25],
  'claude-sonnet-5-6': [2, 10], 'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5': [2, 10], 'claude-sonnet-4-6': [3, 15],
  'claude-haiku-5-5': [0.1, 0.5], 'claude-haiku-4-5': [1, 5],
  // gpt-image-1 bills tokens: text input 5, image output 40 (per million) — the API reports them
  'gpt-image-1': [5, 40], 'gpt-image-1-mini': [2, 8], 'gpt-image-1.5': [5, 40],
}
// cache reads as a share of the input price, where the list price is not the usual tenth
const CACHE_READ = { 'claude-fable-5-2': 0.025, 'claude-opus-5-6': 0.05, 'claude-opus-5-5': 0.05, 'claude-sonnet-5-6': 0.05, 'claude-sonnet-5-5': 0.05 }
export const UNIT_PRICES = {
  'dall-e-3': { unit: 'image', usd: 0.12, basis: 'estimate' },          // hd 1792x1024
  'whisper-1': { unit: 'minute', usd: 0.006, basis: 'estimate' },
  'gpt-4o-transcribe': { unit: 'minute', usd: 0.006, basis: 'estimate' },
  'sora-2': { unit: 'second', usd: 0.1, basis: 'estimate' },
  'veo-3.0-generate-001': { unit: 'second', usd: 0.4, basis: 'estimate' },
}
export const CHEAPER = { 'claude-opus-5-6': 'claude-sonnet-5-5', 'claude-sonnet-5-6': 'claude-haiku-5-5', 'claude-opus-5-5': 'claude-sonnet-5-5', 'claude-opus-5': 'claude-sonnet-5-5', 'claude-sonnet-5-5': 'claude-haiku-5-5', 'claude-sonnet-4-6': 'claude-haiku-5-5', 'claude-haiku-4-5': 'claude-haiku-5-5' }

export function tokenPrice(model) {
  const m = String(model || '')
  // exact name, or the name plus a date or a context tag (claude-x-20260101, claude-x[1m]). A newer version of a known
  // family (claude-opus-5-9) is NOT priced as its parent: an unknown price stays unknown instead of a guess.
  const key = Object.keys(TOKEN_PRICES).find((k) => m === k || (m.startsWith(k) && /^(-\d{8}|\[[^\]]*\])$/.test(m.slice(k.length))))
  return key ? { key, in: TOKEN_PRICES[key][0], out: TOKEN_PRICES[key][1] } : null
}

/** one call → { usd|null, basis }. usage: Anthropic/OpenAI usage object, or { units, unit }. Unknown price → usd null. */
export function costOf(model, usage = {}) {
  const u = usage || {}
  const unitPrice = UNIT_PRICES[String(model || '')]
  if (unitPrice && Number.isFinite(Number(u.units))) return { usd: round6(Number(u.units) * unitPrice.usd), basis: unitPrice.basis }
  const p = tokenPrice(model)
  if (!p) return { usd: null, basis: null }
  const fresh = num(u.input_tokens ?? u.in)
  const wrote = num(u.cache_creation_input_tokens ?? u.cache_write)
  const wrote1h = Math.min(wrote, num(u.cache_creation?.ephemeral_1h_input_tokens))   // the 1-hour cache costs 2x to write, not 1.25x
  const read = num(u.cache_read_input_tokens ?? u.cache_read)
  const out = num(u.output_tokens ?? u.out)
  const searches = num(u.server_tool_use?.web_search_requests)
  const usd = (fresh * p.in + wrote * p.in * 1.25 + wrote1h * p.in * 0.75 + read * p.in * (CACHE_READ[p.key] ?? 0.1) + out * p.out) / 1e6 + searches * 0.01
  return { usd: round6(usd), basis: String(model).startsWith('claude') ? 'list_price' : 'estimate' }
}

/** a provider's usage object → the ai_usage token columns (Anthropic: input = fresh only; cache in its own columns) */
export function tokensOf(usage = {}) {
  const u = usage || {}
  const has = (k) => u[k] !== undefined && u[k] !== null
  if (!['input_tokens', 'output_tokens', 'prompt_tokens', 'completion_tokens', 'in', 'out'].some(has)) return { in_tokens: null, out_tokens: null, cache_read: null, cache_write: null }
  return {
    in_tokens: num(u.input_tokens ?? u.prompt_tokens ?? u.in),
    out_tokens: num(u.output_tokens ?? u.completion_tokens ?? u.out),
    cache_read: num(u.cache_read_input_tokens ?? u.cache_read),
    cache_write: num(u.cache_creation_input_tokens ?? u.cache_write),
  }
}

/* ---------------- cron ---------------- */
function field(spec, min, max) {
  const out = new Set()
  for (const part of String(spec).split(',')) {
    const [range, stepS] = part.split('/')
    const step = stepS ? Math.max(1, parseInt(stepS, 10)) : 1
    let a = min, b = max
    if (range !== '*') { const [x, y] = range.split('-').map((v) => parseInt(v, 10)); a = x; b = Number.isFinite(y) ? y : (stepS ? max : x) }
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    for (let v = a; v <= b; v += step) if (v >= min && v <= max) out.add(v)
  }
  return out
}
/** "m h dom mon dow" → matcher, or null when it cannot be read */
export function parseCron(expr) {
  const p = String(expr || '').trim().split(/\s+/)
  if (p.length !== 5) return null
  const [mi, h, dom, mon, dow] = [field(p[0], 0, 59), field(p[1], 0, 23), field(p[2], 1, 31), field(p[3], 1, 12), field(p[4], 0, 7)]
  if (!mi || !h || !dom || !mon || !dow) return null
  if (dow.has(7)) dow.add(0)
  const domAny = p[2] === '*', dowAny = p[4] === '*'
  return { minutes: mi, hours: h, match: (d) => mi.has(d.getUTCMinutes()) && h.has(d.getUTCHours()) && mon.has(d.getUTCMonth() + 1) && (domAny && dowAny ? true : domAny ? dow.has(d.getUTCDay()) : dowAny ? dom.has(d.getUTCDate()) : dom.has(d.getUTCDate()) || dow.has(d.getUTCDay())) }
}
/** how many times a cron fires in 30 days (counted, not guessed). null = cannot read it */
export function cronRunsPerMonth(expr, from = Date.UTC(2026, 0, 1)) {
  const c = parseCron(expr)
  if (!c) return null
  let n = 0
  for (let t = from; t < from + 30 * 86400_000; t += 60_000) if (c.match(new Date(t))) n++
  return n
}
/** the next time a cron fires after `now` (UTC cron), or null */
export function cronNext(expr, now = Date.now()) {
  const c = parseCron(expr)
  if (!c) return null
  let t = Math.floor(now / 60_000) * 60_000 + 60_000
  for (let i = 0; i < 60 * 24 * 40; i++, t += 60_000) if (c.match(new Date(t))) return new Date(t).toISOString()
  return null
}
export function cronHuman(expr) {
  const n = cronRunsPerMonth(expr)
  if (n == null) return expr || '—'
  if (n >= 43_000) return 'כל דקה'
  if (n >= 1440) return `כל ${Math.round(43200 / n)} דקות`
  if (n >= 700) { const h = Math.max(1, Math.round(720 / n)); return h === 1 ? 'כל שעה' : `כל ${h} שעות` }
  if (n >= 28) { const perDay = Math.round(n / 30); return perDay === 1 ? 'פעם ביום' : `${perDay} פעמים ביום` }
  if (n >= 4) { const perWeek = Math.round(n / 30 * 7); return perWeek === 1 ? 'פעם בשבוע' : `${perWeek} פעמים בשבוע` }
  return n === 1 ? 'פעם בחודש' : `${n} פעמים בחודש`
}

/* ---------------- cadence: the frequency the owner chose, on top of the real trigger ----------------
   { mode: 'trigger' }                         every time the trigger fires (as built)
   { mode: 'every', hours: 3 }                 at most once every N hours
   { mode: 'daily', hour: 7 }                  once a day, from that Israel hour
   { mode: 'weekly', days: [0,3], hour: 7 }    on those Israel weekdays (0 = Sunday), once, from that hour
   { mode: 'monthly', dom: 1, hour: 7 }        once a month
   { mode: 'custom', days: [...], hours: [9, 13] }  in those Israel hours on those days, once per hour slot */
const TZ = 'Asia/Jerusalem'
export function israelParts(ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, minute: +p.minute, dom: +p.day, month: `${p.year}-${p.month}`, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) }
}
export const DAY_NAMES = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

export function cleanCadence(c = {}) {
  const mode = ['trigger', 'every', 'daily', 'weekly', 'monthly', 'custom'].includes(c?.mode) ? c.mode : 'trigger'
  const hour = clampInt(c.hour, 0, 23, 7)
  const days = Array.isArray(c.days) ? [...new Set(c.days.map((d) => clampInt(d, 0, 6, 0)))].sort() : [0]
  if (mode === 'every') return { mode, hours: clampNum(c.hours, 0.25, 24 * 31, 3) }
  if (mode === 'daily') return { mode, hour }
  if (mode === 'weekly') return { mode, days: days.length ? days : [0], hour }
  if (mode === 'monthly') return { mode, dom: clampInt(c.dom, 1, 28, 1), hour }
  if (mode === 'custom') return { mode, days: days.length ? days : [0, 1, 2, 3, 4], hours: (Array.isArray(c.hours) ? [...new Set(c.hours.map((h) => clampInt(h, 0, 23, 9)))].sort((a, b) => a - b) : [9]) }
  return { mode }
}
export function cadenceHuman(c) {
  const x = cleanCadence(c)
  const hh = (h) => `${String(h).padStart(2, '0')}:00`
  if (x.mode === 'trigger') return 'כמו שנבנה (כל הפעלה של המתזמן)'
  if (x.mode === 'every') return x.hours < 1 ? `לכל היותר כל ${Math.round(x.hours * 60)} דקות` : x.hours === 1 ? 'לכל היותר פעם בשעה' : x.hours % 24 === 0 ? `לכל היותר פעם ב-${x.hours / 24} ימים` : `לכל היותר פעם ב-${x.hours} שעות`
  if (x.mode === 'daily') return `פעם ביום, מ-${hh(x.hour)}`
  if (x.mode === 'weekly') return `${x.days.length === 1 ? 'פעם בשבוע' : `${x.days.length} פעמים בשבוע`} (${x.days.map((d) => DAY_NAMES[d]).join(', ')}) מ-${hh(x.hour)}`
  if (x.mode === 'monthly') return `פעם בחודש, ב-${x.dom} לחודש מ-${hh(x.hour)}`
  return `בימים ${x.days.map((d) => DAY_NAMES[d]).join(', ')} בשעות ${x.hours.map(hh).join(', ')}`
}

/** may an automatic run start now? → { due, why } (pure: the gate in server/_ai-usage.js gives it the job row) */
export function isDue(cadence, lastRunAt, now = Date.now()) {
  const c = cleanCadence(cadence)
  const last = lastRunAt ? new Date(lastRunAt).getTime() : 0
  const P = israelParts(now), L = last ? israelParts(last) : null
  if (c.mode === 'trigger') return { due: true, why: '' }
  if (c.mode === 'every') {
    const left = last + c.hours * 3600_000 - now
    return left <= 0 ? { due: true, why: '' } : { due: false, why: `תדירות מוגבלת: עוד ${fmtWait(left)}` }
  }
  if (c.mode === 'daily') {
    if (P.hour < c.hour) return { due: false, why: `רץ פעם ביום מ-${c.hour}:00` }
    return L && L.date === P.date ? { due: false, why: 'כבר רץ היום' } : { due: true, why: '' }
  }
  if (c.mode === 'weekly') {
    if (!c.days.includes(P.dow)) return { due: false, why: `רץ רק בימים ${c.days.map((d) => DAY_NAMES[d]).join(', ')}` }
    if (P.hour < c.hour) return { due: false, why: `רץ מ-${c.hour}:00` }
    return L && L.date === P.date ? { due: false, why: 'כבר רץ היום' } : { due: true, why: '' }
  }
  if (c.mode === 'monthly') {
    if (P.dom < c.dom || (P.dom === c.dom && P.hour < c.hour)) return { due: false, why: `רץ פעם בחודש, ב-${c.dom}` }
    return L && L.month === P.month && (L.dom > c.dom || (L.dom === c.dom && L.hour >= c.hour)) ? { due: false, why: 'כבר רץ החודש' } : { due: true, why: '' }
  }
  // custom: inside a chosen hour on a chosen day, once per slot
  if (!c.days.includes(P.dow)) return { due: false, why: `רץ רק בימים ${c.days.map((d) => DAY_NAMES[d]).join(', ')}` }
  const slot = [...c.hours].reverse().find((h) => h <= P.hour)
  if (slot === undefined) return { due: false, why: `השעה הראשונה היום: ${c.hours[0]}:00` }
  if (L && L.date === P.date && L.hour >= slot) return { due: false, why: 'כבר רץ במשבצת הזו' }
  return { due: true, why: '' }
}

/** how many runs a month a job will make: the trigger's count, capped by the cadence. null = unknown */
export function runsPerMonth(cadence, triggerSchedule) {
  const t = triggerSchedule ? cronRunsPerMonth(triggerSchedule) : null
  const c = cleanCadence(cadence)
  let cap = null
  if (c.mode === 'every') cap = Math.floor((30 * 24) / c.hours)
  if (c.mode === 'daily') cap = 30
  if (c.mode === 'weekly') cap = Math.round((c.days.length * 30) / 7)
  if (c.mode === 'monthly') cap = 1
  if (c.mode === 'custom') cap = Math.round((c.days.length * 30) / 7) * c.hours.length
  if (t == null) return cap
  return cap == null ? t : Math.min(t, cap)
}

/* ---------------- projections ---------------- */
/** what a change of frequency does to the month: { now, next, saving, perRun, basis } — numbers null when unknown */
export function projectChange({ cost30, runs30, cadenceNow, cadenceNext, triggerSchedule, statusNext = 'active' }) {
  const rNow = runsPerMonth(cadenceNow, triggerSchedule)
  const rNext = statusNext === 'active' ? runsPerMonth(cadenceNext, triggerSchedule) : 0
  const perRun = runs30 > 0 && cost30 != null ? cost30 / runs30 : null
  const now = cost30 != null ? cost30 : null
  // the job ran runs30 times under its current frequency; the new one keeps the same share of what the trigger allows
  const share = rNow && rNext != null ? Math.min(1, rNext / rNow) : null
  // same share of the measured month (no change → exactly the same number; never a saving that nothing caused)
  let next = null
  if (statusNext !== 'active') next = now != null ? 0 : null
  else if (now != null && share != null) next = now * share
  else if (perRun != null && rNext != null) next = perRun * rNext
  return { runsNow: rNow, runsNext: rNext, perRun: round4(perRun), now: round4(now), next: round4(next), saving: now != null && next != null ? round4(Math.max(0, now - next)) : null, basis: perRun != null ? 'per_run' : 'ratio' }
}

/** month-end forecast from the month so far (linear on the days passed). Estimate. */
export function monthForecast(spentMonth, now = Date.now()) {
  const P = israelParts(now)
  const [y, m] = P.month.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const passed = Math.max(1, P.dom - 1 + P.hour / 24)
  return spentMonth == null ? null : round4((spentMonth / passed) * days)
}

/* ---------------- aggregation ---------------- */
/** ai_usage_day rows → per job { today, week, month, last30, byDay } (days are Israel dates) */
export function aggregate(rows, now = Date.now()) {
  const P = israelParts(now)
  const dayMs = 86400_000
  const iso = (ms) => israelParts(ms).date
  const today = P.date
  const weekStart = iso(now - P.dow * dayMs)
  const monthStart = `${P.month}-01`
  const d30 = iso(now - 29 * dayMs)
  // cost: money billed per call; sub: the API value of what a subscription covered (Claude Code), never added to cost
  const blank = () => ({ calls: 0, callsUnknown: 0, tokens: 0, inTok: 0, outTok: 0, cacheRead: 0, tokensUnknown: 0, cost: 0, sub: 0, costUnknown: 0, errors: 0 })
  const add = (a, r) => {
    a.calls += num(r.calls); a.callsUnknown += num(r.calls_unknown)
    a.inTok += num(r.in_tokens); a.outTok += num(r.out_tokens); a.cacheRead += num(r.cache_read)
    a.tokens += num(r.in_tokens) + num(r.out_tokens) + num(r.cache_read) + num(r.cache_write)
    a.tokensUnknown += num(r.tokens_unknown); a.cost += num(r.cost_usd); a.sub += num(r.sub_usd); a.costUnknown += num(r.cost_unknown); a.errors += num(r.errors)
  }
  const jobs = {}
  const total = { today: blank(), week: blank(), month: blank(), last30: blank(), byDay: {} }
  for (const r of rows || []) {
    const id = r.job_id || '__unassigned__'
    const j = jobs[id] || (jobs[id] = { today: blank(), week: blank(), month: blank(), last30: blank(), byDay: {}, models: {}, providers: {} })
    const day = String(r.day).slice(0, 10)
    for (const [k, from] of [['today', today], ['week', weekStart], ['month', monthStart], ['last30', d30]]) {
      if (day >= from && day <= today) {
        add(j[k], r); add(total[k], r)
        if (r.model) {
          const ms = j[k].models || (j[k].models = {})
          const m = ms[r.model] || (ms[r.model] = { calls: 0, usd: 0, in: 0, out: 0, cache_read: 0, cache_write: 0 })
          m.calls += num(r.calls); m.usd += num(r.cost_usd) + num(r.sub_usd)
          m.in += num(r.in_tokens); m.out += num(r.out_tokens); m.cache_read += num(r.cache_read); m.cache_write += num(r.cache_write)
        }
      }
    }
    if (day >= d30) {
      const bd = j.byDay[day] || (j.byDay[day] = blank()); add(bd, r)
      const tb = total.byDay[day] || (total.byDay[day] = blank()); add(tb, r)
    }
    if (r.model) j.models[r.model] = (j.models[r.model] || 0) + num(r.calls)
    if (r.provider) j.providers[r.provider] = (j.providers[r.provider] || 0) + num(r.calls)
  }
  return { jobs, total, days: Array.from({ length: 30 }, (_, i) => iso(now - (29 - i) * dayMs)) }
}

/* ---------------- alerts ---------------- */
/** → [{ level: 'crit'|'warn'|'info', job, code, text }] from aggregates + job rows + budget */
export function alertsFor({ agg, jobs = [], budget = {}, runs = {}, settings = {} }) {
  const out = []
  const spike = Number(settings.spike_factor) || 2
  const failStreak = Number(settings.fail_streak) || 3
  for (const j of jobs) {
    const a = agg.jobs[j.id]
    if (a) {
      const prior = Object.entries(a.byDay).filter(([d]) => d !== agg.days[29]).map(([, v]) => v.cost)
      const avg = prior.length ? prior.reduce((s, x) => s + x, 0) / 29 : 0
      if (avg > 0.001 && a.today.cost > avg * (Number(j.alert_factor) || spike) && a.today.cost - avg >= (Number(settings.spike_min_usd) || 0.5)) out.push({ level: 'warn', job: j.id, code: 'spike_cost', text: `${j.name}: צרך היום ${fmtUsd(a.today.cost)}, פי ${(a.today.cost / avg).toFixed(1)} מהממוצע היומי (${fmtUsd(avg)})` })
      const priorCalls = Object.entries(a.byDay).filter(([d]) => d !== agg.days[29]).map(([, v]) => v.calls)
      const avgCalls = priorCalls.length ? priorCalls.reduce((s, x) => s + x, 0) / 29 : 0
      if (avgCalls >= 3 && a.today.calls > avgCalls * (Number(settings.calls_spike_factor) || 3) && a.today.calls - avgCalls >= (Number(settings.calls_spike_min) || 50)) out.push({ level: 'warn', job: j.id, code: 'spike_calls', text: `${j.name}: ${a.today.calls} קריאות היום מול ממוצע של ${Math.round(avgCalls)}` })
      if (j.quota_calls_day != null && a.today.calls > j.quota_calls_day) out.push({ level: 'crit', job: j.id, code: 'quota_calls', text: `${j.name}: עבר את מכסת הקריאות היומית (${a.today.calls}/${j.quota_calls_day})` })
      if (j.quota_tokens_day != null && a.today.tokens > j.quota_tokens_day) out.push({ level: 'crit', job: j.id, code: 'quota_tokens', text: `${j.name}: עבר את מכסת הטוקנים היומית (${fmtInt(a.today.tokens)}/${fmtInt(j.quota_tokens_day)})` })
      if (j.budget_usd_month != null && j.budget_usd_month > 0) {
        const pct = (a.month.cost / j.budget_usd_month) * 100
        const step = [100, 85, 70].find((s) => pct >= s)
        if (step) out.push({ level: step >= 100 ? 'crit' : 'warn', job: j.id, code: `budget_${step}`, text: `${j.name}: ${Math.round(pct)}% מהתקציב החודשי (${fmtUsd(a.month.cost)} מתוך ${fmtUsd(j.budget_usd_month)})` })
      }
    }
    const r = runs[j.id]
    if (r && r.failStreak >= failStreak) out.push({ level: 'crit', job: j.id, code: 'fail_streak', text: `${j.name}: ${r.failStreak} הפעלות ברצף נכשלו` })
    if (r && j.cadence && cleanCadence(j.cadence).mode !== 'trigger') {
      const allowed = runsPerMonth(j.cadence, j.trigger_schedule)
      if (allowed != null && r.ran30 > allowed * 1.2 + 2) out.push({ level: 'warn', job: j.id, code: 'over_cadence', text: `${j.name}: רץ ${r.ran30} פעמים ב-30 יום, יותר מההגדרה (${allowed})` })
    }
    if (j.status === 'unassigned') out.push({ level: 'info', job: j.id, code: 'unassigned', text: `פעולה לא משויכת: ${j.id}. כדאי לשייך אותה לפרויקט` })
  }
  const B = budget || {}
  for (const [k, label, spent] of [['day_usd', 'היומי', agg.total.today.cost], ['week_usd', 'השבועי', agg.total.week.cost], ['month_usd', 'החודשי', agg.total.month.cost]]) {
    if (!(B[k] > 0)) continue
    const pct = (spent / B[k]) * 100
    const step = [100, 85, 70].find((s) => pct >= s)
    if (step) out.push({ level: step >= 100 ? 'crit' : 'warn', job: null, code: `total_${k}_${step}`, text: `ההוצאה הכוללת הגיעה ל-${Math.round(pct)}% מהתקציב ${label} (${fmtUsd(spent)} מתוך ${fmtUsd(B[k])})` })
  }
  // a budget per project: the sum of its jobs this month
  for (const [project, cap] of Object.entries(B.projects || {})) {
    if (!(cap > 0)) continue
    const spent = jobs.filter((j) => j.project === project).reduce((s, j) => s + (agg.jobs[j.id]?.month.cost || 0), 0)
    const pct = (spent / cap) * 100
    const step = [100, 85, 70].find((s) => pct >= s)
    if (step) out.push({ level: step >= 100 ? 'crit' : 'warn', job: null, project, code: `project_${step}`, text: `${project}: ${Math.round(pct)}% מהתקציב החודשי של הפרויקט (${fmtUsd(spent)} מתוך ${fmtUsd(cap)})` })
  }
  const rank = { crit: 0, warn: 1, info: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level])
}

/* ---------------- which model, and which one would do ----------------
   A choice per job, made from what the job does (the reason is shown next to it). `to: null` = the current choice is right.
   A job that is not here gets advice only from measured short answers (modelAdvice below). */
export const MODEL_CHOICE = {
  'PC-CC-SESSIONS': { to: 'claude-opus-5-6', why: 'במקום Fable, שעולה כפול. להשאיר את Fable למשימות הקשות באמת' },
  'PC-CC-MARKETPLACE': { to: 'claude-sonnet-5-5', why: 'עבודה חוזרת לפי הוראות קבועות, לא דורשת את המודל החזק' },
  'PC-CC-IBI': { to: 'claude-sonnet-5-5', why: 'העתקה ואימות של מספרים לגיליון' },
  'PC-WIN-MARKETQUEUE': { to: null, why: 'כבר על Sonnet, ורץ רק כשיש בקשה' },
  'KG-FIN-SCANTICK': { to: null, why: 'כבר חסכוני: Haiku קורא ראשון, והחזקים רק כשיש ספק' },
  'KG-FIN-APP': { to: null, why: 'כבר חסכוני: Haiku קורא ראשון, והחזקים רק כשיש ספק' },
  'KG-FIN-WHATSAPP': { to: null, why: 'כבר על המודל הזול ביותר' },
  'KG-FIN-NIGHTLY': { to: null, why: 'קריאת חשבוניות: דיוק חשוב יותר, והעלות זניחה' },
  'KG-FIN-MORNING': { to: null, why: 'כבר על המודל הזול ביותר' },
  'KG-FIN-ASSISTANT': { to: 'claude-sonnet-5-5', why: 'שאלות ותשובות על נתונים קיימים' },
  'KG-BUD-APP': { to: null, why: 'כבר חסכוני: Haiku קורא ראשון, ו-Sonnet רק כשיש ספק' },
  'KG-QUOTES-OCR': { to: null, why: 'כתב יד ומחירים: טעות בקריאה יקרה יותר מהמודל' },
  'KG-ENGINE-CLAUDE': { to: null, why: 'כתיבה בעברית: Sonnet הוא האיזון הנכון' },
  'KG-ARTICLE-IMAGES': { to: null, why: 'Haiku כבר הזול ביותר; העלות היא התמונה עצמה' },
  'AF-LEAD-ANALYZE': { to: 'claude-sonnet-5-5', why: 'ניתוח קצר לפי תבנית קבועה' },
  'AF-LEAD-RESEARCH': { to: 'claude-sonnet-5-5', why: 'חיפוש ברשת וסיכום' },
  'AF-CHAT-SUMMARY': { to: 'claude-haiku-5-5', why: 'סיכום שיחה קצרה' },
  'AF-DOC-EXTRACT': { to: 'claude-sonnet-5-5', why: 'שליפת שדות ממסמך' },
  'AF-ASSET-CLASSIFY': { to: 'claude-haiku-5-5', why: 'סיווג לקטגוריות' },
  'AF-MARKET-TITLES': { to: 'claude-sonnet-5-5', why: 'כותרות קצרות בעברית' },
  'AF-MARKETING-ANGLES': { to: 'claude-sonnet-5-5', why: 'טיוטות שאדם עורך אחר כך' },
  'AF-SEO-AI': { to: 'claude-sonnet-5-5', why: 'בדיקה לפי רשימה קבועה' },
  'AF-VOICE': { to: 'claude-sonnet-5-5', why: 'עיבוד הודעה קצרה' },
  'AF-WA-REPLY': { to: 'claude-haiku-5-5', why: 'הדור החדש של אותו מודל, בעשירית מהמחיר' },
  'AF-CALLBACK-TIME': { to: null, why: 'כבר על המודל הזול ביותר' },
  'AF-NAME-PROOF': { to: null, why: 'כבר על המודל הזול ביותר' },
  'AF-WA-INTEL': { to: null, why: 'כבר על המודל הזול ביותר' },
  'AF-PROBE': { to: null, why: 'כבר על המודל הזול ביותר' },
}
/** claude-opus-5-5 → Opus 5.5; anything else as it is */
export const modelLabel = (m) => {
  const x = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2}))?(?=$|-\d{8}|\[)/.exec(String(m || ''))
  return x ? `${x[1][0].toUpperCase()}${x[1].slice(1)} ${x[2]}${x[3] ? '.' + x[3] : ''}` : String(m || '')
}
/**
 * The models a job uses now and the one to move to.
 *   now      [{ model, share }] by value in the last 30 days (measured: true), or the model set in the code (measured: false)
 *   to       the model to move to, or null (stay). why: the reason. known: false = no basis for advice
 *   save     the last 30 days' tokens priced at `to` instead (estimate; the number of tokens itself does not change)
 *   pct      how much cheaper: measured from those tokens, or from the price list when nothing was measured
 */
export function modelAdvice(job, u) {
  const models = Object.entries(u?.last30?.models || {}).filter(([m, v]) => m !== '<synthetic>' && (v.usd > 0 || v.calls > 0))
  const all = models.reduce((s, [, v]) => s + v.usd, 0)
  const calls = models.reduce((s, [, v]) => s + v.calls, 0)
  const measured = models.length > 0
  const now = measured
    ? models.map(([model, v]) => ({ model, share: all > 0 ? v.usd / all : v.calls / (calls || 1) })).sort((a, b) => b.share - a.share)
    : job.model ? [{ model: job.model, share: null }] : []
  let choice = MODEL_CHOICE[job.id]
  if (!choice && measured && calls >= 10) {
    const avgOut = models.reduce((s, [, v]) => s + v.out, 0) / calls
    const to = CHEAPER[now[0].model]
    if (to && avgOut > 0 && avgOut < 600) choice = { to, why: `תשובות קצרות (${Math.round(avgOut)} טוקנים בממוצע)` }
  }
  const base = { now, measured, to: null, why: choice?.why || null, known: !!choice, save: null, pct: null }
  if (!choice?.to) return base
  const next = tokenPrice(choice.to)
  const dearer = (m) => { const p = tokenPrice(m); return !!p && p.in > next.in }
  if (!measured) return dearer(job.model) ? { ...base, to: choice.to, pct: 1 - next.in / tokenPrice(job.model).in } : base
  let save = 0
  for (const [m, v] of models) if (dearer(m) && v.in + v.out + v.cache_read + v.cache_write > 0) save += Math.max(0, v.usd - costOf(choice.to, v).usd)
  if (!(save > 0)) return { ...base, why: models.some(([m]) => dearer(m)) ? choice.why : 'כבר על המודל המומלץ' }
  return { ...base, to: choice.to, save: round4(save), pct: all > 0 ? save / all : null }
}

/** what all the recommendations save together: two on the same job shrink the same cost, so they multiply, never add up past it */
export function combinedSaving(recs, agg) {
  const left = {}
  for (const r of recs) {
    const l = agg.jobs[r.job]?.last30
    const cost = l ? (r.sub ? l.sub : l.cost) : 0
    if (!(r.saveUsd > 0) || !(cost > 0)) continue
    const x = left[r.job] || (left[r.job] = { sub: !!r.sub, cost, keep: 1 })
    x.keep *= 1 - Math.min(1, r.saveUsd / cost)
  }
  const sum = (sub) => round4(Object.values(left).filter((x) => x.sub === sub).reduce((s, x) => s + x.cost * (1 - x.keep), 0))
  return { month: sum(false), sub: sum(true) }
}

/* ---------------- recommendations ----------------
   Rules over the measured data, never a guess shown as a fact: every item says what it is based on (`basis`) and how sure
   it is (`confidence`: measured | estimate | insufficient). `action` is what the "apply" button does (nothing runs without it). */
/** Latin text (a model, a command) inside a Hebrew sentence: isolated, so RTL does not move its punctuation around */
const ltr = (x) => `\u2068${x}\u2069`
export function recommend({ agg, jobs = [], runs = {}, prompts = {} }) {
  const out = []
  for (const j of jobs) {
    const a = agg.jobs[j.id]
    const r = runs[j.id] || {}
    // Claude Code runs on the subscription: its "cost" is the API value of the tokens (quota, not money) — marked `sub`
    const sub = j.provider === 'claude-code'
    const cost30 = a ? (sub ? a.last30.sub : a.last30.cost) : 0
    const calls30 = a ? a.last30.calls : 0
    const n0 = out.length
    const auto = ['cron', 'agent', 'workflow', 'local'].includes(j.kind) && j.status === 'active'
    // A. frequency: many runs, few that produced anything
    // the share is taken over the runs whose result was recorded (a pg_cron tick that only wakes the job has none)
    if (auto && r.effect30 != null && r.effect30 >= 20) {
      const useful = r.withEffect30 || 0
      const checked = r.effect30
      const ratio = useful / checked
      if (ratio < 0.25) {
        const next = suggestCadence(j, r.ran30)
        if (next) {
          const p = projectChange({ cost30, runs30: r.ran30, cadenceNow: j.cadence, cadenceNext: next, triggerSchedule: j.trigger_schedule })
          out.push({ id: `freq:${j.id}`, job: j.id, type: 'frequency', title: `להוריד תדירות: ${j.name}`, problem: `${fmtInt(checked)} בדיקות ב-30 יום, רק ${useful} מהן מצאו משהו חדש (${ratio < 0.01 ? (ratio * 100).toFixed(1) : Math.round(ratio * 100)}%).${r.ran30 > checked ? ` ההפעלות של המתזמן: ${fmtInt(r.ran30)}.` : ''}`, proposal: `לעבור ל"${cadenceHuman(next)}".`, saveUsd: p.saving, saveTokens: a && a.last30.tokens > 0 && p.saving != null && cost30 > 0 ? Math.round(a.last30.tokens * (p.saving / cost30)) : null, risk: j.critical ? 'תהליך קריטי: עיכוב בזיהוי פריטים חדשים עד ההפעלה הבאה.' : 'פריטים חדשים יטופלו מאוחר יותר.', confidence: 'measured', basis: 'ספירת הפעלות ותוצאות ב-30 הימים האחרונים', action: { kind: 'cadence', cadence: next } })
        }
      }
    }
    // D. a cheaper model (the same advice the table's "recommended model" column shows)
    const adv = modelAdvice(j, a)
    if (a && adv.to && adv.measured && adv.save > 0.05) {
      const nowText = adv.now.slice(0, 3).map((x) => `${ltr(modelLabel(x.model))} ${Math.round(x.share * 100)}%`).join(' · ')
      out.push({ id: `model:${j.id}`, job: j.id, type: 'model', title: `מודל זול יותר: ${j.name}`, problem: `${fmtInt(calls30)} קריאות ב-30 יום. לפי מודל: ${nowText}.`, proposal: `לעבור ל-${ltr(modelLabel(adv.to))} (${ltr(adv.to)}). ${adv.why}.`, saveUsd: adv.save, saveTokens: null, risk: 'ירידה אפשרית באיכות במקרים מורכבים. כדאי לבדוק על כמה דוגמאות לפני מעבר מלא.', confidence: 'estimate', basis: 'אותם טוקנים שנמדדו, לפי מחירון המודל המומלץ', action: { kind: 'note', text: sub ? `לבחור ${ltr(modelLabel(adv.to))} באפליקציית Claude (בשיחה או במשימה המתוזמנת)` : `להחליף מודל ל-${ltr(adv.to)} (משתנה סביבה או קוד)` } })
    }
    // E/F. long prompts / large context
    if (a && calls30 >= 5) {
      const avgIn = (a.last30.inTok + a.last30.cacheRead) / Math.max(1, a.last30.calls)
      const cachedShare = a.last30.inTok + a.last30.cacheRead > 0 ? a.last30.cacheRead / (a.last30.inTok + a.last30.cacheRead) : 0
      if (avgIn > 20_000 && cost30 > 0.2) {
        out.push({ id: `ctx:${j.id}`, job: j.id, type: 'context', title: `קונטקסט ארוך: ${j.name}`, problem: `כל קריאה שולחת בממוצע ${fmtInt(avgIn)} טוקנים של קלט${cachedShare > 0.5 ? ` (${Math.round(cachedShare * 100)}% מהמטמון)` : ''}.`, proposal: sub ? `שיחות ארוכות שולחות את כל ההיסטוריה בכל תשובה. לפתוח שיחה חדשה לכל משימה (הפקודה ${ltr('/clear')}), לקצר את ${ltr('CLAUDE.md')} ולתת למשימה המתוזמנת הוראה ממוקדת.` : cachedShare > 0.5 ? 'רוב הקלט כבר מגיע מהמטמון. אפשר לקצר את ההיסטוריה שנשלחת בכל קריאה (לשמור רק את 10 התורות האחרונות או סיכום).' : 'לשמור את ההוראות הקבועות כ-system prompt עם cache_control, ולשלוח רק את מה שהשתנה.', saveUsd: round4(cost30 * (cachedShare > 0.5 ? 0.2 : 0.4)), saveTokens: Math.round(cachedShare > 0.5 ? (a.last30.inTok + a.last30.cacheRead) * 0.2 : a.last30.inTok * 0.4), risk: 'נמוך, אם שומרים את ההוראות והדוגמאות החשובות.', confidence: 'estimate', basis: 'ממוצע טוקני הקלט שנמדד; החיסכון הוא הערכה', action: { kind: 'note', text: 'לקצר קונטקסט / להפעיל prompt caching' } })
      }
    }
    // C. the same request again and again
    const ph = prompts[j.id]
    if (ph && ph.repeats >= 5) {
      const share = ph.repeats / Math.max(1, ph.total)
      out.push({ id: `cache:${j.id}`, job: j.id, type: 'cache', title: `תשובות חוזרות: ${j.name}`, problem: `${ph.repeats} מתוך ${ph.total} הקריאות ב-30 יום שלחו בקשה זהה לקודמת.`, proposal: 'לשמור את התשובה (לפי hash של הבקשה) ולהחזיר אותה במקום קריאה חדשה, למשך יום.', saveUsd: round4(cost30 * share), saveTokens: a ? Math.round(a.last30.tokens * share) : null, risk: 'תשובה ישנה אם המידע שמאחורי הבקשה השתנה.', confidence: 'measured', basis: 'השוואת hash של הבקשות', action: { kind: 'note', text: 'להוסיף מטמון תשובות' } })
    }
    // G. batch: many small calls inside one run
    if (!sub && a && r.ran30 > 0 && calls30 / r.ran30 >= 8 && a.last30.calls && (a.last30.inTok / a.last30.calls) < 3000 && cost30 > 0.1) {
      out.push({ id: `batch:${j.id}`, job: j.id, type: 'batch', title: `עיבוד מרוכז: ${j.name}`, problem: `${Math.round(calls30 / r.ran30)} קריאות קטנות בכל הפעלה.`, proposal: 'לאחד פריטים לקריאה אחת (או Message Batches API, 50% הנחה למשימות שלא דחופות).', saveUsd: round4(cost30 * 0.3), saveTokens: null, risk: 'תוצאה מגיעה מאוחר יותר; שגיאה בקריאה אחת משפיעה על כמה פריטים.', confidence: 'estimate', basis: 'מספר הקריאות להפעלה שנמדד', action: { kind: 'note', text: 'לאחד קריאות / Batch API' } })
    }
    // stop: an automatic job that costs and produced nothing in 30 days
    if (auto && !j.critical && cost30 > 0.05 && r.ran30 >= 4 && r.effect30 != null && (r.withEffect30 || 0) === 0) {
      out.push({ id: `stop:${j.id}`, job: j.id, type: 'stop', title: `להשהות: ${j.name}`, problem: `${r.ran30} הפעלות ו-${fmtUsd(cost30)} ב-30 יום, בלי אף תוצאה שנרשמה.`, proposal: 'להשהות עד החלטה חדשה.', saveUsd: round4(cost30), saveTokens: a ? a.last30.tokens : null, risk: 'הפעולה לא תרוץ עד שתופעל מחדש.', confidence: 'measured', basis: 'הפעלות ותוצאות ב-30 יום', action: { kind: 'status', status: 'paused' } })
    }
    for (let i = n0; i < out.length; i++) out[i].sub = sub
  }
  // B. duplicates: two active jobs on the same provider, project and schedule
  const seen = {}
  for (const j of jobs.filter((x) => x.status === 'active' && x.trigger_schedule && x.provider)) {
    const k = `${j.project}|${j.provider}|${cronRunsPerMonth(j.trigger_schedule)}|${j.kind}`
    ;(seen[k] = seen[k] || []).push(j)
  }
  for (const group of Object.values(seen)) {
    if (group.length < 2 || group.length > 6) continue
    const cost = group.reduce((s, j) => s + (agg.jobs[j.id]?.last30.cost || 0), 0)
    if (cost < 0.05) continue
    out.push({ id: `dup:${group.map((j) => j.id).join('+')}`, job: group[0].id, type: 'duplicate', title: `פעולות מקבילות: ${group.map((j) => j.name).join(' · ')}`, problem: `${group.length} פעולות באותו פרויקט, אותו ספק ואותה תדירות.`, proposal: 'לבדוק אם אפשר לאחד אותן להפעלה אחת שמשתפת את אותו קונטקסט (פרומפט משותף במטמון).', saveUsd: round4(cost * 0.2), saveTokens: null, risk: 'דורש שינוי קוד; כל פעולה כותבת היום לתיקייה אחרת.', confidence: 'estimate', basis: 'השוואת לוחות זמנים וספקים', action: { kind: 'note', text: 'לאחד פעולות' } })
  }
  return out.sort((a, b) => (b.saveUsd || 0) - (a.saveUsd || 0))
}

function suggestCadence(j, ran30) {
  const per = ran30 || cronRunsPerMonth(j.trigger_schedule)   // what really ran, not what the trigger allows
  if (per >= 8000) return { mode: 'every', hours: 0.25 }   // every minute → every 15 minutes
  if (per >= 700) return { mode: 'every', hours: 3 }
  if (per >= 60) return { mode: 'daily', hour: 7 }
  if (per >= 25) return { mode: 'weekly', days: [0, 3], hour: 7 }
  if (per >= 4) return { mode: 'weekly', days: [0], hour: 7 }
  return null
}

/* ---------------- formatting ---------------- */
export const fmtUsd = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v) >= 100 ? `$${Math.round(v).toLocaleString('en-US')}` : Number(v) >= 1 ? `$${Number(v).toFixed(2)}` : Number(v) === 0 ? '$0' : `$${Number(v).toFixed(Number(v) < 0.01 ? 4 : 3)}`)
export const fmtInt = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v) >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M` : Number(v) >= 1e4 ? `${Math.round(v / 1e3)}K` : Math.round(v).toLocaleString('en-US'))
function fmtWait(ms) { const m = Math.ceil(ms / 60_000); return m < 60 ? `${m} דק׳` : m < 48 * 60 ? `${Math.round(m / 60)} שע׳` : `${Math.round(m / 1440)} ימים` }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0 }
function round6(n) { return Math.round(n * 1e6) / 1e6 }
function round4(n) { return n == null || !Number.isFinite(n) ? null : Math.round(n * 1e4) / 1e4 }
function clampInt(v, a, b, d) { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d }
function clampNum(v, a, b, d) { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d }

/* ---------------- calls, use and money per project ---------------- */
/** the project a Claude Code folder belongs to. A folder that is not here is shown under its own name */
export const FOLDER_PROJECT = {
  'afik-hanahal': 'אפיק הנחל',
  'kurkoos-group': 'אתר קורקוס',
  'kurkoos-ai-control': 'מרכז הבקרה של AI',
  'budget-app-base44-source': 'מרכז הבקרה של AI',
  's-HP-Desktop-Downloads------------------': 'עריכת וידאו',
  'OpenMontage-main': 'עריכת וידאו',
  'instagram-dm-template-main-instagram-dm-template-main': 'הודעות אינסטגרם',
  scratch: 'שיחות כלליות',
}
/**
 * Anthropic's bill (server/_ai-billing.js) against what our code measured of the Claude API.
 * gap = billed and not measured: money spent somewhere that does not report here. The bill arrives some hours late, so it can
 * be below what was measured since; then there is no gap to show, and the totals keep the higher of the two.
 * Changes agg.total, so that the budget, the alerts and the forecast all work with the real money.
 */
export function withBill(agg, bill, claude) {
  if (bill?.status !== 'ok') return bill || { status: 'off' }
  const periods = {}
  for (const p of ['today', 'week', 'month']) {
    const b = bill.periods[p]; const measured = round4(num(claude[p]?.cost))
    periods[p] = b ? { ...b, measured, gap: round4(Math.max(0, b.usd - measured)) } : null
    if (b) agg.total[p].cost = round4(agg.total[p].cost - measured + Math.max(measured, b.usd))
  }
  return { ...bill, periods: { ...bill.periods, ...periods } }
}

/** which project an API key belongs to, by the name it has in the Anthropic console. A key that is not here goes by its own name */
/* the spans a bill is read for. today / week / month feed the budget; day / last7 / month / prev are what the bill table shows */
export const BILL_IDS = ['today', 'week', 'month', 'day', 'last7', 'prev']
export const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10)
/** first and last date of every span. `to`: the last date with data; `partial`: that date was not over when the data was taken */
export function billDates(now = Date.now(), to = null, partial = true) {
  const p = israelParts(now), end = to || p.date, full = partial ? addDays(end, -1) : end
  const first = `${p.month}-01`, prevEnd = addDays(first, -1)
  return { today: [p.date, p.date], week: [addDays(p.date, -p.dow), p.date], month: [first, p.date], day: [full, full], last7: [addDays(end, -6), end], prev: [`${prevEnd.slice(0, 7)}-01`, prevEnd] }
}

/* ---- the cost file the owner downloads from Anthropic's Cost page. Its columns are not documented, so they are found by name,
   and the screen shows the sum it read before anything is saved ---- */
const modelId = (v) => {
  const m = String(v || '').trim().toLowerCase().replace(/[\s._]+/g, '-').replace(/-\d{8}$/, '')
  return !m ? null : m.startsWith('claude-') ? m : /^(opus|sonnet|haiku|fable|mythos)-/.test(m) ? `claude-${m}` : m
}
const kindOf = (v) => { const t = String(v || '').toLowerCase(); return /search/.test(t) ? 'search' : /no_?cache|uncached/.test(t) ? 'in' : /cache.*read|cache.*hit/.test(t) ? 'cache_read' : /cache/.test(t) ? 'cache_write' : /output/.test(t) ? 'out' : /input/.test(t) ? 'in' : null }
const usdOf = (v) => { const t = String(v ?? '').replace(/[$,\s]/g, ''); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null }
const dateOf = (v) => {
  const t = String(v || '').trim(), iso = /^(\d{4}-\d{2}-\d{2})/.exec(t)
  if (iso) return iso[1]
  const d = /[a-z]{3}/i.test(t) && /\d{4}/.test(t) ? new Date(`${t.replace(/ UTC$/, '')} UTC`) : null
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null
}
function csvRows(text) {
  const src = String(text || '').replace(/^\uFEFF/, ''), head = src.split('\n', 1)[0]
  const sep = [',', '\t', ';'].sort((a, b) => head.split(b).length - head.split(a).length)[0]
  const rows = []; let row = [], cell = '', quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) { if (ch !== '"') cell += ch; else if (src[i + 1] === '"') { cell += '"'; i++ } else quoted = false } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' } else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = '' } else cell += ch
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}
/** the file → { rows: [[date, key, model, kind, usd]], from, to, total, hasKeys } or { error: 'empty' | 'columns' | 'dates', headers } */
export function parseCostFile(text) {
  const [head, ...body] = csvRows(text)
  if (!head || !body.length) return { error: 'empty' }
  const h = head.map((x) => x.trim().toLowerCase().replace(/[\s-]+/g, '_'))
  const col = (...tests) => { for (const re of tests) { const i = h.findIndex((x) => re.test(x) && !/list/.test(x)); if (i >= 0) return i } return -1 }
  const cDate = col(/date/, /^day/, /starting_at/, /^time/)
  if (cDate < 0) return { error: 'columns', headers: head }
  const cUsd = col(/^cost_usd$/, /^(total_)?cost(_\(?(usd|\$)\)?)?$/, /cost.*usd|usd.*cost/, /^amount/, /^cost_(?!type)/)
  const cKey = col(/api_key(_name)?$/, /api_key/), cModel = col(/^model/), cKind = col(/token_type/), cType = col(/cost_type|usage_type/)
  const cents = cUsd >= 0 && /cent/.test(h[cUsd]) ? 100 : 1
  const sums = {}
  let bad = 0
  const put = (d, k, m, t, usd) => { const id = JSON.stringify([d, k || null, m || null, t || null]); sums[id] = (sums[id] || 0) + usd }
  for (const r of body) {
    const d = dateOf(r[cDate])
    if (!d) { bad++; continue }   // a "Total" line, for one
    if (cUsd >= 0) {
      const usd = usdOf(r[cUsd]); if (usd == null) { bad++; continue }
      const kind = kindOf(r[cKind]) || kindOf(r[cType])
      put(d, r[cKey]?.trim(), kind === 'search' ? null : modelId(r[cModel]), kind, usd / cents)
    } else {   // one column per model or per key
      head.forEach((name, i) => {
        const usd = i === cDate || /total|list/i.test(name) ? null : usdOf(r[i])
        if (usd == null) return
        if (/search/i.test(name)) put(d, null, null, 'search', usd)
        else if (/claude-|opus|sonnet|haiku|fable|mythos/i.test(name)) put(d, null, modelId(name), null, usd)
        else put(d, name.trim(), null, null, usd)
      })
    }
  }
  const rows = Object.entries(sums).filter(([, usd]) => usd > 0).map(([id, usd]) => [...JSON.parse(id), Math.round(usd * 1e6) / 1e6]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  if (!rows.length) return { error: bad ? 'dates' : 'columns', headers: head }
  return { rows, from: rows[0][0], to: rows[rows.length - 1][0], total: round4(rows.reduce((a, r) => a + r[4], 0)), hasKeys: rows.some((r) => r[1]) }
}
/** a new file over the one kept: its days replace the same days, older days stay (100 days) */
export function mergeCostFile(old, rows, at) {
  const from = rows[0][0], to = rows[rows.length - 1][0], floor = addDays(to, -100)
  const all = [...(old?.rows || []).filter((r) => (r[0] < from || r[0] > to) && r[0] >= floor), ...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const last = all[all.length - 1][0]
  return { at: last > to ? old.at : at, from: all[0][0], to: last, rows: all }
}
/** the kept file → the same shape the server reads from Anthropic. A span the file does not reach is null, one it reaches in part says since when */
export function importedBill(imp, now = Date.now()) {
  if (!imp?.rows?.length) return null
  const ranges = billDates(now, imp.to, israelParts(Date.parse(imp.at)).date <= imp.to)
  const periods = {}, keys = {}, days = {}
  for (const p of BILL_IDS) {
    const [a, b] = ranges[p]
    if (imp.to < a || imp.from > b) { periods[p] = null; continue }
    periods[p] = { usd: 0, requests: null, ...(imp.from > a && { since: imp.from }) }
    for (const [d, key, model, kind, usd] of imp.rows) {
      if (d < a || d > b) continue
      periods[p].usd = round4(periods[p].usd + usd)
      const row = keys[key || ''] || (keys[key || ''] = { id: key || '', name: key, workspace: null })
      const c = row[p] || (row[p] = { usd: 0, models: {}, kinds: {} })
      c.usd = round4(c.usd + usd)
      const m = model || (kind === 'search' ? 'web_search' : null)
      if (m) (c.models[m] = c.models[m] || { usd: 0 }).usd += usd
      if (kind) c.kinds[kind] = (c.kinds[kind] || 0) + usd
    }
  }
  for (const [d, , , , usd] of imp.rows) if (d >= ranges.month[0]) days[d] = round4((days[d] || 0) + usd)
  return { status: 'ok', source: 'import', refreshedAt: imp.at, from: imp.from, to: imp.to, ranges, periods, days, keys: Object.values(keys) }
}
/* the newer model of the same family, when it is also cheaper */
const NEWER = { 'claude-haiku-4-5': 'claude-haiku-5-5', 'claude-sonnet-4-6': 'claude-sonnet-5-5', 'claude-opus-5': 'claude-opus-5-5', 'claude-opus-4-8': 'claude-opus-5-5', 'claude-opus-4-7': 'claude-opus-5-5', 'claude-opus-4-6': 'claude-opus-5-5', 'claude-fable-5-1': 'claude-fable-5-2', 'claude-fable-5': 'claude-fable-5-2' }
const KEY_PROJECT = [[/solaya/i, 'סולאיה'], [/afik|אפיק/i, 'אפיק הנחל'], [/article|yazamut/i, 'מאמרים'], [/מנוע התוכן/, 'אתר קורקוס ומנוע התוכן'], [/^claude_code/i, 'Claude Code']]
export const keyProject = (name) => (name ? KEY_PROJECT.find(([re]) => re.test(name))?.[1] || name : 'לא משויך למפתח')
const addModels = (into, models) => {
  for (const [name, v] of Object.entries(models || {})) {
    const m = into[name] || (into[name] = { calls: 0, usd: 0, in: 0, out: 0, cache_read: 0, cache_write: 0 })
    for (const f of Object.keys(m)) m[f] += num(v[f])
  }
}
/** a project on the bill → does a project of ours (jobs) belong to it? The site's own systems share one key */
export function inBillProject(project, ours) {
  if (project === 'אפיק הנחל') return /^אפיק/.test(ours)
  if (project === 'אתר קורקוס ומנוע התוכן') return ['אדמין האתר', 'הנהלת חשבונות', 'מנוע התוכן', 'ניהול תקציב', 'הצעות מחיר'].includes(ours)
  return project === ours
}
/** the Claude API money of this month: from Anthropic, or as copied by hand this month, or null when nobody knows */
export function monthSpend(billing, manual, now = Date.now()) {
  if (billing?.status === 'ok' && billing.periods.month) return { usd: billing.periods.month.usd, from: billing.source === 'import' ? 'import' : 'anthropic', at: billing.refreshedAt, to: billing.to }
  if (manual?.month === israelParts(now).month && manual.rows?.length) return { usd: round4(manual.rows.reduce((a, r) => a + num(r.usd), 0)), from: 'manual', at: manual.at, rows: manual.rows }
  return null
}
/** the bill's keys → one row per project, the biggest of the month first: { project, keys: [names], today, week, month } in dollars */
export function billRows(keys = []) {
  const m = {}
  for (const k of keys) {
    const project = keyProject(k.name)
    const r = m[project] || (m[project] = { project, keys: [], ...Object.fromEntries(BILL_IDS.map((p) => [p, 0])), use: Object.fromEntries(BILL_IDS.map((p) => [p, {}])), kinds: Object.fromEntries(BILL_IDS.map((p) => [p, {}])) })
    if (k.name && k.name !== project && !r.keys.includes(k.name)) r.keys.push(k.name)
    for (const p of BILL_IDS) {
      r[p] = round4(r[p] + num(k[p]?.usd)); addModels(r.use[p], k[p]?.models)
      for (const [t, usd] of Object.entries(k[p]?.kinds || {})) r.kinds[p][t] = num(r.kinds[p][t]) + usd
    }
  }
  return Object.values(m).filter((r) => BILL_IDS.some((p) => r[p] > 0)).sort((a, b) => b.month - a.month || b.prev - a.prev)
}

/** the project names the first screen shows, where the stored one is too short to understand */
const PROJECT_NAME = { SEO: 'SEO וקישורים', 'השקעות': 'IBI: תיק ודוחות' }
/** calls are recorded from this day on. Before it there is only the imported finance history, so an earlier 0 is not a real 0 */
export const MEASURED_FROM = '2026-12-22'
const NOT_BILLED = new Set(['indexnow', 'meta', 'metricool', 'green-api', 'make', 'vercel'])
/**
 * The first screen: every project that uses an API, in three parts that are never added together.
 *   paid   billed per call (Anthropic, OpenAI, Gemini)      usd = money paid
 *   plan   Claude Code work, covered by the subscription    usd = 0, value = what it would cost at API prices
 *   other  free APIs, or services with a plan of their own (IndexNow, Meta, Metricool, Green API, Make)
 * state of a row: used = has records · zero = measured, no calls · none = not measured, so unknown and never shown as 0.
 * Every row has today / week / month: { calls, atLeast, tokens, tokensUnknown, usd, value }. atLeast: some records (the
 * imported history) did not keep their number of calls; each is at least one, so the number is a minimum.
 * folders: usage by `job::folder` (server/ai-control.js), which splits the manual sessions by project.
 */
export function projectUsage({ jobs = [], usage = {}, folders = {}, fixed = [] }) {
  const P = ['today', 'week', 'month']
  const zero = () => ({ calls: 0, atLeast: false, tokens: 0, tokensUnknown: 0, usd: 0, value: 0, models: {} })
  const add = (a, u) => {
    a.calls += num(u.calls) + num(u.callsUnknown); a.atLeast = a.atLeast || num(u.callsUnknown) > 0
    a.tokens += num(u.tokens); a.tokensUnknown += num(u.tokensUnknown); a.usd += num(u.cost); a.value += num(u.sub); addModels(a.models, u.models)
  }
  const blank = () => Object.fromEntries(P.map((k) => [k, zero()]))
  // a system that never reported anything is not measured, whatever its jobs say
  const reports = new Set(jobs.filter((j) => usage[j.id]).map((j) => j.system))
  const parts = { paid: {}, plan: {}, other: {} }
  const put = (part, name0, j, name, u) => {
    const project = PROJECT_NAME[name0] || name0 || 'לא משויך'
    const r = parts[part][project] || (parts[part][project] = { project, ...blank(), items: {} })
    const state = u ? 'used' : j.monitored === 'yes' && reports.has(j.system) ? 'zero' : 'none'
    const it = r.items[j.id] || (r.items[j.id] = { id: j.id, name, provider: j.provider, state, runs: j.trigger_schedule && j.status !== 'paused' && j.status !== 'stopped' ? cronRunsPerMonth(j.trigger_schedule) : null, ...blank() })
    if (u) for (const k of P) if (u[k]) { add(r[k], u[k]); add(it[k], u[k]) }
  }
  for (const j of jobs) {
    const u = usage[j.id]
    if (j.provider === 'vercel' && !u) continue
    if (j.provider === 'claude-code') {
      const split = j.id === 'PC-CC-SESSIONS' ? Object.entries(folders).filter(([k]) => k.startsWith(`${j.id}::`)) : []
      if (split.length) for (const [k, f] of split) { const folder = k.slice(j.id.length + 2); put('plan', FOLDER_PROJECT[folder] || folder || 'ללא תיקייה', j, 'שיחות ידניות', f) }
      else if (u || j.id !== 'PC-CC-SESSIONS') put('plan', j.project, j, j.name, u)
    } else put(NOT_BILLED.has(j.provider) || (j.provider === 'google' && !j.model) ? 'other' : 'paid', j.project, j, j.name, u)
  }
  if (usage.__unassigned__) put('paid', 'לא משויך', { id: '__unassigned__' }, 'קריאות בלי שיוך', usage.__unassigned__)
  const done = (m) => {
    const rows = Object.values(m).map((r) => {
      const items = Object.values(r.items)
      const state = items.some((x) => x.state === 'used') ? 'used' : items.some((x) => x.state === 'zero') ? 'zero' : 'none'
      return { ...r, items, state, unmeasured: items.filter((x) => x.state === 'none').length }
    })
    const total = blank()
    for (const r of rows) for (const k of P) for (const f of ['calls', 'tokens', 'tokensUnknown', 'usd', 'value']) total[k][f] += r[k][f]
    for (const k of P) total[k].atLeast = rows.some((r) => r[k].atLeast)
    return { rows, total }
  }
  const subs = (fixed || []).map((f) => ({ name: f?.name || 'מנוי', project: f?.project || '', usd: Number(f?.usd) })).filter((f) => f.usd > 0)
  return { paid: done(parts.paid), plan: done(parts.plan), other: done(parts.other), fixed: { rows: subs, total: round4(subs.reduce((a, f) => a + f.usd, 0)) } }
}

/* ---- the spend calendar: any span of days, any projects. months: { 'YYYY-MM': { days: { date: { project: usd } } } } ---- */
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) }
/** the first month the calendar offers: Anthropic's report starts on 1.1.2026 and goes back about a year */
export const firstSpendMonth = (today) => { const back = addMonths(today.slice(0, 7), -11); return back < '2026-01' ? '2026-01' : back }
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400_000) + 1
export function monthsBetween(from, to) { const out = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = addMonths(m, 1)) out.push(m); return out }
/** one day of the chosen projects; nobody chosen = everybody */
export const daySpend = (day, chosen = []) => Object.entries(day || {}).reduce((a, [p, usd]) => (!chosen.length || chosen.includes(p) ? a + usd : a), 0)
/** { usd, projects } of a span. projects holds every project, chosen or not. null while a month of it is not here: a part would read as the whole */
export function spendBetween(months, from, to, chosen = []) {
  if (monthsBetween(from, to).some((m) => !months[m]?.days)) return null
  const projects = {}
  for (let d = from; d <= to; d = addDays(d, 1)) for (const [p, usd] of Object.entries(months[d.slice(0, 7)].days[d] || {})) projects[p] = (projects[p] || 0) + usd
  return { usd: daySpend(projects, chosen), projects }
}

/** the longest span whose detail is asked from Anthropic at once */
export const DETAIL_MAX_DAYS = 93
/** ai_usage_day rows of a span → what each operation used: { id: { calls, callsUnknown, tokens, usd, models: [names] } }. Subscription work is not money and is left out */
export function spendOps(rows) {
  const ops = {}
  for (const r of rows || []) {
    if (r.sub_usd != null && r.cost_usd == null) continue
    const o = ops[r.job_id || '__unassigned__'] || (ops[r.job_id || '__unassigned__'] = { calls: 0, callsUnknown: 0, tokens: 0, usd: 0, models: [] })
    o.calls += num(r.calls); o.callsUnknown += num(r.calls_unknown); o.usd += num(r.cost_usd)
    o.tokens += num(r.in_tokens) + num(r.out_tokens) + num(r.cache_read) + num(r.cache_write)
    if (r.model && !o.models.includes(r.model)) o.models.push(r.model)
  }
  return ops
}
/* one step down: a weaker model, so an idea to try and not a like-for-like change */
const LIGHTER = { fable: 'claude-opus-5-5', opus: 'claude-sonnet-5-5', sonnet: 'claude-haiku-5-5' }
/** what is left of the API credits. Anthropic has no report of the balance, so a balance read once (`c`) is the start, and every dollar
    of the bill since then is taken off it. spends: [{ at: ms, usd }] by the hour, oldest first, from a week back or from the balance, whichever is earlier; null = unknown.
    c: { at, usd: bought credits, plan: null | { left, monthly, day } } — the plan's monthly credits are spent first and start anew on that day of the month (unknown day: not renewed here, the next reading shows it).
    → { left, bought, plan, perDay, endsAt: ISO | null (not within a year at this pace) }. An estimate: the bill comes a little late */
export function creditsState(c, spends, now = Date.now()) {
  if (!c || !Number.isFinite(c.usd)) return null
  if (!spends) return { left: null, was: c.usd + num(c.plan?.left), at: c.at }
  const hour = 3600_000, day = 24 * hour, start = Date.parse(c.at)
  let bought = c.usd, plan = num(c.plan?.left)
  const take = (usd) => { const p = Math.min(Math.max(plan, 0), usd); plan -= p; bought -= usd - p }
  const renewal = (month) => { const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${month}-${String(Math.min(c.plan.day, last)).padStart(2, '0')}` }
  const renews = (a, b) => c.plan?.day > 0 && a !== b && (() => { const r = renewal(b.slice(0, 7)), q = renewal(a.slice(0, 7)); return (r > a && r <= b) || (q > a && q <= b) })()
  let date = israelParts(start).date
  const on = (t) => { const d = israelParts(t).date; if (d > date) { if (renews(date, d)) plan = num(c.plan.monthly); date = d } }
  for (const s of spends) {
    if (s.at + hour <= start) continue
    on(s.at); take(s.usd * Math.min(1, (s.at + hour - start) / hour))   // the hour the balance was read in counts in part
  }
  on(now)
  const perDay = spends.reduce((a, s) => a + (s.at >= now - 7 * day ? s.usd : 0), 0) / 7
  const out = { left: round4(plan + bought), bought: round4(bought), plan: c.plan ? round4(plan) : null, perDay: round4(perDay), endsAt: null }
  if (out.left <= 0) return { ...out, endsAt: new Date(now).toISOString() }
  if (perDay > 0) for (let i = 1; i <= 366; i++) {
    const had = plan + bought
    if (had <= perDay && !renews(date, israelParts(now + i * day).date)) { out.endsAt = new Date(now + (i - 1 + had / perDay) * day).toISOString(); break }
    take(perDay); on(now + i * day)
  }
  return out
}
/** a model and the tokens it used → the cheaper models for the same tokens: [{ to, kind: 'newer' | 'lighter', save }]. Estimates from the list prices */
export function cheaperModels(model, v) {
  const now = tokenPrice(model), base = now && costOf(model, v).usd
  if (!now || !(v.usd > 0)) return []
  const family = /^claude-([a-z]+)/.exec(now.key)?.[1]
  return [['newer', NEWER[now.key]], ['lighter', LIGHTER[family]]].flatMap(([kind, to]) => {
    const price = to && tokenPrice(to)
    // a cost file has no tokens: then the price list alone, by whichever of in / out saves less
    const part = !price ? 1 : base > 0 ? costOf(to, v).usd / base : Math.max(price.in / now.in, price.out / now.out)
    const save = v.usd * (1 - part)
    return save >= 0.005 && save / v.usd >= 0.05 ? [{ to, kind, save: round4(save) }] : []
  })
}
export const PER_MONTH = 30 / 7   // a sum of 7 days → a month at that pace
/** where money can be saved, one line per project and model, each with ONE proposal, so any set of them may be added up:
    the newer version of the same kind when there is one, else the lighter kind. Reads the last 7 days and not the month, so a
    switch already made is not proposed again. Small ones (under min dollars a month) are left out.
    → { total, options: [{ id, project, model, usd, to, kind, save }] sums of 7 days, done: [{ project, model }] spent on this month
    but not in use lately, best: [{ model, usd }] nothing cheaper is known for them } */
export function savingOptions(rows, min = 0.1) {
  const options = [], best = {}, done = []
  let total = 0
  for (const r of rows) {
    const spent = (p, model) => num(r.use?.[p]?.[model]?.usd) > 0
    const now = (model) => spent('day', model) || spent('today', model)
    for (const [model, v] of Object.entries(r.use?.last7 || {})) {
      if (!(v.usd > 0)) continue
      total += v.usd
      const next = cheaperModels(model, v)[0]
      if (!next) { best[model] = (best[model] || 0) + v.usd; continue }
      if (!now(model) && now(next.to)) { done.push({ project: r.project, model }); continue }
      if (next.save * PER_MONTH >= min) options.push({ id: `${r.project}|${model}`, project: r.project, model, usd: v.usd, ...next })
    }
    for (const [model, v] of Object.entries(r.use?.month || {})) if (v.usd >= min && !spent('last7', model) && cheaperModels(model, v).length) done.push({ project: r.project, model })
  }
  return { total, options: options.sort((a, b) => b.save - a.save), done, best: Object.entries(best).map(([model, usd]) => ({ model, usd })).sort((a, b) => b.usd - a.usd) }
}
/** the models each project still used in the last 7 days: { project: [labels] } */
export const modelsInUse = (rows) => Object.fromEntries(rows.map((r) => [r.project, Object.entries(r.use?.last7 || {}).filter(([, v]) => v.usd > 0).map(([m]) => modelLabel(m))]))
/** the hours of the day the money of a span went to: 24 sums */
export function spendHours(months, from, to, chosen = []) {
  const out = Array(24).fill(0)
  for (let d = from; d <= to; d = addDays(d, 1)) for (const [p, h] of Object.entries(months[d.slice(0, 7)]?.hours?.[d] || {})) if (!chosen.length || chosen.includes(p)) for (const [i, usd] of Object.entries(h)) out[i] += usd
  return out
}

/** Is every project that spends really reporting? Anthropic's bill, hour by hour, against the calls that reached us since the
    project was connected (at most a week back). Only whole hours the bill already covers count, so its delay is not a gap.
    months: { 'YYYY-MM': { hours } } (readSpendMonth) · rows: ai_usage rows [{ at, job_id, cost_usd }] · jobs: id → project
    → [{ project, fix, state, since, billed, reported, last }]
      ok       (nearly) all the billed money was reported      partial  some of it was not
      silent   billed, and nothing was reported                stopped  reports came and then ended while the bill went on
      quiet    nothing was billed, so there is nothing to check  unknown  the bill is not here */
export function connections({ list, months, rows, projectOf, until, now = Date.now() }) {
  const H = 3600_000, end = Math.floor(Math.min(now, until || 0) / H) * H
  return list.map(({ project, since, fix }) => {
    const start = Math.ceil(Math.max(Date.parse(since), now - 7 * 86400_000) / H) * H
    const mine = (rows || []).filter((r) => { const p = projectOf(r.job_id); return p && inBillProject(project, p) }).map((r) => ({ at: Date.parse(r.at), usd: num(r.cost_usd) }))
    const last = mine.reduce((a, r) => Math.max(a, r.at), 0)
    const out = { project, fix: fix || null, since: new Date(start).toISOString(), last: last ? new Date(last).toISOString() : null }
    if (!rows || !until) return { ...out, state: 'unknown', billed: null, reported: null }
    let billed = 0, after = 0
    for (let t = start; t < end; t += H) {
      const p = israelParts(t), m = months[p.month]
      if (!m?.hours) return { ...out, state: 'unknown', billed: null, reported: null }
      const usd = num(m.hours[p.date]?.[project]?.[p.hour])
      billed += usd; if (last && t > last) after += usd
    }
    const inside = mine.filter((r) => r.at >= start && r.at < end), reported = inside.reduce((a, r) => a + r.usd, 0)
    const state = billed < 0.0005 ? 'quiet' : !inside.length ? 'silent' : after >= 0.02 && after >= billed * 0.2 ? 'stopped' : reported >= billed * 0.9 ? 'ok' : 'partial'
    return { ...out, state, billed: round4(billed), reported: round4(reported) }
  })
}
