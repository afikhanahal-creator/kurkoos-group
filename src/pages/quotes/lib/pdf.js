import { beginText, endText, PDFDocument, PDFHexString, rgb, setFillingRgbColor, setFontAndSize, setTextMatrix, showText } from 'pdf-lib'
import { bodyHtml, documentCss, footerHtml, letterheadHtml } from './documentHtml.js'
import { asShown, FONTS, docRef } from './model.js'
import ttf from './ttf.js'

/* A real A4 PDF made in the browser: selectable text, embedded fonts, letterhead and page numbers on every page.

   The document is laid out by the browser from the same template as the preview, off screen. Then everything on it is
   measured (words, lines, backgrounds, pictures) and drawn into the PDF at the same place. So line breaks, columns and
   the mix of Hebrew and numbers are the browser's own, and what is seen on screen is what gets printed. */
const PT = 0.75                       // one CSS pixel in points
const MM = 96 / 25.4
const PAGE = { width: 210 * MM, height: 297 * MM }
const SIDE = 14 * MM
const WIDTH = PAGE.width - SIDE * 2
const HEAD_TOP = 9 * MM
const FOOT_BOTTOM = 8 * MM

/* ---------- measuring ---------- */

const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
function parseColor(css) {
  probe.canvas.width = probe.canvas.height = 1
  probe.fillStyle = css
  probe.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
  return a < 8 ? null : { r: r / 255, g: g / 255, b: b / 255 }
}

const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' }

/** The words of a text node, each with its letters in the order they stand on the line, left to right. */
function wordsOf(node, origin) {
  const style = getComputedStyle(node.parentElement)
  const size = parseFloat(style.fontSize)
  const font = `${style.fontWeight} ${size}px ${style.fontFamily}`
  probe.font = font
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = probe.measureText('א')
  const base = { size, font, weight: Number(style.fontWeight), color: parseColor(style.color) }
  const range = document.createRange()
  const words = []
  let word = null
  let index = 0
  for (const char of node.data) {
    range.setStart(node, index)
    range.setEnd(node, (index += char.length))
    const rect = range.getClientRects()[0]
    if (!rect || /\s/.test(char) || (!rect.width && !/\p{M}/u.test(char))) { word = null; continue }
    if (word && Math.abs(word.lineTop - rect.top) > size * 0.4) word = null   // a long word that was broken between lines
    if (!word) {
      const middle = rect.top + rect.height / 2
      words.push((word = { ...base, kind: 'word', lineTop: rect.top, top: rect.top - origin.top, bottom: rect.bottom - origin.top, baseline: middle + (up - down) / 2 - origin.top, letters: [] }))
    }
    word.letters.push({ char, left: rect.left - origin.left, right: rect.right - origin.left })
  }
  for (const w of words) {
    w.text = w.letters.map((l) => l.char).join('')
    w.left = Math.min(...w.letters.map((l) => l.left))
    w.right = Math.max(...w.letters.map((l) => l.right))
    // A bracket inside right-to-left text is drawn as its mirror image.
    w.letters = w.letters.map((l, i, all) => {
      if (!MIRROR[l.char]) return l
      const opening = '([{<«'.includes(l.char)
      const other = opening ? all[i + 1] : all[i - 1]
      const rtl = other ? (opening ? other.left < l.left : other.left > l.left) : style.direction === 'rtl'
      return rtl ? { ...l, char: MIRROR[l.char] } : l
    }).sort((a, b) => a.left - b.left)
  }
  return words
}

/** Everything that has to be drawn inside `root`, with positions in pixels from its top-left corner. */
function capture(root) {
  const origin = root.getBoundingClientRect()
  const items = []
  for (const el of root.querySelectorAll('*')) {
    if (el.tagName === 'STYLE') continue
    const style = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const box = { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top }
    if (el.tagName === 'IMG') {
      const scale = Math.min(r.width / el.naturalWidth, r.height / el.naturalHeight)
      const w = el.naturalWidth * scale, h = el.naturalHeight * scale
      const [px, py] = style.objectPosition.split(' ').map((v) => parseFloat(v) / 100)
      const left = box.left + (r.width - w) * px, top = box.top + (r.height - h) * py
      items.push({ kind: 'image', src: el.src, left, top, right: left + w, bottom: top + h })
      continue
    }
    const background = parseColor(style.backgroundColor)
    if (background) items.push({ kind: 'box', ...box, color: background, radius: parseFloat(style.borderTopLeftRadius) || 0 })
    for (const side of ['Top', 'Bottom']) {
      const width = parseFloat(style[`border${side}Width`])
      if (!width || style[`border${side}Style`] === 'none') continue
      const top = side === 'Top' ? box.top : box.bottom - width
      items.push({ kind: 'box', left: box.left, right: box.right, top, bottom: top + width, color: parseColor(style[`border${side}Color`]), radius: 0 })
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) if (walker.currentNode.parentElement.tagName !== 'STYLE') items.push(...wordsOf(walker.currentNode, origin))
  return items.filter((i) => i.color !== null)
}

/* ---------- pages ---------- */

/** Splits the body into pages. A row or a block is never cut in two, unless it is taller than a whole page. */
function paginate(sheet, items, room) {
  const origin = sheet.getBoundingClientRect().top
  const span = (el) => { const r = el.getBoundingClientRect(); return { top: r.top - origin, bottom: r.bottom - origin } }
  const thead = span(sheet.querySelector('thead'))
  const headHeight = thead.bottom - thead.top
  const units = []
  const add = (el, o = {}) => {
    const s = span(el)
    if (s.bottom - s.top <= room - headHeight) return units.push({ ...s, ...o })
    const lines = [...new Set(items.filter((i) => i.kind === 'word' && i.top >= s.top && i.bottom <= s.bottom).map((i) => Math.round(i.top)))].sort((a, b) => a - b)
    lines.forEach((top, i) => units.push({ top: i ? top - 1 : s.top, bottom: i + 1 < lines.length ? lines[i + 1] - 1 : s.bottom, ...o }))
  }
  for (const child of sheet.children) {
    if (child.tagName !== 'TABLE') { if (child.children.length) add(child); continue }
    units.push({ ...thead, keep: true, head: true })
    for (const row of child.tBodies[0].rows) add(row, { row: true, keep: row.matches('.group, .title') })
  }
  const pages = [{ start: 0, shift: 0, units: [] }]
  for (const unit of units) {
    let page = pages.at(-1)
    if (unit.bottom - page.start + page.shift > room && page.units.length) {
      // a group title (and the table's head) moves to the next page together with the row under it
      const moved = [unit]
      while (page.units.length > 1 && page.units.at(-1).keep) moved.unshift(page.units.pop())
      const shift = moved[0].row ? headHeight : 0
      pages.push((page = { start: moved[0].top, shift, units: moved }))
    } else page.units.push(unit)
  }
  return pages.map((page) => {
    const placed = []
    if (page.shift) placed.push(...items.filter((i) => within(i, thead)).map((i) => ({ item: i, dy: -thead.top })))
    for (const unit of page.units) placed.push(...items.filter((i) => within(i, unit)).map((i) => ({ item: i, dy: page.shift - page.start })))
    return placed
  })
}
const within = (item, { top, bottom }) => { const y = (item.top + item.bottom) / 2; return y >= top - 0.5 && y < bottom + 0.5 - 0.5 * (item.kind === 'word') }

/* ---------- drawing ---------- */

async function openFonts(pdf, key) {
  pdf.registerFontkit(ttf)
  const load = async (subset, weight) => {
    const r = await fetch(`/fonts/quotes/${FONTS[key].file}-${subset}-${weight}.ttf`)
    if (!r.ok) throw new Error('הגופן של המסמך לא נטען. אפשר לנסות שוב.')
    const bytes = new Uint8Array(await r.arrayBuffer())
    const font = await pdf.embedFont(bytes, { customName: `${FONTS[key].file}-${subset}-${weight}` })
    return { font, has: new Set(font.getCharacterSet()) }
  }
  const all = await Promise.all([400, 600, 700].map(async (w) => [w, await Promise.all([load('hebrew', w), load('latin', w)])]))
  const byWeight = Object.fromEntries(all)
  // the Hebrew file first for Hebrew letters and the shekel sign, the Latin file for everything else: as on the screen
  return (char, weight) => {
    const [hebrew, latin] = byWeight[weight >= 650 ? 700 : weight >= 500 ? 600 : 400]
    const code = char.codePointAt(0)
    const order = (code >= 0x590 && code <= 0x5ff) || code === 0x20aa || (code >= 0xfb1d && code <= 0xfb4f) ? [hebrew, latin] : [latin, hebrew]
    return order.find((f) => f.has.has(code))?.font ?? null
  }
}

/* A word in a script the document's font does not have (Arabic, for example) is drawn by the browser as a small picture. */
async function wordPicture(word) {
  const zoom = 5, pad = 4
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil((word.right - word.left + pad * 2) * zoom)
  canvas.height = Math.ceil((word.bottom - word.top + pad * 2) * zoom)
  const c = canvas.getContext('2d')
  c.scale(zoom, zoom)
  c.font = word.font
  c.textAlign = 'left'
  c.fillStyle = `rgb(${word.color.r * 255} ${word.color.g * 255} ${word.color.b * 255})`
  c.fillText(word.text, pad, word.baseline - word.top + pad)
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  return { bytes: new Uint8Array(await blob.arrayBuffer()), left: word.left - pad, top: word.top - pad, width: canvas.width / zoom, height: canvas.height / zoom }
}

export async function renderPdf(full) {
  const view = asShown(full)
  const { family } = FONTS[view.branding.font]
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 16px "${family}"`, 'אב ₪ 12 Ab')))

  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden'
  document.body.append(host)
  const root = host.attachShadow({ mode: 'open' })
  // Kerning and alternative digits are off, so a word is exactly as wide here as its plain letters are in the PDF.
  root.innerHTML = `<style>${documentCss(view.branding)}
    .area { position: absolute; width: ${WIDTH}px; font-kerning: none; font-variant-ligatures: none; text-rendering: geometricPrecision; }
    .area *, .sheet .num, .letterhead .num { font-variant-numeric: normal !important; letter-spacing: 0; }</style>
    <div class="area" id="head">${letterheadHtml(view)}</div><div class="area" id="body"><div class="sheet">${bodyHtml(view)}</div></div><div class="area" id="foot"></div>`
  try {
    await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => { throw new Error('אחת התמונות במסמך לא נטענה. אפשר לנסות שוב.') })))
    const head = root.getElementById('head'), foot = root.getElementById('foot'), sheet = root.querySelector('.sheet')
    const headItems = capture(head)
    const bodyTop = view.data.internal ? 16 * MM : Math.max(46 * MM, HEAD_TOP + head.offsetHeight + 22)
    const pages = paginate(sheet, capture(sheet), PAGE.height - bodyTop - 20 * MM)

    const pdf = await PDFDocument.create()
    pdf.setTitle(`${view.data.title} ${docRef(view.number, view.data)}`.trim(), { showInWindowTitleBar: true })
    pdf.setAuthor(view.branding.businessName)
    pdf.setLanguage('he-IL')
    const fontFor = await openFonts(pdf, view.branding.font)
    const pictures = new Map()
    const picture = (src) => {
      if (!pictures.has(src)) {
        pictures.set(src, (async () => {
          const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer())
          return bytes[0] === 0xff ? pdf.embedJpg(bytes) : pdf.embedPng(bytes)
        })())
      }
      return pictures.get(src)
    }

    for (const [n, body] of pages.entries()) {
      const page = pdf.addPage([PAGE.width * PT, PAGE.height * PT])
      const keys = new Map()
      const fontKey = (font) => {
        if (!keys.has(font)) keys.set(font, page.node.newFontDictionary(font.name, font.ref))
        return keys.get(font)
      }
      const put = async (item, dy) => {
        const X = (x) => (SIDE + x) * PT
        const Y = (y) => (PAGE.height - y - dy) * PT
        if (item.kind === 'image') {
          page.drawImage(await picture(item.src), { x: X(item.left), y: Y(item.bottom), width: (item.right - item.left) * PT, height: (item.bottom - item.top) * PT })
          return
        }
        const color = rgb(item.color.r, item.color.g, item.color.b)
        if (item.kind === 'box') {
          const w = (item.right - item.left) * PT, h = (item.bottom - item.top) * PT, r = Math.min(item.radius * PT, w / 2, h / 2)
          if (!r) page.drawRectangle({ x: X(item.left), y: Y(item.bottom), width: w, height: h, color })
          else page.drawSvgPath(`M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`, { x: X(item.left), y: Y(item.top), color, borderWidth: 0 })
          return
        }
        const letters = item.letters.map((l) => ({ ...l, font: fontFor(l.char, item.weight) }))
        if (letters.some((l) => !l.font)) {
          const p = await wordPicture(item)
          page.drawImage(await pdf.embedPng(p.bytes), { x: X(p.left), y: Y(p.top + p.height), width: p.width * PT, height: p.height * PT })
          return
        }
        for (let i = 0; i < letters.length; ) {
          let end = i + 1
          while (end < letters.length && letters[end].font === letters[i].font) end++
          const run = letters.slice(i, end)
          const hex = run.map((l) => l.font.encodeText(l.char).asString()).join('')
          page.pushOperators(beginText(), setFillingRgbColor(color.red, color.green, color.blue), setFontAndSize(fontKey(run[0].font), item.size * PT), setTextMatrix(1, 0, 0, 1, X(run[0].left), Y(item.baseline)), showText(PDFHexString.of(hex)), endText())
          i = end
        }
      }
      foot.innerHTML = footerHtml(view.branding, n + 1, pages.length)
      for (const item of headItems) await put(item, HEAD_TOP)
      for (const { item, dy } of body) await put(item, bodyTop + dy)
      for (const item of capture(foot)) await put(item, PAGE.height - FOOT_BOTTOM - foot.offsetHeight)
    }
    return await pdf.save()
  } finally {
    host.remove()
  }
}
