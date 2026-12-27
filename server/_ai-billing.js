// The real Claude API bill, read from Anthropic (docs/ai-control/README.md, "The real bill").
// GET /v1/organizations/analytics/cost, the Usage and Cost Analytics API (beta): money by API key, for everything that ran in the
// organization, whether or not our code reports it. An account without that report (404) is read from the older pair instead:
// cost_report (what was billed, per UTC day and model) and usage_report/messages (tokens per hour, key and model). Needs ANTHROPIC_ADMIN_KEY, which only an organization admin can create.
// That key can manage the whole organization, so it stays here: it is sent to api.anthropic.com alone, with GET alone, and
// neither it nor Anthropic's error text ever reaches the browser or the logs.
import { israelParts, costOf, billDates, keyProject, addMonths, addDays } from '../src/lib/aiControl/logic.js'

const API = 'https://api.anthropic.com/v1/organizations'
const HEADERS = (key, path) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', ...(path.startsWith('analytics/') && { 'anthropic-beta': 'analytics-usage-cost-2026-08-24' }) })
const HOUR = 3600_000, DAY = 24 * HOUR
const TTL_OK = 10 * 60_000, TTL_BAD = 2 * 60_000   // the bill itself moves every few hours; the screen asks every 20 seconds
const PAGES = 10

/** midnight in Israel at the start of a date, as UTC milliseconds */
export function israelMidnight(date) {
  const utc = Date.parse(`${date}T00:00:00Z`)
  for (const h of [2, 3]) { const p = israelParts(utc - h * HOUR); if (p.date === date && p.hour === 0) return utc - h * HOUR }
  return utc - 2 * HOUR
}
/** where today, this week (from Sunday) and this month begin. One request spans at most 31 days */
export function billPeriods(now = Date.now()) {
  const p = israelParts(now)
  const floor = Math.ceil((now - 31 * DAY) / HOUR) * HOUR
  const week = israelParts(israelMidnight(p.date) + 12 * HOUR - p.dow * DAY).date
  return { today: israelMidnight(p.date), week: israelMidnight(week), month: Math.max(floor, israelMidnight(`${p.month}-01`)) }
}

/** the same three, plus the spans the bill table shows: { id: [start, end | null] } */
export function billRanges(now = Date.now()) {
  const open = billPeriods(now), d = billDates(now)
  const prevEnd = israelMidnight(d.month[0])
  return { today: [open.today, null], week: [open.week, null], month: [open.month, null], day: [israelMidnight(d.day[0]), open.today], last7: [israelMidnight(d.last7[0]), null], prev: [Math.max(israelMidnight(d.prev[0]), prevEnd - 31 * DAY), prevEnd] }
}

class BillError extends Error { constructor(code, at) { super(code); this.code = code; this.at = at } }   // at: which report and which HTTP status, nothing else
async function get(path, params, key, fetchImpl) {
  const q = new URLSearchParams(params)
  let r
  try { r = await fetchImpl(`${API}/${path}?${q}`, { headers: HEADERS(key, path), signal: AbortSignal.timeout(8000) }) } catch { throw new BillError('network', `${path} -`) }
  const at = `${path} ${r.status}`
  if (r.status === 401 || r.status === 403) throw new BillError('auth', at)
  if (r.status === 404) throw new BillError('unavailable', at)
  if (r.status === 429) throw new BillError('busy', at)
  if (!r.ok) throw new BillError(`http_${r.status}`, at)
  return r.json()
}

/** every row of one period: cost per API key and workspace, in dollars */
async function periodCost(start, end, key, fetchImpl) {
  const base = [['starting_at', new Date(start).toISOString()], ...(end ? [['ending_at', new Date(end).toISOString()]] : []), ['group_by[]', 'api_key_id'], ['group_by[]', 'workspace_id'], ['limit', '1000']]
  const rows = []; let page = null, refreshedAt = null
  for (let i = 0; i < PAGES; i++) {
    const d = await get('analytics/cost', page ? [...base, ['page', page]] : base, key, fetchImpl)
    if (!Array.isArray(d.data)) throw new BillError('shape')
    refreshedAt = d.data_refreshed_at || refreshedAt
    for (const x of d.data) {
      const cents = Number(x.cost?.amount)   // a decimal string in cents, after discounts and before credits
      if (x.cost?.amount == null || !Number.isFinite(cents)) throw new BillError('shape')
      rows.push({ key: x.group?.api_key_id || null, workspace: x.group?.workspace_id || null, usd: cents / 100, requests: x.cost.requests ?? null })
    }
    if (!d.has_more) return { rows, refreshedAt }
    page = d.next_page
    if (!page) break
  }
  throw new BillError('too_many')   // a cut list would look like a small bill
}

const KIND = { uncached_input_tokens: 'in', output_tokens: 'out', cache_read_input_tokens: 'cache_read', 'cache_creation.ephemeral_5m_input_tokens': 'cache_write', 'cache_creation.ephemeral_1h_input_tokens': 'cache_write' }
/** what one period's money and tokens went to: { 'key|workspace': { models, kinds } }. Only detail under a sum that is already
    known, so a report that fails or is cut leaves it out (null) and the sums stand */
async function periodDetail(start, end, key, fetchImpl) {
  const base = [['starting_at', iso(start)], ...(end ? [['ending_at', iso(end)]] : []), ['group_by[]', 'api_key_id'], ['group_by[]', 'workspace_id'], ['group_by[]', 'model'], ['limit', '1000']]
  try {
    const [cost, usage] = await Promise.all([
      buckets('analytics/cost', [...base, ['group_by[]', 'cost_type'], ['group_by[]', 'token_type']], key, fetchImpl),
      buckets('analytics/usage', base, key, fetchImpl),
    ])
    const out = {}
    const at = (g) => { const id = `${g?.api_key_id || ''}|${g?.workspace_id || ''}`; return out[id] || (out[id] = { models: {}, kinds: {} }) }
    const model = (g) => (g?.model && g.model !== 'no-model' ? g.model : null)
    for (const x of cost) {
      const usd = Number(x.cost?.amount) / 100
      if (x.cost?.amount == null || !Number.isFinite(usd)) return null
      const d = at(x.group), kind = x.group?.cost_type === 'web_search' ? 'search' : KIND[x.group?.token_type]
      if (model(x.group)) modelOf(d, x.group.model).usd += usd
      if (kind) d.kinds[kind] = (d.kinds[kind] || 0) + usd
    }
    for (const x of usage) {
      if (!model(x.group)) continue
      const m = modelOf(at(x.group), x.group.model), u = x.usage || {}, n = (v) => Number(v) || 0
      m.in += n(u.uncached_input_tokens); m.out += n(u.output_tokens); m.cache_read += n(u.cache_read_input_tokens)
      m.cache_write += n(u.cache_creation?.ephemeral_5m_input_tokens) + n(u.cache_creation?.ephemeral_1h_input_tokens)
    }
    return out
  } catch { return null }
}

/** dollars per Israeli day of this month. Hourly rows, because Anthropic's own days are UTC days. Only for the chart: null when it fails */
async function dailyCost(start, now, key, fetchImpl) {
  try {
    const end = Math.floor(now / HOUR) * HOUR
    if (end <= start) return null
    const d = await get('analytics/cost', [['starting_at', new Date(start).toISOString()], ['ending_at', new Date(end).toISOString()], ['time_bucket_width', '1h'], ['order_by', 'time'], ['order', 'asc'], ['limit', '1000']], key, fetchImpl)
    if (!Array.isArray(d.data) || d.has_more) return null
    const days = {}
    for (const x of d.data) {
      const cents = Number(x.cost?.amount), at = Date.parse(x.starting_at)
      if (!Number.isFinite(cents) || !Number.isFinite(at)) return null
      const day = israelParts(at).date; days[day] = r4((days[day] || 0) + cents / 100)
    }
    return days
  } catch { return null }
}

/** id → name of the keys or the workspaces. Only a label: without it the id is shown */
async function names(path, params, key, fetchImpl) {
  try { return Object.fromEntries(((await get(path, [['limit', '1000'], ...params], key, fetchImpl)).data || []).map((x) => [x.id, x.name])) } catch { return {} }
}

/** every bucket of an older report, all pages */
async function buckets(path, params, key, fetchImpl) {
  const out = []; let page = null
  for (let i = 0; i < PAGES; i++) {
    const d = await get(path, page ? [...params, ['page', page]] : params, key, fetchImpl)
    if (!Array.isArray(d.data)) throw new BillError('shape')
    out.push(...d.data)
    if (!d.has_more) return out
    page = d.next_page
    if (!page) break
  }
  throw new BillError('too_many')
}
const iso = (t) => new Date(t).toISOString()
/** the older reports → { items: [{ at, key, usd }], through, billedUntil, unpriced }.
    cost_report has the money but no keys and only whole UTC days; usage_report has the keys and the hours but no money. So each
    billed day and model is divided between its keys and hours by what their tokens cost at list price, and the last hours, which
    are not billed yet, stand at list price. */
async function olderReports(start, now, key, fetchImpl) {
  const from = Math.floor(start / DAY) * DAY
  const end = Math.floor(now / HOUR) * HOUR
  const weeks = []
  for (let t = from; t < end; t += 7 * DAY) weeks.push([t, Math.min(end, t + 7 * DAY)])
  const [use, cost] = await Promise.allSettled([
    Promise.all(weeks.map(([a, b]) => buckets('usage_report/messages', [['starting_at', iso(a)], ['ending_at', iso(b)], ['bucket_width', '1h'], ['group_by[]', 'api_key_id'], ['group_by[]', 'model'], ['group_by[]', 'service_tier'], ['limit', '168']], key, fetchImpl))).then((x) => x.flat()),
    buckets('cost_report', [['starting_at', iso(from)], ['ending_at', iso(Math.ceil(now / DAY) * DAY)], ['bucket_width', '1d'], ['group_by[]', 'description'], ['limit', '31']], key, fetchImpl),
  ])
  if (use.status === 'rejected' && cost.status === 'rejected') throw use.reason
  const used = [], unpriced = new Set()   // one row per hour, key and model
  let through = null
  for (const b of use.value || []) {
    const at = Date.parse(b.starting_at)
    through = Math.max(through || 0, Date.parse(b.ending_at))
    for (const r of b.results || []) {
      const long = Number(r.cache_creation?.ephemeral_1h_input_tokens) || 0, short = Number(r.cache_creation?.ephemeral_5m_input_tokens) || 0
      // an hour-long cache write costs 2x the input price and costOf counts writes at 1.25x
      const usage = { input_tokens: r.uncached_input_tokens, output_tokens: r.output_tokens, cache_read_input_tokens: r.cache_read_input_tokens, cache_creation_input_tokens: short + long * 1.6 }
      const usd = costOf(r.model, usage).usd
      const tokens = Object.values(usage).reduce((a, n) => a + (Number(n) || 0), 0), searches = Number(r.server_tool_use?.web_search_requests) || 0
      if (tokens || searches) used.push({ at, day: Math.floor(at / DAY), key: r.api_key_id || null, model: r.model || null, usd: usd == null ? null : usd * (r.service_tier === 'batch' ? 0.5 : 1), tokens, searches, use: { in: Number(usage.input_tokens) || 0, out: Number(usage.output_tokens) || 0, cache_read: Number(usage.cache_read_input_tokens) || 0, cache_write: short + long } })
    }
  }
  const items = []
  const share = (usd, rows, weight) => {   // usd divided between rows; nothing to divide by → no key, in the middle of its day
    const sum = rows.reduce((a, r) => a + weight(r), 0)
    if (!(sum > 0)) return false
    for (const r of rows) items.push({ at: r.at, key: r.key, model: r.model, usd: usd * weight(r) / sum })
    return true
  }
  const days = (cost.value || []).filter((b) => b.results?.length).map((b) => Math.floor(Date.parse(b.starting_at) / DAY)).sort((a, b) => a - b)
  const lastDay = days[days.length - 1] ?? -1   // Anthropic: the most recent day can be incomplete
  const settled = new Set()
  for (const b of cost.value || []) {
    const day = Math.floor(Date.parse(b.starting_at) / DAY)
    const byModel = {}
    for (const r of b.results || []) {
      const cents = Number(r.amount)
      if (r.amount == null || !Number.isFinite(cents)) throw new BillError('shape')
      const k = r.cost_type === 'web_search' ? 'search' : r.model ? `m:${r.model}` : 'rest'
      byModel[k] = (byModel[k] || 0) + cents / 100
    }
    const today = used.filter((r) => r.day === day)
    for (const [k, usd] of Object.entries(byModel)) {
      const rows = k === 'search' ? today.filter((r) => r.searches) : k === 'rest' ? [] : today.filter((r) => `m:${r.model}` === k)
      const listed = rows.reduce((a, r) => a + (r.usd || 0), 0)
      const real = k !== 'search' && day === lastDay ? Math.max(usd, listed) : usd
      const weight = k === 'search' ? (r) => r.searches : rows.some((r) => r.usd == null) ? (r) => r.tokens : (r) => r.usd
      if (!share(real, rows, weight)) items.push({ at: (day + 0.5) * DAY, key: null, usd: real })
      settled.add(`${day}|${k}`)
    }
  }
  for (const r of used) {
    if (r.day < lastDay || settled.has(`${r.day}|m:${r.model}`)) continue
    if (r.usd == null) unpriced.add(r.model || '?')
    else items.push({ at: r.at, key: r.key, model: r.model, usd: r.usd })
  }
  return { items, used, through, billedUntil: lastDay < 0 ? null : iso(lastDay * DAY), unpriced: [...unpriced] }
}
const modelOf = (c, model) => { c.models = c.models || {}; return c.models[model] || (c.models[model] = { usd: 0, in: 0, out: 0, cache_read: 0, cache_write: 0 }) }
async function readOlder(k, now, ranges, fetchImpl) {
  const from = Object.fromEntries(Object.entries(ranges).map(([p, [a]]) => [p, a]))
  const inside = (t, p) => t >= from[p] && (!ranges[p][1] || t < ranges[p][1])
  const [d, keyNames] = await Promise.all([olderReports(Math.min(...Object.values(ranges).map(([a]) => a)), now, k, fetchImpl), names('api_keys', [], k, fetchImpl)])
  const periods = {}, keys = {}, days = {}
  for (const p of Object.keys(from)) {
    // without the hourly report, only the days that were billed are known
    periods[p] = now - from[p] >= HOUR && (d.through ? d.through > from[p] : d.billedUntil && Date.parse(d.billedUntil) + DAY > from[p]) ? { usd: 0, requests: null } : null
    if (!periods[p]) continue
    for (const x of d.items) {
      if (!inside(x.at, p)) continue
      periods[p].usd += x.usd
      const id = x.key || ''
      const row = keys[id] || (keys[id] = { id, name: x.key ? keyNames[x.key] || x.key : null, workspace: null })
      const c = row[p] || (row[p] = { usd: 0, requests: null }); c.usd += x.usd
      if (x.model) modelOf(c, x.model).usd += x.usd
    }
    for (const u of d.used) {   // what the tokens of the key were, for the project's detail
      const c = inside(u.at, p) && u.model && keys[u.key || '']?.[p]
      if (c) { const m = modelOf(c, u.model); for (const f of ['in', 'out', 'cache_read', 'cache_write']) m[f] += u.use[f] }
    }
    periods[p].usd = r4(periods[p].usd)
  }
  for (const row of Object.values(keys)) for (const p of Object.keys(from)) if (row[p]) row[p].usd = r4(row[p].usd)
  for (const x of d.items) if (x.at >= from.month) { const day = israelParts(x.at).date; days[day] = r4((days[day] || 0) + x.usd) }
  return { status: 'ok', source: 'older', ranges: billDates(now), refreshedAt: d.through ? iso(d.through) : d.billedUntil, billedUntil: d.billedUntil, unpriced: d.unpriced, periods, days, keys: Object.values(keys) }
}

const r4 = (n) => Math.round(n * 1e4) / 1e4
/** { status: 'off' } · { status: 'error', code } · { status: 'ok', refreshedAt, periods: { today, week, month }, days, keys }. A period is null while Anthropic has no data for it yet */
export async function readBill({ key = process.env.ANTHROPIC_ADMIN_KEY, now = Date.now(), fetchImpl = fetch } = {}) {
  const k = String(key || '').trim()
  if (!k) return { status: 'off' }
  try {
    const ranges = billRanges(now), P = Object.keys(ranges), from = Object.fromEntries(P.map((p) => [p, ranges[p][0]]))
    const [costs, keyNames, spaceNames, days, detail] = await Promise.all([
      Promise.all(P.map((p) => (now - from[p] < HOUR ? { rows: [], refreshedAt: null } : p === 'prev' ? periodCost(...ranges[p], k, fetchImpl).catch(() => null) : periodCost(...ranges[p], k, fetchImpl)))),
      names('api_keys', [], k, fetchImpl),
      names('workspaces', [['include_default', 'true'], ['include_archived', 'true']], k, fetchImpl),
      dailyCost(from.month, now, k, fetchImpl),
      Promise.all(P.map((p) => (['day', 'last7', 'month', 'prev'].includes(p) && now - from[p] >= HOUR ? periodDetail(...ranges[p], k, fetchImpl) : null))),   // the spans the screen shows
    ])
    const refreshedAt = costs.map((c) => c?.refreshedAt).filter(Boolean).sort().pop() || null
    const periods = {}, keys = {}
    P.forEach((p, i) => {
      const known = costs[i] && refreshedAt && Date.parse(refreshedAt) > from[p] && now - from[p] >= HOUR
      periods[p] = known ? { usd: r4(costs[i].rows.reduce((a, r) => a + r.usd, 0)), requests: costs[i].rows.reduce((a, r) => a + (r.requests || 0), 0) } : null
      if (known) for (const r of costs[i].rows) {
        const id = `${r.key || ''}|${r.workspace || ''}`
        const x = keys[id] || (keys[id] = { id, name: r.key ? keyNames[r.key] || r.key : null, workspace: spaceNames[r.workspace] || null })
        const c = x[p] || (x[p] = { usd: 0, requests: 0 })
        c.usd = r4(c.usd + r.usd); c.requests += r.requests || 0
        if (detail[i]?.[id]) Object.assign(c, detail[i][id])
      }
    })
    return { status: 'ok', refreshedAt, ranges: billDates(now), periods, days, keys: Object.values(keys) }
  } catch (e) {
    if (!(e instanceof BillError)) return { status: 'error', code: 'unknown' }
    if (['network', 'busy'].includes(e.code)) return { status: 'error', code: e.code }
    try { return await readOlder(k, now, billRanges(now), fetchImpl) } catch (e2) {
      const known = e2 instanceof BillError
      return { status: 'error', code: known ? e2.code : 'unknown', tried: [e.at, known && e2.at].filter(Boolean) }
    }
  }
}

let cache = null
/** readBill, kept for a few minutes; calls that arrive together share one read */
export function bill(now = Date.now()) {
  if (cache && now < cache.until) return cache.value
  const mine = { until: now + TTL_OK, value: readBill({ now }) }
  cache = mine
  mine.value.then((v) => { if (v.status !== 'ok') mine.until = now + TTL_BAD })
  return mine.value
}

/** every hour of spend since a moment, oldest first: [{ at, usd }]. null when a month did not arrive: a part would make the balance look bigger */
export async function spendSince(from, now = Date.now(), load = spendMonth) {
  const months = []
  for (let m = israelParts(from).month; m <= israelParts(now).month && months.length < 14; m = addMonths(m, 1)) months.push(m)
  const got = await Promise.all(months.map((m) => load(m, now)))
  if (got.some((x) => x.status !== 'ok')) return null
  return got.flatMap((x) => Object.entries(x.hours || {}).flatMap(([date, projects]) => {
    const by = {}
    for (const h of Object.values(projects)) for (const [hour, usd] of Object.entries(h)) by[hour] = (by[hour] || 0) + usd
    return Object.entries(by).map(([hour, usd]) => ({ at: israelMidnight(date) + hour * HOUR, usd }))
  })).sort((a, b) => a.at - b.at)
}

/** the spend calendar: one Israeli month → { status, month, days: { date: { project: usd } } }.
    Hourly rows, because Anthropic's days are UTC days. In two halves: a month with a clock change can pass the 31 days one request may span */
export async function readSpendMonth({ month, key = process.env.ANTHROPIC_ADMIN_KEY, now = Date.now(), fetchImpl = fetch }) {
  const k = String(key || '').trim()
  if (!k) return { status: 'off' }
  const start = Math.max(israelMidnight(`${month}-01`), Date.parse('2026-01-01T00:00:00Z'))   // the report has nothing earlier
  const end = Math.min(israelMidnight(`${addMonths(month, 1)}-01`), Math.floor(now / HOUR) * HOUR)
  if (end <= start) return { status: 'ok', month, days: {} }
  const mid = Math.min(end, start + 15 * DAY)
  const rows = (a, b) => (b > a ? buckets('analytics/cost', [['starting_at', iso(a)], ['ending_at', iso(b)], ['time_bucket_width', '1h'], ['group_by[]', 'api_key_id'], ['order_by', 'time'], ['order', 'asc'], ['limit', '1000']], k, fetchImpl) : [])
  try {
    // the names are not only a label here: they decide the project, so without them there is no answer
    const [list, ...parts] = await Promise.all([get('api_keys', [['limit', '1000']], k, fetchImpl), rows(start, mid), rows(mid, end)])
    const name = Object.fromEntries((list.data || []).map((x) => [x.id, x.name]))
    const days = {}, hours = {}   // hours: { date: { project: { hour: usd } } }, when in the day the money goes
    for (const x of parts.flat()) {
      const cents = Number(x.cost?.amount), at = Date.parse(x.starting_at)
      if (x.cost?.amount == null || !Number.isFinite(cents) || !Number.isFinite(at)) throw new BillError('shape')
      const id = x.group?.api_key_id, { date: day, hour } = israelParts(at), project = keyProject(id ? name[id] || id : null)
      const h = (hours[day] = hours[day] || {}), hp = (h[project] = h[project] || {}); hp[hour] = r4((hp[hour] || 0) + cents / 100)
      const d = days[day] || (days[day] = {}); d[project] = (d[project] || 0) + cents / 100
    }
    for (const d of Object.values(days)) for (const p of Object.keys(d)) d[p] = r4(d[p])
    return { status: 'ok', month, days, hours }
  } catch (e) { return { status: 'error', code: e instanceof BillError ? e.code : 'unknown' } }
}
/** what the money of any span went to → { status, projects: { name: { models: { id: { usd, requests|null, in, out, cache_read, cache_write } }, kinds } } }.
    from and to are Israeli dates, both included */
export async function readSpendDetail({ from, to, key = process.env.ANTHROPIC_ADMIN_KEY, now = Date.now(), fetchImpl = fetch }) {
  const k = String(key || '').trim()
  if (!k) return { status: 'off' }
  const start = Math.max(israelMidnight(from), Date.parse('2026-01-01T00:00:00Z'))
  const end = Math.min(israelMidnight(addDays(to, 1)), Math.floor(now / HOUR) * HOUR)
  const spans = []
  for (let t = start; t < end; t += 30 * DAY) spans.push([t, Math.min(end, t + 30 * DAY)])
  if (!spans.length) return { status: 'ok', from, to, projects: {} }
  try {
    const [list, ...parts] = await Promise.all([
      get('api_keys', [['limit', '1000']], k, fetchImpl),
      ...spans.map(async ([a, b]) => {
        const [detail, calls] = await Promise.all([
          periodDetail(a, b, k, fetchImpl),
          // apart from the detail: split by token type, one request would be counted once per type
          buckets('analytics/cost', [['starting_at', iso(a)], ['ending_at', iso(b)], ['group_by[]', 'api_key_id'], ['group_by[]', 'model'], ['limit', '1000']], k, fetchImpl).catch(() => []),
        ])
        if (!detail) throw new BillError('detail')
        return { detail, calls }
      }),
    ])
    const name = Object.fromEntries((list.data || []).map((x) => [x.id, x.name])), projects = {}
    const of = (id) => { const p = keyProject(id ? name[id] || id : null); return projects[p] || (projects[p] = { models: {}, kinds: {} }) }
    for (const { detail, calls } of parts) {
      for (const [id, d] of Object.entries(detail)) {
        const x = of(id.split('|')[0])
        for (const [m, v] of Object.entries(d.models)) { const into = modelOf(x, m); for (const f of Object.keys(v)) into[f] += v[f] }
        for (const [kind, usd] of Object.entries(d.kinds)) x.kinds[kind] = (x.kinds[kind] || 0) + usd
      }
      for (const c of calls) {
        const m = c.group?.model && of(c.group.api_key_id).models[c.group.model]
        if (m && Number.isFinite(c.cost?.requests)) m.requests = (m.requests || 0) + c.cost.requests
      }
    }
    return { status: 'ok', from, to, projects }
  } catch (e) { return { status: 'error', code: e instanceof BillError ? e.code : 'unknown' } }
}
const detailCache = new Map()
export function spendDetail(from, to, now = Date.now()) {
  const id = `${from}|${to}`, c = detailCache.get(id)
  if (c && now < c.until) return c.value
  if (detailCache.size > 100) detailCache.clear()
  const mine = { until: now + TTL_OK, value: readSpendDetail({ from, to, now }) }
  detailCache.set(id, mine)
  mine.value.then((v) => { if (v.status !== 'ok') mine.until = 0 })
  return mine.value
}
const monthCache = {}
/** readSpendMonth, kept: a closed month for hours, this month as long as the bill */
export function spendMonth(month, now = Date.now()) {
  const c = monthCache[month]
  if (c && now < c.until) return c.value
  const closed = month < israelParts(now - 2 * DAY).month   // the last days still settle after a month ends
  const mine = monthCache[month] = { until: now + (closed ? 6 * HOUR : TTL_OK), value: readSpendMonth({ month, now }) }
  mine.value.then((v) => { if (v.status !== 'ok') mine.until = 0 })
  return mine.value
}
