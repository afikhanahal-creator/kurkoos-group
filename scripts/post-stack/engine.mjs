// Prepares the stack posts for the "posts" screen of the engine: public/engine/studio/stack/engine.json (what V252 adds to the engine).
//   node scripts/post-stack/engine.mjs            (images that did not change are not drawn or uploaded again)
//   node scripts/post-stack/engine.mjs <folder>   also saves the drawn images there
//   node scripts/post-stack/engine.mjs --draw     no network: a post that changed gets no stored picture, and the engine draws it from its layers
//                                                 until engine.mjs runs again with access to Cloudinary
// lead.json (the opinion series), shlomi.json (Shlomi's series) and afik.json (Afik HaNahal) have no uploaded pictures: these are drawings only, and the engine draws them from their layers when they are shown.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
const root = fileURLToPath(new URL('../../public', import.meta.url)), dir = root + '/engine/studio/stack/', memo = fileURLToPath(new URL('./engine-images.json', import.meta.url))
const read = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : d
const lib = read(dir + 'images.json'), done = read(memo, {}), noNet = process.argv.includes('--draw'), out = process.argv.slice(2).find((a) => !a.startsWith('--'))
const posts = [...read(dir + 'posts.json').map((p) => ({ set: 'base', ...p })), ...read(dir + 'originals.json'), ...read(dir + 'more.json'), ...read(dir + 'lead.json'), ...read(dir + 'shlomi.json', []), ...read(dir + 'afik.json')], live = (p) => p.set == 'lead' || p.set == 'shl' || p.set == 'afik' // drawn in the browser

// ---------- captions
// words the brand does not use ("הכי טוב"), in posts.json, which is never rewritten
const WORDS = [['מה ההחלטה הכי טובה שקיבלתם', 'על איזו החלטה אתם הכי שמחים'], ['הכי טוב יקבל פוסט משלו', 'המצחיק מכולם יקבל פוסט משלו'], ['יצאו השיפורים הכי טובים', 'יצאו השיפורים שנשארו איתנו']]
const SIGN = 'קבוצת קורקוס. מקרקע ועד מסירת מפתח.', TEL = '055-981-1814', URL_ = 'https://www.kurkoos-group.co.il'
const sign = (p) => p.isr ? 'ישראל בן יהודה, אפיק הנחל.\nיזמות והשבחת מקרקעין.' : p.set == 'afik' ? 'אפיק הנחל. ייזום, שיווק ותיווך.' : SIGN, web = (p) => p.set == 'afik' ? 'https://www.afikhanahal.co.il' : URL_
const bare = (s) => s.replace(/["'״׳.,!?:]/g, '').trim()
// the short call to action joins the text only when the text ends with a question and does not already ask for the same thing
function body(p) {
  const cap = WORDS.reduce((t, [x, y]) => t.replace(x, y), p.cap.trim()), last = cap.split(/\n+/).pop(), cta = p.cta.trim()
  if (!/\?$/.test(last) || /\d{3}/.test(cta) || bare(cap).includes(bare(cta).split(/\s+/)[0])) return cap
  return `${cap}\n${/[?!]$/.test(cta) ? cta : cta.replace(/\.$/, '') + '.'}`
}
// law, planning and tax in a post of Afik: the reader is sent to a professional, on the last line before the tags
const pro = (p) => p.set == 'afik' && p.chk ? 'יש להתייעץ עם איש מקצוע.\n\n' : ''
// a post of Shlomi that leads to an article on the site: the line and the field are the ones the engine's editor writes (p.article)
const page = fs.readFileSync(root + '/engine/index.html', 'utf8'), at = page.indexOf('const ARTICLES=[') + 15, GUIDES = new Map(JSON.parse(page.slice(at, page.indexOf('\n', at)).replace(/;\s*$/, '')).map((a) => [a.id, { id: a.id, url: a.url, t: a.t }]))
const guide = (p) => { if (!p.guide) return null; const a = GUIDES.get(p.guide); if (!a) throw new Error(`${p.id}: no article ${p.guide}`); return a }
const fb = (p) => `${body(p)}\n\n${guide(p) ? `לכתבה המלאה: ${guide(p).url}\n\n` : ''}${sign(p)}\n${body(p).includes(TEL) ? '' : TEL + '\n'}${web(p)}\n\n${pro(p)}${p.tags}`
const ig = (p) => `${body(p)}\n\n${guide(p) ? 'הכתבה המלאה באתר קבוצת קורקוס.\n\n' : ''}${sign(p)}\n\n${pro(p)}${p.tags}`
const words = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim()
const layers = (p) => [...p.html.matchAll(/>([^<>]*[א-ת][^<>]*)</g)].map((m) => words(m[1]))
const sub = (p) => layers(p).find((t) => t !== 'ייזום, שיווק ותיווך' && t.split(/\s+/).length >= 3 && !bare(p.head).includes(bare(t.replace(/\s+/g, ' ')).slice(0, 12))) || ''
const PROJ = [['ramhal', /רמח["״]ל/], ['zrubavel', /זרובבל/], ['shikmim', /השקמים/], ['mohaliver', /מוהליבר/], ['bengurion', /בן גוריון/], ['hankin', /חנקין/], ['henrietta', /הנרייטה/], ['yordei', /יורדי הים/]]
const OWN = { 208: 'henrietta' } // the text names no project, the note does
const proj = (p) => p.set == 'afik' ? '' : OWN[p.id] || (PROJ.find(([, r]) => r.test(p.cap)) || PROJ.find(([, r]) => r.test(layers(p).join(' '))) || [''])[0]

// ---------- images: drawn by the same render.js the browser uses, kept in Cloudinary
const src = (p) => p.html.replace(/i\/(\w+)\.webp/g, (s, k) => lib[k] || s)
const sum = (p) => crypto.createHash('sha1').update(p.bg + src(p)).digest('hex').slice(0, 10)
const flat = (p) => p.set == 'org' && (p.html.match(/url\((https:[^)]+)\)/) || [])[1]
const todo = posts.filter((p) => !flat(p) && !live(p) && done[p.id]?.sum != sum(p))
if ((todo.length && !noNet) || out) {
  const type = { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' }
  const srv = http.createServer((q, r) => { if (q.url == '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<!doctype html><script src="/engine/studio/stack/render.js"></script>') } fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': type[path.extname(q.url)] || 'application/octet-stream' }); r.end(e ? '' : b) }) }).listen(0)
  const got = new Map(), pull = (u) => got.get(u) || got.set(u, fetch(u).then(async (r) => ({ status: r.status, headers: { 'access-control-allow-origin': '*', 'content-type': r.headers.get('content-type') || '' }, body: Buffer.from(await r.arrayBuffer()) }))).get(u)
  const b = await need('playwright').chromium.launch(), work = (out ? posts.filter((p) => !flat(p) && !live(p)) : todo).slice(); let n = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    const pg = await b.newPage(); await pg.route('https://res.cloudinary.com/**', async (r) => r.fulfill(await pull(r.request().url()))); await pg.goto(`http://127.0.0.1:${srv.address().port}/`)
    for (let p; (p = work.shift());) {
      const jpg = Buffer.from(await pg.evaluate(async (p) => { const b = await window.stackRender.jpeg(p, .9), f = new FileReader(); return new Promise((ok) => { f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(b) }) }, { html: src(p), bg: p.bg }), 'base64')
      if (out) fs.writeFileSync(path.join(out, p.id + '.jpg'), jpg)
      if (done[p.id]?.sum == sum(p)) continue
      const f = new FormData(); f.append('file', new Blob([jpg], { type: 'image/jpeg' }), `${p.id}.jpg`); f.append('upload_preset', 'kurkoos_site'); f.append('folder', 'kurkoos/site/poststack/posts')
      const r = await fetch('https://api.cloudinary.com/v1_1/hb7875r8/image/upload', { method: 'POST', body: f }), j = await r.json(); if (!r.ok) throw new Error(`upload ${p.id}: ${JSON.stringify(j).slice(0, 200)}`)
      done[p.id] = { sum: sum(p), url: j.secure_url }; if (++n % 20 == 0) console.log(n, 'of', todo.length)
      fs.writeFileSync(memo, JSON.stringify(done, null, 0).replace(/\},/g, '},\n') + '\n')
    }
  }))
  await b.close(); srv.close()
}

// the day a post joined the engine: written once and kept, so the screen can sort from new to old
const added = new Map(read(dir + 'engine.json', []).map((p) => [p.id, p.add])), today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' })
const list = posts.map((p) => ({ id: p.id, set: p.set, date: p.date, add: added.get(p.id) || today, cat: p.cat, head: p.head, sub: sub(p).replace(/\s*\n\s*/g, ' '), cta: p.cta, fb: fb(p), ig: ig(p), ...(p.glow ? { glow: 1 } : {}), ...(live(p) ? { fmt: p.fmt, pic: sum(p) } : !flat(p) && noNet && done[p.id]?.sum != sum(p) ? { draw: sum(p) } : { img: flat(p) || done[p.id].url }), ...(flat(p) ? { flat: 1 } : {}), ...(!flat(p) && !/i\/\w+\.webp/.test(p.html) ? { ill: 1 } : {}), ...(guide(p) ? { guide: guide(p) } : {}), ...(proj(p) ? { proj: proj(p) } : {}), ...(p.chk ? { chk: p.chk } : {}) })).sort((x, y) => x.date < y.date ? -1 : 1)
const bad = list.filter((p) => (!live(p) && !p.draw && !/^https:\/\/res\.cloudinary\.com\//.test(p.img)) || /[–—]|undefined| - /.test(p.fb + p.ig + p.sub) || p.fb.length > 2200 || new RegExp(`${TEL}[^]*${TEL}`).test(p.fb))
if (bad.length) { console.error('bad posts: ' + bad.map((p) => p.id).join(', ')); process.exit(1) }
fs.writeFileSync(dir + 'engine.json', '[\n' + list.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n')
console.log(`${list.length} posts for the engine, ${list.filter((p) => p.proj).length} on a project, ${todo.length} images drawn`)
