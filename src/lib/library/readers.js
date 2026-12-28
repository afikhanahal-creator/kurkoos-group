/* Word ו-Excel -> תוכן להצגה, בדפדפן בלבד ובלי ספרייה: שניהם zip של XML. הקובץ לא נשלח לשום שירות חיצוני */
async function unzip(buf, wanted) {
  const v = new DataView(buf), out = {}
  let e = buf.byteLength - 22
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error('הקובץ לא נפתח')
  let p = v.getUint32(e + 16, true)
  for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, p + 46, n))
    if (wanted(name)) { const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Blob([new Uint8Array(buf, start, size)]); out[name] = method === 0 ? await raw.text() : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() }
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return out
}
const xml = (t) => new DOMParser().parseFromString(t || '<x/>', 'application/xml')
const kids = (el, name) => [...(el?.children || [])].filter((c) => c.localName === name), first = (el, name) => kids(el, name)[0]
const attr = (el, name) => (el ? [...el.attributes].find((a) => a.localName === name)?.value ?? '' : '')

/** [{ t: 'h1'|'h2'|'h3'|'p'|'li', runs: [[text, bold]], fill } | { t: 'table', rows: [[text]] }] */
export async function readDocx(buf) {
  const z = await unzip(buf, (n) => n === 'word/document.xml'), body = first(xml(z['word/document.xml']).documentElement, 'body'), out = []
  const para = (p) => {
    const pr = first(p, 'pPr'), style = attr(first(pr, 'pStyle'), 'val'), h = /^heading\s?([1-6])/i.exec(style), runs = []
    for (const r of [...p.getElementsByTagName('*')].filter((x) => x.localName === 'r')) { const b = first(first(r, 'rPr'), 'b'), text = [...r.children].map((c) => (c.localName === 't' ? c.textContent : c.localName === 'tab' ? '\t' : c.localName === 'br' ? '\n' : '')).join(''); if (text) runs.push([text, !!b && attr(b, 'val') !== '0']) }
    return { t: h ? `h${Math.min(+h[1], 3)}` : /list/i.test(style) || first(pr, 'numPr') ? 'li' : 'p', runs, fill: /^[0-9A-F]{6}$/i.test(attr(first(pr, 'shd'), 'fill')) }
  }
  for (const el of body?.children || []) {
    if (el.localName === 'p') { const p = para(el); if (p.runs.length) out.push(p) }
    if (el.localName === 'tbl') out.push({ t: 'table', rows: kids(el, 'tr').map((r) => kids(r, 'tc').map((c) => kids(c, 'p').map((p) => para(p).runs.map((x) => x[0]).join('')).join('\n'))) })
  }
  return out
}
const DATES = new Set([14, 15, 16, 17, 22]), BUILTIN = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%' }
const rgb = (el) => (/^[0-9A-F]{8}$/i.test(attr(el, 'rgb')) ? `#${attr(el, 'rgb').slice(2)}` : '')
/** a number the way its Excel format shows it: the part for its sign, decimals, percent and the words in quotes */
export function numberText(n, code) {
  const plain = (x, d, min = 0) => new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: d }).format(x), parts = String(code || '').replace(/\[[^\]]*\]/g, '').split(';')
  if (!code || /general/i.test(code)) return plain(n, 2)
  const part = n < 0 && parts[1] !== undefined ? parts[1] : n === 0 && parts[2] !== undefined ? parts[2] : parts[0], own = n < 0 && parts[1] !== undefined, token = /[#0][#0,]*(?:\.([0#]+))?%?/.exec(part.replace(/"[^"]*"/g, (q) => '\u0001'.repeat(q.length)))
  if (!token) return part.replace(/"/g, '')
  const d = token[1]?.length || 0, v = (own ? Math.abs(n) : n) * (token[0].endsWith('%') ? 100 : 1)
  return (part.slice(0, token.index) + plain(v, d, d) + (token[0].endsWith('%') ? '%' : '') + part.slice(token.index + token[0].length)).replace(/"/g, '')
}
/** [{ name, rows: [[{ v, num, bold }]] }] : the saved results, formulas are not run */
const place = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref) || [0, 'A', 1]; return [+m[2] - 1, [...m[1]].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1] }
export async function readSheets(buf) {
  const z = await unzip(buf, (n) => /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/sheet\d+\.xml$/.test(n))
  const text = (el) => [...el.getElementsByTagName('*')].filter((x) => x.localName === 't').map((x) => x.textContent).join(''), shared = [...xml(z['xl/sharedStrings.xml']).documentElement.children].map(text)
  const st = xml(z['xl/styles.xml']).documentElement, fonts = kids(first(st, 'fonts'), 'font'), fills = kids(first(st, 'fills'), 'fill').map((f) => rgb(first(first(f, 'patternFill'), 'fgColor'))), custom = new Map(kids(first(st, 'numFmts'), 'numFmt').map((f) => [attr(f, 'numFmtId'), attr(f, 'formatCode')]))
  const xf = kids(first(st, 'cellXfs'), 'xf').map((x) => { const f = fonts[+attr(x, 'fontId')]; return { bold: !!first(f, 'b'), ink: rgb(first(f, 'color')), size: +attr(first(f, 'sz'), 'val') || 11, bg: fills[+attr(x, 'fillId')] || '', mid: attr(first(x, 'alignment'), 'horizontal') === 'center', id: +attr(x, 'numFmtId'), code: custom.get(attr(x, 'numFmtId')) || BUILTIN[attr(x, 'numFmtId')] || '' } })
  const rel = new Map(kids(xml(z['xl/_rels/workbook.xml.rels']).documentElement, 'Relationship').map((r) => [attr(r, 'Id'), attr(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/')])), book = xml(z['xl/workbook.xml']).documentElement
  const show = (n, s) => { if (DATES.has(s?.id) || /[dy]{2}/i.test(s?.code || '')) return new Date(Math.round((n - 25569) * 86400e3)).toLocaleDateString('he-IL', { timeZone: 'UTC' }); return numberText(n, s?.code) }
  return kids(first(book, 'sheets'), 'sheet').map((s) => {
    const root = xml(z[rel.get([...s.attributes].find((a) => a.name === 'r:id')?.value)]).documentElement, rows = [], data = first(root, 'sheetData'), hidden = new Set(), span = new Map(), under = new Set(), widths = []
    for (const c of kids(first(root, 'cols'), 'col')) for (let i = +attr(c, 'min') - 1; i < Math.min(+attr(c, 'max'), 40); i++) { widths[i] = +attr(c, 'width'); if (attr(c, 'hidden') === '1') hidden.add(i) }
    for (const m of kids(first(root, 'mergeCells'), 'mergeCell').slice(0, 2000)) { const [a, b] = attr(m, 'ref').split(':').map(place); if (!b) continue; span.set(`${a}`, [b[0] - a[0] + 1, b[1] - a[1] + 1]); for (let r = a[0]; r <= Math.min(b[0], 1000); r++) for (let c = a[1]; c <= Math.min(b[1], 40); c++) if (r !== a[0] || c !== a[1]) under.add(`${r},${c}`) }
    for (const r of kids(data, 'row').slice(0, 1000)) {
      const i = +attr(r, 'r') - 1, row = []
      for (const c of kids(r, 'c')) {
        const j = [...(/^[A-Z]+/.exec(attr(c, 'r')) || ['A'])[0]].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1, t = attr(c, 't'), v = first(c, 'v')?.textContent ?? '', f = xf[+attr(c, 's')], num = !t || t === 'n'
        if (j < 40) row[j] = { v: t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? text(c) : num && v !== '' ? show(+v, f) : v, num: num && v !== '', look: f }
      }
      if (i < 1000) rows[i] = Array.from(row, (x) => x || { v: '' })
    }
    const all = Array.from(rows, (x) => x || []); while (all.length && all.at(-1).every((c) => !c.v)) all.pop()
    const w = Math.max(0, ...all.map((r) => r.findLastIndex((c) => c.v !== '') + 1))
    const cols = Array.from({ length: w }, (_, k) => k).filter((k) => !hidden.has(k))
    return { name: attr(s, 'name'), widths: cols.map((k) => Math.round((widths[k] || 10) * 7.5)), rows: all.map((r, i) => cols.filter((k) => !under.has(`${i},${k}`)).map((k) => { const [h, x] = span.get(`${i},${k}`) || [1, 1]; return { ...(r[k] || { v: '' }), h, x, c: k } })) }
  }).filter((s) => s.rows.length)
}
let lib = null
export async function openPdf(bytes) {
  if (!lib) { const [m, w] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]); m.GlobalWorkerOptions.workerSrc = w.default; lib = m }
  return lib.getDocument({ data: bytes }).promise
}
export async function drawPage(page, canvas, width) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), vp = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width * dpr })
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height)
  const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }); return task
}
/* the top of the first sheet, and the first page of a Word file: their own words, numbers and colours, small */
function drawSheet(c, s) {
  const g = c.getContext('2d'), W = 480, H = 300, all = s.widths.slice(0, 9).reduce((a, b) => a + b, 0) || 1, k = Math.min(1, W / all), rh = 24 * Math.max(0.62, k); c.width = W; c.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.direction = 'rtl'; g.textBaseline = 'middle'
  const x = s.widths.reduce((a, w) => [...a, a.at(-1) + w * k], [0])
  s.rows.slice(0, Math.ceil(H / rh)).forEach((r, i) => r.forEach((d) => {
    const at = d.c === undefined ? 0 : Math.min(d.c, x.length - 1), w = (x[Math.min(at + d.x, x.length - 1)] || W) - x[at], right = W - x[at], h = rh * d.h; if (right < 0) return
    if (d.look?.bg) { g.fillStyle = d.look.bg; g.fillRect(right - w, i * rh, w, h) } else { g.strokeStyle = '#e3e9ee'; g.lineWidth = 0.5; g.strokeRect(right - w, i * rh, w, h) }
    if (d.v) { g.save(); g.beginPath(); g.rect(right - w, i * rh, w, h); g.clip(); g.fillStyle = d.look?.ink || '#1a1f2b'; g.font = `${d.look?.bold ? 700 : 400} ${Math.max(7, Math.min(20, (d.look?.size || 11) * 1.2 * Math.max(0.62, k)))}px Almoni, Arial, sans-serif`; g.textAlign = d.look?.mid ? 'center' : 'right'; g.fillText(String(d.v), d.look?.mid ? right - w / 2 : right - 5, i * rh + h / 2); g.restore() }
  }))
}
function drawText(c, blocks) {
  const g = c.getContext('2d'), W = 320, H = 452, S = { h1: [22, 700], h2: [17, 700], h3: [14, 700] }; c.width = W; c.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'top'; let y = 26
  for (const b of blocks) { if (y > H - 20) break; const [size, weight] = S[b.t] || [10.5, 400], text = b.t === 'table' ? b.rows.slice(0, 6).map((r) => r.join('   ')).join('\n') : b.runs.map((r) => r[0]).join(''); g.font = `${weight} ${size}px Almoni, Arial, sans-serif`; g.fillStyle = S[b.t] ? '#07293a' : '#333b47'
    for (const part of text.split('\n')) { let line = ''; for (const w of [...part.split(/\s+/), null]) { if (w !== null && g.measureText(`${line} ${w}`).width < W - 52) { line = line ? `${line} ${w}` : w; continue } if (line) { g.fillText(line, W - 26, y); y += size * 1.45 } line = w || ''; if (y > H - 20) break } } y += size * 0.5 }
}
/** a small picture of the first page, kept with the row: the list shows it without downloading the file */
export async function thumbFor(file, kind) {
  try {
    const c = document.createElement('canvas'); let pages = null
    if (kind === 'pdf') { const pdf = await openPdf(new Uint8Array(await file.arrayBuffer())); pages = pdf.numPages; const p = await pdf.getPage(1), vp = p.getViewport({ scale: 320 / p.getViewport({ scale: 1 }).width }); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; pdf.destroy() }
    else if (kind === 'image') { const im = await createImageBitmap(file); c.width = 320; c.height = Math.round(320 * im.height / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height) } else if (kind === 'xlsx') drawSheet(c, (await readSheets(await file.arrayBuffer()))[0]); else if (kind === 'docx') drawText(c, await readDocx(await file.arrayBuffer())); else return {}
    for (const q of [0.78, 0.55, 0.35]) { const d = c.toDataURL('image/webp', q); if (d.length < 58_000) return { thumb: d, pages } }
    return { pages }
  } catch { return {} }
}
