// What a customer can do with a share link. A view link opens for anyone who has it. An edit link shows nothing until
// its six-digit code is entered; the browser then keeps a session cookie for that link (30 days).
import { ApiError, cookie } from './http.js'
import { findShared, randomToken, sha256, verifySecret } from './documents.js'
import { q, remove, rpc, select, insert } from './db.js'

const cookieName = (linkId) => `kq_edit_${linkId.slice(0, 8)}`
const gone = () => new ApiError(404, 'הקישור אינו פעיל יותר.')

export async function hasUnlocked(req, shared) {
  const token = cookie(req, cookieName(shared.linkId))
  if (!token) return false
  const rows = await select(`quote_share_sessions?token_hash=eq.${sha256(token)}&link_id=eq.${q(shared.linkId)}&expires_at=gt.${q(new Date().toISOString())}&select=link_id`)
  return rows.length > 0
}

export async function requireSharedReader(req, token) {
  const shared = await findShared(token)
  if (!shared) throw gone()
  if (shared.permission === 'edit' && !(await hasUnlocked(req, shared))) throw new ApiError(403, 'צריך להזין את קוד הגישה.', { locked: true })
  return shared
}

export async function requireSharedEditor(req, token) {
  const shared = await requireSharedReader(req, token)
  if (shared.permission !== 'edit') throw new ApiError(403, 'הקישור הזה מיועד לצפייה בלבד.')
  return shared
}

export async function unlockShared(req, res, token, code) {
  const shared = await findShared(token)
  if (!shared || shared.permission !== 'edit' || !shared.codeHash) throw gone()
  const key = `link:${shared.linkId}`
  // counted before the code is checked, so parallel guesses cannot slip through together
  const failures = await rpc('quote_count_attempt', { p_key: key, p_minutes: 60 })
  if (failures > 8) throw new ApiError(429, 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד 60 דקות.')
  if (!(await verifySecret(String(code).trim(), shared.codeHash))) throw new ApiError(403, 'הקוד אינו נכון.')
  await remove(`quote_attempts?key=eq.${q(key)}`)
  const session = randomToken()
  await insert('quote_share_sessions', { token_hash: sha256(session), link_id: shared.linkId, expires_at: new Date(Date.now() + 30 * 86400_000).toISOString() })
  const secure = String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https'
  res.setHeader('Set-Cookie', `${cookieName(shared.linkId)}=${session}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`)
}
