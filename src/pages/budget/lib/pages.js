/* PDF work in the browser: opening scans and photos, small pictures of the pages, and cutting one document out of them.
   Every document ends up as a PDF of its own, whether it came from a scan or from the camera. */
const MAX = 3_700_000 // a file in budget-docs is at most 4 MB
export const MAX_PAGES = 300

let pdfjs
export async function loadPdf() {
  if (!pdfjs) {
    const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    lib.GlobalWorkerOptions.workerSrc = worker.default
    pdfjs = lib
  }
  return pdfjs
}
const lib = () => import('pdf-lib')
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const jpeg = async (canvas, q) => new Uint8Array(await (await new Promise((yes, no) => canvas.toBlob((b) => (b ? yes(b) : no(new Error('image'))), 'image/jpeg', q))).arrayBuffer())
const canvasOf = (w, h) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const x = c.getContext('2d')
  x.fillStyle = '#fff'
  x.fillRect(0, 0, c.width, c.height)
  return [c, x]
}
async function draw(view, n, side) {
  const page = await view.getPage(n),
    base = page.getViewport({ scale: 1 }),
    viewport = page.getViewport({ scale: side / Math.max(base.width, base.height) }),
    [canvas, canvasContext] = canvasOf(viewport.width, viewport.height)
  await page.render({ canvasContext, viewport }).promise
  page.cleanup()
  return canvas
}
async function onePage(list) {
  const { PDFDocument } = await lib(),
    out = await PDFDocument.create()
  for (const { bytes, w, h } of list) {
    const k = 842 / Math.max(w, h)
    out.addPage([w * k, h * k]).drawImage(await out.embedJpg(bytes), { x: 0, y: 0, width: w * k, height: h * k })
  }
  return out.save()
}

/* a photo: upright, at most 2,000 pixels, as a page of a PDF */
async function photo(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }),
    k = Math.min(1, 2000 / Math.max(img.width, img.height)),
    [c, x] = canvasOf(img.width * k, img.height * k)
  x.drawImage(img, 0, 0, c.width, c.height)
  img.close?.()
  return onePage([{ bytes: await jpeg(c, 0.78), w: c.width, h: c.height }])
}

/* a chosen file -> { name, hash, pages, photo, small(n), close }. Throws { code, name } that says what is wrong with it */
export async function openFile(file) {
  const bad = (code) => Object.assign(new Error(code), { code, name: file.name })
  let bytes = new Uint8Array(await file.arrayBuffer())
  const hash = hex(await crypto.subtle.digest('SHA-256', bytes)),
    isPdf = new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF')
  if (!isPdf) {
    bytes = await photo(file).catch(() => {
      throw bad('type')
    })
  }
  const { getDocument } = await loadPdf(),
    task = getDocument({ data: bytes.slice() }), // it takes the bytes for itself
    view = await task.promise.catch((e) => {
      throw bad(e?.name === 'PasswordException' ? 'locked' : 'broken')
    })
  const { PDFDocument } = await lib()
  const source = await PDFDocument.load(bytes).catch(() => null) // protected against copying: its pages become pictures
  return {
    name: file.name,
    hash,
    photo: !isPdf,
    pages: view.numPages,
    source,
    view,
    small: async (n) => base64(await jpeg(await draw(view, n, 1000), 0.6)),
    close: () => void task.destroy(),
  }
}
export function base64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return window.btoa(s)
}

/* pages [{ file, n }] -> one PDF. A heavy scan is drawn again, lighter, until it fits */
export async function cut(pages) {
  const { PDFDocument } = await lib()
  if (pages.every((p) => p.file.source)) {
    const out = await PDFDocument.create()
    for (const p of pages) out.addPage((await out.copyPages(p.file.source, [p.n - 1]))[0])
    const bytes = await out.save()
    if (bytes.length <= MAX) return bytes
  }
  for (const [side, q] of [[2000, 0.75], [1700, 0.6], [1400, 0.5], [1100, 0.45], [900, 0.4]]) {
    const list = []
    for (const p of pages) {
      const c = await draw(p.file.view, p.n, side)
      list.push({ bytes: await jpeg(c, q), w: c.width, h: c.height })
    }
    const bytes = await onePage(list)
    if (bytes.length <= MAX) return bytes
  }
  throw Object.assign(new Error('size'), { code: 'size', name: pages[0].file.name })
}
