// Price quotes (/admin/quotes) and the customer links (/q/<token>).
//
// One route, /api/quotes?p=<path>, with the path and the method choosing the action (the API folder holds one gateway only).
// Staff actions need the same signed-in account as the rest of the site admin (server/_auth.js). The /shared/ actions
// are public: a view link opens for whoever has it, an edit link shows nothing until its code is entered.
// Tables and rules: supabase/quotes.sql.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { adminUser } from './_auth.js'
import { env, QUOTA_STOP } from './finance/env.js'
import { one, rpc, sb, storageUsage } from './finance/db.js'
import { ApiError, checkPage, ocrReady, readPage } from './quotes-ocr.js'
import { asShown, BUILTIN_LOGO, checkBranding, checkDoc, checkName, checkSettings, DEFAULT_SETTINGS, docRef, DOC_TYPES, InvalidData } from '../src/pages/quotes/lib/model.js'
import { computeTotals } from '../src/pages/quotes/lib/money.js'
import { learnedPrompt, learnFrom } from '../src/pages/quotes/lib/reading.js'
import { reconcilePage, rowsToCheck } from '../src/pages/quotes/lib/reconcile.js'

const BUCKET = 'quote-files'
const MAX_PAGES = 20

const missing = (what = 'המסמך לא נמצא.') => new ApiError(404, what)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const id = (v) => { if (!UUID.test(String(v))) throw missing('לא נמצא.'); return String(v).toLowerCase() }

/* ---------- storage (service role) ---------- */
const auth = () => ({ apikey: env.sbKey(), Authorization: `Bearer ${env.sbKey()}` })
const storage = (path, init = {}) => fetch(`${env.sbUrl()}/storage/v1/${path}`, { ...init, headers: { ...auth(), ...init.headers } })
async function removeFiles(ids) {
  if (!ids.length) return
  const r = await storage(`object/${BUCKET}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: ids }) })
  if (!r.ok) throw new Error(`storage remove ${r.status}`)
}
const brandFiles = (b) => [b.logoId, b.signatureId, b.stampId].filter((x) => x && x !== BUILTIN_LOGO)
async function assertFiles(ids) {
  const unique = [...new Set(ids)]
  if (unique.length && (await rpc('quote_files_found', { p_ids: unique })) !== unique.length) throw new ApiError(400, 'אחת התמונות לא נמצאה. יש להעלות אותה שוב.')
}
/* short-lived addresses of the pictures, for a customer who has no account */
async function signedAssets(b) {
  const pairs = await Promise.all(brandFiles(b).map(async (f) => {
    const r = await storage(`object/sign/${BUCKET}/${f}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 6 * 3600 }) })
    const d = r.ok ? await r.json() : null
    return d?.signedURL ? [f, `${env.sbUrl()}/storage/v1${d.signedURL}`] : null
  }))
  return Object.fromEntries(pairs.filter(Boolean))
}

/* ---------- documents ---------- */
const toRecord = (r) => ({ id: r.id, type: r.type, number: r.number, status: r.status, archived: r.archived_at !== null, rev: r.rev, scanId: r.scan_id, data: r.data, branding: r.branding, updatedAt: r.updated_at })
async function getDocument(docId) {
  const row = await one(`quote_documents?id=eq.${docId}&deleted_at=is.null&select=*`)
  if (!row) throw missing()
  return toRecord(row)
}
const getSettings = async () => (await one('quote_settings?id=eq.1&select=settings'))?.settings || DEFAULT_SETTINGS
function docResult(r) {
  if (r.doc) return toRecord(r.doc)
  if (r.error === 'conflict') throw new ApiError(409, 'המסמך עודכן ממכשיר אחר.', { conflict: true })
  if (r.error === 'exists') throw new ApiError(409, 'מהסריקה הזו כבר נוצר מסמך.', { documentId: r.id })
  throw missing(r.error === 'version' ? 'הגרסה לא נמצאה.' : undefined)
}
const docType = (t) => { if (!Object.hasOwn(DOC_TYPES, t)) throw new ApiError(400, 'סוג המסמך אינו מוכר.'); return t }
const create = async (type, data, branding, scan = null) =>
  docResult(await rpc('quote_create', { p_type: type, p_first: DOC_TYPES[type].firstNumber, p_data: data, p_branding: branding, p_total: computeTotals(data).total, p_scan: scan }))
const save = async (docId, rev, data) => {
  if (!Number.isInteger(rev)) throw new ApiError(400, 'הבקשה אינה תקינה.')
  return docResult(await rpc('quote_save', { p_id: docId, p_rev: rev, p_data: data, p_branding: null, p_total: computeTotals(data).total }))
}
const rebrand = async (docId, branding) => docResult(await rpc('quote_save', { p_id: docId, p_rev: null, p_data: null, p_branding: branding, p_total: null }))
async function listDocuments(query) {
  const limit = Math.min(300, Number.parseInt(query.get('limit'), 10) || 300)
  const q = (query.get('q') || '').trim().slice(0, 100).toLowerCase()
  const type = query.get('type'), from = day(query.get('from')), to = day(query.get('to'))
  // the recycle bin shows everything that was deleted, from the archive too
  const path = (query.get('deleted') === '1' ? 'quote_documents?deleted_at=not.is.null' : `quote_documents?deleted_at=is.null&archived_at=${query.get('archived') === '1' ? 'not.is' : 'is'}.null`)
    + (Object.hasOwn(DOC_TYPES, type || '') ? `&type=eq.${type}` : '') + (from ? `&doc_date=gte.${from}` : '') + (to ? `&doc_date=lte.${to}` : '')
    + '&select=id,type,number,status,client_name,subject,doc_date,total,updated_at,name:data->name,ref:data->ref,internal:data->internal&order=updated_at.desc,id'
  // The search is a plain "contains" over the light rows, so no character typed in it has a special meaning.
  const step = q ? 1000 : limit, found = []
  for (let offset = 0; found.length < limit; offset += step) {
    const rows = await sb(`${path}&limit=${step}&offset=${offset}`)
    found.push(...rows.filter((r) => [r.name, r.client_name, r.subject, r.ref, String(r.number)].some((v) => (v || '').toLowerCase().includes(q))))
    if (rows.length < step) break
  }
  return found.slice(0, limit).map((r) => ({ id: r.id, type: r.type, number: docRef(r.number, r), status: r.status, name: r.name || '', internal: r.internal === true, clientName: r.client_name, subject: r.subject, date: r.doc_date, total: r.total, updatedAt: r.updated_at }))
}
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null)

/* ---------- customer links ---------- */
const sha256 = (v) => createHash('sha256').update(v).digest('hex')
const randomToken = () => randomBytes(32).toString('base64url')
const derive = (secret, salt) => new Promise((ok, fail) => scrypt(secret, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? fail(e) : ok(k))))
async function hashCode(code) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(code, salt)).toString('hex')}` }
async function codeMatches(code, stored) { const [salt, key] = stored.split(':').map((h) => Buffer.from(h, 'hex')); return timingSafeEqual(await derive(code, salt), key) }

const linkOut = (l) => ({ id: l.id, token: l.token, permission: l.permission, createdAt: l.created_at })
const links = async (docId) => (await sb(`quote_links?document_id=eq.${docId}&revoked_at=is.null&select=id,token,permission,created_at&order=created_at`)).map(linkOut)
const gone = () => new ApiError(404, 'הקישור אינו פעיל יותר.')
async function findShared(token) {
  if (!/^[\w-]{43}$/.test(token)) throw gone()
  const link = await one(`quote_links?token=eq.${token}&revoked_at=is.null&select=*`)
  if (!link) throw gone()
  return { link, doc: await getDocument(link.document_id).catch((e) => { throw e.status === 404 ? gone() : e }) }
}
const cookieName = (linkId) => `kq_${linkId.slice(0, 8)}`
async function unlocked(req, link) {
  const value = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${cookieName(link.id)}=`))?.split('=')[1]
  if (!value) return false
  return !!(await one(`quote_link_sessions?token_hash=eq.${sha256(value)}&link_id=eq.${link.id}&expires_at=gt.${new Date().toISOString()}&select=link_id`))
}
async function sharedRoute(req, res, method, [token, action], body) {
  const { link, doc } = await findShared(token || '')
  if (method === 'POST' && action === 'unlock') {
    if (link.permission !== 'edit' || !link.code_hash) throw gone()
    if (!(await rpc('quote_attempt', { p_key: `link:${link.id}`, p_max: 8, p_minutes: 60 }))) throw new ApiError(429, 'היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד שעה.')
    if (!(await codeMatches(String(body.code || '').trim().slice(0, 20), link.code_hash))) throw new ApiError(403, 'הקוד אינו נכון.')
    await sb(`quote_attempts?key=eq.link:${link.id}`, { method: 'DELETE' })
    const session = randomToken()
    await sb('quote_link_sessions', { method: 'POST', body: { token_hash: sha256(session), link_id: link.id, expires_at: new Date(Date.now() + 30 * 86400_000).toISOString() } })
    const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(String(req.headers.host || ''))
    res.setHeader('Set-Cookie', `${cookieName(link.id)}=${session}; Path=/api/quotes; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${local ? '' : '; Secure'}`)
    return { ok: true }
  }
  if (action) throw missing('לא נמצא.')
  const open = link.permission === 'view' || (await unlocked(req, link))
  if (method === 'GET') {
    if (!open) return { locked: true }
    // what an internal document does not show is not sent to a view link either; whoever may edit needs the whole document
    const { data: { name: _, ...data }, branding } = link.permission === 'view' ? asShown(doc) : doc
    return { permission: link.permission, type: doc.type, number: doc.number, rev: doc.rev, data, branding, assets: await signedAssets(branding) }
  }
  if (method === 'PUT') {
    if (link.permission !== 'edit') throw new ApiError(403, 'הקישור הזה מיועד לצפייה בלבד.')
    if (!open) throw new ApiError(403, 'צריך להזין את קוד הגישה.')
    return { rev: (await save(doc.id, body.rev, checkDoc({ ...body.data, name: doc.data.name, ref: doc.data.ref }))).rev }
  }
  throw new ApiError(405, 'הפעולה אינה נתמכת.')
}

/* ---------- scans ---------- */
async function getScan(scanId) {
  const scan = await one(`quote_scans?id=eq.${scanId}&select=*`)
  if (!scan) throw missing('הסריקה לא נמצאה.')
  const pages = await sb(`quote_scan_pages?scan_id=eq.${scanId}&select=page_no,original_id,enhanced_id,review&order=page_no`)
  return { id: scan.id, documentId: scan.document_id, createdAt: scan.created_at, pages: pages.map((p) => ({ pageNo: p.page_no, originalId: p.original_id, enhancedId: p.enhanced_id, review: p.review })) }
}
/* The last documents that came from photos, as a person left them, against what was read for them. A page is read without it too. */
async function learned() {
  try {
    const docs = await sb('quote_documents?scan_id=not.is.null&deleted_at=is.null&select=scan_id,lines:data->lines&order=updated_at.desc&limit=6')
    if (!docs.length) return ''
    return learnedPrompt(learnFrom(docs, await sb(`quote_scan_pages?scan_id=in.(${docs.map((d) => d.scan_id).join(',')})&select=scan_id,rows:review->rows`)))
  } catch (e) { console.error('quotes learned', e.message); return '' }
}
async function scanRoute(method, [scanId, part, pageNo, action], body) {
  if (!scanId) {
    if (method === 'GET') {
      const rows = await sb('quote_scans?document_id=is.null&select=*,quote_scan_pages(page_no)&order=created_at.desc&limit=20')
      return { ocrReady: ocrReady(), open: rows.filter((s) => s.quote_scan_pages.length).map((s) => ({ id: s.id, name: s.name || '', createdAt: s.created_at, pages: s.quote_scan_pages.length })) }
    }
    if (method === 'POST') {
      // the project is on the free plan (1 GB): stop at the same mark as the finance system
      if ((await storageUsage()) >= QUOTA_STOP) throw new ApiError(507, 'האחסון כמעט מלא. צריך לפנות מקום לפני שסורקים עוד דפים.')
      return { id: (await sb('quote_scans', { method: 'POST', body: {} }))[0].id }
    }
    throw new ApiError(405, 'הפעולה אינה נתמכת.')
  }
  id(scanId)
  if (!part) {
    if (method === 'GET') return { ...(await getScan(scanId)), ocrReady: ocrReady() }
    if (method === 'DELETE') {
      const scan = await getScan(scanId)
      // the condition is in the delete itself: a scan that became a document a moment ago keeps its photos
      const deleted = await sb(`quote_scans?id=eq.${scanId}&document_id=is.null`, { method: 'DELETE' })
      if (!deleted.length) throw new ApiError(409, 'הצילום שייך למסמך קיים ולכן לא נמחק.')
      await removeFiles(scan.pages.flatMap((p) => [p.originalId, p.enhancedId]))
      return { ok: true }
    }
  }
  if (!part && method === 'PATCH') {
    if (!(await sb(`quote_scans?id=eq.${scanId}`, { method: 'PATCH', body: { name: checkName(body.name) } })).length) throw missing('הסריקה לא נמצאה.')
    return { ok: true }
  }
  if (method !== 'POST') throw new ApiError(405, 'הפעולה אינה נתמכת.')
  if (part === 'approve') {
    const data = checkDoc({ ...body.data, name: (await one(`quote_scans?id=eq.${scanId}&select=*`))?.name || '' })
    const doc = await create(docType(body.type), data, (await getSettings()).branding, scanId)
    // What was approved against the photo, so the editor can say when the document no longer matches the handwriting.
    const written = Number.isFinite(body.written) ? body.written : null
    const first = await one(`quote_scan_pages?scan_id=eq.${scanId}&select=page_no,review&order=page_no&limit=1`)
    const checked = { written, lines: data.lines.map(({ id: lineId, text, qty, price }) => ({ id: lineId, text: text.slice(0, 80), qty, price })) }
    if (first) await sb(`quote_scan_pages?scan_id=eq.${scanId}&page_no=eq.${first.page_no}`, { method: 'PATCH', body: { review: { ...first.review, checked } } }).catch((e) => console.error('quotes checked', e.message))
    return doc
  }
  // Reading the handwriting again from the start. The photos stay; the old readings go.
  if (part === 'reread') {
    if ((await getScan(scanId)).documentId) throw new ApiError(409, 'מהסריקה הזו כבר נוצר מסמך.')
    await sb(`quote_scan_pages?scan_id=eq.${scanId}`, { method: 'PATCH', body: { reading_a: null, reading_b: null, review: null } })
    return { ok: true }
  }
  if (part !== 'pages') throw missing('לא נמצא.')
  if (!pageNo) {
    const files = [id(body.originalId), id(body.enhancedId)]
    await assertFiles(files)
    const r = await rpc('quote_add_page', { p_scan: scanId, p_original: files[0], p_enhanced: files[1], p_max: MAX_PAGES })
    if (r.error === 'full') throw new ApiError(400, `אפשר לסרוק עד ${MAX_PAGES} עמודים במסמך אחד.`)
    if (r.error) docResult(r)
    return { pageNo: r.page_no }
  }
  if (!/^\d{1,2}$/.test(pageNo)) throw missing('העמוד לא נמצא.')
  const key = `quote_scan_pages?scan_id=eq.${scanId}&page_no=eq.${pageNo}`
  const page = await one(`${key}&select=*`)
  if (!page) throw missing('העמוד לא נמצא.')
  /* Every page is read twice and then looked at again row by row, each in its own call (a call has 60 seconds). Then all are compared. */
  const readings = [page.reading_a, page.reading_b].filter(Boolean)
  if (action === 'read' || action === 'check') {
    const column = body.slot === 1 ? 'reading_b' : 'reading_a'
    if (page.review || (action === 'read' ? page[column] : !readings.length || readings[0].look)) return { ok: true }
    const images = Array.isArray(body.images) ? body.images : []
    if (images.length < 2 || images.length > 5 || images.some((s) => typeof s !== 'string' || !s.startsWith('/9j/') || !/^[A-Za-z0-9+/]+=*$/.test(s))) throw new ApiError(400, 'הבקשה אינה תקינה.')
    // the second reading works without the earlier corrections (see learnedPrompt)
    const ask = { images, quick: body.quick === true, learned: action === 'read' && body.slot === 1 ? '' : await learned() }
    const change = action === 'check'
      ? { [page.reading_a ? 'reading_a' : 'reading_b']: { ...readings[0], look: await checkPage({ ...ask, rows: rowsToCheck(readings) }) } }
      : { [column]: await readPage({ ...ask, slot: body.slot === 1 ? 1 : 0 }) }
    await sb(key, { method: 'PATCH', body: change })
    return { ok: true }
  }
  if (action === 'review') {
    if (page.review) return page.review
    if (!readings.length) throw new ApiError(409, 'העמוד עוד לא נקרא.')
    const review = reconcilePage(readings, readings[0].look)
    await sb(key, { method: 'PATCH', body: { review } })
    return review
  }
  throw missing('לא נמצא.')
}

/* ---------- a copy of everything, in parts (the browser puts them together with the pictures) ---------- */
const BACKUP = {
  settings: 'quote_settings?select=*&order=id', counters: 'quote_counters?select=*&order=doc_type', documents: 'quote_documents?select=*&order=id',
  versions: 'quote_versions?select=*&order=id', scans: 'quote_scans?select=*&order=id', pages: 'quote_scan_pages?select=*&order=scan_id,page_no',
}
const BACKUP_STEP = 60

/* ---------- staff ---------- */
async function staffRoute(method, [area, docId, part, partId], query, body) {
  if (area === 'settings') {
    if (method === 'GET') return getSettings()
    if (method === 'PUT') {
      const settings = checkSettings(body)
      await assertFiles(brandFiles(settings.branding))
      await sb('quote_settings', { method: 'POST', body: { id: 1, settings, updated_at: new Date().toISOString() }, prefer: 'resolution=merge-duplicates' })
      return { ok: true }
    }
  }
  if (area === 'backup' && method === 'GET') {
    const table = query.get('table')
    if (!Object.hasOwn(BACKUP, table)) throw missing('לא נמצא.')
    const from = Math.max(0, Number.parseInt(query.get('from'), 10) || 0)
    const rows = await sb(`${BACKUP[table]}&offset=${from}&limit=${BACKUP_STEP}`)
    return { rows, next: rows.length === BACKUP_STEP ? from + BACKUP_STEP : null }
  }
  if (area !== 'documents') throw missing('לא נמצא.')
  if (!docId) {
    if (method === 'GET') {
      return listDocuments(query)
    }
    if (method === 'POST') return create(docType(body.type), checkDoc(body.data), (await getSettings()).branding)
    throw new ApiError(405, 'הפעולה אינה נתמכת.')
  }
  id(docId)
  if (!part) {
    if (method === 'GET') return getDocument(docId)
    if (method === 'PUT') return save(docId, body.rev, checkDoc(body.data))
    if (method === 'PATCH') {
      if (typeof body.name === 'string') {
        const doc = await getDocument(docId)
        return save(docId, doc.rev, checkDoc({ ...doc.data, name: body.name }))
      }
      if (body.refreshBranding === true) return rebrand(docId, (await getSettings()).branding)
      if (body.branding) {
        const branding = checkBranding(body.branding)
        await assertFiles(brandFiles(branding))
        return rebrand(docId, branding)
      }
      const change = {}, now = new Date().toISOString()
      if (typeof body.archived === 'boolean') change.archived_at = body.archived ? now : null
      if (typeof body.deleted === 'boolean') change.deleted_at = body.deleted ? now : null
      if (body.status === 'draft' || body.status === 'sent') change.status = body.status
      if (!Object.keys(change).length) throw new ApiError(400, 'הבקשה אינה תקינה.')
      if (!(await sb(`quote_documents?id=eq.${docId}`, { method: 'PATCH', body: change })).length) throw missing()
      return { ok: true }
    }
  }
  if (part === 'copy' && method === 'POST') {
    const doc = await getDocument(docId)
    return create(doc.type, { ...doc.data, name: doc.data.name ? `${doc.data.name} (עותק)`.slice(0, 120) : '', ref: '', date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date()) }, doc.branding)
  }
  if (part === 'versions') {
    if (method === 'GET') {
      await getDocument(docId)
      return (await sb(`quote_versions?document_id=eq.${docId}&select=id,created_at,total,lines:data->lines&order=created_at.desc`)).map((v) => ({ id: v.id, createdAt: v.created_at, total: v.total, lines: v.lines.length }))
    }
    if (method === 'POST') return docResult(await rpc('quote_restore', { p_id: docId, p_version: id(partId) }))
  }
  if (part === 'links') {
    const doc = await getDocument(docId)
    if (method === 'GET') return links(doc.id)
    if (method === 'DELETE') {
      await sb(`quote_links?id=eq.${id(partId)}&document_id=eq.${docId}`, { method: 'PATCH', body: { revoked_at: new Date().toISOString() } })
      await sb(`quote_link_sessions?link_id=eq.${partId}`, { method: 'DELETE' })
      return { ok: true }
    }
    if (method === 'POST') {
      const permission = body.permission === 'edit' ? 'edit' : 'view'
      const existing = permission === 'view' && (await links(doc.id)).find((l) => l.permission === 'view')
      if (existing) return existing
      // the code is shown once, to whoever made the link, and is passed on separately
      const code = permission === 'edit' ? String(randomInt(0, 1_000_000)).padStart(6, '0') : undefined
      const [row] = await sb('quote_links', { method: 'POST', body: { document_id: docId, token: randomToken(), permission, code_hash: code ? await hashCode(code) : null } })
      return { ...linkOut(row), code }
    }
  }
  throw missing('לא נמצא.')
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (!env.sbUrl() || !env.sbKey()) throw new ApiError(503, 'השרת לא מחובר למסד הנתונים.')
    const url = new URL(String(req.query?.p ?? new URL(req.url, 'http://x').searchParams.get('p') ?? ''), 'http://x')
    const path = url.pathname.split('/').filter(Boolean)
    const method = req.method || 'GET'
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    if (path[0] === 'shared') return res.status(200).json(await sharedRoute(req, res, method, path.slice(1), body))
    if (!(await adminUser(req))) throw new ApiError(401, 'צריך להתחבר מחדש למערכת הניהול.')
    return res.status(200).json(path[0] === 'scans' ? await scanRoute(method, path.slice(1), body) : await staffRoute(method, path, url.searchParams, body))
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message, ...e.extra })
    if (e instanceof InvalidData) return res.status(400).json({ error: e.message })
    console.error('quotes', e)
    if (/quote_\w+/.test(e.message) && /schema cache|does not exist/.test(e.message)) return res.status(503).json({ error: 'הטבלאות של הצעות המחיר עוד לא הותקנו. צריך להריץ את supabase/quotes.sql.' })
    return res.status(500).json({ error: 'משהו השתבש. אפשר לנסות שוב.' })
  }
}
