// /api/quotes — quotes and work accounts (הצעות מחיר וחשבונות עבודה), merged from the HYW Smart Quote app.
// The screens are src/pages/quotes (served at /admin/quotes and, for customers, /q/<token>); the tables are
// supabase/quotes.sql.
//
// Staff actions need a signed-in site staff account (server/_auth.js: the Supabase token in the Authorization header).
// Customer actions (shared-*) need a share link token, and an edit link also needs the code that unlocked it (a cookie).
//
//   GET  ?action=<name>&...    reads and files
//   POST {action, ...}         changes
import { z } from 'zod'
import { adminUser } from './_auth.js'
import { DOC_TYPES, docDataSchema, docTypeSchema, todayIso } from '../src/pages/quotes/lib/model.js'
import { fileName } from '../src/pages/quotes/lib/document-html.js'
import { ApiError, checkOrigin, id, readBody, sendError, sendFile } from './quotes/http.js'
import * as docs from './quotes/documents.js'
import * as scans from './quotes/scans.js'
import { hasUnlocked, requireSharedEditor, requireSharedReader, unlockShared } from './quotes/shared.js'
import { ocrAvailable } from './quotes/ocr.js'
import { renderPdf } from './quotes/pdf.js'

const originOf = (req) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
  const proto = String(req.headers['x-forwarded-proto'] || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https')).split(',')[0]
  return `${proto}://${host}`
}

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined)

async function pdfOf(req, doc) {
  const assets = await docs.inlineAssets(doc.branding)
  return {
    bytes: await renderPdf({ number: doc.number, data: doc.data, branding: doc.branding, assets }, originOf(req)),
    name: fileName(DOC_TYPES[doc.type].label, doc.number, doc.data.clientName, 'pdf'),
  }
}

// ---- Customers (no sign-in) ----------------------------------------------------------------------------------------

async function shared(req, res, action, input) {
  const token = String(input.token || '')
  if (action === 'shared') {
    const link = await docs.findShared(token)
    if (!link) throw new ApiError(404, 'הקישור אינו פעיל יותר.')
    if (link.permission === 'edit' && !(await hasUnlocked(req, link))) return res.json({ permission: 'edit', locked: true })
    const { doc } = link
    return res.json({
      permission: link.permission,
      title: `${DOC_TYPES[doc.type].label} ${doc.number}`,
      number: doc.number, rev: doc.rev, data: doc.data, branding: doc.branding,
      assets: await docs.inlineAssets(doc.branding),
    })
  }
  if (action === 'shared-pdf') {
    const link = await requireSharedReader(req, token)
    const { bytes, name } = await pdfOf(req, link.doc)
    return sendFile(res, bytes, 'application/pdf', name)
  }
  checkOrigin(req)
  if (action === 'shared-unlock') {
    await unlockShared(req, res, token, z.string().max(20).parse(input.code))
    return res.json({ ok: true })
  }
  if (action === 'shared-save') {
    const link = await requireSharedEditor(req, token)
    const { rev, data } = z.object({ rev: z.number().int(), data: docDataSchema }).parse(input)
    return res.json(await docs.saveDocument(link.doc.id, rev, data))
  }
  throw new ApiError(404, 'לא נמצא.')
}

// ---- Staff ---------------------------------------------------------------------------------------------------------

async function staff(req, res, action, input, user) {
  const settings = () => docs.getSettings(originOf(req))
  switch (action) {
    // reads
    case 'home': {
      const s = await settings()
      return res.json({ settings: s, recent: await docs.listDocuments({ limit: 5 }), ocrReady: ocrAvailable() })
    }
    case 'settings': return res.json({ settings: await settings(), ocrReady: ocrAvailable() })
    case 'documents': return res.json(await docs.listDocuments({
      q: String(input.q || '').slice(0, 100) || null,
      type: docTypeSchema.optional().catch(undefined).parse(input.type || undefined),
      from: date.parse(input.from || undefined),
      to: date.parse(input.to || undefined),
      archived: input.archived === '1' || input.archived === true,
    }))
    case 'document': return res.json(await docs.getDocument(id(input.id)))
    case 'versions': return res.json(await docs.listVersions(id(input.id)))
    case 'links': return res.json(await docs.listLinks(id(input.id)))
    case 'file': {
      const f = await docs.readFile(id(input.id))
      if (!f) throw new ApiError(404, 'הקובץ לא נמצא.')
      return sendFile(res, f.bytes, f.mime, null, { cache: 'private, max-age=31536000, immutable' })
    }
    case 'pdf': {
      const { bytes, name } = await pdfOf(req, await docs.getDocument(id(input.id)))
      return sendFile(res, bytes, 'application/pdf', name)
    }
    case 'scan': return res.json(await scans.getScan(id(input.id)))
    case 'open-scans': return res.json({ open: await scans.listOpenScans(), ocrReady: ocrAvailable() })
    case 'backup': {
      const json = JSON.stringify(await docs.createBackup())
      return sendFile(res, Buffer.from(json), 'application/json', `kurkoos-quotes-backup-${todayIso()}.json`)
    }

    // changes
    case 'create': {
      const { type, data } = z.object({ type: docTypeSchema, data: docDataSchema }).parse(input)
      return res.json(await docs.createDocument(type, data, (await settings()).branding, user.id))
    }
    case 'save': {
      const { rev, data } = z.object({ rev: z.number().int(), data: docDataSchema }).parse(input)
      return res.json(await docs.saveDocument(id(input.id), rev, data))
    }
    case 'flags': {
      const { refreshBranding, ...flags } = z.object({
        archived: z.boolean().optional(), deleted: z.boolean().optional(), status: z.enum(['draft', 'sent']).optional(),
        refreshBranding: z.literal(true).optional(),
      }).parse(input.flags || {})
      if (refreshBranding) return res.json(await docs.applyBranding(id(input.id), (await settings()).branding))
      await docs.setFlags(id(input.id), flags)
      return res.json({ ok: true })
    }
    case 'copy': {
      const source = await docs.getDocument(id(input.id))
      return res.json(await docs.createDocument(source.type, { ...source.data, date: todayIso() }, (await settings()).branding, user.id))
    }
    case 'restore': return res.json(await docs.restoreVersion(id(input.id), id(input.versionId)))
    case 'link': return res.json(await docs.createLink(id(input.id), z.enum(['view', 'edit']).parse(input.permission)))
    case 'revoke': {
      await docs.revokeLink(id(input.id), id(input.linkId))
      return res.json({ ok: true })
    }
    case 'save-settings': return res.json(await docs.saveSettings(input.settings))
    case 'brand-image': return res.json({ id: await docs.saveBrandImage(input.b64) })
    case 'scan-create': return res.json({ id: await scans.createScan() })
    case 'scan-page': return res.json(await scans.addPage(id(input.id), input.original, input.enhanced))
    case 'scan-read': return res.json(await scans.readSlot(id(input.id), Number(input.page), input.slot === 1 ? 1 : 0, input.zones))
    case 'scan-finish': return res.json(await scans.finishPage(id(input.id), Number(input.page)))
    case 'scan-delete': {
      await scans.deleteScan(id(input.id))
      return res.json({ ok: true })
    }
    case 'scan-approve': {
      const { type, data } = z.object({ type: docTypeSchema, data: docDataSchema }).parse(input)
      return res.json(await scans.approveScan(id(input.id), type, data, (await settings()).branding, user.id))
    }
    default: throw new ApiError(404, 'לא נמצא.')
  }
}

const READS = new Set(['home', 'settings', 'documents', 'document', 'versions', 'links', 'file', 'pdf', 'scan', 'open-scans', 'backup', 'shared', 'shared-pdf'])

export default async function handler(req, res) {
  try {
    const query = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams)
    const input = req.method === 'GET' ? query : await readBody(req)
    const action = String(input.action || '')
    if (req.method === 'GET' ? !READS.has(action) : (req.method !== 'POST' || READS.has(action))) throw new ApiError(405, 'הבקשה אינה תקינה.')
    if (action.startsWith('shared')) return await shared(req, res, action, input)
    const user = await adminUser(req)
    if (!user) throw new ApiError(401, 'צריך להתחבר מחדש לניהול האתר.')
    return await staff(req, res, action, input, user)
  } catch (error) {
    return sendError(res, error)
  }
}
