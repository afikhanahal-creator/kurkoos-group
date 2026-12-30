// The course invites (admin tab "זימונים לקורס", src/pages/admin/CourseInvitesTab.jsx): sends the meetings with Shlomi from the
// calendar of the Afik Hanahal account, through the official Google Calendar API, so Google itself mails the invitation to the
// student and to Shlomi. Site staff only.
//   Connecting: "Sign in with Google" once, with the client the finance system already uses (GOOGLE_CLIENT_ID/SECRET) and its
//   registered return address /api/finance-oauth (api/[fn].js sends a state that starts with "cal." here). Only calendar.events
//   is asked for. The refresh token is kept encrypted in social_config (RLS on, no policies: the service role only).
//   One meeting of one student is one event, with an id made from the student's mail and the meeting's number (eventId), so a
//   second press never makes a second invite, and sending again after the date changed moves that event and tells the guests.
//   POST { type: 'status' }   { type: 'connect' }   { type: 'disconnect' }   { type: 'list', email }
//        { type: 'month', from, to }: what stands in the calendar. Our meetings with the student; of anything else only when, never what
//        { type: 'students' }   { type: 'student', student }   { type: 'forget', email }: typed once, engine_docs collection `course_students`
//        { type: 'send', invite: { i, title, details, day, time, minutes, guests } }   { type: 'cancel', email, i }
//   A meeting with Shlomi (admin tab "זימון פגישה עם שלומי", MeetTab.jsx, rules in src/lib/academy/shlomiMeet.js): in the office, a tour of a project or a
//   video call. The place is worked out here (the office, or the project's own address from the projects table), never taken from the screen.
//        { type: 'meet-send', meet: { id, kind, project, title, details, day, time, minutes, guests } }   { type: 'meet-cancel', id }
//        { type: 'people' }   { type: 'person', person }   { type: 'person-forget', email }: typed once, engine_docs collection `meet_people`
import crypto from 'node:crypto'
import { adminUser } from './_auth.js'
import { canSend, cleanStudent, COUNT, eventId, eventOf, isMail, israelToUtc, MENTOR, SENDER } from '../src/lib/academy/meetInvite.js'
import { cleanPerson, isMeetId, KINDS, MEET_TAG, meetEventOf, placeOf } from '../src/lib/academy/shlomiMeet.js'

const SCOPE = 'https://www.googleapis.com/auth/calendar.events', API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const KEY = 'google_calendar_invites', COOKIE = 'cal_state', MINUTES = 15
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const derived = (use) => crypto.createHash('sha256').update(`${use}:${secret()}`).digest()
const canSignIn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && secret())
const origin = (req) => String(process.env.SITE_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`).replace(/\/$/, '')
const returnTo = (req) => `${origin(req)}/api/finance-oauth`

function lock(text) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derived('cal-token'), iv), body = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url') }
function unlock(text) { const b = Buffer.from(text, 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', derived('cal-token'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8') }
const mac = (p) => crypto.createHmac('sha256', derived('cal-state')).update(p).digest('base64url')
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }

async function db(path, init = {}) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const r = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: secret(), Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw new Error(`database: HTTP ${r.status}`)
  return init.method ? null : r.json()
}
async function connection() {
  if (!canSignIn()) return null
  const row = (await db(`social_config?key=eq.${KEY}&select=value`))[0]
  if (!row) return null
  const v = JSON.parse(row.value)
  try { return { email: v.email, rt: unlock(v.rt) } } catch { return { email: v.email, rt: null } }   // the server key was replaced: connect again
}
async function oauthToken(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...params }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) { const e = new Error(d.error_description || d.error || `HTTP ${r.status}`); e.code = d.error === 'invalid_grant' ? 'expired' : 'google'; throw e }
  return d
}
let access = null
async function token() {
  const c = await connection()
  if (!c) { const e = new Error('היומן של אפיק הנחל עוד לא מחובר'); e.code = 'none'; throw e }
  if (!c.rt) { const e = new Error('החיבור ליומן פג. מחברים שוב'); e.code = 'expired'; throw e }
  if (access && access.rt === c.rt && Date.now() < access.until) return { email: c.email, token: access.token }
  const t = await oauthToken({ grant_type: 'refresh_token', refresh_token: c.rt })
  access = { rt: c.rt, token: t.access_token, until: Date.now() + ((t.expires_in || 3600) - 120) * 1000 }
  return { email: c.email, token: t.access_token }
}
/** the page where the owner turns the Calendar API on, in the project of our own client: its number is the start of the client id. Another project of theirs may have it on already */
const enableLink = () => { const n = /^(\d+)-/.exec(process.env.GOOGLE_CLIENT_ID || '')?.[1]; return `https://console.cloud.google.com/apis/library/calendar-json.googleapis.com${n ? `?project=${n}` : ''}` }
/** one call to Google Calendar. A Calendar API that is off in the Google project says so, with the project */
async function cal(tok, path = '', init = {}) {
  const r = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', ...init.headers } })
  if (r.status === 204) return { status: 204 }
  const d = await r.json().catch(() => ({}))
  if (r.ok) return { status: r.status, ...d }
  if (r.status === 404 || r.status === 409 || r.status === 410) return { status: r.status }
  const off = d.error?.errors?.[0]?.reason === 'accessNotConfigured' || /has not been used|is disabled/.test(d.error?.message || ''), e = new Error(off ? 'צריך להפעיל את Google Calendar API בפרויקט של Google שבו נמצא החיבור (אותו פרויקט של מערכת החשבונות)' : (d.error?.message || `Google Calendar: HTTP ${r.status}`).slice(0, 300))
  e.code = r.status === 401 ? 'expired' : off ? 'api-off' : 'google'; if (off) e.fix = enableLink(); throw e
}
const view = (e) => (e && e.status !== 404 && e.status !== 410 && e.id ? { state: e.status === 'cancelled' ? 'cancelled' : 'sent', start: e.start?.dateTime || e.start?.date || '', link: e.htmlLink || '', answers: (e.attendees || []).filter((a) => a.email !== MENTOR && !a.self).map((a) => a.responseStatus) } : { state: 'none' })

const TABS = ['invites', 'meet']
function startSignIn(req, res, user, tab) {
  const nonce = crypto.randomBytes(18).toString('base64url'), p = Buffer.from(JSON.stringify({ u: user.id, n: nonce, t: Date.now(), ...(TABS.includes(tab) && tab !== 'invites' ? { b: tab } : {}) })).toString('base64url')
  res.setHeader('Set-Cookie', `${COOKIE}=${nonce}; Path=/api/finance-oauth; Max-Age=${MINUTES * 60}; HttpOnly; Secure; SameSite=Lax`)
  // no include_granted_scopes: this token must not also open the mailbox or the Drive of the finance system. login_hint picks Afik Hanahal
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: returnTo(req), response_type: 'code', scope: `${SCOPE} openid email`, access_type: 'offline', prompt: 'select_account consent', login_hint: SENDER, state: `cal.${p}.${mac(p)}` })
  res.status(200).json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` })
}

/** Google sends the person back here after consent (GET /api/finance-oauth?state=cal.…) */
export async function signInReturn(req, res) {
  const url = new URL(req.url, 'http://x')
  let tab = 'invites'
  const back = (result) => { res.statusCode = 302; res.setHeader('Set-Cookie', `${COOKIE}=; Path=/api/finance-oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax`); res.setHeader('Location', `${origin(req)}/admin?tab=${tab}&cal=${result}`); res.end() }
  try {
    const [, p = '', sig = ''] = String(url.searchParams.get('state') || '').split('.')
    if (!canSignIn() || !same(sig, mac(p))) return back('state')
    const st = JSON.parse(Buffer.from(p, 'base64url').toString())
    if (TABS.includes(st.b)) tab = st.b
    const cookie = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(String(req.headers.cookie || ''))?.[1] || ''
    if (Date.now() - st.t > MINUTES * 60_000 || !same(cookie, st.n)) return back('state')
    if (!(await db(`site_staff?user_id=eq.${encodeURIComponent(st.u)}&select=user_id`)).length) return back('staff')
    if (url.searchParams.get('error')) return back('declined')
    const t = await oauthToken({ grant_type: 'authorization_code', code: url.searchParams.get('code') || '', redirect_uri: returnTo(req) })
    if (!String(t.scope || '').split(' ').includes(SCOPE) || !t.refresh_token) return back('scope')   // the calendar box was left empty
    let email = ''
    try { email = String(JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString()).email || '') } catch { /* shown on the screen only */ }
    await db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KEY, value: JSON.stringify({ email, rt: lock(t.refresh_token), by: st.u }), updated_at: new Date().toISOString() }) })
    access = null
    return back('ok')
  } catch { return back('failed') }
}

/* the students of the course: a row for each, by a print of the mail. The mail itself is not an address in a log */
const COL = 'course_students', rowId = (email) => crypto.createHash('sha256').update(`course-student|${email}`).digest('hex').slice(0, 24)
const students = async () => (await db(`engine_docs?collection=eq.${COL}&select=data&limit=500`)).map((r) => cleanStudent(r.data)).filter((s) => s.name && isMail(s.email)).sort((a, b) => a.name.localeCompare(b.name, 'he'))

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** the calendar between two days: ours by its id, and of everything else only the hours. This screen is open to the whole staff, the calendar is not */
async function month(tok, from, to) {
  const ours = [], busy = [], meets = []; let page = ''
  for (let k = 0; k < 4; k++) {
    const q = new URLSearchParams({ timeMin: israelToUtc(from, '00:00').toISOString(), timeMax: israelToUtc(to, '23:59').toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', fields: 'nextPageToken,items(id,status,summary,location,hangoutLink,start,end,htmlLink,transparency,extendedProperties/private,attendees(email,self,responseStatus))', ...(page ? { pageToken: page } : {}) })
    const r = await cal(tok, `?${q}`)
    for (const e of r.items || []) {
      if (e.status === 'cancelled' || !e.start?.dateTime) continue
      const at = { start: e.start.dateTime, end: e.end?.dateTime || e.start.dateTime }, i = number(e.extendedProperties?.private?.i || /^מפגש (\d+) מתוך/.exec(e.summary || '')?.[1])
      const who = (e.attendees || []).find((a) => a.email && a.email.toLowerCase() !== MENTOR && !a.self)
      if (/^kc[0-9a-f]{40}$/.test(e.id) && i && who) ours.push({ ...at, i, email: who.email.toLowerCase(), answer: who.responseStatus || '', link: e.htmlLink || '' })
      else if (isMeetId(e.id) && e.extendedProperties?.private?.meet === MEET_TAG) {
        // a meeting with Shlomi that this screen sent: the course screen sees only that the hour is taken
        const p = e.extendedProperties.private
        meets.push({ ...at, id: e.id, kind: KINDS[p.kind] ? p.kind : 'office', project: p.project || '', title: e.summary || '', place: e.location || '', video: e.hangoutLink || '', email: who?.email?.toLowerCase() || '', answer: who?.responseStatus || '', link: e.htmlLink || '' })
        busy.push({ ...at, mentor: true, meet: e.id })
      }
      else if (e.transparency !== 'transparent' && !(e.attendees || []).some((a) => a.self && a.responseStatus === 'declined')) busy.push({ ...at, mentor: (e.attendees || []).some((a) => (a.email || '').toLowerCase() === MENTOR) })
    }
    page = r.nextPageToken || ''; if (!page) break
  }
  return { ours, busy, meets }
}

/* the people the office meets, typed once (a student or a lead is in the system already) */
const PEOPLE = 'meet_people', personId = (email) => crypto.createHash('sha256').update(`meet-person|${email}`).digest('hex').slice(0, 24)
const people = async () => (await db(`engine_docs?collection=eq.${PEOPLE}&select=data&limit=500`)).map((r) => cleanPerson(r.data)).filter((s) => s.name && isMail(s.email)).sort((a, b) => a.name.localeCompare(b.name, 'he'))
/** the place of a meeting: the office, the project's own address, or none for a video call. Never what the screen sent */
async function meetPlace(kind, slug) {
  if (kind !== 'tour') return placeOf(kind)
  if (!/^[\w\u0590-\u05ff-]{1,120}$/.test(slug || '')) return ''
  const p = (await db(`projects?slug=eq.${encodeURIComponent(slug)}&select=slug,name,address,location&limit=1`))[0]
  return p ? placeOf('tour', p) : ''
}
const meetView = (e) => (e && e.id && e.status !== 404 && e.status !== 410 ? { state: e.status === 'cancelled' ? 'cancelled' : 'sent', id: e.id, start: e.start?.dateTime || '', link: e.htmlLink || '', video: e.hangoutLink || '' } : { state: 'none' })

const studentOf = (inv) => (inv.guests || []).map((g) => String(g).trim().toLowerCase()).find((g) => isMail(g) && g !== MENTOR) || ''
const number = (i) => (Number.isInteger(+i) && +i >= 1 && +i <= COUNT ? +i : 0)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return }
  const user = await adminUser(req)
  if (!user) { res.status(401).json({ error: 'רק צוות האתר' }); return }
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  try {
    if (body.type === 'status') { const c = await connection().catch(() => null); res.status(200).json({ can: canSignIn(), connected: !!c?.rt, expired: !!c && !c.rt, account: c?.email || '', sender: SENDER }); return }
    if (body.type === 'connect') { if (!canSignIn()) { res.status(503).json({ error: 'חסרים GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET ב-Vercel' }); return } startSignIn(req, res, user, body.tab); return }
    // only our copy is deleted: revoking at Google would cancel the whole app for that account, Gmail and Drive of the finance system included
    if (body.type === 'disconnect') { await db(`social_config?key=eq.${KEY}`, { method: 'DELETE' }); access = null; res.status(200).json({ ok: true }); return }
    if (body.type === 'students') { res.status(200).json({ students: await students() }); return }
    if (body.type === 'student') {
      const s = cleanStudent(body.student)
      if (s.name.length < 2 || !isMail(s.email) || s.email === MENTOR) { res.status(400).json({ error: 'צריך שם ומייל תקין של הסטודנט' }); return }
      await db('engine_docs?on_conflict=collection,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ collection: COL, id: rowId(s.email), data: s }) })
      res.status(200).json({ student: s }); return
    }
    if (body.type === 'forget') { await db(`engine_docs?collection=eq.${COL}&id=eq.${rowId(String(body.email || '').trim().toLowerCase())}`, { method: 'DELETE' }); res.status(200).json({ ok: true }); return }
    if (body.type === 'people') { res.status(200).json({ people: await people() }); return }
    if (body.type === 'person') {
      const s = cleanPerson(body.person)
      if (s.name.length < 2 || !isMail(s.email) || s.email === MENTOR) { res.status(400).json({ error: 'צריך שם ומייל תקין' }); return }
      await db('engine_docs?on_conflict=collection,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ collection: PEOPLE, id: personId(s.email), data: s }) })
      res.status(200).json({ person: s }); return
    }
    if (body.type === 'person-forget') { await db(`engine_docs?collection=eq.${PEOPLE}&id=eq.${personId(String(body.email || '').trim().toLowerCase())}`, { method: 'DELETE' }); res.status(200).json({ ok: true }); return }
    const { token: tok, email: account } = await token()
    if (body.type === 'meet-cancel') {
      if (!isMeetId(body.id)) { res.status(400).json({ error: 'חסרה פגישה' }); return }
      const now = await cal(tok, `/${body.id}`)
      if (now.extendedProperties?.private?.meet !== MEET_TAG) { res.status(404).json({ error: 'הפגישה לא נמצאה ביומן' }); return }
      const r = await cal(tok, `/${body.id}?sendUpdates=all`, { method: 'DELETE' })
      res.status(200).json({ account, how: r.status === 204 ? 'cancelled' : 'none', meeting: { state: 'cancelled', id: body.id } }); return
    }
    if (body.type === 'meet-send') {
      const m = body.meet || {}, id = String(m.id || ''), kind = KINDS[m.kind] ? m.kind : ''
      if (!isMeetId(id) || !kind || !canSend(m)) { res.status(400).json({ error: 'בזימון חסרים איש קשר עם מייל, סוג פגישה, תאריך או שעה' }); return }
      const place = await meetPlace(kind, m.project)
      if (kind === 'tour' && !place) { res.status(400).json({ error: 'לפרויקט הזה אין כתובת באתר. מוסיפים אותה בטאב פרויקטים' }); return }
      const ev = meetEventOf({ ...m, kind, project: kind === 'tour' ? m.project : '' }, id, place)
      let r = await cal(tok, '?sendUpdates=all&conferenceDataVersion=1', { method: 'POST', body: JSON.stringify({ id, ...ev }) }), how = 'sent'
      if (r.status === 409) {
        const now = await cal(tok, `/${id}`)
        if (now.extendedProperties?.private?.meet !== MEET_TAG) { res.status(409).json({ error: 'המזהה תפוס ביומן. פותחים פגישה חדשה' }); return }
        const had = now.start?.dateTime ? new Date(now.start.dateTime).getTime() : 0, want = israelToUtc(m.day, m.time).getTime()
        if (now.status !== 'cancelled' && had === want && now.summary === ev.summary && (now.location || '') === ev.location && now.extendedProperties?.private?.said === ev.extendedProperties.private.said && now.extendedProperties?.private?.kind === kind) { res.status(200).json({ account, how: 'already', meeting: meetView(now) }); return }
        // a video call keeps the link it already has; a meeting that stopped being a call loses it
        const conf = kind === 'video' ? (now.conferenceData?.conferenceId ? { conferenceData: now.conferenceData } : { conferenceData: ev.conferenceData }) : { conferenceData: null }
        r = await cal(tok, `/${id}?sendUpdates=all&conferenceDataVersion=1`, { method: 'PUT', body: JSON.stringify({ ...ev, ...conf, sequence: (now.sequence || 0) + 1 }) }); how = now.status === 'cancelled' ? 'sent' : had === want ? 'changed' : 'moved'
      }
      res.status(200).json({ account, how, meeting: meetView(r) }); return
    }
    if (body.type === 'month') {
      const { from, to } = body
      if (!DAY.test(from || '') || !DAY.test(to || '') || !(Date.parse(to) >= Date.parse(from)) || Date.parse(to) - Date.parse(from) > 62 * 864e5) { res.status(400).json({ error: 'טווח לא תקין' }); return }
      res.status(200).json({ account, ...(await month(tok, from, to)) }); return
    }
    if (body.type === 'list') {
      const who = String(body.email || '').trim().toLowerCase()
      if (!isMail(who)) { res.status(400).json({ error: 'מייל לא תקין' }); return }
      const all = await Promise.all(Array.from({ length: COUNT }, async (_, k) => view(await cal(tok, `/${await eventId(who, k + 1)}`))))
      res.status(200).json({ account, meetings: all }); return
    }
    if (body.type === 'cancel') {
      const who = String(body.email || '').trim().toLowerCase(), i = number(body.i)
      if (!isMail(who) || !i) { res.status(400).json({ error: 'חסר מפגש' }); return }
      const r = await cal(tok, `/${await eventId(who, i)}?sendUpdates=all`, { method: 'DELETE' })
      res.status(200).json({ account, how: r.status === 204 ? 'cancelled' : 'none', meeting: { state: 'cancelled' } }); return
    }
    if (body.type === 'send') {
      const inv = body.invite || {}, i = number(inv.i), who = studentOf(inv)
      if (!i || !who || !canSend(inv)) { res.status(400).json({ error: 'בזימון חסרים מייל של הסטודנט, תאריך או שעה' }); return }
      const id = await eventId(who, i), ev = eventOf(inv)
      let r = await cal(tok, '?sendUpdates=all', { method: 'POST', body: JSON.stringify({ id, ...ev }) }), how = 'sent'
      if (r.status === 409) {
        // already in the calendar: the same meeting stays as it is, a changed one is moved and the guests are told
        const now = await cal(tok, `/${id}`), had = now.start?.dateTime ? new Date(now.start.dateTime).getTime() : 0
        const want = israelToUtc(inv.day, inv.time).getTime()
        if (now.status !== 'cancelled' && had === want && now.summary === ev.summary && now.location === ev.location && now.extendedProperties?.private?.said === ev.extendedProperties.private.said) { res.status(200).json({ account, how: 'already', meeting: view(now) }); return }
        r = await cal(tok, `/${id}?sendUpdates=all`, { method: 'PUT', body: JSON.stringify({ ...ev, sequence: (now.sequence || 0) + 1 }) }); how = now.status === 'cancelled' ? 'sent' : had === want ? 'changed' : 'moved'
      }
      res.status(200).json({ account, how, meeting: view(r) }); return
    }
    res.status(400).json({ error: 'unknown type' })
  } catch (e) { res.status(e.code === 'none' || e.code === 'expired' ? 409 : 502).json({ error: String(e.message || e).slice(0, 300), code: e.code || 'error', ...(e.fix ? { fix: e.fix } : {}) }) }
}
