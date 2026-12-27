// Google review requests over WhatsApp, for the admin tab "ביקורות וקישורים" (src/pages/admin/ReviewsPanel.jsx). Site staff only.
// People and the queue: engine_docs, collection `reviews` (id = the phone, `_queue` = pace and own templates). The rules are in
// src/lib/reviews/core.js. One message per tick for the whole line: a tick first moves `nextAt` with a conditional write, and only
// the one whose write succeeded may send, so two open tabs and the scheduled job can never send twice.
//   POST { type: 'list' | 'add' | 'patch' | 'remove' | 'queue' | 'cancel' | 'settings' | 'test' }   site staff
//   POST { type: 'tick' }   site staff, or scripts/review-sender.mjs with AI_CONTROL_SECRET. Its answer holds counts only: that log is public
import crypto from 'node:crypto'
import { adminUser } from './_auth.js'
import { greenAsk } from './_whatsapp.js'
import { lineVia, repliesSince, sendFromOffice } from './_afik-line.js'
import { site } from '../src/data/site.js'
import { blocked, CAPS, cleanTweak, dayOf, DEFAULT_CAP, gapMs, KINDS, nextDay, nextOpen, open, phoneOf, render, templateFor, textProblem, tweaked, wantsOut } from '../src/lib/reviews/core.js'

const COL = 'reviews', Q = '_queue', MAX = 2000
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
async function db(path, init = {}) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw new Error(`database: HTTP ${r.status}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}
const at = (id) => `engine_docs?collection=eq.${COL}&id=eq.${encodeURIComponent(id)}`
const rowsAll = () => db(`engine_docs?collection=eq.${COL}&select=id,data&limit=${MAX + 1}`)
const one = async (id) => (await db(`${at(id)}&select=data`))[0]?.data || null
const upsert = (rows, resolution = 'merge') => db('engine_docs?on_conflict=collection,id', { method: 'POST', headers: { Prefer: `resolution=${resolution}-duplicates,return=minimal` }, body: JSON.stringify(rows.map(([id, data]) => ({ collection: COL, id, data }))) })
/* a change on top of what is saved now, only while `where` still holds */
async function change(id, patch, where = '') {
  const cur = await one(id)
  if (!cur) return null
  const out = await db(`${at(id)}${where}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data: { ...cur, ...patch } }) })
  return out?.[0]?.data || null
}
async function queue() {
  const q = await one(Q)
  if (q) return q
  const fresh = { nextAt: 0, cap: DEFAULT_CAP, paused: false, templates: [], today: { d: '', n: 0 } }
  await upsert([[Q, fresh]], 'ignore')
  return (await one(Q)) || fresh
}
/* A deal of Afik Hanahal may ask for a review of that business, when its own link was set on the screen */
const urlFor = (c, q, url) => (c.kind === 'deal' && q.afikUrl ? q.afikUrl : url)
const reviewUrl = async () => { const v = (await db('site_settings?key=eq.google_review_url&select=value').catch(() => []))[0]?.value; return String(v || '').trim() || site.googleReviewUrl }
const line = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n)
const kindOf = (k) => (KINDS.some((x) => x[0] === k) ? k : 'other')

/* Who answered since their message, and who asked to stop. The messages themselves are not kept */
async function readReplies(rows) {
  const asked = rows.filter((r) => r.data.asked && !r.data.optout).sort((a, b) => String(b.data.asked).localeCompare(String(a.data.asked))).slice(0, 300)
  if (!asked.length) return
  const told = await repliesSince(Object.fromEntries(asked.map((r) => [r.id, r.data.asked])))
  if (told) {
    for (const r of asked) { const x = told[r.id]; if (x && (x.out || !r.data.replied)) await change(r.id, { replied: x.at, ...(x.out ? { optout: true, status: 'optout' } : {}) }) }
    return
  }
  const got = await greenAsk('lastIncomingMessages', null, '?minutes=1440')
  if (!Array.isArray(got)) return
  const by = new Map(rows.filter((r) => r.data.asked && !r.data.optout).map((r) => [r.id, r.data]))
  for (const m of got) {
    const phone = String(m?.chatId || '').replace(/@c\.us$/, ''), c = by.get(phone)
    if (!c || !(m.timestamp * 1000 > new Date(c.asked).getTime())) continue
    const out = wantsOut(m.textMessage || m.extendedTextMessage?.text)
    if (!out && c.replied) continue
    by.set(phone, await change(phone, { replied: new Date(m.timestamp * 1000).toISOString(), ...(out ? { optout: true, status: 'optout' } : {}) }) || c)
  }
}

/* One message to one person. The row says 'sending' first: if the server dies here it stays so, and nobody gets it twice */
async function deliver(phone, from, q) {
  const c = await change(phone, { status: 'sending' }, `&data->>status=eq.${from}`)
  if (!c) return 'gone'
  const has = await greenAsk('checkWhatsapp', { phoneNumber: Number(phone) })
  if (has && has.existsWhatsapp === false) { await change(phone, { status: 'nowa' }); return 'nowa' }
  const own = c.text ? { text: c.text } : templateFor({ ...c, phone }, c.tpl, q.templates)
  const r = await sendFromOffice(phone, render(tweaked(own.text, c.tweak), c, urlFor(c, q, await reviewUrl())))
  if (r.ok) { await change(phone, { status: 'sent', asked: new Date().toISOString(), count: (c.count || 0) + 1, sentTpl: own.id || 'own', text: null, tweak: null, error: null }); return 'sent' }
  if (r.error === 'optout') { await change(phone, { status: 'optout', optout: true }); return 'optout' }
  if (r.error === 'timeout') { await change(phone, { status: 'unclear', error: r.error }); return 'unclear' }
  if (['http_466', 'http_429', 'http_401', 'http_403', 'missing_credentials', 'network'].includes(r.error)) { await change(phone, { status: 'queued', error: r.error }); return r.error }
  await change(phone, { status: 'failed', error: r.error }); return 'failed'
}

export async function tick(now = Date.now()) {
  let q = await queue()
  const rows = (await rowsAll()).filter((r) => r.id !== Q), waiting = rows.filter((r) => r.data.status === 'queued').sort((a, b) => String(a.data.queuedAt).localeCompare(String(b.data.queuedAt)))
  const say = (state, nextAt = q.nextAt) => ({ state, nextAt, left: waiting.length })
  if (!waiting.length) return say('empty', 0)
  if (q.paused) return say('paused')
  if (!(await lineVia())) return say('no-line')
  const n = q.today?.d === dayOf(now) ? q.today.n : 0
  const wait = n >= q.cap ? nextDay(now) : !open(now) ? nextOpen(now) : q.nextAt > now ? q.nextAt : 0
  if (wait) return say('wait', wait)
  const replies = !(q.repliesAt > now - 3600e3)
  // the turn is taken here, by one caller only
  const mine = await change(Q, { nextAt: now + gapMs(), today: { d: dayOf(now), n: n + 1 }, ...(replies ? { repliesAt: now } : {}) }, `&data->>nextAt=eq.${q.nextAt}`)
  if (!mine) return say('busy', now + 30e3)
  q = mine
  if (replies) await readReplies(rows).catch(() => {})
  const result = await deliver(waiting[0].id, 'queued', q)
  if (result === 'sent') { waiting.shift(); return say('sent') }
  if (result === 'http_466' || result === 'http_429' || result === 'network') { q = await change(Q, { nextAt: now + 3600e3, today: { d: dayOf(now), n }, problem: result }) || q; return say('later') }
  if (['http_401', 'http_403', 'missing_credentials'].includes(result)) { await change(Q, { paused: true, problem: result, today: { d: dayOf(now), n } }); return say('paused') }
  waiting.shift()
  return say('skipped')
}

const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }
const isAgent = (req) => { const want = String(process.env.AI_CONTROL_SECRET || ''); return want.length >= 16 && same(String(req.headers.authorization || '').replace(/^Bearer /, ''), want) }

const ACTIONS = {
  async list() {
    const [rows, q, url, via] = await Promise.all([rowsAll(), queue(), reviewUrl(), lineVia()])
    return { people: rows.filter((r) => r.id !== Q).map((r) => ({ ...r.data, phone: r.id })), queue: q, url, via, ready: !!via }
  },
  async add({ people }) {
    const list = (Array.isArray(people) ? people : []).slice(0, 500).map((p) => ({ phone: phoneOf(p.phone) || phoneOf(`+${p.phone}`), name: line(p.name, 60), project: line(p.project, 60), kind: kindOf(p.kind), ...(p.asked ? { asked: p.asked, count: 1, status: 'sent' } : { status: 'new' }), ...(p.wrote ? { wrote: true } : {}) })).filter((p) => p.phone)
    if (!list.length) throw new Error('לא נמצא מספר תקין')
    const have = new Set((await rowsAll()).map((r) => r.id)), fresh = [...new Map(list.map((p) => [p.phone, p])).values()].filter((p) => !have.has(p.phone))
    if (have.size + fresh.length > MAX) throw new Error(`הרשימה מוגבלת ל-${MAX} אנשים`)
    // someone already on the list keeps their history
    if (fresh.length) await upsert(fresh.map(({ phone, ...d }) => [phone, { ...d, added: new Date().toISOString() }]), 'ignore')
    return { added: fresh.length, had: list.length - fresh.length }
  },
  async patch({ phone, patch = {} }) {
    const p = {}
    if ('name' in patch) p.name = line(patch.name, 60)
    if ('project' in patch) p.project = line(patch.project, 60)
    if ('kind' in patch) p.kind = kindOf(patch.kind)
    if ('wrote' in patch) p.wrote = !!patch.wrote
    if ('optout' in patch) { p.optout = !!patch.optout; const c = await one(phone); if (c && (p.optout || c.status === 'optout')) p.status = p.optout ? 'optout' : c.asked ? 'sent' : 'new' }
    if (patch.settle) p.status = 'sent'   // "it did arrive": someone looked at the chat
    if (p.status === 'sent' && patch.settle) { p.asked = new Date().toISOString(); p.count = ((await one(phone))?.count || 0) + 1 }
    if (!(await change(phone, p))) throw new Error('איש הקשר לא נמצא')
    return {}
  },
  async remove({ phone }) { if (phone === Q) throw new Error('לא נמצא'); await db(at(phone), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return {} },
  async queue({ phones, template = 'auto', text = '', tweak = null, real }) {
    if (real !== true) throw new Error('צריך לאשר שכולם הכירו את העבודה שלנו מקרוב')
    if (!(await lineVia())) throw new Error('קו הוואטסאפ לא מחובר לאתר')
    const small = cleanTweak(tweak)
    if (small?.note) { const bad = textProblem(`נשמח אם תכתבו לנו ביקורת {קישור} ${small.note}`); if (bad) throw new Error(bad) }
    if (text) { const bad = textProblem(text); if (bad) throw new Error(bad) }
    const want = new Set((Array.isArray(phones) ? phones : []).map(String)), ok = (await rowsAll()).filter((r) => r.id !== Q && want.has(r.id) && !blocked(r.data))
    const t = Date.now()
    if (ok.length) await upsert(ok.map((r, i) => [r.id, { ...r.data, status: 'queued', tpl: String(template).slice(0, 40), text: text || null, tweak: small, queuedAt: new Date(t + i).toISOString(), error: null }]))
    await change(Q, { paused: false, problem: null })
    return { queued: ok.length, skipped: want.size - ok.length }
  },
  async cancel({ phones }) {
    const only = Array.isArray(phones) ? new Set(phones.map(String)) : null, rows = (await rowsAll()).filter((r) => r.data.status === 'queued' && (!only || only.has(r.id)))
    let n = 0
    for (const r of rows) if (await change(r.id, { status: r.data.asked ? 'sent' : 'new', text: null, tweak: null }, '&data->>status=eq.queued')) n++
    return { cancelled: n }
  },
  async settings({ cap, paused, saveTemplate, removeTemplate, afikUrl }) {
    const q = await queue(), p = {}
    if (afikUrl !== undefined) { const u = String(afikUrl || '').trim(); if (u && !/^https:\/\/(g\.page\/r\/[\w-]+(\/review)?|search\.google\.com\/local\/writereview\?placeid=[\w-]+|maps\.app\.goo\.gl\/[\w-]+|share\.google\/[\w-]+)\/?$/i.test(u)) throw new Error('זה לא קישור ביקורות של גוגל'); p.afikUrl = u }
    if (cap !== undefined) p.cap = CAPS.includes(+cap) ? +cap : DEFAULT_CAP
    if (paused !== undefined) { p.paused = !!paused; p.problem = null }
    if (saveTemplate) {
      const bad = textProblem(saveTemplate.text); if (bad) throw new Error(bad)
      const id = /^own-\w+$/.test(saveTemplate.id || '') ? saveTemplate.id : `own-${Date.now().toString(36)}`
      p.templates = [...(q.templates || []).filter((t) => t.id !== id), { id, kind: 'any', label: line(saveTemplate.label, 40) || 'הנוסח שלי', text: String(saveTemplate.text).slice(0, 900) }].slice(-40)
    }
    if (removeTemplate) p.templates = (q.templates || []).filter((t) => t.id !== removeTemplate)
    return { queue: await change(Q, p) }
  },
  async test({ to, text, kind }) {
    const phone = phoneOf(to), bad = textProblem(text)
    if (!phone) throw new Error('המספר לבדיקה לא תקין')
    if (bad) throw new Error(bad)
    const r = await sendFromOffice(phone, render(text, { name: 'ישראל', project: '' }, urlFor({ kind }, await queue(), await reviewUrl())))
    if (!r.ok) throw new Error(r.error === 'optout' ? 'המספר הזה ביקש לא לקבל הודעות מהמשרד' : r.error === 'timeout' ? 'הקו לא ענה בזמן. בודקים בטלפון אם ההודעה הגיעה' : r.error === 'missing_credentials' ? 'קו הוואטסאפ לא מחובר לאתר' : 'ההודעה לא נשלחה. בודקים שהקו מחובר ב-Green API')
    return {}
  },
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  let body = req.body
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = {} } }
  body = body || {}
  if (!(body.type === 'tick' && isAgent(req)) && !(await adminUser(req))) { res.status(401).json({ error: 'unauthorized' }); return }
  try {
    if (body.type === 'tick') { res.status(200).json({ ...await tick(), line: await lineVia() }); return }
    if (!Object.hasOwn(ACTIONS, body.type)) { res.status(400).json({ error: 'פעולה לא מוכרת' }); return }
    res.status(200).json(await ACTIONS[body.type](body))
  } catch (e) { res.status(/^database/.test(e.message) ? 502 : 400).json({ error: /^database/.test(e.message) ? 'השמירה נכשלה. מנסים שוב' : String(e.message || e).slice(0, 200) }) }
}
