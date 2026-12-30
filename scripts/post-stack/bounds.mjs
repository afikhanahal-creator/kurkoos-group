// Measures where the drawing of every post() ends, so that post.mjs can scale it to its place: writes bounds.json.
//   node scripts/post-stack/bounds.mjs      (after a new post with a drawing, before build.mjs)
import fs from 'node:fs'
import { createRequire } from 'node:module'
const need = (n) => { for (const b of [import.meta.url, '/opt/node22/lib/node_modules/']) try { return createRequire(b)(n) } catch {} throw new Error('playwright is missing') }
import a from './a.mjs'
import b from './b.mjs'
import c from './c.mjs'
import e from './e.mjs'
import f from './f.mjs'
import { keyOf } from './post.mjs'
const all = [...a, ...b, ...c, ...e, ...f].filter((p) => p.art && !/url\(/.test(p.art)), font = (w) => fs.readFileSync(new URL(`../../public/engine/studio/stack/almoni-${w}.woff2`, import.meta.url)).toString('base64')
const he = fs.readFileSync(new URL('../../public/engine/studio/stack/rubik-he.woff2', import.meta.url)).toString('base64')
const br = await need('playwright').chromium.launch(), pg = await br.newPage({ viewport: { width: 1080, height: 1350 } })
await pg.setContent(`<style>${[300, 400, 700].map((w) => `@font-face{font-family:Almoni;font-weight:${w};src:url(data:font/woff2;base64,${font(w)})}@font-face{font-family:Almoni;font-weight:${w};src:url(data:font/woff2;base64,${he});unicode-range:U+05F3-05F4}`).join('')}body{margin:0;font-family:Almoni;direction:rtl}</style><p style="font-weight:300">א</p><p style="font-weight:400">א</p><p style="font-weight:700">א</p><div id="x"></div>`); await pg.evaluate(() => document.fonts.ready)
const got = await pg.evaluate((l) => { const x = document.getElementById('x'); x.style.cssText = 'position:absolute;left:0;top:0;width:1080px;height:1350px'; return l.map((h) => { x.innerHTML = h; const q = [1e4, 1e4, -1e4, -1e4], add = (r, s = 0) => { if (r.width || r.height) { q[0] = Math.min(q[0], r.left - s); q[1] = Math.min(q[1], r.top - s); q[2] = Math.max(q[2], r.right + s); q[3] = Math.max(q[3], r.bottom + s) } }
  x.querySelectorAll('path,circle,rect,ellipse,line').forEach((e) => { if (!e.closest('clipPath,defs,mask')) add(e.getBoundingClientRect(), e.getAttribute('stroke') ? (+e.getAttribute('stroke-width') || 1) / 2 : 0) })
  const g = document.createRange(); x.querySelectorAll('div').forEach((e) => { if (e.textContent.trim() && !e.querySelector('div')) { g.selectNodeContents(e); for (const r of g.getClientRects()) add(r) } else if (!e.textContent.trim()) add(e.getBoundingClientRect()) }); return q.map(Math.round) }) }, all.map((p) => p.art))
await br.close()
fs.writeFileSync(new URL('./bounds.json', import.meta.url), '{\n' + all.map((p, i) => `${JSON.stringify(keyOf(p.name, p.head))}: ${JSON.stringify(got[i])}`).join(',\n') + '\n}\n')
console.log(`${all.length} drawings measured`)
