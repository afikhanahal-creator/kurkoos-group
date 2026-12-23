// The real Claude API bill, read from Anthropic (docs/ai-control/README.md, "The real bill").
// GET /v1/organizations/analytics/cost, the Usage and Cost Analytics API (beta): money by API key, for everything that ran in the
// organization, whether or not our code reports it. Needs ANTHROPIC_ADMIN_KEY, which only an organization admin can create.
// That key can manage the whole organization, so it stays here: it is sent to api.anthropic.com alone, with GET alone, and
// neither it nor Anthropic's error text ever reaches the browser or the logs.
import { israelParts } from '../src/lib/aiControl/logic.js'

const API = 'https://api.anthropic.com/v1/organizations'
const HEADERS = (key) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'analytics-usage-cost-2026-08-24' })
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

class BillError extends Error { constructor(code) { super(code); this.code = code } }
async function get(path, params, key, fetchImpl) {
  const q = new URLSearchParams(params)
  let r
  try { r = await fetchImpl(`${API}/${path}?${q}`, { headers: HEADERS(key), signal: AbortSignal.timeout(8000) }) } catch { throw new BillError('network') }
  if (r.status === 401 || r.status === 403) throw new BillError('auth')
  if (r.status === 404) throw new BillError('unavailable')
  if (r.status === 429) throw new BillError('busy')
  if (!r.ok) throw new BillError(`http_${r.status}`)
  return r.json()
}

/** every row of one period: cost per API key and workspace, in dollars */
async function periodCost(start, key, fetchImpl) {
  const base = [['starting_at', new Date(start).toISOString()], ['group_by[]', 'api_key_id'], ['group_by[]', 'workspace_id'], ['limit', '1000']]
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

const r4 = (n) => Math.round(n * 1e4) / 1e4
/** { status: 'off' } · { status: 'error', code } · { status: 'ok', refreshedAt, periods: { today, week, month }, days, keys }. A period is null while Anthropic has no data for it yet */
export async function readBill({ key = process.env.ANTHROPIC_ADMIN_KEY, now = Date.now(), fetchImpl = fetch } = {}) {
  const k = String(key || '').trim()
  if (!k) return { status: 'off' }
  try {
    const from = billPeriods(now), P = Object.keys(from)
    const [costs, keyNames, spaceNames, days] = await Promise.all([
      Promise.all(P.map((p) => (now - from[p] < HOUR ? { rows: [], refreshedAt: null } : periodCost(from[p], k, fetchImpl)))),
      names('api_keys', [], k, fetchImpl),
      names('workspaces', [['include_default', 'true'], ['include_archived', 'true']], k, fetchImpl),
      dailyCost(from.month, now, k, fetchImpl),
    ])
    const refreshedAt = costs.map((c) => c.refreshedAt).filter(Boolean).sort().pop() || null
    const periods = {}, keys = {}
    P.forEach((p, i) => {
      const known = refreshedAt && Date.parse(refreshedAt) > from[p] && now - from[p] >= HOUR
      periods[p] = known ? { usd: r4(costs[i].rows.reduce((a, r) => a + r.usd, 0)), requests: costs[i].rows.reduce((a, r) => a + (r.requests || 0), 0) } : null
      if (known) for (const r of costs[i].rows) {
        const id = `${r.key || ''}|${r.workspace || ''}`
        const x = keys[id] || (keys[id] = { id, name: r.key ? keyNames[r.key] || r.key : null, workspace: spaceNames[r.workspace] || null })
        const c = x[p] || (x[p] = { usd: 0, requests: 0 })
        c.usd = r4(c.usd + r.usd); c.requests += r.requests || 0
      }
    })
    return { status: 'ok', refreshedAt, periods, days, keys: Object.values(keys) }
  } catch (e) { return { status: 'error', code: e instanceof BillError ? e.code : 'unknown' } }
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
