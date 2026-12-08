// Documents, versions, settings, pictures and share links. Ported from HYW Smart Quote (src/server/documents.ts):
// the same rules, with the transactions moved into supabase/quotes.sql.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { DEFAULT_SETTINGS, DOC_TYPES, settingsSchema } from '../../src/pages/quotes/lib/model.js'
import { computeTotals } from '../../src/pages/quotes/lib/money.js'
import { ApiError } from './http.js'
import { insert, q, remove, rpc, select, update } from './db.js'

// ---- Secrets (edit-link codes) -------------------------------------------------------------------------------------

export const sha256 = (value) => createHash('sha256').update(value).digest('hex')
export const randomToken = () => randomBytes(32).toString('base64url')

const derive = (secret, salt) =>
  new Promise((resolve, reject) =>
    scrypt(secret.normalize('NFKC'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, k) => (err ? reject(err) : resolve(k))))

export async function hashSecret(secret) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(secret, salt)).toString('hex')}`
}

export async function verifySecret(secret, stored) {
  const [salt, k] = String(stored || '').split(':')
  if (!salt || !k) return false
  return timingSafeEqual(await derive(secret, Buffer.from(salt, 'hex')), Buffer.from(k, 'hex'))
}

// ---- Settings ------------------------------------------------------------------------------------------------------

/** Stored settings read through the current schema, so a field added later gets its default. */
function readSettings(stored) {
  const s = stored || {}
  return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...s, branding: { ...DEFAULT_SETTINGS.branding, ...(s.branding || {}) } })
}

/**
 * The settings row. The first time, it is created with Kurkoos Group's details and the group's logo from the site
 * (public/kurkoos-logo-nadlan.png), so the first document already carries the letterhead.
 */
export async function getSettings(origin) {
  const [row] = await select('quote_settings?id=eq.1&select=settings')
  if (row) return readSettings(row.settings)
  const settings = structuredClone(DEFAULT_SETTINGS)
  try {
    const r = await fetch(`${origin}/kurkoos-logo-nadlan.png`)
    const bytes = Buffer.from(await r.arrayBuffer())
    if (r.ok && isPng(bytes)) settings.branding.logoId = await rpc('quote_file_put', { p_mime: 'image/png', p_b64: bytes.toString('base64') })
  } catch { /* the letterhead works without a logo; one can be added in the settings */ }
  await insert('quote_settings', { id: 1, settings }).catch(() => null) // another request may have created it a moment earlier
  const [again] = await select('quote_settings?id=eq.1&select=settings')
  return readSettings(again?.settings ?? settings)
}

export async function saveSettings(input) {
  const settings = settingsSchema.parse(input)
  await assertFiles(settings.branding)
  await update('quote_settings?id=eq.1', { settings, updated_at: new Date().toISOString() })
  return settings
}

// ---- Pictures ------------------------------------------------------------------------------------------------------

const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff

/** Only a real PNG or JPEG of a sensible size is kept. The browser has already re-drawn it (lib/images.js). */
export function checkImage(b64, maxBytes) {
  const bytes = Buffer.from(String(b64 || ''), 'base64')
  if (!bytes.length || bytes.length > maxBytes) throw new ApiError(400, 'הקובץ גדול מדי או חסר.')
  if (isPng(bytes)) return { mime: 'image/png', bytes }
  if (isJpeg(bytes)) return { mime: 'image/jpeg', bytes }
  throw new ApiError(400, 'לא הצלחנו לפתוח את התמונה. כדאי לנסות קובץ JPG או PNG.')
}

export async function saveBrandImage(b64) {
  const { mime, bytes } = checkImage(b64, 3_000_000)
  return rpc('quote_file_put', { p_mime: mime, p_b64: bytes.toString('base64') })
}

export async function readFile(fileId) {
  const f = await rpc('quote_file_get', { p_id: fileId })
  return f ? { mime: f.mime, bytes: Buffer.from(f.b64, 'base64') } : null
}

const brandFiles = (b) => [b.logoId, b.signatureId, b.stampId].filter(Boolean)

/** The document's pictures as data: URLs, for the PDF and for links opened without signing in. */
export async function inlineAssets(branding) {
  const out = {}
  for (const fileId of brandFiles(branding)) {
    const f = await readFile(fileId)
    if (f) out[fileId] = `data:${f.mime};base64,${f.bytes.toString('base64')}`
  }
  return out
}

async function assertFiles(branding) {
  const ids = brandFiles(branding)
  if (!ids.length) return
  const found = await select(`quote_files?id=in.(${ids.map(q).join(',')})&select=id`)
  if (found.length !== new Set(ids).size) throw new ApiError(400, 'אחת התמונות לא נמצאה. יש להעלות אותה שוב.')
}

// ---- Documents -----------------------------------------------------------------------------------------------------

const notFound = () => new ApiError(404, 'המסמך לא נמצא.')

export async function listDocuments(f = {}) {
  return rpc('quote_list_documents', {
    p_q: f.q || null, p_type: f.type || null, p_from: f.from || null, p_to: f.to || null, p_archived: !!f.archived, p_limit: f.limit || 300,
  })
}

const DOC_COLUMNS = 'id,type,number,status,archived_at,rev,scan_id,data,branding,updated_at'
const toRecord = (r) => ({
  id: r.id, type: r.type, number: r.number, status: r.status, archived: r.archived_at !== null, rev: r.rev,
  scanId: r.scan_id, data: r.data, branding: r.branding, updatedAt: r.updated_at,
})

export async function getDocument(docId) {
  const [row] = await select(`quote_documents?id=eq.${q(docId)}&deleted_at=is.null&select=${DOC_COLUMNS}`)
  if (!row) throw notFound()
  return toRecord(row)
}

export function createDocument(type, data, branding, by = null) {
  return rpc('quote_create_document', {
    p_type: type, p_first: DOC_TYPES[type].firstNumber, p_data: data, p_branding: branding, p_total: computeTotals(data).total, p_by: by,
  })
}

export const saveDocument = (docId, rev, data) =>
  rpc('quote_save_document', { p_id: docId, p_rev: rev, p_data: data, p_total: computeTotals(data).total })

export const applyBranding = (docId, branding) => rpc('quote_apply_branding', { p_id: docId, p_branding: branding })

export async function listVersions(docId) {
  await getDocument(docId)
  const rows = await select(`quote_document_versions?document_id=eq.${q(docId)}&select=id,created_at,total,data->lines&order=created_at.desc`)
  return rows.map((r) => ({ id: r.id, createdAt: r.created_at, total: r.total, lines: Array.isArray(r.lines) ? r.lines.length : 0 }))
}

export const restoreVersion = (docId, versionId) => rpc('quote_restore_version', { p_id: docId, p_version: versionId })

export async function setFlags(docId, flags) {
  const body = {}
  if (flags.archived !== undefined) body.archived_at = flags.archived ? new Date().toISOString() : null
  if (flags.deleted !== undefined) body.deleted_at = flags.deleted ? new Date().toISOString() : null
  if (flags.status) body.status = flags.status
  if (!Object.keys(body).length) return
  const rows = await update(`quote_documents?id=eq.${q(docId)}`, body)
  if (!rows?.length) throw notFound()
}

// ---- Sharing -------------------------------------------------------------------------------------------------------

export async function listLinks(docId) {
  await getDocument(docId)
  const rows = await select(`quote_share_links?document_id=eq.${q(docId)}&revoked_at=is.null&select=id,token,permission,created_at&order=created_at`)
  return rows.map((r) => ({ id: r.id, token: r.token, permission: r.permission, createdAt: r.created_at }))
}

/**
 * A view link works for anyone who has it. An edit link is useless on its own: it also needs a six-digit code, which is
 * shown once to the owner, who passes it on separately.
 */
export async function createLink(docId, permission) {
  if (permission === 'view') {
    const existing = (await listLinks(docId)).find((l) => l.permission === 'view')
    if (existing) return existing
  } else {
    await getDocument(docId)
  }
  const code = permission === 'edit' ? String(randomInt(0, 1_000_000)).padStart(6, '0') : undefined
  const row = await insert('quote_share_links', { document_id: docId, token: randomToken(), permission, code_hash: code ? await hashSecret(code) : null })
  return { id: row.id, token: row.token, permission, createdAt: row.created_at, code }
}

export async function revokeLink(docId, linkId) {
  await getDocument(docId)
  await update(`quote_share_links?id=eq.${q(linkId)}&document_id=eq.${q(docId)}`, { revoked_at: new Date().toISOString() })
  await remove(`quote_share_sessions?link_id=eq.${q(linkId)}`)
}

export async function findShared(token) {
  if (!/^[\w-]{43}$/.test(String(token || ''))) return null
  const [link] = await select(`quote_share_links?token=eq.${q(token)}&revoked_at=is.null&select=id,permission,code_hash,document_id`)
  if (!link) return null
  const doc = await getDocument(link.document_id).catch(() => null)
  if (!doc) return null
  return { linkId: link.id, permission: link.permission, codeHash: link.code_hash, doc }
}

// ---- Backup --------------------------------------------------------------------------------------------------------

export const createBackup = () => rpc('quote_backup')
