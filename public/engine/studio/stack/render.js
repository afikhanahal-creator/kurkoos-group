// Draws a stack post (layers of html on a 1080x1350 canvas) to an image in the browser. One drawing for the layer editor (studio.js),
// the posts screen of the engine (V252 in engine/index.html) and the script that prepares the images (scripts/post-stack/engine.mjs).
{
const HE = 'U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F', LA = 'U+0000-00FF,U+2011-2027,U+20AC,U+2122'
const DIR = new URL('.', document.currentScript.src).href, cache = {}
const b64 = (u) => { u = new URL(u, DIR).href; return cache[u] || (cache[u] = (async () => { const r = await fetch(u); if (!r.ok) throw new Error('image ' + r.status); const b = await r.blob(); return new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b) }) })().catch((e) => { delete cache[u]; throw e })) }
// Safari draws the shadows of an svg picture upside down on a canvas (the dark smudges above a card). It is measured once, kind by kind, and the
// designs are given the opposite offset there. Elsewhere nothing changes
const KINDS = { box: 'background:#00f;box-shadow:0 14px 0 #f00', inset: 'background:#00f;box-shadow:inset 0 5px 0 #f00', drop: 'background:#00f;filter:drop-shadow(0 14px 0 #f00)', text: 'color:#00f;font:700 40px/18px sans-serif;text-align:center;text-shadow:0 14px 0 #f00' }
let flips
const flipped = () => flips || (flips = (async () => {
  const out = {}
  for (const [k, st] of Object.entries(KINDS)) {
    const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><foreignObject width="80" height="80"><div xmlns="http://www.w3.org/1999/xhtml" style="position:absolute;left:20px;top:30px;width:40px;height:18px;${st}">${k === 'text' ? '-' : ''}</div></foreignObject></svg>`); await im.decode()
    const c = document.createElement('canvas'); c.width = c.height = 80; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0)
    const d = x.getImageData(0, 0, 80, 80).data, m = [[0, 0], [0, 0]] // where the shape (blue) and its shadow (red) are, on average
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 150) continue; const r = d[i] > 150 && d[i + 2] < 100 ? 1 : d[i + 2] > 150 && d[i] < 100 ? 0 : -1; if (r >= 0) { m[r][0] += i / 320 | 0; m[r][1]++ } }
    const gap = m[0][1] && m[1][1] ? m[1][0] / m[1][1] - m[0][0] / m[0][1] : 0; out[k] = k === 'inset' ? gap > 1 : gap < -1 // an inner shadow falls from the top edge
  }
  return out
})().catch(() => ({})))
const turn = (v) => { let n = 0; return v.replace(/(^|\s)(-?)(\d*\.?\d+)(px)?(?=\s|$)/g, (s, a, m, d, u) => ++n === 2 && +d ? `${a}${m ? '' : '-'}${d}${u || ''}` : s) } // the second length of a shadow is how far down it falls
const upright = (st, f) => st.replace(/(box|text)-shadow:([^;]+)/g, (s, b, v) => `${b}-shadow:` + v.split(/,(?![^(]*\))/).map((x) => (b === 'text' ? f.text : /\binset\b/.test(x) ? f.inset : f.box) ? turn(x.trim()) : x).join(',')).replace(/drop-shadow\(((?:[^()]|\([^()]*\))*)\)/g, (s, v) => f.drop ? `drop-shadow(${turn(v)})` : s)
async function canvas(p) {
  const f = await flipped()
  const n = document.implementation.createHTMLDocument('').createElement('div'); n.innerHTML = p.html; n.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  n.setAttribute('style', `position:absolute;left:0;top:0;width:1080px;height:1350px;overflow:hidden;font-family:Almoni;direction:rtl;text-align:start;isolation:isolate;line-height:normal;background:${p.bg}`)
  for (const e of n.querySelectorAll('*')) { if (e.tagName == 'IMG') e.setAttribute('src', await b64(e.getAttribute('src'))); let st = e.getAttribute('style') || ''; if (Object.values(f).some(Boolean) && /shadow/.test(st)) e.setAttribute('style', st = upright(st, f)); const m = st.match(/url\((?:"|&quot;|')?([^"')]+)/); if (m && !m[1].startsWith('data:') && m[1][0] != '#') { const d = await b64(m[1]); e.setAttribute('style', st.replace(/url\([^)]*\)/, () => `url('${d}')`)) } }
  // Almoni has no ״ and ׳: they are taken from Rubik, so every device draws them the same width
  const fonts = (await Promise.all([300, 400, 700].map(async (w) => `@font-face{font-family:Almoni;font-weight:${w};src:url(${await b64(`almoni-${w}.woff2`)})}`).concat(/[׳״]/.test(p.html) ? [300, 400, 700].map(async (w) => `@font-face{font-family:Almoni;font-weight:${w};src:url(${await b64('rubik-he.woff2')});unicode-range:U+05F3-05F4}`) : [], /Rubik/.test(p.html) ? ['he', 'la'].map(async (k) => `@font-face{font-family:Rubik;font-weight:300 900;src:url(${await b64(`rubik-${k}.woff2`)});unicode-range:${k === 'he' ? HE : LA}}`) : []))).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><foreignObject width="1080" height="1350"><style xmlns="http://www.w3.org/1999/xhtml">${fonts}</style>${new XMLSerializer().serializeToString(n)}</foreignObject></svg>`
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode()
  // the fonts and pictures inside the svg may be ready a moment after decode: draw, wait, draw again
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d'); x.drawImage(im, 0, 0); await new Promise((r) => setTimeout(r, 350)); x.drawImage(im, 0, 0)
  return c
}
const jpeg = async (p, q = .92) => { const c = await canvas(p); return new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('toBlob')), 'image/jpeg', q)) }
// the pictures of the posts are named i/<name>.webp in the json files; images.json gives their Cloudinary address
const real = (h, lib) => h.replace(/i\/(\w+)\.webp/g, (s, k) => lib[k] || s)
// the post as it was made, by number: its layers and background
let all
const source = async (id) => { all = all || (async () => { const [lib, ...l] = await Promise.all(['images', 'posts', 'originals', 'more', 'lead', 'shlomi', 'afik'].map((n) => window.kcJson(DIR + n + '.json'))); return new Map(l.flat().map((p) => [p.id, { html: real(p.html, lib), bg: p.bg }])) })().catch((e) => { all = null; throw e }); return (await all).get(+id) }
// the pieces of text in a post, in the order they are drawn: [{ get, set }]
const texts = (root) => [...root.querySelectorAll('*')].filter((e) => !e.children.length && !/^(STYLE|TITLE)$/i.test(e.tagName) && /[\wא-ת]/.test(e.textContent))
window.stackRender = { upright, flipped, canvas, jpeg, real, source, texts, dir: DIR }
}
