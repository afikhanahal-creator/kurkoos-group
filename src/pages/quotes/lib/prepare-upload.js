/** Turns chosen photos and PDF files into page images of a sensible size, in the browser. */
const MAX_SIDE = 2600

async function toJpeg(canvas) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('לא הצלחנו לעבד את התמונה.')
  return blob
}

function canvasOf(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, context }
}

async function imagePage(file) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(`לא הצלחנו לפתוח את הקובץ ${file.name}. כדאי לנסות תמונת JPG או PNG.`)
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const { canvas, context } = canvasOf(bitmap.width * scale, bitmap.height * scale)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return toJpeg(canvas)
}

async function pdfPages(file, maxPages) {
  // loaded only when a PDF is chosen (a customer's link never loads it)
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise.catch(() => {
      throw new Error(`לא הצלחנו לפתוח את הקובץ ${file.name}. ייתכן שהוא פגום או מוגן בסיסמה.`)
    })
    if (pdf.numPages > maxPages) throw new Error(`בקובץ ${file.name} יש ${pdf.numPages} עמודים. אפשר לסרוק עד ${maxPages}.`)
    const pages = []
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 2200 / Math.max(base.width, base.height) })
      const { canvas } = canvasOf(viewport.width, viewport.height)
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
      pages.push(await toJpeg(canvas))
    }
    return pages
  } finally {
    await task.destroy()
  }
}

export async function preparePages(files, maxPages) {
  const pages = []
  for (const file of files) {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) pages.push(...(await pdfPages(file, maxPages)))
    else pages.push(await imagePage(file))
  }
  return pages
}
