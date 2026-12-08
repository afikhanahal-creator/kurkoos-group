// The quotes tables, through PostgREST with the service role (supabase/quotes.sql). The browser never reaches them:
// RLS is on with no policies. Everything that must happen together runs inside one SQL function (rpc).
import { ApiError } from './http.js'

const url = () => String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''

function fail(status, data, what) {
  const code = data && data.code
  const message = (data && data.message) || ''
  // errors raised on purpose in quotes.sql carry a message written for the person, and a QTxxx code
  if (/^QT\d{3}$/.test(code || '')) {
    const extra = data.details ? { documentId: data.details } : {}
    throw new ApiError(Number(code.slice(2)), message, { ...extra, ...(code === 'QT409' ? { conflict: true } : {}) })
  }
  if (status === 404 && /quote_/.test(message + what)) {
    throw new ApiError(503, 'מערכת הצעות המחיר עוד לא הותקנה במסד הנתונים. צריך להריץ את supabase/quotes.sql.')
  }
  const e = new Error(`${what} ${status}: ${message || JSON.stringify(data).slice(0, 200)}`)
  e.status = status
  throw e
}

async function call(path, { method = 'GET', body, prefer } = {}) {
  if (!url() || !key()) throw new ApiError(503, 'חסר חיבור למסד הנתונים בשרת (SUPABASE_SERVICE_ROLE_KEY).')
  const r = await fetch(`${url()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!r.ok) fail(r.status, data, path.split('?')[0])
  return data
}

export const rpc = (fn, args = {}) => call(`rpc/${fn}`, { method: 'POST', body: args })
export const select = (path) => call(path)
export const insert = (table, row) => call(table, { method: 'POST', body: row, prefer: 'return=representation' }).then((r) => r?.[0] ?? null)
export const update = (path, body) => call(path, { method: 'PATCH', body, prefer: 'return=representation' })
export const remove = (path) => call(path, { method: 'DELETE', prefer: 'return=representation' })
export const q = encodeURIComponent
