/* Picture work in the browser: opening photos and PDF files, cleaning a page photo, and cleaning a logo or signature.

   A page photo: finds the paper, straightens it, evens out shadows and sharpens the ink. If the paper's edges are not
   clear, the geometry is left alone: losing a column of prices is worse than a slightly tilted page. The original photo
   is always kept and is always sent along. */
const MAX_SIDE = 2600

function canvasOf(width, height, fill = '#fff') {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.imageSmoothingQuality = 'high'
  if (fill) {
    context.fillStyle = fill
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  return { canvas, context }
}

async function toBlob(canvas, type = 'image/jpeg', quality = 0.88) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality))
  if (!blob) throw new Error('לא הצלחנו לעבד את התמונה.')
  return blob
}

/* An <img> opens everything the browser can show (photos turned upright, SVG logos), unlike createImageBitmap. */
async function openImage(blob, name = '') {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { img, width: img.naturalWidth || 1200, height: img.naturalHeight || 1200 }
  } catch {
    throw new Error(`לא הצלחנו לפתוח את הקובץ ${name}. כדאי לנסות תמונת JPG או PNG.`)
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

async function draw(blob, name, max, fill) {
  const { img, width, height } = await openImage(blob, name)
  const scale = Math.min(1, max / Math.max(width, height))
  const out = canvasOf(width * scale, height * scale, fill)
  out.context.drawImage(img, 0, 0, out.canvas.width, out.canvas.height)
  return out
}

/* ---------- chosen files → page photos ---------- */

async function pdfPages(file, maxPages) {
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
      const { canvas, context } = canvasOf(viewport.width, viewport.height)
      await page.render({ canvasContext: context, viewport }).promise
      pages.push(await toBlob(canvas, 'image/jpeg', 0.9))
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
    else pages.push(await toBlob((await draw(file, file.name, MAX_SIDE)).canvas))
  }
  return pages
}

/** A small, smooth copy for the screen. A full-size photo squeezed by the browser turns handwriting into dots. */
export async function thumbnail(blob) {
  let { canvas } = await draw(blob, '', MAX_SIDE)
  while (Math.max(canvas.width, canvas.height) > 900) {
    const half = canvasOf(canvas.width / 2, canvas.height / 2)
    half.context.drawImage(canvas, 0, 0, half.canvas.width, half.canvas.height)
    canvas = half.canvas
  }
  return toBlob(canvas, 'image/jpeg', 0.85)
}

/* ---------- gray pictures ---------- */

function toGray({ canvas, context }) {
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const out = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0; i < out.length; i++) out[i] = (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8
  return { data: out, width: canvas.width, height: canvas.height }
}

function toCanvas({ data, width, height }) {
  const out = canvasOf(width, height, null)
  const image = out.context.createImageData(width, height)
  for (let i = 0; i < data.length; i++) {
    image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = data[i]
    image.data[i * 4 + 3] = 255
  }
  out.context.putImageData(image, 0, 0)
  return out
}

function resize(gray, width, height) {
  // halving first keeps thin ink visible when the target is much smaller
  let source = toCanvas(gray).canvas
  while (source.width > width * 2) {
    const half = canvasOf(source.width / 2, source.height / 2)
    half.context.drawImage(source, 0, 0, half.canvas.width, half.canvas.height)
    source = half.canvas
  }
  const out = canvasOf(width, height)
  out.context.drawImage(source, 0, 0, out.canvas.width, out.canvas.height)
  return toGray(out)
}

/** Each pixel becomes `pick` of its (2r+1)² neighbours. */
function neighbours({ data, width, height }, r, pick) {
  const out = new Uint8Array(data.length)
  const near = new Array((2 * r + 1) ** 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let n = 0
      for (let dy = -r; dy <= r; dy++) {
        const row = Math.min(height - 1, Math.max(0, y + dy)) * width
        for (let dx = -r; dx <= r; dx++) near[n++] = data[row + Math.min(width - 1, Math.max(0, x + dx))]
      }
      out[y * width + x] = pick(near)
    }
  }
  return { data: out, width, height }
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]

function otsu({ data }) {
  const hist = new Array(256).fill(0)
  for (const v of data) hist[v]++
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let count = 0, sum = 0, best = 0, threshold = 128
  for (let t = 0; t < 256; t++) {
    count += hist[t]
    if (!count || count === data.length) continue
    sum += t * hist[t]
    const diff = sum / count - (sumAll - sum) / (data.length - count)
    const between = count * (data.length - count) * diff * diff
    if (between > best) [best, threshold] = [between, t]
  }
  return threshold
}

/** Corners of the paper (top-left, top-right, bottom-right, bottom-left) in a small image, or null. */
export function findPage(small) {
  const { data, width: w, height: h } = small
  const threshold = otsu(small)
  const label = new Int32Array(w * h)
  let bestId = 0, bestSize = 0
  const stack = []
  for (let start = 0, id = 0; start < data.length; start++) {
    if (label[start] || data[start] <= threshold) continue
    id++
    let size = 0
    label[start] = id
    stack.push(start)
    while (stack.length) {
      const i = stack.pop()
      size++
      const x = i % w
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n >= 0 && n < data.length && !label[n] && data[n] > threshold) {
          label[n] = id
          stack.push(n)
        }
      }
    }
    if (size > bestSize) [bestSize, bestId] = [size, id]
  }
  if (bestSize < w * h * 0.3) return null

  const corners = [[0, 0], [0, 0], [0, 0], [0, 0]]
  const extreme = [Infinity, -Infinity, -Infinity, Infinity]
  for (let i = 0; i < data.length; i++) {
    if (label[i] !== bestId) continue
    const x = i % w, y = (i / w) | 0
    if (x + y < extreme[0]) [extreme[0], corners[0]] = [x + y, [x, y]]
    if (x - y > extreme[1]) [extreme[1], corners[1]] = [x - y, [x, y]]
    if (x + y > extreme[2]) [extreme[2], corners[2]] = [x + y, [x, y]]
    if (x - y < extreme[3]) [extreme[3], corners[3]] = [x - y, [x, y]]
  }

  let area = 0
  for (let k = 0; k < 4; k++) {
    const [p, c, n] = [corners[(k + 3) % 4], corners[k], corners[(k + 1) % 4]]
    const u = [p[0] - c[0], p[1] - c[1]], v = [n[0] - c[0], n[1] - c[1]]
    const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1)
    if (Math.abs(cos) > 0.34) return null // a corner outside 70°–110° is not a sheet of paper
    area += c[0] * n[1] - n[0] * c[1]
  }
  area = Math.abs(area) / 2
  // The paper must fill its own outline; otherwise a corner is hidden or something bright touches it.
  if (area < w * h * 0.35 || bestSize / area < 0.8 || bestSize / area > 1.06) return null
  return corners
}

/** Solves the 3×3 projective map that takes the output rectangle onto the photographed quad. */
function homography(from, to) {
  const m = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let c = 0; c < 8; c++) {
    let pivot = c
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r
    ;[m[c], m[pivot]] = [m[pivot], m[c]]
    for (let r = 0; r < 8; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k]
    }
  }
  return [...m.map((row, i) => row[8] / row[i]), 1]
}

function warp(src, quad) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const width = Math.round(Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2])))
  const height = Math.round(Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2])))
  const h = homography([[0, 0], [width, 0], [width, height], [0, height]], quad)
  const out = new Uint8Array(width * height)
  const at = (x, y) => src.data[Math.min(src.height - 1, Math.max(0, y)) * src.width + Math.min(src.width - 1, Math.max(0, x))]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = h[6] * x + h[7] * y + 1
      const u = (h[0] * x + h[1] * y + h[2]) / d, v = (h[3] * x + h[4] * y + h[5]) / d
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0
      out[y * width + x] = (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
    }
  }
  return { data: out, width, height }
}

/** The tilt of the writing in degrees: the angle at which rows of ink line up best. */
export function findSkew({ data, width: w, height: h }) {
  const ink = []
  const x0 = Math.round(w * 0.1), x1 = Math.round(w * 0.9)
  for (let y = Math.round(h * 0.08); y < h * 0.95; y++) for (let x = x0; x < x1; x++) if (data[y * w + x] < 170) ink.push([x - w / 2, y])
  if (ink.length < 300) return 0
  const score = (degrees) => {
    const t = Math.tan((degrees * Math.PI) / 180)
    const rows = new Float64Array(h * 2)
    for (const [x, y] of ink) rows[Math.round(y - x * t + h / 2)]++
    let sum = 0
    for (let i = 1; i < rows.length; i++) sum += (rows[i] - rows[i - 1]) ** 2
    return sum
  }
  let best = 0
  let bestScore = score(0) * 1.05 // leave the page alone unless another angle is clearly better
  for (let d = -6; d <= 6; d += 0.25) {
    const s = score(d)
    if (s > bestScore) [best, bestScore] = [d, s]
  }
  return best
}

/** Divides out the lighting (shadows, yellow lamps), then deepens the ink. */
function flatten(gray) {
  const tiny = Math.max(16, Math.round(gray.width / 24))
  const light = resize(neighbours(resize(gray, tiny, Math.round((gray.height * tiny) / gray.width)), 2, median), gray.width, gray.height)
  const out = new Uint8Array(gray.data.length)
  for (let i = 0; i < out.length; i++) {
    const v = gray.data[i] / Math.max(40, light.data[i])
    out[i] = Math.round(255 * Math.min(1, Math.max(0, (v - 0.32) / 0.6)) ** 1.25)
  }
  return { ...gray, data: out }
}

function sharpen(gray) {
  const { data, width, height } = gray
  const out = new Uint8ClampedArray(data)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      out[i] = data[i] + 0.35 * (4 * data[i] - data[i - 1] - data[i + 1] - data[i - width] - data[i + width])
    }
  }
  return { ...gray, data: out }
}

/** One page photo → the photo as taken (only limited in size) and a cleaned copy. */
export async function cleanPage(blob) {
  const source = await draw(blob, '', MAX_SIDE)
  // both files together travel to the reading, so a very detailed photo is packed a little tighter
  let original = await toBlob(source.canvas)
  for (const quality of [0.8, 0.7]) if (original.size > 3_000_000) original = await toBlob(source.canvas, 'image/jpeg', quality)
  let page = toGray(source)
  const scale = 420 / Math.max(page.width, page.height)
  const corners = findPage(neighbours(resize(page, page.width * scale, page.height * scale), 1, mean))
  if (corners) {
    // Grow the outline slightly, so writing at the very edge of the paper is never cut.
    const cx = corners.reduce((s, c) => s + c[0], 0) / 4, cy = corners.reduce((s, c) => s + c[1], 0) / 4
    page = warp(page, corners.map(([x, y]) => [(cx + (x - cx) * 1.015) / scale, (cy + (y - cy) * 1.015) / scale]))
  }
  page = flatten(page)
  const skew = findSkew(resize(page, 700, (page.height * 700) / page.width))
  let { canvas } = toCanvas(sharpen(page))
  if (Math.abs(skew) >= 0.5) {
    const angle = (-skew * Math.PI) / 180, cos = Math.cos(angle), sin = Math.abs(Math.sin(angle))
    const turned = canvasOf(canvas.width * cos + canvas.height * sin, canvas.width * sin + canvas.height * cos)
    turned.context.translate(turned.canvas.width / 2, turned.canvas.height / 2)
    turned.context.rotate(angle)
    turned.context.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
    canvas = turned.canvas
  }
  return { original, enhanced: await toBlob(canvas) }
}

const base64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1])
  reader.onerror = () => reject(new Error('לא הצלחנו לעבד את התמונה.'))
  reader.readAsDataURL(blob)
})

/**
 * The whole page, exactly 1000 pixels high. Asked where a row is, the model answers sometimes in pixels and sometimes in
 * thousandths of the height; on this picture the two are the same number, so the highlight cannot land on another row.
 */
export async function locatorPage(url) {
  const { img, width, height } = await openImage(await (await fetch(url)).blob())
  let source = img, w = width, h = height
  while (h > 2000) {
    const half = canvasOf(w / 2, h / 2)
    half.context.drawImage(source, 0, 0, half.canvas.width, half.canvas.height)
    ;({ canvas: source } = half)
    w = source.width
    h = source.height
  }
  const { canvas, context } = canvasOf((width * 1000) / height, 1000)
  context.drawImage(source, 0, 0, canvas.width, 1000)
  return base64(await toBlob(canvas, 'image/jpeg', 0.85))
}

/** Overlapping strips, enlarged, so small digits get more pixels when the page is read. Together under the 4.5 MB a call may carry. */
export async function readingStrips(url, count = 4) {
  const { img, width, height } = await openImage(await (await fetch(url)).blob())
  const overlap = height * 0.06
  for (const quality of [0.85, 0.7, 0.5]) {
    const strips = []
    for (let i = 0; i < count; i++) {
      const top = Math.max(0, (height * i) / count - overlap), bottom = Math.min(height, (height * (i + 1)) / count + overlap)
      const { canvas, context } = canvasOf(2200, ((bottom - top) * 2200) / width)
      context.drawImage(img, 0, top, width, bottom - top, 0, 0, canvas.width, canvas.height)
      strips.push(await base64(await toBlob(canvas, 'image/jpeg', quality)))
    }
    if (strips.reduce((n, s) => n + s.length, 0) < 3_700_000) return strips
  }
  throw new Error('הצילום גדול מדי. כדאי לצלם שוב.')
}

/* ---------- logo, signature, stamp ---------- */

/** Drawn again as a clean PNG with the empty margins cut. The paper behind a signature or a stamp becomes transparent. */
export async function cleanBrandImage(blob, kind) {
  const { canvas, context } = await draw(blob, '', 1200, null)
  const { width, height } = canvas
  const image = context.getImageData(0, 0, width, height)
  const d = image.data
  if (kind !== 'logo') {
    for (let i = 0; i < d.length; i += 4) {
      const light = Math.min(d[i], d[i + 1], d[i + 2])
      if (light > 165) d[i + 3] = Math.min(d[i + 3], Math.max(0, Math.round(((215 - light) / 50) * 255)))
    }
    context.putImageData(image, 0, 0)
  }
  // a margin is whatever looks like the top-left corner
  const differs = (i) => (d[i + 3] < 16 && d[3] < 16 ? false : [0, 1, 2, 3].some((c) => Math.abs(d[i + c] - d[c]) > 12))
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!differs((y * width + x) * 4)) continue
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) {
    if (kind === 'logo') return toBlob(canvas, 'image/png')
    throw new Error('התמונה יצאה ריקה. כדאי לצלם שוב באור טוב, בעט כהה על נייר לבן.')
  }
  const out = canvasOf(right - left + 1, bottom - top + 1, null)
  out.context.drawImage(canvas, -left, -top)
  return toBlob(out.canvas, 'image/png')
}
