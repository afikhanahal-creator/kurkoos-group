// The office's WhatsApp line, through the Afik Hanahal system that owns it: what is sent from here shows in its chats together with
// the answers, and a lead who asked Afik to stop gets nothing (afik-hanahal: lib/kurkoos-bridge.js). When that system does not take
// the message (no token yet, an older version, down), the line is used directly (server/_whatsapp.js). A message that may already be
// out is never sent again the other way.
//   FINANCE_WHATSAPP_WEBHOOK_TOKEN: the token the two sites already share, in the header only
import { sendWhatsAppText, whatsAppReady } from './_whatsapp.js'

const BASE = 'https://www.afikhanahal.co.il/api/meta/'
const token = () => String(process.env.FINANCE_WHATSAPP_WEBHOOK_TOKEN || '').trim()
async function ask(path, body, ms = 25_000) {
  if (!token()) return { refused: true }
  try {
    const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(ms) })
    const d = await r.json().catch(() => null)
    // an answer that is not ours (an older version, a login page) means nothing was sent
    return r.ok && d && typeof d.ok === 'boolean' ? d : r.status < 500 || r.status === 502 && d?.error === 'read failed' ? { refused: true, status: r.status } : { ok: false, maybe: true }
  } catch (e) { return e?.name === 'TimeoutError' || e?.name === 'AbortError' ? { ok: false, maybe: true } : { refused: true } }
}

/** 'afik' | 'direct' | '' : how a message would go out now. Kept five minutes */
let seen = { at: 0, via: '' }
export async function lineVia(now = Date.now()) {
  if (seen.via && now - seen.at < 5 * 60e3) return seen.via
  const d = await ask('kurkoos-send', { check: true }, 8000)
  seen = { at: now, via: d.ok ? 'afik' : whatsAppReady() ? 'direct' : '' }
  return seen.via
}
/** → { ok } | { ok: false, error } with the words of sendWhatsAppText, or error 'optout' */
export async function sendFromOffice(phone, text) {
  const d = await ask('kurkoos-send', { phone, text })
  if (d.ok) return { ok: true, via: 'afik' }
  if (d.refused) return { ...(await sendWhatsAppText(phone, text)), via: 'direct' }
  return { ok: false, via: 'afik', error: d.optout ? 'optout' : d.quota ? 'http_466' : d.maybe ? 'timeout' : /40[13]/.test(d.error || '') ? 'http_401' : /לא מוגדר/.test(d.error || '') ? 'missing_credentials' : 'refused' }
}
/** Who answered since their message: { phone: { at, out } }, or null when that system cannot tell */
export async function repliesSince(since) {
  const d = await ask('kurkoos-replies', { since }, 12_000)
  return d.ok ? d.replies || {} : null
}
/** The mail of the office, through the same door (afik-hanahal: lib/kurkoos-mail.js). Asking says which address it sends from, or '' */
let post = { at: 0, from: '' }
export async function officeMail(now = Date.now()) {
  if (post.from && now - post.at < 5 * 60e3) return post.from
  const d = await ask('kurkoos-mail', { check: true }, 8000); post = { at: now, from: d.ok ? String(d.from || '') : '' }; return post.from
}
export const sendOfficeMail = (letter) => ask('kurkoos-mail', letter, 26_000)
