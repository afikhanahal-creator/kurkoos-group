// Drawing helpers for the post stack. A post is plain HTML layers on a 1080x1350 canvas, so the studio can edit every layer.
// Colours: design-system/kurkoos/brand-colors.json. Font: Almoni, as in the rest of the stack.
export const N = '#07293a', T = '#105572', M = '#8fb6c8', E = '#e7eef1', W = '#f7f8fa', D = '#a90b0c'
// neon green, from the site of Afik HaNahal. Only its posts use it (afik/forms.mjs)
export const Z = '#82f67f'
export const dark = (bg) => bg === N || bg === T || bg === D
export const R = (x, y, w, h, f, rx = 0, x2 = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"${rx ? ` rx="${rx}"` : ''} ${x2}/>`
export const C = (x, y, r, f, x2 = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${x2}/>`
export const P = (d, f, x2 = '') => `<path d="${d}" fill="${f}" ${x2}/>`
export const L = (d, s, w = 12, x2 = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x2}/>`
export const DOT = (w = 12) => `stroke-dasharray="1 ${w * 2.2}"`
export const HOUSE = (x, y, w, h, f, x2 = '') => P(`M${x} ${y + h}V${y + h * 0.38}L${x + w / 2} ${y}L${x + w} ${y + h * 0.38}V${y + h}Z`, f, x2)
export const sv = (...a) => `<svg viewBox="0 0 1080 1350" style="position:absolute;inset:0;width:1080px;height:1350px;" fill="none">${a.flat(9).join('')}</svg>`
export const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const css = (z, c, k, lh) => `font-size:${z}px;line-height:${lh};font-weight:${k};color:${c};letter-spacing:-.02em;white-space:pre;`
// text anchored to the right margin (r = distance from the right edge), centred on x, or starting at the left (l)
export const tr = (s, r, y, z, c, k = 700, lh = 1.08) => `<div style="position:absolute;right:${r}px;top:${y}px;text-align:right;${css(z, c, k, lh)}">${s}</div>`
export const tc = (s, x, y, z, c, k = 700, lh = 1.08) => `<div style="position:absolute;left:${x - 500}px;width:1000px;top:${y}px;text-align:center;${css(z, c, k, lh)}">${s}</div>`
export const tl = (s, l, y, z, c, k = 700, lh = 1.08) => `<div style="position:absolute;left:${l}px;top:${y}px;text-align:left;${css(z, c, k, lh)}">${s}</div>`
export const ph = (k, x, y, w, h, pos = '50% 50%', x2 = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:url(i/${k}.webp) ${pos}/cover;${x2}"></div>`
export const veil = (y, h, g) => `<div style="position:absolute;left:0px;top:${y}px;width:1080px;height:${h}px;background:linear-gradient(${g});"></div>`
export const top = (h = 620) => veil(0, h, '#07293af2,#07293ab8 55%,transparent')
export const bottom = (h = 420) => veil(1350 - h, h, 'transparent,#07293af5 62%')
export const chip = (s, r, y, bg = W, c = N) => `<div style="position:absolute;right:${r}px;top:${y}px;padding:9px 16px;background:${bg};text-align:right;${css(28, c, 700, 1)}">${s}</div>`
const TAG = {
  'חינוך': '#קבוצת_קורקוס #בונים_בית #טיפים_לבית #השרון', 'תהליך': '#קבוצת_קורקוס #בונים_בית #תהליך_בנייה #השרון',
  'סמכות': '#קבוצת_קורקוס #פיקוח_בנייה #קבלן_מפתח #השרון', 'אנשים': '#קבוצת_קורקוס #בית #אנשים_שבונים #השרון',
  'מאחורי הקלעים': '#קבוצת_קורקוס #אתר_בנייה #מהשטח #השרון', 'שוק': '#קבוצת_קורקוס #נדלן #קונים_דירה #השרון',
  'פרויקט': '#קבוצת_קורקוס #נדלן #בית_חדש #הוד_השרון', 'עונה': '#קבוצת_קורקוס #בית #הוד_השרון #השרון',
}
// o: y headline top, z headline size, c headline colour, sub, subc, on = 'd'|'w' logo, ly logo top, date, tags, footc, chk
export function post(cat, name, bg, head, foot, art, idea, cap, cta, o = {}) {
  const dk = o.on ? o.on === 'w' : dark(bg), lines = head.split('\n'), n = Math.max(...lines.map((l) => l.length))
  const z = o.z || Math.min(136, Math.floor(900 / (n * 0.45))), y = o.y ?? 90, c = o.c || (dk ? W : N)
  const soft = bg === D || bg === T ? W : dk ? M : bg === M ? N : T
  const html = art + (o.nohead ? '' : tr(head, 80, y, z, c))
    + (o.sub ? tr(o.sub, 80, Math.round(y + lines.length * z * 1.08 + 24), 42, o.subc || soft, 400, 1.2) : '')
    + (foot ? tr(foot, 80, o.fy ?? (foot.includes('\n') ? 1186 : 1226), 36, o.footc || soft, 400, 1.25) : '')
    + `<img src="i/l${dk ? 'w' : 'd'}.png" alt="" style="position:absolute;left:80px;top:${o.ly ?? 1130}px;height:140px">`
  return { cat, name, idea, head: head.replace(/\n/g, ' ').replace(/[.]$/, ''), cap: cap.split('|').join('\n\n').split('^').join('\n'), cta, tags: o.tags || TAG[cat], bg, html, ...(o.date ? { date: o.date } : {}), ...(o.chk ? { chk: o.chk } : {}) }
}
