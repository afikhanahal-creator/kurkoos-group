// Draws every post in a real browser and reports text that is cut, leaves the canvas, or sits on other text or the logo.
//   node scripts/post-stack/check.mjs          (a list of problems, exit 1 when there are any)
//   node scripts/post-stack/check.mjs <folder>  also saves contact sheets there
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
const { chromium } = need('playwright')
const root = fileURLToPath(new URL('../../public', import.meta.url)), dir = root + '/engine/studio/stack/'
const type = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' }
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : b) }) }).listen(0)
const lib = JSON.parse(fs.readFileSync(dir + 'images.json'))
// --afik=<file.mjs> checks one file of scripts/post-stack/afik before it is built
const one = (process.argv.find((a) => a.startsWith('--afik=')) || '').slice(7)
const posts = (one ? (await import(path.resolve(one))).default.map((p, i) => ({ id: i + 1, ...p })) : ['posts', 'originals', 'more', 'lead', 'shlomi', 'afik'].flatMap((n) => fs.existsSync(dir + n + '.json') ? JSON.parse(fs.readFileSync(dir + n + '.json')) : [])).map((p) => ({ ...p, html: p.html.replace(/i\/(\w+)\.webp/g, (s, k) => lib[k] || s) }))
// images come from Cloudinary: fetched once here, so a missing one is reported
const got = new Map(), pull = (u) => got.get(u) || got.set(u, fetch(u).then(async (r) => ({ status: r.status, contentType: r.headers.get('content-type') || '', body: Buffer.from(await r.arrayBuffer()) }), () => ({ status: 502, body: '' }))).get(u)
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 2050, height: 1000 } }), bad = []
const base = `http://127.0.0.1:${srv.address().port}/engine/studio/stack/`, out = process.argv.slice(2).find((a) => !a.startsWith('--'))
await pg.route('https://res.cloudinary.com/**', async (r) => r.fulfill(await pull(r.request().url())))
pg.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) bad.push('missing ' + r.url()) })
await pg.goto(base + 'images.json')
const css = [300, 400, 700].map((w) => `@font-face{font-family:Almoni;src:url(almoni-${w}.woff2);font-weight:${w}}@font-face{font-family:Almoni;src:url(rubik-he.woff2);font-weight:${w};unicode-range:U+05F3-05F4}`).join('') + ['he', 'la'].map((k) => `@font-face{font-family:Rubik;src:url(rubik-${k}.woff2);font-weight:300 900;unicode-range:${k === 'he' ? 'U+0590-05FF,U+200C-2010,U+20AA,U+FB1D-FB4F' : 'U+0000-00FF,U+2011-2027,U+20AC,U+2122'}}`).join('') + 'body{margin:0;display:grid;grid-template-columns:repeat(8,246px);gap:10px;background:#888}.w{position:relative;width:246px;height:307px;overflow:hidden}.w>b{position:absolute;z-index:9;background:#ff0;font:12px sans-serif}.p{position:absolute;left:0;top:0;width:1080px;height:1350px;overflow:hidden;font-family:Almoni;direction:rtl;isolation:isolate;transform-origin:0 0;transform:scale(.2278);line-height:normal;text-align:start}.p *{box-sizing:content-box}'
for (let i = 0; i < posts.length; i += 40) {
  await pg.setContent(`<base href="${base}"><style>${css}</style>` + posts.slice(i, i + 40).map((p) => `<div class="w"><div class="p" data-i="${p.id}" style="background:${p.bg}">${p.html}</div><b>${p.id}</b></div>`).join(''), { waitUntil: 'networkidle' })
  await pg.evaluate(() => document.fonts.ready)
  bad.push(...await pg.evaluate(() => [...document.querySelectorAll('.p')].flatMap((p) => {
    const o = p.getBoundingClientRect(), k = o.width / 1080, items = [], res = [], rg = document.createRange()
    const box = (r) => ({ l: (r.left - o.left) / k, t: (r.top - o.top) / k, r: (r.right - o.left) / k, b: (r.bottom - o.top) / k })
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
    for (let n; (n = walk.nextNode());) { if (!/[\wא-ת]/.test(n.data)) continue; const el = n.parentElement, fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 2) continue; if (fs < 26) res.push(`${p.dataset.i} small text ${fs}px: ${n.data.trim().slice(0, 24)}`); rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 2) { const q = box(r), pad = (q.b - q.t) * 0.2; items.push({ ...q, t: q.t + pad, b: q.b - pad, s: n.data.trim().slice(0, 24), n }) } }
    p.querySelectorAll('img').forEach((m) => { if (/(l[dw]\.png|af[dw]\.svg)/.test(m.src)) items.push({ ...box(m.getBoundingClientRect()), s: 'logo', n: m }) })
    for (const q of items) if (q.l < 14 || q.r > 1066 || q.t < 14 || q.b > 1336) res.push(`${p.dataset.i} outside the canvas: ${q.s}`)
    items.forEach((x, a) => items.slice(a + 1).forEach((y) => { if (x.n !== y.n && Math.min(x.r, y.r) - Math.max(x.l, y.l) > 6 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 4) res.push(`${p.dataset.i} overlap: ${x.s} / ${y.s}`) }))
    return res
  })))
  if (out) await pg.screenshot({ path: path.join(out, `sheet-${String(i / 40).padStart(2, '0')}.png`), fullPage: true })
}
await b.close(); srv.close()
console.log(bad.length ? [...new Set(bad)].join('\n') : `${posts.length} posts, no layout problems`)
process.exit(bad.length ? 1 : 0)
