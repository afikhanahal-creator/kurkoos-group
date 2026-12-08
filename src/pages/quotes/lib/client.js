import { supabase } from '../../../lib/supabase.js'

/** An error whose message can be shown to the person as it is. */
export class RequestError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

/** Calls /api/quotes. Staff calls carry the admin sign-in; a customer link (/shared/…) is checked by its own token. */
export async function api(path, method = 'GET', payload) {
  const headers = payload === undefined ? {} : { 'Content-Type': 'application/json' }
  if (!path.startsWith('/shared/') && supabase) {
    const { data } = await supabase.auth.getSession()
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  }
  const response = await fetch(`/api/quotes?p=${encodeURIComponent(path)}`, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) }).catch(() => {
    throw new RequestError('אין חיבור לשרת. כדאי לבדוק את האינטרנט.', 0, {})
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new RequestError(data.error ?? 'משהו השתבש. אפשר לנסות שוב.', response.status, data)
  return data
}

export const messageOf = (error) => (error instanceof Error ? error.message : 'משהו השתבש.')

export function saveToDevice(file) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
