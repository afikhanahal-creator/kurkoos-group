// Can every word on every post be read on a phone? Draws each post in a real browser and measures every line of words:
//   small     under 34px on the 1080 canvas (under 12px on a phone)
//   thin      under 60px and not bold
//   contrast  the colour of the words against the pixels really behind them: under 4.5, or under 3 for bold words of 60px and more
//   wrapped   the browser broke a line that was written as one line
//   orphan    the last line is one short word, or a line ends in a word that belongs to the next one
//   node scripts/post-stack/legible.mjs                       a summary for all the posts, exit 1 when something is left
//   node scripts/post-stack/legible.mjs --ids=301,302 --out=<folder>    only these, and saves <id>.png
//   --json=<file> writes the findings. What is small on purpose (a ruler, a plate in a drawing) is listed in legible-ok.json: { "id": ["words"] }
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
const { chromium } = need('playwright')
const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3)
const root = fileURLToPath(new URL('../../public', import.meta.url)), dir = root + '/engine/studio/stack/', okAt = new URL('./legible-ok.json', import.meta.url)
const OK = fs.existsSync(okAt) ? JSON.parse(fs.readFileSync(okAt)) : {}, ids = new Set(arg('ids').split(',').filter(Boolean).map(Number)), sets = arg('sets').split(',').filter(Boolean), out = arg('out'), LOCAL = process.env.POST_IMAGES
const type = { '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), p = u.startsWith('/_img/') ? path.join(LOCAL || '/nowhere', path.basename(u)) : path.join(root, u); fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : b) }) }).listen(0)
const lib = JSON.parse(fs.readFileSync(dir + 'images.json'))
const posts = (sets.length ? sets : ['posts', 'more', 'lead', 'shlomi', 'afik']).flatMap((n) => JSON.parse(fs.readFileSync(dir + n + '.json')).map((p) => ({ ...p, file: n }))).filter((p) => !ids.size || ids.has(p.id))
  .map((p) => ({ ...p, html: p.html.replace(/i\/(\w+)\.webp/g, (s, k) => LOCAL ? `/_img/${k}.webp` : lib[k] || s) }))
const b = await chromium.launch(), base = `http://127.0.0.1:${srv.address().port}/engine/studio/stack/`, all = {}
const css = [300, 400, 700].map((w) => `@font-face{font-family:Almoni;src:url(almoni-${w}.woff2);font-weight:${w}}@font-face{font-family:Almoni;src:url(rubik-he.woff2);font-weight:${w};unicode-range:U+05F3-05F4}`).join('') + ['he', 'la'].map((k) => `@font-face{font-family:Rubik;src:url(rubik-${k}.woff2);font-weight:300 900;unicode-range:${k === 'he' ? 'U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F' : 'U+0000-00FF,U+2011-2027,U+20AC,U+2122'}}`).join('')
// words that must not close a line, because they belong to the next one
const HANG = ['של', 'את', 'לא', 'עם', 'על', 'אל', 'גם', 'רק', 'כל', 'מה', 'כי', 'אם', 'או', 'זה', 'הוא', 'היא', 'אין', 'יש', 'בלי', 'עד', 'בין', 'לפני', 'אחרי', 'יותר', 'כמה', 'איך', 'למה', 'מי', 'הכי', 'כבר', 'עוד', 'זו']
const work = async (list) => {
  const pg = await b.newPage({ viewport: { width: 1080, height: 1350 } })
  await pg.goto(base + 'images.json')
  for (const p of list) {
    await pg.setContent(`<base href="${base}"><style>${css}body{margin:0}.p{position:relative;width:1080px;height:1350px;overflow:hidden;font-family:${p.file === 'afik' ? 'Rubik' : 'Almoni'},Almoni,sans-serif;direction:rtl}</style><div class="p" style="background:${p.bg}">${p.html}</div>`, { waitUntil: 'load' })
    await pg.evaluate(() => document.fonts.ready)
    if (out) await pg.screenshot({ path: path.join(out, p.id + '.png') })
    const lines = await pg.evaluate(() => {
      const res = [], rg = document.createRange(), walk = document.createTreeWalker(document.querySelector('.p'), NodeFilter.SHOW_TEXT)
      let el = 0; const ids = new Map()
      for (let n; (n = walk.nextNode());) {
        if (!/[\wא-ת]/.test(n.data)) continue
        const e = n.parentElement, s = getComputedStyle(e); if (s.visibility === 'hidden') continue
        const m = e.getBoundingClientRect(), svg = e instanceof SVGElement; let sc = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const t = getComputedStyle(x).transform; if (t && t !== 'none') { const q = new DOMMatrix(t); sc *= Math.hypot(q.a, q.b) } }
        if (svg && e.getScreenCTM) { const q = e.getScreenCTM(); sc = Math.hypot(q.a, q.b) }
        let op = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) op *= +getComputedStyle(x).opacity
        const key = e.closest('div') || e; if (!ids.has(key)) ids.set(key, el++)
        // the words of each drawn line
        const t = n.data; const pre = /pre/.test(s.whiteSpace); let cur = null, end = 0; const flush = () => { if (cur && cur.t.trim()) res.push({ g: ids.get(key), t: cur.t.trim(), x: cur.l, y: cur.y, w: cur.r - cur.l, h: cur.h, fs: parseFloat(s.fontSize) * sc, fw: +s.fontWeight, nl: cur.nl, c: svg ? s.fill : s.color, op, n: res.src }) }
        res.src = (res.src || 0) + 1
        for (const w of t.matchAll(/\S+/g)) { rg.setStart(n, w.index); rg.setEnd(n, w.index + w[0].length); const r = rg.getBoundingClientRect(); if (!r.width) continue
          if (cur && Math.abs(r.top - cur.y) < r.height * .5) { cur.t += ' ' + w[0]; cur.l = Math.min(cur.l, r.left); cur.r = Math.max(cur.r, r.right) } else { const nl = !cur || (pre && t.slice(end, w.index).includes('\n')); flush(); cur = { nl, t: w[0], l: r.left, r: r.right, y: r.top, h: r.height } } end = w.index + w[0].length }
        flush()
      }
      return res
    })
    await pg.addStyleTag({ content: '.p *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}.p text,.p tspan{fill:transparent!important;stroke:transparent!important}' })
    const shot = (await pg.screenshot({ type: 'png' })).toString('base64')
    const con = await pg.evaluate(async ([src, L]) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0)
      const lum = (r) => { const f = r.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] }
      return L.map((l) => {
        const m = (l.c.match(/[\d.]+/g) || [0, 0, 0]).map(Number), a = (m[3] ?? 1) * l.op, x0 = Math.max(0, Math.round(l.x)), y0 = Math.max(0, Math.round(l.y + l.h * .22)), w = Math.min(1080 - x0, Math.round(l.w)), h = Math.min(1350 - y0, Math.max(2, Math.round(l.h * .56))); if (w < 2 || h < 2) return 21
        const d = g.getImageData(x0, y0, w, h).data, r = []
        for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 6) { const i = (y * w + x) * 4, q = [d[i], d[i + 1], d[i + 2]], A = lum(q), B = lum(q.map((v, k) => m[k] * a + v * (1 - a))); r.push((Math.max(A, B) + .05) / (Math.min(A, B) + .05)) }
        r.sort((p, q) => p - q); return r[Math.floor(r.length * .12)]
      })
    }, [shot, lines])
    const F = [], ok = OK[p.id] || [], add = (k, l, v) => { if (!ok.includes(l.t)) F.push({ k, t: l.t, v, fs: Math.round(l.fs), fw: l.fw, c: l.c, y: Math.round(l.y) }) }
    lines.forEach((l, i) => {
      const big = l.fs >= 60 && l.fw >= 600
      if (l.fs < 34) add('small', l, Math.round(l.fs)); if (l.fs < 60 && l.fw < 600) add('thin', l, l.fw)
      if (con[i] < (big ? 3 : 4.5)) add('contrast', l, +con[i].toFixed(1))
      if (i && lines[i - 1].n === l.n && !l.nl) add('wrapped', l, lines[i - 1].t)
      const grp = lines.filter((x) => x.g === l.g), last = grp.at(-1) === l, wd = l.t.split(/\s+/)
      if (grp.length > 1 && last && wd.length === 1 && l.t.replace(/[^א-ת\w]/g, '').length <= 4 && l.w < .4 * Math.max(...grp.map((x) => x.w))) add('orphan', l, grp.at(-2).t)
      if (grp.length > 1 && !last && wd.length > 1 && HANG.includes(wd.at(-1))) add('orphan', l, 'ends in ' + wd.at(-1))
    })
    if (F.length) all[p.id] = { file: p.file, name: p.name, bg: p.bg, photo: /_img\/|cloudinary/.test(p.html), f: F }
  }
}
const N = +(process.env.PAGES || 3), parts = Array.from({ length: N }, (_, i) => posts.filter((_, j) => j % N === i)); await Promise.all(parts.map(work))
await b.close(); srv.close()
if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(all))
const sum = {}; for (const v of Object.values(all)) for (const k of new Set(v.f.map((x) => x.k))) { const s = (sum[v.file] ||= {}); s[k] = (s[k] || 0) + 1 }
if (ids.size) for (const [i, v] of Object.entries(all)) for (const f of v.f) console.log(i, f.k, f.v, `${f.fs}px/${f.fw}`, f.t)
console.table(sum); console.log(`${posts.length} posts, ${Object.keys(all).length} with something to fix`)
process.exit(Object.keys(all).length ? 1 : 0)
