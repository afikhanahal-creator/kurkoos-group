// Draws every design of public/engine/studio/stack/designs.js with several kinds of content and in every theme, and reports text
// that leaves the canvas (60px margin), sits on other text or on the logo, is under 26px, or does not read on what is behind it (4.5:1).
//   node scripts/post-stack/designs-check.mjs              everything, exit 1 when there are problems
//   node scripts/post-stack/designs-check.mjs big photo    only these categories (or design ids), contact sheets only for them
// Contact sheets: /tmp/designs/<content>-<n>.png
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
const { chromium } = need('playwright')
const root = fileURLToPath(new URL('../../public', import.meta.url)), out = '/tmp/designs/', only = process.argv.slice(2).filter((a) => a[0] != '-'), fast = process.argv.includes('--fast')
fs.mkdirSync(out, { recursive: true })
const type = { '.html': 'text/html', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url == '/blank') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return r.end('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><body>') } fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); r.end(e ? '' : b) }) }).listen(0)
const base = `http://127.0.0.1:${srv.address().port}`, A = '/divisions/humash-22-24-house.jpg', B = '/execution-gallery/2.jpg', X = '/execution-gallery/1.jpg'
const SETS = {
  short: { head: 'בונים נכון', sub: 'מהיסוד ועד המפתח.', cta: 'דברו איתנו', eyebrow: 'קבוצת קורקוס', items: ['תכנון', 'ביצוע', 'מסירה'], num: '24', unit: 'דירות', photo: A, photo2: X, place: 'הוד השרון' },
  normal: { head: 'שלוש שאלות ששואלים לפני שיוצקים', sub: 'לפני כל יציקה עוברים עם המפקח על הברזל, על התבניות ועל התוכניות.', cta: 'לקריאת המדריך', eyebrow: 'מאחורי הקלעים', items: ['הברזל תואם לתוכנית', 'התבניות יציבות ונקיות', 'הצנרת במקום', 'הבטון הוזמן בזמן'], num: '120', unit: 'מ"ר שטח בנוי', photo: X, photo2: A, place: 'רחוב הנרייטה סאלד, הוד השרון' },
  long: { head: 'לפני שקונים דירה חדשה על הנייר כדאי לבדוק מי בונה אותה ומי באמת מפקח', sub: 'מפרט טכני, לוח תשלומים, ערבויות ופיקוח. ארבעה דברים שכדאי לקרוא עד הסוף לפני שחותמים על החוזה.', cta: 'קבעו פגישה במשרד שלנו', eyebrow: 'מדריך לקונים דירה חדשה', items: ['מבקשים את המפרט הטכני המלא', 'בודקים מי הקבלן המבצע', 'קוראים את לוח התשלומים', 'שואלים מי מפקח באתר', 'מוודאים שיש ערבות חוק מכר', 'מבקרים בפרויקט קודם שנמסר'], num: '1,250', unit: 'מטרים רבועים של שטחי ציבור', photo: B, photo2: A, place: 'שכונת הפרחים, מזרח הוד השרון' },
  bare: { head: 'הדמיה היא לא הבטחה.\nמפרט הוא.', sub: '', cta: '', eyebrow: '', items: [], num: '', unit: '', photo: '', photo2: '', place: '' },
}
const args = ['--no-sandbox', '--disable-background-networking', '--disable-component-update'], exe = '/usr/bin/google-chrome'
const b = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe, args } : { args }), pg = await b.newPage({ viewport: { width: 2000, height: 1000 } }), bad = []
pg.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('favicon')) bad.push('missing ' + r.url()) })
pg.on('pageerror', (e) => bad.push('error ' + e.message))
await pg.goto(base + '/blank')
const S = .23, css = [300, 400, 700].map((w) => `@font-face{font-family:Almoni;src:url(almoni-${w}.woff2);font-weight:${w}}@font-face{font-family:Almoni;src:url(rubik-he.woff2);font-weight:${w};unicode-range:U+05F3-05F4}`).join('') + `body{margin:0;background:#777}#g{display:grid;grid-template-columns:repeat(8,248px);gap:20px 1px}.w{position:relative;width:248px;height:310px;overflow:hidden}.w+b,.t{font:13px sans-serif}.t{position:absolute;color:#fff;direction:ltr}.p{position:absolute;left:0;top:0;width:1080px;height:1350px;overflow:hidden;font-family:Almoni;direction:rtl;isolation:isolate;transform-origin:0 0;transform:scale(${S});line-height:normal;text-align:start}.p *{box-sizing:content-box}#g.mute .p>div{color:transparent!important}#g.mute .p span{color:transparent!important}#g.mute .p>img{opacity:0}`
await pg.setContent(`<base href="${base}/engine/studio/stack/"><style>${css}</style><script src="${base}/engine/studio/stack/designs.js"></script><div id="g"></div>`)
await pg.evaluate(() => window.stackDesigns.ready())
const info = await pg.evaluate(() => ({ cats: window.stackDesigns.cats, themes: Object.keys(window.stackDesigns.themes), list: window.stackDesigns.list.map((d) => ({ id: d.id, cat: d.cat, photo: d.photo, theme: d.theme, name: d.name })) }))
const ids = info.list.filter((d) => !only.length || only.includes(d.cat) || only.includes(d.id))
if (new Set(info.list.map((d) => d.id)).size != info.list.length) bad.push('two designs share an id')
info.list.forEach((d) => { if (!info.themes.includes(d.theme)) bad.push(`${d.id} has no such theme: ${d.theme}`); if (!info.cats.some((c) => c[0] == d.cat)) bad.push(`${d.id} has no such category: ${d.cat}`) })
// one page of posters: measured, then photographed without its text so the ground behind every word can be read
async function draw(jobs, file) {
  const res = await pg.evaluate(async ({ jobs, sets }) => {
    const g = document.getElementById('g'), D = window.stackDesigns, out = [], boxes = []; g.className = ''
    g.innerHTML = jobs.map((j) => { const d = D.list.find((x) => x.id == j.id), r = d.make(sets[j.set], D.themes[j.theme]); j.html = r.html; return `<div class="w"><div class="p" style="background:${r.bg}">${r.html}</div></div>` }).join('')
    await Promise.all([...g.querySelectorAll('img')].map((m) => m.decode().catch(() => 0)))
    const lum = (r, g, b) => { const f = (v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) }
    g.querySelectorAll('.p').forEach((p, i) => {
      const j = jobs[i], tag = `${j.id} [${j.set}, ${j.theme}]`, o = p.getBoundingClientRect(), k = o.width / 1080, items = []
      if (/undefined|NaN|\bnull\b/.test(j.html)) out.push(`${tag} broken value in the html`)
      if (/<(style|script)|class=|backdrop-filter|mix-blend/.test(j.html)) out.push(`${tag} something the editor cannot take`)
      const cols = (j.html.match(/#[0-9a-f]{6}/gi) || []).map((c) => c.toLowerCase()).filter((c) => !['#07293a', '#105572', '#8fb6c8', '#e7eef1', '#f7f8fa', '#a90b0c', '#ffffff'].includes(c)); if (cols.length) out.push(`${tag} colour outside the brand: ${cols[0]}`)
      if ((j.html.match(/<img src="i\/l[dw]\.png/g) || []).length != 1) out.push(`${tag} needs exactly one logo`)
      const box = (r) => ({ l: (r.left - o.left) / k, t: (r.top - o.top) / k, r: (r.right - o.left) / k, b: (r.bottom - o.top) / k })
      for (const el of p.children) {
        if (el.tagName == 'IMG') { items.push({ ...box(el.getBoundingClientRect()), s: 'logo', el, m: 40 }); continue }
        const s = el.tagName == 'DIV' ? el.textContent.trim() : ''; if (!s) { if (el.tagName == 'DIV' && el.style.whiteSpace) out.push(`${tag} empty text layer`); continue }
        const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), rg = document.createRange(), turned = /90deg/.test(cs.rotate); if (fs < 26) out.push(`${tag} small text ${fs}px: ${s.slice(0, 24)}`)
        const c = (el.querySelector('span') ? [cs.color, getComputedStyle(el.querySelector('span')).color] : [cs.color]).map((x) => lum(...x.match(/[\d.]+/g).map(Number)))
        rg.selectNodeContents(el); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { rg.selectNodeContents(n); const col = c[n.parentElement.tagName == 'SPAN' ? 1 : 0]; for (const r of rg.getClientRects()) if (r.width > 1) { const q = box(r), num = /^[\d.,:%]+$/.test(s), hi = num ? .3 : !turned && cs.rotate != 'none' ? .28 : .19, lo = num ? .16 : hi / 2, a = turned ? 0 : (q.b - q.t) * hi, a2 = a / hi * lo, h = turned ? (q.r - q.l) * hi : 0, h2 = turned ? num ? h / hi * lo : h : 0; const it = { l: q.l + h, r: q.r - h2, t: q.t + a, b: q.b - a2, s: s.replace(/\s+/g, ' ').slice(0, 26), el, m: 60 }; items.push(it); boxes.push({ tag, s: it.s, col, big: fs >= 60, x: r.left + window.scrollX + h * k, y: r.top + window.scrollY + a * k, w: r.width - (h + h2) * k, h: r.height - (a + a2) * k }) } }
      }
      for (const q of items) if (q.l < q.m - 2 || q.r > 1082 - q.m || q.t < q.m - 2 || q.b > 1352 - q.m) out.push(`${tag} outside the margin: ${q.s} (${[q.l, q.t, q.r, q.b].map(Math.round)})`)
      items.forEach((x, a) => items.slice(a + 1).forEach((y) => { if (x.el !== y.el && Math.min(x.r, y.r) - Math.max(x.l, y.l) > 5 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 3) out.push(`${tag} overlap: ${x.s} / ${y.s}`) }))
    })
    return { out, boxes }
  }, { jobs, sets: SETS })
  bad.push(...res.out)
  if (file) await pg.screenshot({ path: out + file, fullPage: true })
  await pg.evaluate(() => { document.getElementById('g').className = 'mute' })
  const shot = (await pg.screenshot({ fullPage: true })).toString('base64')
  bad.push(...await pg.evaluate(async ({ shot, boxes }) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + shot; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0)
    const f = (v) => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
    return boxes.flatMap((b) => { const w = Math.max(1, Math.round(b.w)), h = Math.max(1, Math.round(b.h)), d = x.getImageData(Math.round(b.x), Math.round(b.y), w, h).data, v = []; for (let i = 0; i < d.length; i += 4) { const l = .2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2]); v.push((Math.max(l, b.col) + .05) / (Math.min(l, b.col) + .05)) } v.sort((p, q) => p - q); const q = v[Math.floor(v.length * .06)]; return q < 4.4 ? [`${b.tag} contrast ${q.toFixed(1)}: ${b.s}`] : [] })
  }, { shot, boxes: res.boxes }))
}
const PER = 32
for (const set of Object.keys(SETS)) for (let i = 0; i < ids.length; i += PER) await draw(ids.slice(i, i + PER).map((d) => ({ id: d.id, set, theme: d.theme })), `${set}-${String(i / PER + 1).padStart(2, '0')}.png`)
if (!fast) { // every design in every theme; the content changes along the way
  const all = info.themes.flatMap((theme, a) => ids.filter((d) => d.theme != theme).map((d, i) => ({ id: d.id, theme, set: ['normal', 'long', 'bare', 'short'][(i + a) % 4] })))
  for (let i = 0; i < all.length; i += 32) await draw(all.slice(i, i + 32), `themes-${String(i / 32 + 1).padStart(2, '0')}.png`)
}
await b.close(); srv.close()
const list = [...new Set(bad)]
console.log(list.length ? list.join('\n') + `\n${list.length} problems` : `${ids.length} designs, ${Object.keys(SETS).length} kinds of content, ${info.themes.length} themes, no layout problems`)
process.exit(list.length ? 1 : 0)
