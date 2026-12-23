// One PDF for the accountant (owner, 2026-12-21: "merge all the documents into one bound PDF, every document on its own page,
// so it is easy to see everything instead of many files"). Built on the server with pdf-lib, nothing to install:
//   1. a contents page (or several): every document with its date, supplier, number, company, amount and the page it starts on
//   2. every document from a new page, under a slim header line "מסמך 3 מתוך 24 · ספק · מס׳ · תאריך · סכום":
//      a PDF keeps its own pages (drawn as vector, scaled a little to make room for the header), a photo is fitted to an A4
//      page, an email receipt (Meta and the like, saved as HTML) is written out as text
//   3. a document that can't go in (a Word file, an encrypted PDF, a TIFF) gets a page that says so, and its original is
//      returned in `separate` to be attached on its own.
// Tested in scripts/finance-bundle-tests.mjs.
import { PDFDocument, PDFName, PDFNumber, PDFHexString, PDFNull, rgb } from 'pdf-lib'
import ttf from '../../src/pages/quotes/lib/ttf.js'
import { HEBREW_400, HEBREW_700, LATIN_400, LATIN_700 } from './pdfFonts.js'

const A4 = [595.28, 841.89]
const M = 40                  // page margin
const BAND = 26               // the header line above every document page
const INK = rgb(0.03, 0.16, 0.23)       // the brand's navy
const GREY = rgb(0.42, 0.46, 0.5)
const LINE = rgb(0.86, 0.88, 0.9)

/* ---------- text: right to left, two font subsets ---------- */
const HEB = /[\u0590-\u05FF\uFB1D-\uFB4F]/
const STRONG_LTR = /[A-Za-z0-9\u00C0-\u024F]/
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' }

/** a line of mixed Hebrew / Latin / numbers in the order it is drawn left to right, with a right-to-left base direction */
export function visual(text) {
  const s = String(text ?? '')
  if (!HEB.test(s)) return s
  // runs: Latin letters and digits (with the punctuation that sits between them: 1,234.50 · 17.12.2026 · A-12) stay left to right
  const runs = []
  let i = 0
  while (i < s.length) {
    if (STRONG_LTR.test(s[i]) || (/[₪$€]/.test(s[i]) && /[0-9]/.test(s[i + 1] || ''))) {
      let j = i + 1
      // a space or a sign between two Latin words / numbers belongs to them ("Meta Platforms Ireland", "Dec 14-17, 2026")
      // a space joins only words of a Latin phrase; two numbers with a space between them stay apart ("סאלד 24 ₪10,384.00")
      const joins = (k) => /[A-Za-z\u00C0-\u024F]/.test(s.slice(i, k)) ? /^[ .,:/\-_%+₪$€@#()]*[A-Za-z0-9\u00C0-\u024F]/.test(s.slice(k, k + 6)) : /^[.,:/\-_%+@#]*[0-9]/.test(s.slice(k, k + 4)) && s[k] !== ' '
      while (j < s.length && (STRONG_LTR.test(s[j]) || (/[ .,:/\-_%+₪$€@#()]/.test(s[j]) && joins(j)) || (/[%₪$€]/.test(s[j]) && s[j - 1] !== ' '))) j++
      runs.push({ ltr: true, t: s.slice(i, j) }); i = j
    } else {
      let j = i + 1
      while (j < s.length && !STRONG_LTR.test(s[j]) && !(/[₪$€]/.test(s[j]) && /[0-9]/.test(s[j + 1] || ''))) j++
      runs.push({ ltr: false, t: s.slice(i, j) }); i = j
    }
  }
  return runs.reverse().map((r) => (r.ltr ? r.t : [...r.t].reverse().map((c) => MIRROR[c] || c).join(''))).join('')
}

export async function fontsFor(pdf) {
  pdf.registerFontkit(ttf)
  const emb = async (b64, name) => pdf.embedFont(Buffer.from(b64, 'base64'), { customName: name })
  return {
    he: [await emb(HEBREW_400, 'Heebo-he-400'), await emb(HEBREW_700, 'Heebo-he-700')],
    la: [await emb(LATIN_400, 'Heebo-la-400'), await emb(LATIN_700, 'Heebo-la-700')],
  }
}

// each letter in the subset that has it; a letter neither has becomes a space (never a crash in the middle of a send)
function pieces(fonts, text, bold) {
  const w = bold ? 1 : 0
  const has = (f, ch) => f.getCharacterSet().includes(ch.codePointAt(0))
  const out = []
  for (const ch of String(text)) {
    const f = has(fonts.he[w], ch) && !/[0-9A-Za-z]/.test(ch) ? fonts.he[w] : has(fonts.la[w], ch) ? fonts.la[w] : null
    const c = f ? ch : ' '; const font = f || fonts.la[w]
    const last = out[out.length - 1]
    if (last && last.font === font) last.t += c; else out.push({ font, t: c })
  }
  return out
}
export function widthOf(fonts, text, size, bold = false) {
  return pieces(fonts, visual(text), bold).reduce((s, p) => s + p.font.widthOfTextAtSize(p.t, size), 0)
}
/** draw a line; `align` right (default, Hebrew) or left, at x = the edge it is aligned to */
export function drawText(page, fonts, text, { x, y, size = 10, bold = false, color = INK, align = 'right', max = Infinity }) {
  let t = String(text ?? '')
  while (t.length > 1 && widthOf(fonts, t, size, bold) > max) t = t.slice(0, -2) + '…'
  const vis = visual(t)
  const w = widthOf(fonts, t, size, bold)
  let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  for (const p of pieces(fonts, vis, bold)) { page.drawText(p.t, { x: cx, y, size, font: p.font, color }); cx += p.font.widthOfTextAtSize(p.t, size) }
  return w
}
/** a paragraph wrapped to `width`, right to left; returns the y under it */
export function drawWrapped(page, fonts, text, { x, y, width, size = 10, lead = 1.45, color = INK, bottom = M }) {
  let cy = y
  for (const para of String(text || '').split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    let line = ''
    // a line with no Hebrew (the English of a Meta receipt) reads left to right, from the left margin
    const ltr = !HEB.test(para)
    const flush = () => { if (cy < bottom) return false; drawText(page, fonts, line, ltr ? { x: x - width, y: cy, size, color, align: 'left' } : { x, y: cy, size, color }); cy -= size * lead; line = ''; return true }
    for (const w of words) {
      const next = line ? `${line} ${w}` : w
      if (widthOf(fonts, next, size) > width && line) { if (!flush()) return cy; line = w } else line = next
    }
    if (line && !flush()) return cy
    if (!words.length) cy -= size * 0.6
  }
  return cy
}

/* ---------- what each document is ---------- */
const money = (v, cur = 'ILS') => (v === null || v === undefined || v === '' ? '' : `${cur === 'ILS' ? '₪' : `${cur} `}${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const day = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('.') : '')
const KIND = { invoice: 'חשבונית מס', invoice_receipt: 'חשבונית מס/קבלה', receipt: 'קבלה', credit: 'חשבונית זיכוי', supplier_bill: 'דרישת תשלום', payment_confirmation: 'אישור תשלום', proforma: 'חשבון עסקה' }
export const headerOf = (d, i, n, companies = {}) => [`מסמך ${i} מתוך ${n}`, d.supplier_name || d.file_name || 'מסמך', d.doc_number ? `מס׳ ${d.doc_number}` : '', day(d.issue_date), money(d.total_amount, d.currency), companies[d.business_id] || ''].filter(Boolean).join(' · ')

/** the readable text of an email saved as HTML (a Meta receipt): lines, no tags, no styles */
export function htmlText(html) {
  return String(html || '')
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table|section)>/gi, '\n').replace(/<\/t[dh]>/gi, '   ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n')
    .slice(0, 12000)
}
const kindOf = (d) => {
  const m = String(d.file_mime || '').toLowerCase(); const n = String(d.file_name || '').toLowerCase()
  if (m === 'application/pdf' || n.endsWith('.pdf')) return 'pdf'
  if (/image\/(jpe?g|png)/.test(m) || /\.(jpe?g|png)$/.test(n)) return m.includes('png') || n.endsWith('.png') ? 'png' : 'jpg'
  if (m.startsWith('text/html') || /\.html?$/.test(n)) return 'html'
  return 'other'
}

function header(page, fonts, text, w, h) {
  page.drawRectangle({ x: 0, y: h - BAND, width: w, height: BAND, color: rgb(0.95, 0.96, 0.96) })
  page.drawLine({ start: { x: 0, y: h - BAND }, end: { x: w, y: h - BAND }, thickness: 0.5, color: LINE })
  drawText(page, fonts, text, { x: w - 16, y: h - BAND + 9, size: 8.5, color: INK, max: w - 32 })
}

// a clickable area that jumps to a page (the contents rows)
function linkTo(pdf, page, [x1, y1, x2, y2], target) {
  if (!target) return
  const ctx = pdf.context
  const annot = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x1, y1, x2, y2], Border: [0, 0, 0], Dest: [target.ref, PDFName.of('XYZ'), PDFNull, PDFNull, PDFNull] }))
  const list = page.node.lookup(PDFName.of('Annots'))
  if (list) list.push(annot); else page.node.set(PDFName.of('Annots'), ctx.obj([annot]))
}
// the file's bookmarks (outline), flat, in order
function outline(pdf, items) {
  const ctx = pdf.context
  const refs = items.map(() => ctx.nextRef())
  const root = ctx.nextRef()
  items.forEach((it, i) => {
    const node = ctx.obj({ Title: PDFHexString.fromText(it.title), Parent: root, Dest: [it.page.ref, PDFName.of('XYZ'), PDFNull, PDFNull, PDFNull] })
    if (i > 0) node.set(PDFName.of('Prev'), refs[i - 1])
    if (i < items.length - 1) node.set(PDFName.of('Next'), refs[i + 1])
    ctx.assign(refs[i], node)
  })
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: PDFNumber.of(items.length) }))
  pdf.catalog.set(PDFName.of('Outlines'), root)
  pdf.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'))
}

/**
 * docs: [{ ...document row, buf: Buffer | null }] in the order they go in (by date).
 * → { pdf: Uint8Array, pages, included: [ids], separate: [ids] — originals to attach on their own }
 */
export async function bundlePdf(docs, { title = 'מסמכים לרו״ח', sub = '', companies = {} } = {}) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(title); pdf.setCreator('Kurkoos Finance'); pdf.setLanguage('he')
  const fonts = await fontsFor(pdf)
  const n = docs.length
  // contents pages first (filled in after the documents, when their page numbers are known)
  const PER = 26
  const contents = Array.from({ length: Math.max(1, Math.ceil(n / PER)) }, () => pdf.addPage(A4))
  const starts = []; const included = []; const separate = []
  for (let i = 0; i < n; i++) {
    const d = docs[i]; const head = headerOf(d, i + 1, n, companies)
    starts.push(pdf.getPageCount() + 1)
    const kind = d.buf ? kindOf(d) : 'missing'
    let ok = false
    try {
      if (kind === 'pdf') {
        const src = await PDFDocument.load(d.buf, { ignoreEncryption: false, updateMetadata: false })
        const pages = await pdf.embedPages(src.getPages())
        pages.forEach((ep) => {
          const w = Math.max(ep.width, 200); const h = Math.max(ep.height, 200)
          const page = pdf.addPage([w, h + BAND])
          page.drawPage(ep, { x: 0, y: 0, width: w, height: h })
          header(page, fonts, head, w, h + BAND)
        })
        ok = pages.length > 0
      } else if (kind === 'jpg' || kind === 'png') {
        const img = kind === 'png' ? await pdf.embedPng(d.buf) : await pdf.embedJpg(d.buf)
        const [w, h] = A4; const page = pdf.addPage(A4)
        header(page, fonts, head, w, h)
        const s = Math.min((w - M * 2) / img.width, (h - BAND - M * 2) / img.height, 1.5)
        const iw = img.width * s; const ih = img.height * s
        page.drawImage(img, { x: (w - iw) / 2, y: h - BAND - M - ih, width: iw, height: ih })
        ok = true
      } else if (kind === 'html') {
        const [w, h] = A4; let page = pdf.addPage(A4)
        header(page, fonts, head, w, h)
        drawText(page, fonts, 'המסמך הגיע כמייל; זה הטקסט שלו', { x: w - M, y: h - BAND - M + 4, size: 9, color: GREY })
        let y = h - BAND - M - 16
        const lines = htmlText(d.buf.toString('utf8')).split('\n')
        for (const line of lines) {
          if (y < M) { page = pdf.addPage(A4); header(page, fonts, head, w, h); y = h - BAND - M }
          y = drawWrapped(page, fonts, line, { x: w - M, y, width: w - M * 2, size: 9.5, bottom: M }) - 2
        }
        ok = true
      }
    } catch { ok = false }
    if (ok) { included.push(d.id); continue }
    // a page that says where the original is
    const [w, h] = A4; const page = pdf.addPage(A4)
    header(page, fonts, head, w, h)
    let y = h - BAND - M - 20
    drawText(page, fonts, d.supplier_name || d.file_name || 'מסמך', { x: w - M, y, size: 16, bold: true }); y -= 26
    for (const [k, v] of [['סוג', KIND[d.doc_type] || ''], ['מספר', d.doc_number || ''], ['תאריך', day(d.issue_date)], ['סה״כ', money(d.total_amount, d.currency)], ['מע״מ', money(d.vat_amount, d.currency)], ['חברה', companies[d.business_id] || '']]) {
      if (!v) continue
      drawText(page, fonts, k, { x: w - M, y, size: 10.5, color: GREY }); drawText(page, fonts, v, { x: w - M - 70, y, size: 10.5 }); y -= 18
    }
    y -= 10
    drawText(page, fonts, d.buf ? `הקובץ המקורי (${d.file_name || ''}) מצורף למייל בנפרד: אי אפשר לשלב אותו בקובץ הזה.` : 'הקובץ המקורי לא נמצא במערכת.', { x: w - M, y, size: 10.5, color: GREY, max: w - M * 2 })
    if (d.buf) separate.push(d.id)
  }
  // the contents
  const total = docs.reduce((s, d) => s + (d.currency && d.currency !== 'ILS' ? 0 : (d.doc_type === 'credit' ? -1 : 1) * Math.abs(Number(d.total_amount) || 0)), 0)
  const COLS = [['#', 22], ['תאריך', 58], ['ספק', 170], ['מספר', 80], ['חברה', 90], ['סה״כ', 68], ['עמוד', 28]]
  contents.forEach((page, pi) => {
    const [w, h] = A4; let y = h - M - 6
    if (pi === 0) {
      drawText(page, fonts, title, { x: w - M, y, size: 18, bold: true }); y -= 22
      drawText(page, fonts, [`${n} מסמכים`, `סה״כ ${money(total)}`, sub].filter(Boolean).join(' · '), { x: w - M, y, size: 10.5, color: GREY }); y -= 14
      // by company, when there is more than one: the accountant sees each company's share at a glance
      const byCo = {}
      for (const d of docs) if (!d.currency || d.currency === 'ILS') { const k = companies[d.business_id] || 'לא משויך'; byCo[k] = (byCo[k] || 0) + (d.doc_type === 'credit' ? -1 : 1) * Math.abs(Number(d.total_amount) || 0) }
      if (Object.keys(byCo).length > 1) { drawText(page, fonts, Object.entries(byCo).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${money(v)}`).join(' · '), { x: w - M, y, size: 9.5, color: INK, max: w - M * 2 }); y -= 14 }
      drawText(page, fonts, 'כל מסמך מתחיל בעמוד חדש. לחיצה על שורה בטבלה עוברת אליו, וכל מסמך מופיע גם בסימניות של הקובץ.', { x: w - M, y, size: 9, color: GREY }); y -= 22
    } else { drawText(page, fonts, `${title} · המשך`, { x: w - M, y, size: 11, bold: true, color: GREY }); y -= 24 }
    let x = w - M
    for (const [label, cw] of COLS) { drawText(page, fonts, label, { x, y, size: 8.5, bold: true, color: GREY }); x -= cw }
    y -= 6; page.drawLine({ start: { x: M, y }, end: { x: w - M, y }, thickness: 0.6, color: LINE }); y -= 14
    for (let i = pi * PER; i < Math.min(n, (pi + 1) * PER); i++) {
      const d = docs[i]; let cx = w - M
      const cells = [String(i + 1), day(d.issue_date), d.supplier_name || d.file_name || '', d.doc_number || '', companies[d.business_id] || '', money(d.doc_type === 'credit' ? -Math.abs(Number(d.total_amount) || 0) : d.total_amount, d.currency), String(starts[i])]
      cells.forEach((c, k) => { drawText(page, fonts, c, { x: cx, y, size: 8.5, max: COLS[k][1] - 6 }); cx -= COLS[k][1] })
      linkTo(pdf, page, [M, y - 5, w - M, y + 11], pdf.getPage(starts[i] - 1))
      y -= 6; page.drawLine({ start: { x: M, y }, end: { x: w - M, y }, thickness: 0.3, color: LINE }); y -= 14
    }
  })
  // every page says where it stands; the document pages in their header line, the contents at the foot
  const all = pdf.getPages(); const T = all.length
  all.forEach((page, i) => {
    const { width: w, height: h } = page.getSize()
    if (i < contents.length) drawText(page, fonts, `עמוד ${i + 1} מתוך ${T}`, { x: w / 2, y: M - 16, size: 8, color: GREY, align: 'center' })
    else drawText(page, fonts, `עמוד ${i + 1}/${T}`, { x: 16, y: h - BAND + 9, size: 8, color: GREY, align: 'left' })
  })
  // bookmarks: the contents, then one per document ("3 · מוסך א.א.א ברק · ₪17,700.00"), in every PDF viewer's side panel
  outline(pdf, [{ title: 'תוכן עניינים', page: all[0] }, ...docs.map((d, i) => ({ title: [String(i + 1), d.supplier_name || d.file_name || 'מסמך', d.doc_number ? `מס׳ ${d.doc_number}` : '', money(d.total_amount, d.currency)].filter(Boolean).join(' · '), page: all[starts[i] - 1] }))])
  const bytes = await pdf.save({ useObjectStreams: true })
  return { pdf: bytes, pages: pdf.getPageCount(), included, separate }
}
