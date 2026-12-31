// ============================================================
// TikTok and YouTube without a Metricool API key: the narrow door the scheduled task uses, and the alert when a video did not go up.
// The task cannot run SQL on the live project, so it asks the site (docs/engine/tiktok-bridge.md):
//   POST /api/social-videos { a: 'handoff', do: 'due' }                               the videos to hand over now
//                           { a: 'handoff', do: 'done', item_id, net, id, uuid }      this one is in Metricool
//                           { a: 'handoff', do: 'fail', item_id, net, error }         Metricool refused it
// Only with AI_CONTROL_SECRET, which lives in GitHub Actions and in Vercel (.github/workflows/social-handoff.yml).
// It can touch only the TikTok or YouTube result of a Kurkoos video that is waiting: no other channel, no new row, no delete.
// ============================================================
import crypto from 'node:crypto'
import { israelDate, isoToIsrael, israelToIso } from '../src/lib/socialVideos/core.js'
import { BRIDGE_RUNS, PUB_NETS, addDays } from '../src/lib/socialVideos/schedule.js'

const MIN = 60_000, HOUR = 60 * MIN
export const AHEAD = 16 * HOUR          // one run covers what goes up until after the next one
const LEAD = 25 * MIN                   // nearer than this, the task no longer makes it in time
const OPEN = ['queued', 'partial', 'error']
const has = (r, n) => !!r.results?.[n]?.id
const iso = (t) => new Date(t).toISOString()

export const isTask = (req) => {
  const want = Buffer.from(String(process.env.AI_CONTROL_SECRET || '')), given = Buffer.from(String(req.headers?.authorization || '').replace(/^Bearer /, ''))
  return want.length >= 16 && want.length === given.length && crypto.timingSafeEqual(want, given)
}

/** the last hand over that should have run by now */
export function lastRun(now = Date.now()) {
  const today = isoToIsrael(iso(now)).slice(0, 10)
  return [addDays(today, -1), today].flatMap((d) => BRIDGE_RUNS.map((t) => Date.parse(israelToIso(`${d}T${t}`)))).filter((t) => t <= now).pop()
}

/** one line for every video and network that has to be handed over now */
export const dueNow = (rows, now = Date.now()) => rows
  .filter((r) => (r.brand || 'kurkoos') === 'kurkoos' && r.media_kind === 'video' && OPEN.includes(r.status) && Date.parse(r.at) > now + LEAD && Date.parse(r.at) <= now + AHEAD)
  .flatMap((r) => r.nets.filter((n) => (n === 'tt' || n === 'yt') && !has(r, n)).map((net) => ({ item_id: r.item_id, net, label: r.label || '', title: r.title || '', at: r.at, media_url: r.media_url, text: r.text_ig || r.text_fb || '', link: r.link || '' })))

const bad = (m, code = 400) => Object.assign(new Error(m), { code })
export async function handoff(b, db, now = Date.now()) {
  if (b.do === 'due') {
    const q = new URLSearchParams({ select: 'item_id,label,title,at,nets,status,results,brand,media_kind,media_url,text_ig,text_fb,link', brand: 'eq.kurkoos', media_kind: 'eq.video', status: `in.(${OPEN})`, order: 'at' })
    q.append('at', `gt.${iso(now + LEAD)}`); q.append('at', `lte.${iso(now + AHEAD)}`)
    return { items: dueNow(await db(`social_queue?${q}`), now) }
  }
  const net = String(b.net), id = String(b.item_id || '')
  if (!['done', 'fail'].includes(b.do) || !['tt', 'yt'].includes(net) || !/^[\w-]{3,120}$/.test(id)) throw bad('bad request')
  let value
  if (b.do === 'done') {
    if (!/^\d{1,20}$/.test(String(b.id)) || !/^-?[0-9a-f-]{8,40}$/i.test(String(b.uuid))) throw bad('bad Metricool id')
  } else {
    const why = String(b.error || '').replace(/[\u0000-\u001f<>]+/g, ' ').trim().slice(0, 160)
    if (!why) throw bad('missing reason')
    value = { error: `Metricool: ${why}` }
  }
  // the publishing server may write the row at the same moment: the change goes in only on the version that was read
  for (let i = 0; i < 3; i++) {
    const r = (await db(`social_queue?item_id=eq.${id}&brand=eq.kurkoos&media_kind=eq.video&select=item_id,at,nets,status,results,last_error,updated_at`))[0]
    if (!r || !r.nets.includes(net)) throw bad('no such video', 404)
    if (has(r, net)) return { ok: true, same: true, status: r.status }
    if (r.status === 'cancelled') throw bad('cancelled', 409)
    if (OPEN.includes(r.status)) {
      const results = { ...(r.results || {}), [net]: value || { id: String(b.id), uuid: String(b.uuid), via: 'metricool', at: r.at } }
      const all = r.nets.every((n) => results[n]?.id)
      const body = { results, updated_at: iso(Date.now()), ...(all ? { status: 'done', last_error: null } : {}) }
      const done = await db(`social_queue?item_id=eq.${id}&status=eq.${r.status}&updated_at=eq.${encodeURIComponent(r.updated_at)}`, { method: 'PATCH', body: JSON.stringify(body), headers: { Prefer: 'return=representation' } })
      if (done?.length) return { ok: true, status: done[0].status }
    }
  }
  throw bad('busy, try again', 409)
}

/* ---------- what did not go up ---------- */
/** posts: what was read on the networks now. nets: which networks answered. bridge: TikTok and YouTube go through the task */
export function missing(rows, { posts = [], nets = {}, bridge = false, now = Date.now() } = {}) {
  const run = lastRun(now), out = []
  for (const r of rows) {
    if (r.status === 'cancelled') continue
    const at = Date.parse(r.at), was = Math.max(Date.parse(r.updated_at) || 0, Date.parse(r.created_at) || 0)
    if (!(at > now - 36 * HOUR)) continue
    for (const net of r.nets || []) {
      const viaTask = bridge && (net === 'tt' || net === 'yt') && (r.brand || 'kurkoos') === 'kurkoos' && r.media_kind === 'video'
      let kind = ''
      if (!has(r, net)) {
        if (at < now - 20 * MIN) kind = 'late'
        // the hand over that had to take it is over, and there is still time to fix it
        else if (viaTask && at > now && now > run + 40 * MIN && was < run && at > run + LEAD && at <= run + AHEAD) kind = 'waiting'
      } else if ((net === 'tt' || net === 'yt') && r.results[net].via === 'metricool' && at < now - 90 * MIN && nets[net]?.ok && !posts.some((p) => p.net === net && Date.parse(p.at) > at - 30 * MIN)) kind = 'unseen'
      if (kind) out.push({ key: [r.item_id, net, iso(at), kind].join('|'), kind, net, label: r.label || 'פוסט', at: r.at, brand: r.brand })
    }
  }
  return out
}
const SAY = {
  late: ['לא עלה', 'לא לתזמן שוב לפני שבודקים שהוא לא ברשת. אפשר לבקש מ-Claude להעלות אותו.'],
  waiting: ['עוד לא נמסר ל-Metricool, ובלי זה לא יעלה', 'עוד יש זמן: מבקשים מ-Claude למסור אותו עכשיו.'],
  unseen: ['נמסר ל-Metricool, אבל לא נראה בערוץ', 'כדאי לפתוח את הערוץ ואת Metricool ולבדוק.'],
}
export function alertText(list) {
  const parts = Object.entries(SAY).flatMap(([kind, [what, todo]]) => {
    const by = new Map()
    for (const x of list) if (x.kind === kind) { const k = `${x.label}|${x.at}|${x.brand}`; if (!by.has(k)) by.set(k, { ...x, on: [] }); by.get(k).on.push(PUB_NETS[x.net]?.name || x.net) }
    return by.size ? [`*${what}:*\n${[...by.values()].slice(0, 10).map((x) => `• ${x.label}${x.brand === 'afik' ? ' (אפיק הנחל)' : ''}, ${israelDate(x.at)}: ${x.on.join(', ')}`).join('\n')}\n${todo}`] : []
  })
  return `פרסום ברשתות, קבוצת קורקוס\n\n${parts.join('\n\n')}`
}
/** SOCIAL_ALERT_TO: numbers with commas. Without it, the numbers that get the lead alerts */
async function send(text) {
  const [{ whatsappRecipients, normalizeNumber }, { sendFromOffice }] = await Promise.all([import('./_whatsapp.js'), import('./_afik-line.js')])
  const own = String(process.env.SOCIAL_ALERT_TO || '').split(',').map(normalizeNumber).filter(Boolean)
  const got = await Promise.all((own.length ? own : whatsappRecipients()).map((n) => sendFromOffice(n, text)))
  return got.some((g) => g.ok || g.error === 'timeout')       // after a timeout the message may be out: not sent twice
}
/** each problem is told once. Told: engine_docs social_sync/alerts, kept a week */
export async function alertMissing({ posts, nets, bridge, now = Date.now() }, db, tell = send) {
  const q = new URLSearchParams({ select: 'item_id,label,at,nets,status,results,brand,media_kind,created_at,updated_at', status: 'neq.cancelled' })
  q.append('at', `gte.${iso(now - 36 * HOUR)}`); q.append('at', `lte.${iso(now + AHEAD)}`)
  const [rows, memo] = await Promise.all([db(`social_queue?${q}`), db('engine_docs?collection=eq.social_sync&id=eq.alerts&select=id,data')])
  const told = memo.find((m) => m.id === 'alerts')?.data?.told || {}
  const fresh = missing(rows, { posts, nets, bridge, now }).filter((x) => !told[x.key])
  if (!fresh.length || !(await tell(alertText(fresh)))) return { missing: fresh.length, told: 0 }
  const keep = Object.fromEntries(Object.entries(told).filter(([, t]) => Date.parse(t) > now - 7 * 24 * HOUR))
  for (const x of fresh) keep[x.key] = iso(now)
  await db('engine_docs?on_conflict=collection,id', { method: 'POST', body: JSON.stringify([{ collection: 'social_sync', id: 'alerts', data: { told: keep } }]), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } })
  return { missing: fresh.length, told: fresh.length }
}
