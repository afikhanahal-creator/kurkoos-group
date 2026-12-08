// Small helpers for the quotes handler (server/quotes.js): errors written for the person using the app, reading the body,
// and sending files.
import { ZodError } from 'zod'

/** An error whose message is shown to the person as it is. */
export class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message)
    this.status = status
    this.extra = extra
  }
}

export function sendError(res, error) {
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message, ...error.extra })
  if (error instanceof ZodError) return res.status(400).json({ error: 'חלק מהפרטים אינם תקינים.', issues: error.issues })
  console.error('[quotes]', error)
  return res.status(500).json({ error: 'משהו השתבש. אפשר לנסות שוב.' })
}

/** The JSON body, whether Vercel already parsed it or not. */
export async function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}')
  const chunks = []
  for await (const c of req) chunks.push(c)
  const text = Buffer.concat(chunks).toString('utf8')
  try { return text ? JSON.parse(text) : {} } catch { throw new ApiError(400, 'הבקשה אינה תקינה.') }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function id(value) {
  if (typeof value !== 'string' || !UUID.test(value)) throw new ApiError(404, 'לא נמצא.')
  return value
}

/** Writes that rely on a cookie (an unlocked edit link) are refused from another site. */
export function checkOrigin(req) {
  const origin = req.headers.origin
  const host = req.headers['x-forwarded-host'] || req.headers.host
  if (!origin) throw new ApiError(403, 'הבקשה נחסמה.')
  try { if (new URL(origin).host !== host) throw new Error() } catch { throw new ApiError(403, 'הבקשה נחסמה.') }
}

export function sendFile(res, bytes, mime, filename, { inline = false, cache = 'private, no-store' } = {}) {
  res.setHeader('content-type', mime)
  res.setHeader('cache-control', cache)
  res.setHeader('x-content-type-options', 'nosniff')
  if (filename) {
    const ascii = filename.replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '').trim() || 'document'
    res.setHeader('content-disposition', `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`)
  }
  res.status(200).send(Buffer.from(bytes))
}

export function cookie(req, name) {
  const all = String(req.headers.cookie || '')
  for (const part of all.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}
