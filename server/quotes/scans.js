// Photographed handwritten pages. Ported from HYW Smart Quote (src/server/scans.ts).
//
// The browser straightens and cleans each photo before upload (src/pages/quotes/lib/enhance.js), because image work on the
// server would need a native image library in the site's one function. The server keeps both pictures and asks the
// reading engines (ocr.js). Each page is read twice, independently, in two requests that run side by side (each one fits
// in the function's 60 seconds), and the two readings are then compared (lib/reconcile.js).
import { reconcilePage } from '../../src/pages/quotes/lib/reconcile.js'
import { DOC_TYPES } from '../../src/pages/quotes/lib/model.js'
import { computeTotals } from '../../src/pages/quotes/lib/money.js'
import { ApiError } from './http.js'
import { checkImage, readFile } from './documents.js'
import { insert, q, rpc, select, update } from './db.js'
import { engineFor, readWith } from './ocr.js'

export const MAX_PAGES = 20

export async function createScan() {
  const row = await insert('quote_scans', {})
  return row.id
}

async function requireScan(scanId) {
  const [row] = await select(`quote_scans?id=eq.${q(scanId)}&select=id,document_id,created_at`)
  if (!row) throw new ApiError(404, 'הסריקה לא נמצאה.')
  return row
}

async function pagesOf(scanId) {
  return select(`quote_scan_pages?scan_id=eq.${q(scanId)}&select=page_no,original_id,enhanced_id,readings,review&order=page_no`)
}

export async function getScan(scanId) {
  const scan = await requireScan(scanId)
  const pages = await pagesOf(scanId)
  return {
    id: scanId,
    documentId: scan.document_id,
    createdAt: scan.created_at,
    pages: pages.map((p) => ({ pageNo: p.page_no, originalId: p.original_id, enhancedId: p.enhanced_id, review: p.review })),
  }
}

export async function listOpenScans() {
  const scans = await select('quote_scans?document_id=is.null&select=id,created_at,quote_scan_pages(page_no)&order=created_at.desc&limit=10')
  return scans
    .filter((s) => s.quote_scan_pages?.length)
    .map((s) => ({ id: s.id, createdAt: s.created_at, pages: s.quote_scan_pages.length }))
}

export async function addPage(scanId, originalB64, enhancedB64) {
  const original = checkImage(originalB64, 1_500_000)
  const enhanced = checkImage(enhancedB64, 1_100_000)
  if (original.mime !== 'image/jpeg' || enhanced.mime !== 'image/jpeg') throw new ApiError(400, 'הצילום צריך להגיע כתמונת JPG.')
  return rpc('quote_add_scan_page', { p_scan: scanId, p_original: original.bytes.toString('base64'), p_enhanced: enhanced.bytes.toString('base64'), p_max: MAX_PAGES })
}

async function requirePage(scanId, pageNo) {
  const scan = await requireScan(scanId)
  if (scan.document_id) throw new ApiError(409, 'מהסריקה הזו כבר נוצר מסמך.', { documentId: scan.document_id })
  const [page] = await select(`quote_scan_pages?scan_id=eq.${q(scanId)}&page_no=eq.${Number(pageNo) || 0}&select=page_no,original_id,enhanced_id,readings,review`)
  if (!page) throw new ApiError(404, 'העמוד לא נמצא.')
  return page
}

/**
 * One independent reading of a page, into its slot (0 or 1). `zones` are the enlarged strips of the cleaned page, cut
 * in the browser. Nothing here corrects what was read: comparing the two readings is reconcile's job.
 */
export async function readSlot(scanId, pageNo, slot, zones) {
  const page = await requirePage(scanId, pageNo)
  if (page.review) return { done: true }
  const engine = engineFor(slot)
  const original = await readFile(page.original_id)
  if (!original) throw new ApiError(404, 'הצילום לא נמצא.')
  const strips = (Array.isArray(zones) ? zones : []).slice(0, 4).map((z) => checkImage(z, 1_000_000).bytes)
  const reading = await readWith(engine, [original.bytes, ...strips])
  await rpc('quote_store_reading', { p_scan: scanId, p_page: page.page_no, p_slot: slot, p_reading: { engine: engine.name, reading } })
  return { done: true, engine: engine.name }
}

/** Compares whatever readings arrived and keeps the result. One reading is enough; the screen then says so. */
export async function finishPage(scanId, pageNo) {
  const page = await requirePage(scanId, pageNo)
  if (page.review) return page.review
  const readings = (page.readings || []).filter(Boolean)
  if (!readings.length) throw new ApiError(502, 'שירות הזיהוי לא הצליח לקרוא את העמוד. אפשר לנסות שוב או להקליד ידנית.')
  const review = reconcilePage(readings)
  await update(`quote_scan_pages?scan_id=eq.${q(scanId)}&page_no=eq.${page.page_no}`, { review })
  return review
}

export async function deleteScan(scanId) {
  await rpc('quote_delete_scan', { p_scan: scanId })
}

/** Creates the document from what the person approved. A scan produces one document, even if the button is pressed twice. */
export function approveScan(scanId, type, data, branding, by) {
  return rpc('quote_approve_scan', {
    p_scan: scanId, p_type: type, p_first: DOC_TYPES[type].firstNumber, p_data: data, p_branding: branding, p_total: computeTotals(data).total, p_by: by,
  })
}
