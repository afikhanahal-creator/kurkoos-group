/**
 * Picture work done in the browser, before anything is uploaded. Ported from HYW Smart Quote's server code
 * (src/server/enhance.ts and cleanBrandImage in files.ts), which used the sharp library: the site's one server function
 * cannot carry a native image library, and the phone that took the photo can do this work itself.
 *
 *  - preparePage: finds the paper, straightens it, evens out shadows and sharpens the ink. If the paper's edges are not
 *    clear, the geometry is left alone: losing a column of prices is worse than a slightly tilted page. The original photo
 *    is always kept and is always sent to the reading engines too.
 *  - zones: overlapping strips of the cleaned page, enlarged, so small digits get more pixels when the page is read.
 *  - cleanBrandImage: a logo, or a photographed signature or stamp with the paper made transparent.
 */

// ---- Canvas helpers --------------------------------------------------------------------------------------------------

function canvas(width, height) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(width))
  c.height = Math.max(1, Math.round(height))
  return c
}

async function bitmapOf(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('לא הצלחנו לפתוח את התמונה. כדאי לנסות תמונת JPG או PNG.')
  }
}

function toBlob(c, type, quality) {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('לא הצלחנו לעבד את התמונה.'))), type, quality))
}

/** Draws a source onto a new canvas of the given size, on white. */
function drawn(source, width, height, white = true) {
  const c = canvas(width, height)
  const ctx = c.getContext('2d')
  if (white) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, c.width, c.height)
  }
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, c.width, c.height)
  return c
}

function grayOf(c) {
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height)
  const out = new Uint8Array(c.width * c.height)
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])
  return { data: out, width: c.width, height: c.height }
}

function canvasOfGray(g) {
  const c = canvas(g.width, g.height)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(g.width, g.height)
  for (let i = 0, j = 0; j < g.data.length; i += 4, j++) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = g.data[j]
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const resizeGray = (g, width, height) => grayOf(drawn(canvasOfGray(g), width, height))

/** Separable Gaussian blur of a gray image. */
function blur(g, sigma) {
  const radius = Math.max(1, Math.ceil(sigma * 3))
  const kernel = []
  let sum = 0
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma))
    kernel.push(v)
    sum += v
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum
  const { width: w, height: h } = g
  const tmp = new Float32Array(w * h)
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let k = -radius; k <= radius; k++) s += g.data[y * w + Math.min(w - 1, Math.max(0, x + k))] * kernel[k + radius]
      tmp[y * w + x] = s
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let k = -radius; k <= radius; k++) s += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x] * kernel[k + radius]
      out[y * w + x] = Math.round(s)
    }
  }
  return { data: out, width: w, height: h }
}

/** Median of each 5×5 square (for the lighting estimate, on a tiny image). */
function median5(g) {
  const { width: w, height: h } = g
  const out = new Uint8Array(w * h)
  const win = new Uint8Array(25)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) win[n++] = g.data[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))]
      win.sort()
      out[y * w + x] = win[12]
    }
  }
  return { data: out, width: w, height: h }
}

// ---- Finding and straightening the page (unchanged from HYW's enhance.ts) -------------------------------------------

function otsu({ data }) {
  const hist = new Array(256).fill(0)
  for (const v of data) hist[v]++
  let sumAll = 0
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]
  let count = 0
  let sum = 0
  let best = 0
  let threshold = 128
  for (let t = 0; t < 256; t++) {
    count += hist[t]
    if (!count || count === data.length) continue
    sum += t * hist[t]
    const diff = sum / count - (sumAll - sum) / (data.length - count)
    const between = count * (data.length - count) * diff * diff
    if (between > best) {
      best = between
      threshold = t
    }
  }
  return threshold
}

/** Corners of the paper (top-left, top-right, bottom-right, bottom-left) in a small image, or null. */
export function findPage(small) {
  const { data, width: w, height: h } = small
  const threshold = otsu(small)
  const label = new Int32Array(w * h)
  let bestId = 0
  let bestSize = 0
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
    if (size > bestSize) {
      bestSize = size
      bestId = id
    }
  }
  if (bestSize < w * h * 0.3) return null
  const corners = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ]
  const extreme = [Infinity, -Infinity, -Infinity, Infinity]
  for (let i = 0; i < data.length; i++) {
    if (label[i] !== bestId) continue
    const x = i % w
    const y = (i / w) | 0
    if (x + y < extreme[0]) [extreme[0], corners[0]] = [x + y, [x, y]]
    if (x - y > extreme[1]) [extreme[1], corners[1]] = [x - y, [x, y]]
    if (x + y > extreme[2]) [extreme[2], corners[2]] = [x + y, [x, y]]
    if (x - y < extreme[3]) [extreme[3], corners[3]] = [x - y, [x, y]]
  }
  let area = 0
  for (let k = 0; k < 4; k++) {
    const [p, c, n] = [corners[(k + 3) % 4], corners[k], corners[(k + 1) % 4]]
    const u = [p[0] - c[0], p[1] - c[1]]
    const v = [n[0] - c[0], n[1] - c[1]]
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
    const [x, y] = from[i]
    const [u, v] = to[i]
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
  const h = homography(
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
    quad,
  )
  const out = new Uint8Array(width * height)
  const at = (x, y) => src.data[Math.min(src.height - 1, Math.max(0, y)) * src.width + Math.min(src.width - 1, Math.max(0, x))]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = h[6] * x + h[7] * y + 1
      const u = (h[0] * x + h[1] * y + h[2]) / d
      const v = (h[3] * x + h[4] * y + h[5]) / d
      const x0 = Math.floor(u)
      const y0 = Math.floor(v)
      const fx = u - x0
      const fy = v - y0
      out[y * width + x] =
        (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
    }
  }
  return { data: out, width, height }
}

/** The tilt of the writing in degrees: the angle at which rows of ink line up best. */
export function findSkew({ data, width: w, height: h }) {
  const ink = []
  const x0 = Math.round(w * 0.1)
  const x1 = Math.round(w * 0.9)
  for (let y = Math.round(h * 0.08); y < h * 0.95; y++) {
    for (let x = x0; x < x1; x++) if (data[y * w + x] < 170) ink.push([x - w / 2, y])
  }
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
  const small = median5(resizeGray(gray, tiny, Math.max(1, Math.round((gray.height * tiny) / gray.width))))
  const background = resizeGray(small, gray.width, gray.height)
  const out = new Uint8Array(gray.data.length)
  for (let i = 0; i < out.length; i++) {
    const v = gray.data[i] / Math.max(40, background.data[i])
    const t = Math.min(1, Math.max(0, (v - 0.32) / 0.6))
    out[i] = Math.round(255 * t ** 1.25)
  }
  return { ...gray, data: out }
}

/** Unsharp mask, close to sharp's sharpen({ sigma: 1.1 }). */
function sharpen(g, sigma = 1.1, amount = 1) {
  const soft = blur(g, sigma)
  const out = new Uint8Array(g.data.length)
  for (let i = 0; i < out.length; i++) out[i] = Math.min(255, Math.max(0, Math.round(g.data[i] + amount * (g.data[i] - soft.data[i]))))
  return { ...g, data: out }
}

function rotate(g, degrees) {
  const src = canvasOfGray(g)
  const c = canvas(g.width, g.height)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate((degrees * Math.PI) / 180)
  ctx.drawImage(src, -g.width / 2, -g.height / 2)
  return grayOf(c)
}

const ORIGINAL_SIDE = 2400
// one upload carries both pictures, and a request to the site's server must stay under 4.5 MB (base64 adds a third)
const MAX_ORIGINAL = 1_400_000
const MAX_ENHANCED = 1_000_000

/** Encodes at the best quality that fits the size limit. */
async function jpegWithin(c, maxBytes) {
  for (const q of [0.85, 0.78, 0.7, 0.62]) {
    const blob = await toBlob(c, 'image/jpeg', q)
    if (blob.size <= maxBytes) return blob
  }
  const smaller = drawn(c, c.width * 0.8, c.height * 0.8)
  return jpegWithin(smaller, maxBytes)
}

/** A photographed page → { original, enhanced } JPEG blobs. */
export async function preparePage(input) {
  const bitmap = await bitmapOf(input)
  const scaleOriginal = Math.min(1, ORIGINAL_SIDE / Math.max(bitmap.width, bitmap.height))
  const originalCanvas = drawn(bitmap, bitmap.width * scaleOriginal, bitmap.height * scaleOriginal)
  bitmap.close?.()
  const original = await jpegWithin(originalCanvas, MAX_ORIGINAL)
  let page = grayOf(originalCanvas)
  const scale = 420 / Math.max(page.width, page.height)
  const small = blur(resizeGray(page, page.width * scale, page.height * scale), 1.2)
  const corners = findPage(small)
  if (corners) {
    // Grow the outline slightly, so writing at the very edge of the paper is never cut.
    const cx = corners.reduce((s, c) => s + c[0], 0) / 4
    const cy = corners.reduce((s, c) => s + c[1], 0) / 4
    page = warp(
      page,
      corners.map(([x, y]) => [(cx + (x - cx) * 1.015) / scale, (cy + (y - cy) * 1.015) / scale]),
    )
  }
  page = flatten(page)
  const skew = findSkew(resizeGray(page, 700, Math.round((page.height * 700) / page.width)))
  if (Math.abs(skew) >= 0.5) page = rotate(page, -skew)
  const enhanced = await jpegWithin(canvasOfGray(sharpen(page)), MAX_ENHANCED)
  return { original, enhanced, straightened: Boolean(corners) || Math.abs(skew) >= 0.5 }
}

/** Overlapping strips of the cleaned page, enlarged to 1900px wide. */
export async function zones(enhancedBlob, count = 3) {
  const bitmap = await bitmapOf(enhancedBlob)
  const { width, height } = bitmap
  const overlap = height * 0.06
  const strips = []
  for (let i = 0; i < count; i++) {
    const top = Math.max(0, Math.round((height * i) / count - overlap))
    const bottom = Math.min(height, Math.round((height * (i + 1)) / count + overlap))
    const outW = 1900
    const outH = Math.round(((bottom - top) * outW) / width)
    const c = canvas(outW, outH)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, outW, outH)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, top, width, bottom - top, 0, 0, outW, outH)
    strips.push(await jpegWithin(c, 900_000))
  }
  bitmap.close?.()
  return strips
}

/**
 * A logo, signature or stamp, re-drawn as a clean PNG (nothing else can hide in the file). A photographed signature or
 * stamp: the paper turns transparent and the ink stays. Empty margins are trimmed.
 */
export async function cleanBrandImage(file, kind) {
  const bitmap = await bitmapOf(file)
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const c = drawn(bitmap, bitmap.width * scale, bitmap.height * scale, false)
  bitmap.close?.()
  const ctx = c.getContext('2d')
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  if (kind !== 'logo') {
    for (let i = 0; i < d.length; i += 4) {
      const light = Math.min(d[i], d[i + 1], d[i + 2])
      if (light > 165) d[i + 3] = Math.min(d[i + 3], Math.max(0, Math.round(((215 - light) / 50) * 255)))
    }
    ctx.putImageData(img, 0, 0)
  }
  // trim: whatever matches the top-left corner (transparent, or the logo's own background)
  const [r0, g0, b0, a0] = [d[0], d[1], d[2], d[3]]
  const same = (i) =>
    a0 < 16 ? d[i + 3] < 16 : Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) + Math.abs(d[i + 3] - a0) < 30
  let top = c.height,
    left = c.width,
    right = -1,
    bottom = -1
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (same((y * c.width + x) * 4)) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (right < 0) throw new Error(kind === 'logo' ? 'התמונה ריקה.' : 'לא נמצאה חתימה בתמונה. כדאי לצלם על נייר לבן ובאור טוב.')
  const out = canvas(right - left + 1, bottom - top + 1)
  out.getContext('2d').drawImage(c, left, top, out.width, out.height, 0, 0, out.width, out.height)
  let png = await toBlob(out, 'image/png')
  // a photographed logo can make a large PNG; the request to the server must stay small
  for (let scale = 0.75; png.size > 2_500_000 && scale > 0.2; scale *= 0.75)
    png = await toBlob(drawn(out, out.width * scale, out.height * scale, false), 'image/png')
  return png
}
