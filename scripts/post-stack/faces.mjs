// Is his face whole on every post? Draws each post of Israel in a real browser and measures the head of the character:
//   cut      part of the head is outside the picture
//   covered  something is drawn over the face (a phone, a drawing, words)
//   flat     the picture of the character is stretched (not its own proportions)
//   node scripts/post-stack/faces.mjs [--ids=3001,3002] [--json=<file>]     exit 1 when something is left
// Where the head is in each pose is in afik/character/heads.json: [left, top, right, bottom] in parts of the picture, the hair and ears included.
// POST_IMAGES=<folder> reads the pictures of the character from a folder, before they are uploaded.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
const { chromium } = need('playwright')
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3), LOCAL = process.env.POST_IMAGES
const root = fileURLToPath(new URL('../../public', import.meta.url)), dir = root + '/engine/studio/stack/', ids = new Set(arg('ids').split(',').filter(Boolean).map(Number))
const HEADS = JSON.parse(fs.readFileSync(new URL('./afik/character/heads.json', import.meta.url))), EDGE = 14
const type = { '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), p = u.startsWith('/_img/') ? path.join(LOCAL || '/nowhere', path.basename(u)) : path.join(root, u); fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(p)] || 'text/html' }); r.end(b) }) })
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
const posts = JSON.parse(fs.readFileSync(dir + 'afik.json')).filter((p) => p.isr && (!ids.size || ids.has(p.id))), lib = JSON.parse(fs.readFileSync(dir + 'images.json'))
const b = await chromium.launch(), base = `http://127.0.0.1:${srv.address().port}/engine/studio/stack/`, found = {}, all = {}
const ratio = {}
const work = async (list) => {
  const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } })
  await pg.route('**/*', (r) => r.request().url().startsWith(base.slice(0, 20)) ? r.continue() : r.abort())
  await pg.goto(base + 'none').catch(() => {})
  for (const p of list) {
    const pose = (p.html.match(/i\/isr_(\w+)\.webp/) || [])[1]; if (!pose) continue
    // the character's box is enough here: a blank picture of the right proportions stands for it, so nothing has to be downloaded
    const r = await pg.evaluate(({ html, H, E }) => {
      document.body.innerHTML = `<style>*{pointer-events:auto}body{margin:0}</style><div style="position:relative;width:1080px;height:1350px;overflow:hidden;font-family:sans-serif">${html}</div>`
      const im = [...document.images].find((i) => /isr_/.test(i.getAttribute('src'))), c = getComputedStyle(im), h = parseFloat(im.style.height); im.style.width = h * H.w + 'px'
      const q = im.getBoundingClientRect(), flip = /scaleX\(-1\)/.test(im.style.transform) ? 1 : 0, x = (v) => q.left + q.width * (flip ? 1 - v : v), y = (v) => q.top + q.height * v
      const [l, rr] = [x(H.b[0]), x(H.b[2])].sort((m, n) => m - n), t = y(H.b[1]), bt = y(H.b[3]), cut = Math.max(E - l, rr - (1080 - E), E - t, bt - (1350 - E), 0)
      let over = 0, n = 0; const who = {}
      for (let i = 0; i < 11; i++) for (let j = 0; j < 13; j++) { const u = (i + .5) / 11, v = (j + .5) / 13; if (((u - .5) / .5) ** 2 + ((v - .5) / .5) ** 2 > 1) continue; const X = l + (rr - l) * u, Y = t + (bt - t) * v; if (X < 0 || Y < 0 || X > 1079 || Y > 1349) continue; n++
        for (const e of document.elementsFromPoint(X, Y)) { if (e === im) break; const s = getComputedStyle(e), bg = s.backgroundColor, clear = (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') && s.backgroundImage === 'none'; const soft = /gradient/.test(s.backgroundImage) && !/rgb\(/.test(s.backgroundImage)
          const draws = e.namespaceURI.endsWith('svg') && e.tagName !== 'svg' && e.tagName !== 'g' && (s.fill !== 'none' || s.stroke !== 'none'); const words = [...e.childNodes].some((k) => { if (k.nodeType !== 3 || !k.data.trim()) return false; const g = document.createRange(); g.selectNodeContents(k); return [...g.getClientRects()].some((z) => X >= z.left && X <= z.right && Y >= z.top && Y <= z.bottom) }); if (draws || e.tagName === 'IMG' || words || (!clear && !soft && !e.contains(im))) { over++; const k = e.tagName + (words ? ':' + e.textContent.trim().slice(0, 14) : ''); who[k] = (who[k] || 0) + 1; break } } }
      return { l: Math.round(l), t: Math.round(t), r: Math.round(rr), b: Math.round(bt), cut: Math.round(cut), over: +(over / Math.max(n, 1)).toFixed(2), who, flip, h, x: parseFloat(im.style.left), y: parseFloat(im.style.top) }
    }, { html: p.html.replace(/\/\/res\.cloudinary/g, '//x'), H: HEADS[pose], E: EDGE })
    all[p.id] = { pose, ...r }; const f = []; if (r.cut > 0) f.push('cut ' + r.cut); if (r.over > 0.02) f.push('covered ' + r.over); if (f.length) found[p.id] = f
  }
  await pg.close()
}
const N = 6; await Promise.all(Array.from({ length: N }, (_, i) => work(posts.filter((_, j) => j % N === i))))
await b.close(); srv.close()
for (const [id, f] of Object.entries(found)) console.log(id, all[id].pose, f.join(', '), JSON.stringify(all[id].who))
console.log(`${posts.length} posts, ${Object.keys(found).length} with a face that is cut or covered`)
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(all))
process.exit(Object.keys(found).length ? 1 : 0)
