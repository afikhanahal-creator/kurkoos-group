// One post of Kurkoos. forms.mjs draws the ready formats; a post with a drawing of its own comes through post().
import fs from 'node:fs'
import { N, T, M, W, D, dark, tr } from './lib.mjs'
import { hash, title, strip, paper, move, solid, contact, stage } from './kit.mjs'
const TAG = {
  'חינוך': '#קבוצת_קורקוס #בונים_בית #טיפים_לבית #השרון', 'תהליך': '#קבוצת_קורקוס #בונים_בית #תהליך_בנייה #השרון',
  'סמכות': '#קבוצת_קורקוס #פיקוח_בנייה #קבלן_מפתח #השרון', 'אנשים': '#קבוצת_קורקוס #בית #אנשים_שבונים #השרון',
  'מאחורי הקלעים': '#קבוצת_קורקוס #אתר_בנייה #מהשטח #השרון', 'שוק': '#קבוצת_קורקוס #נדלן #קונים_דירה #השרון',
  'פרויקט': '#קבוצת_קורקוס #נדלן #בית_חדש #הוד_השרון', 'עונה': '#קבוצת_קורקוס #בית #הוד_השרון #השרון',
}
// where every drawing ends, measured in a browser by bounds.mjs: { "name|headline": [left, top, right, bottom] }
const AT = new URL('./bounds.json', import.meta.url), BOUNDS = fs.existsSync(AT) ? JSON.parse(fs.readFileSync(AT)) : {}
export const keyOf = (name, head) => `${name}|${head.replace(/\n/g, ' ').replace(/[.]$/, '')}`
export const make = (cat, name, bg, head, html, idea, cap, cta, o = {}) => ({ cat, name, idea, head: head.replace(/\n/g, ' ').replace(/[.]$/, ''), cap: cap.split('|').join('\n\n').split('^').join('\n'), cta, tags: o.tags || TAG[cat], bg, html, ...(o.date ? { date: o.date } : {}), ...(o.chk ? { chk: o.chk } : {}), ...(o.guide ? { guide: o.guide } : {}), ...(o.friday ? { friday: 1 } : {}) })
// a drawing of its own: it is made solid, and scaled to fill the place it gets. A photo keeps its place
export function post(cat, name, bg, head, foot, art, idea, cap, cta, o = {}) {
  const at = BOUNDS[keyOf(name, head)], photo = /url\(/.test(art), out = (html) => Object.defineProperty(make(cat, name, bg, head, html, idea, cap, cta, o), 'art', { value: art })
  if (photo || !at) return out(photoPost(bg, head, foot, art, o))
  const [l, t, r, b] = at, bleed = l < 6 || r > 1074, w = r - l, h = b - t
  // room for the drawing under the words. Words that explain the headline are part of the drawing (dictionary)
  const put = (y0, y1, right) => { const k = Math.min(bleed ? 1 : 1.32, bleed ? 9 : 920 / w, (y1 - y0) / h), x = bleed ? 540 * (1 - k) : right ? 1000 - r * k : 540 - (l + r) / 2 * k, y = y0 + (y1 - y0 - h * k) / 2 - t * k; return { k, html: contact(540, Math.round(y + b * k + 12), Math.min(860, w * k), .3) + move(solid(art, bg), +x.toFixed(1), +y.toFixed(1), +k.toFixed(3)) } }
  if (o.z) { const q = title(head, bg, 70, o.z); return out(paper(bg, name) + q.html + put(q.end + 6, 1104, 1).html + strip(bg, foot)) }
  const v = o.v ?? [0, 1, 2, 0, 1][hash(name + 'stage') % 5], one = put(80, 790), ok = !bleed && one.k > .8
  if (v === 1 && ok) return out(stage(bg, name, head, foot, move(one.html, 0, 332), { v: 1, red: !art.includes(D) }))
  if (v === 2) return out(stage(bg, name, head, foot, move(put(476, 1100).html, 0, -22), { v: 2, red: !art.includes(D) }))
  const q = title(head, bg); return out(paper(bg, name) + q.html + put(q.end + 40, 1100).html + strip(bg, foot))
}
function photoPost(bg, head, foot, art, o) {
  const dk = o.on ? o.on === 'w' : dark(bg), b = dk ? (dark(bg) ? bg : N) : bg
  return art + (o.nohead ? '' : title(head, b, o.y ?? 76, o.z || 160).html) + strip(b, foot, 0)
}
