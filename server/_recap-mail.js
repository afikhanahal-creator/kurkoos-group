// The mail of the lesson summaries, from the Gmail of Afik Hanahal (server/academy.js, the actions s-recap*).
//   First the way that is open already: the Afik Hanahal system sends it from its own Gmail, and nobody has to connect anything (server/_afik-line.js).
//   Only when that system does not offer it, Google's own API:
//   A connection of its own: the client that the finance system already uses, the same registered return address, and a state that starts with "mail.".
//   Only gmail.send is asked for. It sends, and it can read nothing: not the inbox, not even what it sent. The refresh token is encrypted in social_config
import crypto from 'node:crypto'
import { SENDER } from '../src/lib/academy/meetInvite.js'
import { officeMail, sendOfficeMail } from './_afik-line.js'

const SCOPE = 'https://www.googleapis.com/auth/gmail.send', KEY = 'google_mail_recaps', COOKIE = 'mail_state', MINUTES = 15
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '', derived = (use) => crypto.createHash('sha256').update(`${use}:${secret()}`).digest()
export const canSignIn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && secret())
const origin = (req) => String(process.env.SITE_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`).replace(/\/$/, ''), returnTo = (req) => `${origin(req)}/api/finance-oauth`
function lock(t) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derived('mail-token'), iv), b = Buffer.concat([c.update(t, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64url') }
function unlock(t) { const b = Buffer.from(t, 'base64url'), d = crypto.createDecipheriv('aes-256-gcm', derived('mail-token'), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8') }
const mac = (p) => crypto.createHmac('sha256', derived('mail-state')).update(p).digest('base64url'), same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }
const oops = (m, code = 502, why = '') => Object.assign(new Error(m), { code, why })
async function db(path, init = {}) {
  const r = await fetch(`${String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/rest/v1/${path}`, { ...init, headers: { apikey: secret(), Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw oops('השמירה נכשלה. מנסים שוב'); return init.method ? null : r.json()
}
export async function connection() {
  if (!canSignIn()) return null
  const row = (await db(`social_config?key=eq.${KEY}&select=value`))[0]; if (!row) return null
  const v = JSON.parse(row.value); try { return { email: v.email, rt: unlock(v.rt) } } catch { return { email: v.email, rt: null } }
}
async function oauth(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...params }) }), d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) throw oops(d.error === 'invalid_grant' ? 'החיבור למייל פג. מחברים שוב' : 'Google לא אישר את החיבור. מנסים שוב', d.error === 'invalid_grant' ? 409 : 502, d.error === 'invalid_grant' ? 'expired' : '')
  return d
}
export function startSignIn(req, res, user) {
  if (!canSignIn()) throw oops('חסרים GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET ב-Vercel', 501)
  const n = crypto.randomBytes(18).toString('base64url'), p = Buffer.from(JSON.stringify({ u: user.id, n, t: Date.now() })).toString('base64url')
  res.setHeader('Set-Cookie', `${COOKIE}=${n}; Path=/api/finance-oauth; Max-Age=${MINUTES * 60}; HttpOnly; Secure; SameSite=Lax`)
  // no include_granted_scopes: this token must not open the mailbox or the Drive of the finance system
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: returnTo(req), response_type: 'code', scope: `${SCOPE} openid email`, access_type: 'offline', prompt: 'select_account consent', login_hint: SENDER, state: `mail.${p}.${mac(p)}` })}` }
}
/** Google sends the person back here (GET /api/finance-oauth?state=mail.…) */
export async function signInReturn(req, res) {
  const url = new URL(req.url, 'http://x'), back = (r) => { res.statusCode = 302; res.setHeader('Set-Cookie', `${COOKIE}=; Path=/api/finance-oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax`); res.setHeader('Location', `${origin(req)}/admin?tab=academy&view=recaps&mail=${r}`); res.end() }
  try {
    const [, p = '', sig = ''] = String(url.searchParams.get('state') || '').split('.'); if (!canSignIn() || !same(sig, mac(p))) return back('state')
    const st = JSON.parse(Buffer.from(p, 'base64url').toString()), cookie = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(String(req.headers.cookie || ''))?.[1] || ''
    if (Date.now() - st.t > MINUTES * 60_000 || !same(cookie, st.n)) return back('state')
    if (!(await db(`site_staff?user_id=eq.${encodeURIComponent(st.u)}&select=user_id`)).length) return back('staff')
    if (url.searchParams.get('error')) return back('declined')
    const t = await oauth({ grant_type: 'authorization_code', code: url.searchParams.get('code') || '', redirect_uri: returnTo(req) })
    if (!String(t.scope || '').split(' ').includes(SCOPE) || !t.refresh_token) return back('scope')
    let email = ''; try { email = String(JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url').toString()).email || '').toLowerCase() } catch { /* checked in the next line */ }
    if (email !== SENDER) return back('account')   // the summaries go out from Afik Hanahal and from no other mailbox
    await db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: KEY, value: JSON.stringify({ email, rt: lock(t.refresh_token), by: st.u }), updated_at: new Date().toISOString() }) }); return back('ok')
  } catch { return back('failed') }
}
// only our copy is deleted: revoking at Google would disconnect the finance system too
export const disconnect = () => db(`social_config?key=eq.${KEY}`, { method: 'DELETE' })

const word = (t) => { const out = []; let now = ''; for (const c of String(t).replace(/[\r\n]+/g, ' ')) { if (Buffer.byteLength(now + c) > 42) { out.push(now); now = '' } now += c } if (now) out.push(now); return out.map((x) => `=?UTF-8?B?${Buffer.from(x).toString('base64')}?=`).join('\r\n ') }, b64 = (x) => Buffer.from(x).toString('base64').replace(/.{76}/g, '$&\r\n')
/** The whole letter as mail programs read it. No line of ours can add a header: names and subjects are encoded */
export function mime({ to, name, subject, text, html, file, fileName }) {
  const A = `a${crypto.randomBytes(12).toString('hex')}`, M = `m${crypto.randomBytes(12).toString('hex')}`, part = (type, body) => `Content-Type: ${type}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(body)}\r\n`
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+$/.test(to)) throw oops('מייל לא תקין', 400)
  return [`From: ${word('Kurkoos Academy')} <${SENDER}>`, `To: ${word(name)} <${to}>`, `Subject: ${word(subject)}`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${M}"`, '', `--${M}`, `Content-Type: multipart/alternative; boundary="${A}"`, '', `--${A}`, `${part('text/plain; charset=UTF-8', text)}--${A}`, `${part('text/html; charset=UTF-8', html)}--${A}--`, `--${M}`, `Content-Type: application/pdf\r\nContent-Disposition: attachment; filename="lesson.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(file)}`, `--${M}--`, ''].join('\r\n')
}
const UNCLEAR = 'לא ברור אם המייל יצא. בודקים בתיקיית "נשלח" של אפיק הנחל לפני ששולחים שוב'
/** Which way is open now: the office's own mail, a Google connection, or none */
export async function mailBox() {
  const from = await officeMail().catch(() => ''); if (from === SENDER) return { on: true, via: 'afik', email: from }
  const c = await connection().catch(() => null); return { on: !!c?.rt, via: c?.rt ? 'google' : '', expired: !!c && !c.rt, email: c?.email || '' }
}
/** Sends one letter. `why: 'unclear'` means that nobody knows if it went out, and then it is never sent again by itself */
export async function send(letter) {
  if (await officeMail().catch(() => '') === SENDER) {
    const d = await sendOfficeMail({ to: letter.to, name: letter.name, subject: letter.subject, text: letter.text, html: letter.html, file: letter.file.toString('base64'), fileName: letter.fileName }); if (d.ok) return 'afik'
    if (d.maybe) throw oops(UNCLEAR, 502, 'unclear'); throw oops(d.error === 'address' ? 'הכתובת של הסטודנט לא התקבלה. בודקים אותה ומנסים שוב' : 'המייל לא נשלח. מנסים שוב בעוד רגע', 502, 'refused')
  }
  const c = await connection(); if (!c) throw oops('המייל של אפיק הנחל עוד לא מחובר', 409, 'none'); if (!c.rt) throw oops('החיבור למייל פג. מחברים שוב', 409, 'expired')
  const raw = Buffer.from(mime(letter)).toString('base64url'), t = await oauth({ grant_type: 'refresh_token', refresh_token: c.rt }); let r
  try { r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: `Bearer ${t.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }) }) } catch { throw oops(UNCLEAR, 502, 'unclear') }
  const d = await r.json().catch(() => ({})); if (r.ok) return d.id || ''
  if (r.status >= 500) throw oops(UNCLEAR, 502, 'unclear')
  const off = /has not been used|is disabled/.test(d.error?.message || ''); throw oops(off ? 'צריך להפעיל את Gmail API בפרויקט של Google שבו נמצא החיבור' : r.status === 401 || r.status === 403 ? 'אין הרשאה לשלוח מהמייל הזה. מחברים שוב' : 'Gmail לא קיבל את המייל. בודקים את הכתובת של הסטודנט', 502, off ? 'api-off' : 'refused')
}
