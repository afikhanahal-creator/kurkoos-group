/**
 * Calls /api/quotes (server/quotes.js). Staff calls carry the admin's Supabase session; customer calls (a share link)
 * carry nothing but the link's token. Every error message can be shown to the person as it is.
 */
import { supabase } from '../../../lib/supabase.js'

export class RequestError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

const ENDPOINT = '/api/quotes'

async function authHeader() {
  if (!supabase) return {}
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function send(url, init) {
  let response
  try {
    response = await fetch(url, { ...init, headers: { ...(await authHeader()), ...(init.headers || {}) } })
  } catch {
    throw new RequestError('אין חיבור לשרת. כדאי לבדוק את האינטרנט.', 0, {})
  }
  return response
}

async function json(response) {
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('quotes:signed-out'))
    throw new RequestError(data.error ?? 'משהו השתבש. אפשר לנסות שוב.', response.status, data)
  }
  return data
}

const query = (action, params = {}) =>
  `${ENDPOINT}?${new URLSearchParams({ action, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)) })}`

/** A read: GET /api/quotes?action=…&… */
export async function get(action, params) {
  return json(await send(query(action, params), { method: 'GET' }))
}

/** A change: POST /api/quotes {action, …} */
export async function post(action, payload = {}) {
  return json(
    await send(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...payload }) }),
  )
}

export const messageOf = (error) => (error instanceof Error ? error.message : 'משהו השתבש.')

/** Fetches a generated file (PDF, backup) and returns it with the name the server gave it. */
export async function fetchFile(action, params) {
  const response = await send(query(action, params), { method: 'GET' })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new RequestError(data.error ?? 'הקובץ לא נוצר. אפשר לנסות שוב.', response.status, data)
  }
  const name = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get('content-disposition') ?? '')?.[1]
  const blob = await response.blob()
  return new File([blob], name ? decodeURIComponent(name) : 'document', { type: blob.type })
}

const fileUrls = new Map()

/**
 * A stored picture (logo, signature, stamp, photographed page) as a URL the page can show. Pictures need the admin's
 * session, which an <img> tag cannot send, so each one is fetched once and kept as a blob URL.
 */
export function fileUrl(id) {
  if (!id) return Promise.resolve(null)
  let url = fileUrls.get(id)
  if (!url) {
    url = (async () => {
      const response = await send(query('file', { id }), { method: 'GET' })
      if (!response.ok) throw new RequestError('התמונה לא נמצאה.', response.status, {})
      return URL.createObjectURL(await response.blob())
    })()
    url.catch(() => fileUrls.delete(id))
    fileUrls.set(id, url)
  }
  return url
}

/** The bytes of a stored picture, for the Word file. */
export async function fileBytes(id) {
  const url = await fileUrl(id)
  return url ? new Uint8Array(await (await fetch(url)).arrayBuffer()) : undefined
}

export function saveToDevice(file) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Copies text, also where the clipboard API is missing. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    ;(document.querySelector('dialog[open]') ?? document.body).append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/** Blob → base64 without the data: prefix. */
export async function toBase64(blob) {
  const buffer = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < buffer.length; i += 0x8000) binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000))
  return btoa(binary)
}
