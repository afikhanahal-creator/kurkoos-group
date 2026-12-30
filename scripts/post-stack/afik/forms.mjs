// The posts of Afik HaNahal: only brokerage, property and the Sharon, in Afik's colours, logo and font. A post is written with the colour names
// of the library (N T M E W D); afik() turns them into Afik's palette at the end. The Kurkoos series uses ../forms.mjs, not this file.
// The design rules (second generation, 24.12.2026):
//   1. a headline has two voices: a small opening line and a large punch line.
//   2. every format is a real thing: a hanging sign, a clipboard, a phone, a staircase, buildings for a chart. It has a thickness, light and a shadow (kit.mjs).
//   3. every format has a few compositions (stage): words above, words on a wall below, words on a wall above. The name of the post chooses. { v: 1 } sets it by hand.
//   4. one bright thing in a picture, and a signature in one place.
import * as F from '../forms.mjs'
import { N, T, M, E, W, D, Z, dark } from '../lib.mjs'
import { PAL, hash, move, box, light as light_, land, mix, rgb, rgba, solid as solid_, deep as deep_, contact, SOIL } from './kit.mjs'
// on the middle blue a strong light would wash out the cream words
const light = (b, x, y) => b === D ? `<div style="opacity:.2">${light_(b, x, y)}</div>` : light_(b, x, y)
// the side of a thing. A light one has a periwinkle side, not a grey one
const deep = (c) => rgb(c).reduce((a, v) => a + v) > 620 ? '#9da1cf' : deep_(c), solid = (art, b) => solid_(art, b, deep)
const { R, C, P, L, sv, seq, tr, tc, tl, I: J, G } = F
export { N, T, M, E, W, D, Z, R, C, P, L, sv, seq, tr, tc, G, PAL }
export const I = { ...J,
  pin: (c, a = W) => P('M0 100C-55 25 -78 0 -78 -35A78 78 0 0 1 78 -35C78 0 55 25 0 100Z', c) + C(0, -33, 30, a),
  sign: (c, a = D) => R(-82, -100, 14, 200, c) + R(-82, -92, 160, 12, c) + R(-50, -66, 120, 86, a, 6) + L('M-34 -80V-66 M54 -80V-66', c, 5),
  orange: (c, a = N) => C(0, 12, 72, c) + P('M0 -58C10 -100 60 -100 74 -84C60 -56 26 -50 0 -58Z', a) + C(0, -56, 7, a),
  berry: (c, a = N) => P('M0 95C-70 50 -90 -10 -62 -42C-40 -62 40 -62 62 -42C90 -10 70 50 0 95Z', c) + P('M-55 -48L-20 -52L0 -90L20 -52L55 -48L18 -28L0 -10L-18 -28Z', a) + [[-30, 0], [26, 4], [-4, 34], [-34, 32], [30, 38]].map(([x, y]) => C(x, y, 5, W)).join(''),
  wave: (c, a = W) => [-40, 5, 50].map((y, i) => L(`M-100 ${y}q25 -34 50 0t50 0t50 0t50 0`, i === 1 ? a : c, 14)).join(''),
  bike: (c, a = D) => C(-55, 35, 42, 'none', `stroke="${c}" stroke-width="10"`) + C(60, 35, 42, 'none', `stroke="${c}" stroke-width="10"`) + L('M-55 35L-22 -30H35L60 35 M-22 -30L5 35H-55 M5 35L35 -30L28 -56H50', a, 9) + L('M-36 -48H-8', c, 11),
  train: (c, a = W) => R(-75, -95, 150, 160, c, 28) + R(-52, -68, 104, 60, a, 8) + C(-38, 30, 12, a) + C(38, 30, 12, a) + L('M-40 70L-62 100 M40 70L62 100', c, 11),
  swing: (c, a = D) => L('M-95 95L-55 -85H55L95 95 M-15 95', c, 12) + L('M-25 -85V25 M30 -85V25', a, 6) + R(-36, 22, 78, 13, a, 4),
  school: (c, a = W) => R(-95, -20, 190, 110, c) + P('M-45 -20L0 -70L45 -20Z', c) + L('M0 -70V-105H34V-86H0', c, 6) + seq(4, (i) => R(-78 + i * 44, 5, 24, 26, a)).join('') + R(-14, 48, 28, 42, a),
  tower: (c, a = W) => R(-55, -100, 110, 200, c, 4) + seq(12, (i) => R(-37 + (i % 3) * 28, -80 + Math.floor(i / 3) * 40, 18, 22, a)).join(''),
  hands: (c, a = M) => R(-100, -22, 90, 46, c, 12) + R(10, -22, 90, 46, a, 12) + P('M-30 -30H20L46 0L18 34H-18L-44 4Z', c) + L('M-6 34L10 14 M-24 26L-6 6', a, 7),
  pen: (c, a = D) => `<g transform="rotate(40)">${R(-17, -100, 34, 140, c, 6) + P('M-17 40H17L0 88Z', a)}</g>`,
  cam: (c, a = W) => R(-95, -45, 190, 130, c, 18) + P('M-40 -45L-24 -76H24L40 -45Z', c) + C(0, 20, 44, a) + C(0, 20, 24, c),
  box2: J.box, chart: (c, a = D) => R(-85, 20, 40, 70, c) + R(-20, -20, 40, 110, c) + R(45, -70, 40, 160, a),
  lock: (c, a = W) => L('M-38 -20V-52A38 38 0 0 1 38 -52V-20', c, 15) + R(-65, -22, 130, 108, c, 14) + C(0, 24, 14, a) + R(-5, 28, 10, 28, a),
  eye: (c, a = W) => P('M-105 0C-60 -70 60 -70 105 0C60 70 -60 70 -105 0Z', c) + C(0, 0, 38, a) + C(0, 0, 19, c),
}

// ---------- the post that is being drawn
let BG = N, NAME = '', glowing = null // the neon green, while a green post is drawn
const pickOf = (l, salt = '') => l[hash(NAME + salt) % l.length]
// the words on a dark background are the light cream: the darker one is hard to read on the middle blue
const ink = (b) => dark(b) ? E : N, lead = (b) => dark(b) ? E : b === M || b === Z ? N : T, soft = (b) => b === N ? M : dark(b) ? W : b === M || b === Z ? N : T
const quiet = (b) => b === N ? T : b === T ? N : dark(b) ? T : M
const back = (b) => ({ [N]: T, [T]: D, [D]: T, [M]: W, [E]: M, [W]: M, [Z]: W })[b]
// the one marked thing: green in a green post, else blue. On the middle blue background the brand blue would turn black, so it is the light one
const acc = (b = BG) => glowing || (b === D || b === M ? N : b === T ? M : D)
const on = (c) => c === Z || c === M ? N : ink(c)
const own = (h) => BG === T ? h.replaceAll(D, N) : h // on that background the brand blue of an icon reads as black, also in its shade
// a surface: its colour, words, quiet words, quiet panels, and the marked thing on it
const face = (c) => c === N ? { bg: N, k: E, s: M, q: '#2d2f4e', a: glowing || (BG === T ? M : D) } : { bg: W, k: N, s: T, q: '#d6d1c2', a: glowing || (BG === T ? T : D) }
const surf = (b = BG) => face(b === N || b === T || b === M || b === D ? W : N)

// ---------- colours, font and logo
const TAG = { 'קונים': '#אפיקהנחל #נדלן #קונים_דירה #השרון', 'מוכרים': '#אפיקהנחל #נדלן #מוכרים_דירה #השרון', 'תיווך': '#אפיקהנחל #תיווך #נדלן #השרון', 'השרון': '#אפיקהנחל #השרון #נדלן_בשרון', 'מגרשים': '#אפיקהנחל #מגרשים #קרקע #נדלן #השרון', 'בית וחיים': '#אפיקהנחל #בית #נדלן #השרון' }
export function afik(p, fmt) {
  const accent = p.bg === T ? PAL[N] : PAL[D], col = (h) => h.replace(/#[0-9a-f]{6}\b/gi, (m) => m.toLowerCase() === D ? accent : PAL[m.toLowerCase()] || m)
  // Rubik is wider than Almoni: letters are a little smaller, so every line keeps its room
  const html = col(p.html).replace(/font-size:([\d.]+)px;/g, (m, z) => `font-family:Rubik;font-size:${+(z * 0.88).toFixed(1)}px;`).replace(/i\/l([wd])\.png/g, 'i/af$1.svg')
  if (!TAG[p.cat]) throw new Error('unknown subject ' + p.cat)
  return { ...p, tags: p.tags && !/קורקוס/.test(p.tags) ? p.tags : TAG[p.cat], bg: PAL[p.bg], html, fmt }
}
// Every post also knows how to draw itself with one green mark (p.green())
const wrap = (fmt, f) => (cat, name, bg, ...a) => {
  const o = typeof a.at(-1) === 'object' && !Array.isArray(a.at(-1)) ? a.pop() : {}, cta = a.pop(), cap = a.pop(), idea = a.pop()
  const draw = (g) => {
    BG = bg; NAME = name; glowing = g
    try {
      const { head, html } = f(bg, o, ...a)
      return afik({ cat, name, idea, head: head.replace(/\n/g, ' ').replace(/[.]$/, ''), cap: cap.split('|').join('\n\n').split('^').join('\n'), cta, tags: o.tags, bg, html, ...(o.date ? { date: o.date } : {}), ...(o.chk ? { chk: o.chk } : {}) }, fmt)
    } finally { glowing = null }
  }
  return Object.defineProperty(draw(null), 'green', { value: () => ({ ...draw(Z), glow: 1 }) })
}
export const neon = (p) => p.green()

// ---------- words
// the real width of a line in Rubik, in hundredths of its size, so that a headline fills the width and never leaves its box
const ABC = '0123456789אבגדהוזחטיכךלמםנןסעפףצץקרשת״׳־.,:?!" ', W5 = [66,46,62,63,65,62,63,54,66,62,61,56,46,56,63,27,40,63,64,26,55,56,53,65,62,42,26,64,60,58,58,56,52,64,54,74,68,44,25,39,27,26,27,56,27,41,23], W8 = [70,53,68,68,71,67,67,60,69,66,65,59,50,56,66,31,42,66,65,30,54,55,54,70,64,45,30,65,65,59,59,61,57,68,56,78,73,53,28,41,30,29,31,62,31,48,20]
const W6 = W5.map((v, i) => v + (W8[i] - v) * .4), W7 = W5.map((v, i) => v + (W8[i] - v) * .7)
const wide = (s, t = W8) => [...s].reduce((v, c) => v + (t[ABC.indexOf(c)] ?? 60), 0) / 100 * .88 - s.length * .0176
// the largest size that fits the width, for words of weight 600 (fit) and 800 (heavy)
const fit = (l, max, w) => Math.min(max, Math.floor(w / Math.max(...l.map((x) => wide(x, W6))) * .97)), heavy = (s, max, w) => Math.min(max, Math.floor(w / wide(s) * .985))
// Where a person would pause. brk breaks words into lines of width w at size z: few lines, of about the same length, and no line that ends with a
// word of the next one, splits a number from its unit or leaves one short word alone. lay finds the largest size at which all the texts break well
const HANG = new Set('של את לא עם על אל גם רק כל מה כי אם או זה הוא היא אין יש בלי עד בין לפני אחרי יותר כמה איך למה מי הכי כבר עוד זו לא ליד בתוך כמו לפי אילו איזה איזו אותו אותה'.split(' '))
const brk = (t, w, z, max = 2) => {
  if (t.includes('\n')) { const l = t.split('\n'); return l.every((x) => wide(x) * z <= w) ? { l, bad: 0 } : undefined }
  const ws = t.split(' '), all = []
  const go = (i, l) => { if (i === ws.length) return void all.push(l); if (l.length < max) for (let j = i + 1; j <= ws.length; j++) { const x = ws.slice(i, j).join(' '); if (wide(x) * z > w) break; go(j, [...l, x]) } }
  go(0, [])
  const bad = (l) => l.slice(0, -1).filter((x) => { const e = x.split(' ').at(-1); return HANG.has(e) || /^\d+$/.test(e) }).length + (l.length > 1 && l.at(-1).replace(/[^א-ת\w]/g, '').length < 5 && wide(l.at(-1)) < .56 * Math.max(...l.map((x) => wide(x))) ? 1 : 0)
  return all.map((l) => { const q = l.map((x) => wide(x)); return { l, bad: bad(l), v: l.length * 4 + bad(l) * 20 + (/[.,?]$/.test(l[0]) ? -1 : 0) + (Math.max(...q) - Math.min(...q)) / Math.max(...q) } }).sort((p, q) => p.v - q.v)[0]
}
const lay = (texts, w, hi, lo, max = 2) => {
  let second
  for (let z = hi; z >= lo; z--) { const l = texts.map((t) => brk(t, w, z, max)); if (l.every(Boolean)) { const o = { z, l: l.map((x) => x.l.join('\n')), n: Math.max(...l.map((x) => x.l.length)) }; if (l.every((x) => !x.bad)) return o; second ||= o } }
  return second
}
const split = (s) => { const l = s.split('\n'); return [l.slice(0, -1).join(' '), l.at(-1)] }
// height of a headline: where the picture under it may begin. The opening line is bold and light, and at most about half of the punch line
const title = (s, b, y = 76, top = 150) => { const [a, p] = split(s), z2 = heavy(p, top, 912), z1 = a ? fit([a], Math.max(56, Math.min(70, Math.round(z2 * .56))), 912) : 0, y2 = y + (a ? Math.round(z1 * 1.02) + 6 : 0); return (a ? tr(a, 80, y, z1, lead(b), 600, 1.15) : '') + tr(p, 80, y2, z2, ink(b), 800, 1.06) }
// the signature: the logo, the name, and the closing words of the post beside them, on two lines when they are long
const sign_ = (b, words) => {
  const w = words ? words.replace(/\n/g, ' ') : 'ייזום, שיווק ותיווך', { z, l, n } = lay([w], 762, 47, 43, 1) || lay([w], 762, 46, 40, 2), y = n > 1 ? 1158 : 1180
  return `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;right:80px;top:${n > 1 ? 1178 : 1182}px;height:100px">` + tr('אפיק הנחל', 238, y, 47, ink(b), 800, 1.15) + tr(l[0], 238, y + 53, z, lead(b), 600, 1.15)
}
const thick = (html, c, n = 3, s = 5) => `<div style="text-shadow:${seq(n, (i) => `0 ${(i + 1) * s}px 0 ${deep(c)}`).join(',')}">${html}</div>`

// ---------- things
const slab = (x, y, w, h, c, r = 28, dz = 13) => box(Math.round(x), Math.round(y), Math.round(w), Math.round(h), `border-radius:${r}px;background:linear-gradient(165deg,${mix(own(c), '#ffffff', c === D ? .02 : .13)},${mix(own(c), '#ffffff', 0)} 46%,${mix(own(c), '#07071c', .1)});box-shadow:0 ${dz}px 0 ${deep(own(c))},0 ${dz + 24}px 46px rgba(5,5,16,.3),inset 0 2px 0 rgba(255,255,255,.26)`)
const art = (...a) => solid(own(sv(...a)), BG)
const knob = (x, y, r, c) => box(x - r, y - r, r * 2, r * 2, `border-radius:50%;background:radial-gradient(circle at 36% 28%,${mix(own(c), '#ffffff', .55)},${mix(own(c), '#ffffff', 0)} 58%,${mix(own(c), '#07071c', .25)});box-shadow:0 7px 12px rgba(5,5,16,.38)`)
const tilt = (html, deg, cx = 540, cy = 750, k = 1, dx = 0, dy = 0) => move(html, dx, dy, k, deg, cx, cy)
// a clipboard, a card, or a large phone that is cut by the wall under it. in_(x, y, w, h, surface) draws what is on it
const clip = (in_, s = surf(), r = 1.4) => tilt(slab(110, 414, 860, 700, s.bg, 30) + in_(150, 480, 780, 610, s) + box(400, 380, 280, 78, 'border-radius:22px 22px 10px 10px;background:linear-gradient(180deg,#c9cbdc,#7d80a0 55%,#a5a8c2);box-shadow:0 10px 18px rgba(5,5,16,.35)') + box(505, 392, 70, 34, `border-radius:17px;background:${s.bg}`), r)
const card = (in_, s = surf(), r = 0) => tilt(slab(80, 396, 920, 716, s.bg, 40) + in_(130, 424, 820, 660, s), r)
const device = (in_, s = face(BG === N ? W : N)) => box(118, 54, 844, 1500, 'border-radius:120px;background:linear-gradient(125deg,#8c8fae,#23243a 20%,#4c4e6b 50%,#14152a 76%,#777a99);box-shadow:0 46px 80px rgba(5,5,16,.42)')
  + sv(R(110, 330, 10, 150, '#3a3c55', 5), R(960, 270, 10, 90, '#3a3c55', 5), R(960, 390, 10, 150, '#3a3c55', 5), R(130, 66, 820, 1476, '#05050c', 110), R(142, 78, 796, 1452, s.bg, 100), R(440, 104, 200, 46, s.bg === N ? '#23243c' : '#05050c', 23), [16, 24, 32].map((h, i) => R(806 + i * 15, 142 - h, 9, h, s.k, 3)), R(858, 112, 0, 0, s.k), tlTime(s))
  + in_(186, 186, 708, 610, s) + box(142, 78, 796, 900, `border-radius:100px 100px 0 0;background:linear-gradient(118deg,rgba(255,255,255,${s.bg === N ? '.1' : '.3'}),rgba(255,255,255,0) 32%)`)
const tlTime = (s) => R(212, 118, 60, 26, 'none', 8, `stroke="${s.k}" stroke-width="4"`) + R(218, 124, 38, 14, s.k, 3) + R(275, 126, 5, 10, s.k, 2)

// ---------- the stage: where the words are. The picture is drawn in x 80..1000, y 380..1120
const WALL = { [N]: D, [T]: N, [D]: N, [M]: N, [E]: T, [W]: T }
const wall = (b) => glowing && hash(NAME + 'wall') % 3 === 0 ? Z : b === D || b === M ? N : WALL[b]
const glowSpot = (b) => pickOf([
  () => sv(C(540, 760, 400, back(b), 'opacity=".5"')), () => sv(C(150, 1000, 420, back(b), 'opacity=".45"')), () => sv(C(950, 620, 380, back(b), 'opacity=".45"')),
  () => sv(P('M-40 1350L620 330H1180V760L560 1350Z', back(b), 'opacity=".32"')), () => sv(P('M120 1350V820a420 420 0 0 1 840 0V1350Z', back(b), 'opacity=".42"')),
], 'spot')() + box(0, 1040, 1080, 310, `background:linear-gradient(180deg,${rgba(b, 0)},${rgba(b, 1)} 46%)`)
const stage = (b, o, head, foot, art, allow = [0, 1, 2]) => {
  const v = o.v ?? pickOf(allow, 'stage'), a = typeof art === 'function' ? art(v) : art
  if (v === 1) { const w = wall(b); return glowSpot(b) + light(b, 540, 420) + move(a, 0, -312) + box(0, 866, 1080, 484, `background:${w};box-shadow:0 -18px 44px rgba(5,5,16,.34)`) + box(0, 866, 1080, 4, 'background:rgba(255,255,255,.22)') + title(head, w, 904, 138) + sign_(w, foot) }
  if (v === 2) { const w = wall(b); return light(b, 540, 800) + box(0, 0, 1080, 470, `background:${w};box-shadow:0 18px 44px rgba(5,5,16,.3)`) + box(0, 466, 1080, 4, 'background:rgba(255,255,255,.14)') + title(head, w, 70, 146) + move(a, 0, 14) + sign_(b, foot) }
  return glowSpot(b) + light(b, 540, 760) + title(head, b) + a + sign_(b, foot)
}
// what lies on a card may also be on the phone. The phone always stands behind a wall
const host = (b, o, head, foot, in_, kinds = ['clip', 'card', 'phone', 'phone']) => {
  const k = o.on || pickOf(kinds, 'host'), html = k === 'phone' ? move(device(in_), 0, 312) : k === 'clip' ? clip(in_, surf(), pickOf([1.4, -1.4], 'r')) : card(in_, surf(), pickOf([0, 1, -1], 'r'))
  return { head, html: k === 'phone' ? stage(b, { v: 1 }, head, foot, html) : stage(b, o, head, foot, html, [0, 0, 2]) }
}

// ---------- formats
const orr = (x, y, c) => slab(x - 50, y - 50, 100, 100, c, 50, 9) + tc('או', x, y - 31, 52, on(c), 800, 1.1)
export const pick = wrap('סקרים', (b, o, head, r, l, foot) => {
  const bub = glowing || (BG === M ? W : r[1] === W || l[1] === W ? (r[1] === D || l[1] === D || BG === D ? T : D) : W)
  const cards = () => tilt(slab(550, 404, 450, 690, r[1], 46) + art(G(775, 690, (r[3] || 1.75) * 1.02, r[2])) + tc(r[0], 775, 950, fit([r[0]], 70, 390), ink(r[1]), 800), 2.2, 775, 1100)
    + tilt(slab(80, 420, 450, 690, l[1], 46) + art(G(305, 706, (l[3] || 1.75) * 1.02, l[2])) + tc(l[0], 305, 966, fit([l[0]], 70, 390), ink(l[1]), 800), -2.2, 305, 1100) + orr(540, 640, bub)
  const bands = () => [[r, 396], [l, 764]].map(([s, y], i) => slab(80, y, 920, 340, s[1], 46) + art(G(i ? 270 : 280, y + 168, (s[3] || 1.75) * .72, s[2])) + tr(s[0], 140, Math.round(y + 170 - fit([s[0]], 112, 480) * .55), fit([s[0]], 112, 480), ink(s[1]), 800, 1.1)).join('') + orr(540, 750, bub)
  return { head, html: stage(b, o, head, foot, pickOf([cards, bands], 'pair')(), [r[1], l[1]].includes(wall(b)) ? [0, 1] : [0, 1, 2]) }
})
export const quiz = wrap('נכון או לא', (b, o, head, icon, foot) => {
  const c = dark(b) || b === M ? W : N, a = acc(b), big = (x, y, z, r) => thick(tilt(tc('?', x, y, z, a, 800, 1), r, x, y + z / 2), a, 4, 5)
  const side = () => art(G(290, 800, 2.1, icon)) + big(150, 400, 230, -12) + contact(290, 1040, 400, .4) + ['נכון', 'לא נכון', 'תלוי'].map((t, i) => slab(560, 420 + i * 226, 440, 176, c, 88, 15) + tc(t, 780, 420 + i * 226 + 47, 72, on(c), 800, 1.1)).join('')
  const row = () => art(G(540, 640, 2.15, icon)) + big(180, 470, 330, -14) + big(905, 500, 250, 12) + contact(540, 868, 460, .4) + ['נכון', 'לא נכון', 'תלוי'].map((t, i) => slab(1000 - 290 - i * 315, 930, 290, 156, c, 78, 15) + tc(t, 1000 - 145 - i * 315, 930 + 42, 62, on(c), 800, 1.1)).join('')
  return { head, html: stage(b, o, head, foot, pickOf([side, row], 'quiz')(), [0, 1]) }
})
// words that fill the picture. a line may be plain, marked (=), struck out (~) or quiet (^)
export const say = wrap('דעות', (b, o, lines, foot) => {
  const t = lines.map((s) => s.replace(/^[=~^]/, '')), room = o.art ? 480 : 1000, a = acc(b), z = lines.map((s, i) => heavy(t[i], s[0] === '^' ? 190 : o.art ? 170 : 320, s[0] === '=' ? 800 : 905)), hs = () => z.reduce((v, x, i) => v + x * .98 + (lines[i][0] === '=' ? 56 : 14), 0)
  while (hs() > room) z.forEach((x, i) => { if (x === Math.max(...z)) z[i] = x - 4 })
  let y = o.art ? 76 : Math.round(90 + (room - hs()) * .42)
  const html = lines.map((s, i) => {
    const k = s[0], q = z[i], at = Math.round(y); y += q * .98 + (k === '=' ? 56 : 14)
    if (k === '=') { const w = Math.round(wide(t[i]) * q + 116); return tilt(slab(1080 - 60 - w, at + 8, w, q * .98 + 26, a, 26, 16) + tc(t[i], 1080 - 60 - w / 2, at + 16, q, on(own(a)), 800, 1.06), pickOf([-2, 2, -1.4], 'r' + i), 1020 - w / 2, at + q / 2) }
    const c = k === '~' || k === '^' ? lead(b) : ink(b)
    return tr(k === '~' ? `<s style="text-decoration-color:${a};text-decoration-thickness:${Math.round(q / 17)}px">${t[i]}</s>` : t[i], 80, at, q, c, k === '^' ? 500 : 800, 1.06)
  }).join('')
  return { head: o.head || t.join(' '), html: glowSpot(b) + light(b, pickOf([200, 540, 880], 'x'), 640) + (o.art ? solid(own(o.art), b) : '') + html + sign_(b, foot) }
})
const tick = (x, y, c, w = 11) => L(`M${x - 20} ${y}L${x - 5} ${y + 17}L${x + 24} ${y - 22}`, c, w)
export const list = wrap('רשימות לשמירה', (b, o, head, items, foot) => host(b, o, head, foot, (x, y, w, h, s) => {
  const st = h / items.length, z = fit(items, 66, w - 120), hot = o.red ?? items.length - 1
  return items.map((_, i) => i === hot ? slab(x - 18, y + st * i + 6, w + 36, st - 14, s.a, 24, 8) : '').join('') + sv(items.map((_, i) => { const cy = y + st * (i + .5), c = i === hot ? on(own(s.a)) : s.k; return [R(x + w - 58, cy - 27, 54, 54, 'none', 14, `stroke="${c}" stroke-width="6"`), i === hot ? tick(x + w - 30, cy - 2, c, 11) : '', i < items.length - 1 && i !== hot && i + 1 !== hot ? L(`M${x} ${y + st * (i + 1)}H${x + w}`, s.q, 4) : ''] }))
    + items.map((t, i) => tr(t, 1080 - x - w + 88, Math.round(y + st * (i + .5) - z * .6), z, i === hot ? on(own(s.a)) : s.k, i === hot ? 800 : 600, 1.2)).join('')
}))
// a chart is a street: every bar is a building. The marked one has its lights on
export const bars = wrap('גרפים עם חיוך', (b, o, head, rows, foot) => {
  const n = rows.length, hot = o.red ?? n - 1, cw = 936 / n, names = rows.map(([t]) => t), under = lay(names, cw - 20, 52, 45, 2) || lay(names, cw - 14, 48, 42, 3)
  const plain = b === N ? T : b === M || !dark(b) ? N : N, a = acc(b)
  const towers = () => { const base = under.n > 2 ? 920 : 952, bw = Math.min(200, cw - 44); return art(rows.map(([, v], i) => { const h = Math.max(70, v * (base - 410) / 100), X = 1008 - cw * (i + .5) - bw / 2, c = i === hot ? a : plain, win = i === hot ? on(own(c)) : c === N ? T : N, cols = 3, gap = bw / (cols * 2 + 1), rowsN = Math.max(0, Math.floor((h - 34) / 62)); return [R(X, base - h, bw, h, c, 8), P(`M${X + bw} ${base - h + 8}L${X + bw + 22} ${base - h + 26}V${base}H${X + bw}Z`, deep(own(c))), seq(rowsN, (r) => seq(cols, (k) => R(X + gap + k * gap * 2, base - h + 26 + r * 62, gap, 34, win, 3, i === hot || (r * 3 + k + i) % 4 ? '' : 'opacity=".45"')))] })) + sv(R(60, base, 960, 8, soft(b), 4))
    + rows.map(([t], i) => tc(under.l[i], Math.round(1008 - cw * (i + .5)), base + 28, under.z, i === hot && b !== M ? (glowing && dark(b) ? Z : ink(b)) : ink(b), i === hot ? 800 : 600, 1.12)).join('') }
  const beams = () => { const st = 724 / n, h = st - 98, bz = fit(names, 56, 900); return rows.map(([t, v], i) => { const w = Math.max(80, 9.2 * v), y = 392 + st * i; return tr(t, 80, Math.round(y - 4), bz, ink(b), i === hot ? 800 : 600, 1.12) + slab(1000 - w, y + 62, w, h, i === hot ? a : plain, 20, 12) }).join('') }
  return { head, html: stage(b, o, head, foot, (under && (hash(name_() + 'bars') % 4) ? towers : beams)(), [0, 1]) }
})
const name_ = () => NAME
export const pie = wrap('גרפים עם חיוך', (b, o, head, parts, foot) => {
  let a = -Math.PI / 2; const X = 326, Y = 700, r = 254, KY = .84, hot = parts.length - 1
  const cut = parts.map(([, v, c], i) => { const e = a + v / 100 * Math.PI * 2, m = (a + e) / 2, off = i === hot ? 34 : 0, x = X + off * Math.cos(m), y = Y + off * Math.sin(m) * KY, pt = (t) => `${(x + r * Math.cos(t)).toFixed(1)} ${(y + r * Math.sin(t) * KY).toFixed(1)}`; const d = `M${x.toFixed(1)} ${y.toFixed(1)}L${pt(a)}A${r} ${(r * KY).toFixed(1)} 0 ${v > 50 ? 1 : 0} 1 ${pt(e)}Z`; a = e; return [d, i === hot ? glowing || c : c, y] })
  const st = 560 / parts.length, y0 = 470, { z, l } = lay(parts.map((p) => p[0]), 322, 62, 46, 2) || lay(parts.map((p) => p[0]), 322, 54, 40, 3)
  const html = contact(X, Y + 300, 620, .5) + sv(seq(8, (i) => cut.map(([d, c]) => `<g transform="translate(0 ${64 - i * 8})">${P(d, deep(own(c)))}</g>`)), cut.map(([d, c]) => P(d, own(c), `stroke="rgba(255,255,255,.35)" stroke-width="3"`)))
    + parts.map(([t], i) => slab(944, y0 + st * i + 2, 56, 56, cut[i][1], 18, 8) + tr(l[i], 160, Math.round(y0 + st * i + 30 - l[i].split('\n').length * z * .475), z, ink(b), i === hot ? 800 : 600, 1.08)).join('')
  return { head, html: stage(b, o, head, foot, html, [0, 1]) }
})
export const chat = wrap('צ׳אטים', (b, o, head, msgs, foot) => {
  const talk = (x, y, w, h, s, open) => {
    const lines = msgs.map((m) => m[1].split('\n')), long = Math.max(...lines.flat().map((l) => wide(l))); let z = Math.min(open ? 66 : 58, Math.floor((w - (open ? 150 : 110)) / long))
    const tall = () => lines.reduce((v, l) => v + l.length * z * 1.14 + z * .9, 0) + (msgs.length - 1) * 18
    while (tall() > h) z--
    const gap = Math.min(40, 18 + (h - tall()) / Math.max(1, msgs.length - 1)); let at = y
    return msgs.map(([k, t], i) => { const me = k === 'a', last = i === msgs.length - 1, c = last && glowing ? Z : me ? (open ? (b === D ? N : dark(b) ? D : T) : s.a === Z ? (s.bg === N ? T : T) : s.a) : open ? (b === E || b === W ? N : W) : s.q, c2 = own(c), ls = lines[i], bw = Math.min(w, Math.max(...ls.map((l) => wide(l))) * z + (open ? 104 : 84)), bh = ls.length * z * 1.14 + z * .9 - 6, X = me ? x + w - bw : x, k2 = /^#2d2f4e/.test(c) ? W : /^#d6d1c2/.test(c) ? N : on(c2)
      const out = slab(X, at, bw, bh, c, Math.min(46, bh / 2), open ? 11 : 6) + sv(P(me ? `M${X + bw - 62} ${at + bh - 8}h46q-2 40 14 52q-46 -2 -70 -46Z` : `M${X + 62} ${at + bh - 8}h-46q2 40 -14 52q46 -2 70 -46Z`, own(c))) + tc(t, Math.round(X + bw / 2), Math.round(at + z * .385), z, k2, last ? 800 : 600, 1.14); at += bh + gap; return out }).join('')
  }
  const k = o.on || pickOf(['open', 'open', 'phone', 'phone', 'phone'], 'host')
  return k === 'phone' ? { head, html: stage(b, { v: 1 }, head, foot, move(device((x, y, w, h, s) => talk(x, y + 10, w, h - 20, s, 0)), 0, 312)) } : { head, html: stage(b, o, head, foot, talk(80, 396, 920, 690, surf(), 1), [0, 0, 1]) }
})
export const says = wrap('אומרים ומתכוונים', (b, o, head, cols, rows, foot) => {
  const hot = o.red ?? rows.length - 1, cells = lay(rows.flat(), 396, 58, 48, 1) || lay(rows.flat(), 396, 54, 40, 2), z = cells.z, a = acc(b), A = dark(b) || b === M ? W : N, plain = b === N ? T : b === T ? N : b === M || !dark(b) ? T : N, st = 640 / rows.length
  return { head, html: stage(b, o, head, foot, tc(cols[0], 778, 384, 50, ink(b), 700) + tc(cols[1], 316, 384, 50, ink(b), 700) + rows.map(([x, m], i) => { const y = 456 + st * i, h = st - 28, c = i === hot ? a : plain, ty = (k) => Math.round(y + h / 2 - cells.l[i * 2 + k].split('\n').length * z * .51); return slab(80, y, 530, h, c, 24, 11) + slab(552, y, 448, h, A, 24, 11) + sv(P(`M556 ${y + h / 2 - 24}L524 ${y + h / 2}L556 ${y + h / 2 + 24}Z`, A)) + tc(cells.l[i * 2], 778, ty(0), z, on(A), 600, 1.16) + tc(cells.l[i * 2 + 1], 302, ty(1), z, on(own(c)), 800, 1.16) }).join(''), [0, 1]) }
})
// one number: carved, or on an enamel plate like the number of a house
export const num = wrap('מספרים', (b, o, n, unit, head, foot) => {
  const a = glowing || (dark(b) ? W : b === M ? N : D), size = Math.min(600, Math.floor(860 / wide(n))), u = lay([unit], 900, 68, 56, 1) || lay([unit], 900, 62, 46, 2), uy = u.n > 1 ? 996 : 1026
  const big = () => thick(tc(n, 540, Math.round(690 - size * .46), size, a, 800, 1), a, 6, 6) + tc(u.l[0], 540, uy, u.z, ink(b), 700, 1.12)
  const plate = () => { const z = Math.min(430, Math.floor(540 / wide(n))), c = b === N || b === M || b === D ? W : N, k = glowing && c === N ? Z : c === W ? (glowing ? N : D) : W; return tilt(slab(190, 398, 700, 560, c, 70, 20) + box(216, 424, 648, 508, `border-radius:50px;border:9px solid ${glowing && c === W ? Z : k};box-sizing:border-box`) + knob(262, 470, 13, M) + knob(818, 470, 13, M) + knob(262, 886, 13, M) + knob(818, 886, 13, M) + tc(n, 540, Math.round(678 - z * .45), z, k, 800, 1), pickOf([-2, 2], 'r'), 540, 680) + tc(u.l[0], 540, uy, u.z, ink(b), 700, 1.12) }
  return { head, html: stage(b, o, head, foot, (n.length < 4 && hash(NAME + 'num') % 2 ? plate : big)(), [0, 0, 1]) }
})
// a city: its name stands on the horizon, a street of drawings under it. art = list of [icon markup, scale]
export const city = wrap('ערים בשרון', (b, o, town, head, icons, foot) => {
  const n = icons.length, z = Math.min(300, heavy(town, 300, 912)), a = glowing || ink(b), l = head.split('\n'), zh = fit(l, 64, 912), far = SOIL[b]
  const gi = (g) => glowing ? g.replaceAll(D, Z) : g
  return { head, html: light(b, 760, 620) + sv(C(800, 770, 235, glowing ? Z : back(b), glowing ? 'opacity=".9"' : 'opacity=".75"'), P('M0 860Q200 740 430 830T900 800T1080 840V1350H0Z', mix(far, '#ffffff', .08)), P('M0 940Q320 850 640 930T1080 900V1350H0Z', far)) + thick(tr(town, 80, 70, z, ink(b), 800, 1), ink(b), 3, 5) + tr(head, 80, Math.round(70 + z * .92 + 22), zh, lead(b), 600, 1.18)
    + land(b, NAME) + icons.map(([g, s = 1.5], i) => { const x = n === 1 ? 540 : 190 + i * (700 / (n - 1)), k = n > 3 ? s * 1.04 : Math.min(1.62, s * 1.3); return contact(x, 1100, 210 * k, .45) + solid(own(sv(G(x, 1100 - 97 * k, k, gi(g)))), b) }).join('') + sign_(b, foot) }
})
// numbered steps are a staircase
export const steps = wrap('צעד אחר צעד', (b, o, head, items, foot) => {
  const n = items.length, a = acc(b), A = dark(b) || b === M ? W : N
  const stairs = () => { const st = 724 / n; return items.map((t, i) => { const w = 640 + 280 * i / (n - 1), y = 392 + st * i, last = i === n - 1, c = last ? a : A, z = Math.min(62, fit([t], 62, w - 190)); return slab(1000 - w, y, w, st - 22, c, 20, 16) + tr(String(i + 1), 112, Math.round(y + (st - 22) / 2 - 58), 104, last ? on(own(c)) : c === W ? (glowing ? T : D) : M, 800, 1.1) + tr(t, 214, Math.round(y + (st - 22) / 2 - z * .6), z, on(own(c)), last ? 800 : 600, 1.2) }).join('') }
  const inside = (x, y, w, h, s) => { const st = h / n, z = fit(items, 66, w - 130); return sv(L(`M${x + w - 42} ${y + st / 2}V${y + st * (n - .5)}`, s.q, 12)) + items.map((t, i) => { const last = i === n - 1, cy = y + st * (i + .5), c = last ? s.a : s.k; return slab(x + w - 84, cy - 42, 84, 84, c, 42, 7) + tc(String(i + 1), x + w - 42, Math.round(cy - 31), 52, on(own(c)), 800, 1.1) + tr(t, 1080 - x - w + 116, Math.round(cy - z * .6), z, s.k, last ? 800 : 600, 1.2) }).join('') }
  return hash(NAME + 'steps') % 3 ? { head, html: stage(b, o, head, foot, stairs(), [0, 1]) } : host(b, o, head, foot, inside)
})
// a sign that hangs in the street
export const sign = wrap('שלטים', (b, o, head, words, foot) => {
  const l = words.split('\n'), c = glowing || (dark(b) || b === M ? W : N), k = on(c), post = b === N ? T : b === T ? N : dark(b) ? N : T, post_ = hash(NAME + 'sign') % 2, z = Math.min(...l.map((x) => heavy(x, [0, 270, 190, 132][l.length], post_ ? 610 : 548))), tx = (x, y) => tc(words, x, Math.round(y - l.length * z * .475), z, k, 800, 1.08)
  const hang = () => contact(930, 1120, 260, .5) + art(R(905, 384, 44, 740, post, 8), R(110, 410, 860, 34, post, 10), P('M905 560L770 444H815L905 520Z', post)) + sv(L('M250 444V520 M690 444V520', soft(b), 8, 'stroke-dasharray="14 9"')) + tilt(slab(130, 516, 690, 470, c, 30, 18) + box(152, 538, 646, 426, `border-radius:18px;border:6px solid ${k};box-sizing:border-box;opacity:.22`) + knob(250, 566, 11, M) + knob(690, 566, 11, M) + tx(475, 752), pickOf([-2.4, 2, -1.2], 'r'), 475, 444)
  const lawn = () => contact(250, 1122, 200, .5) + contact(830, 1122, 200, .5) + art(R(228, 440, 44, 690, post, 8), R(808, 440, 44, 690, post, 8)) + tilt(slab(110, 420, 860, 500, c, 26, 18) + box(134, 444, 812, 452, `border-radius:14px;border:6px solid ${k};box-sizing:border-box;opacity:.22`) + move(tx(540, 670), 0, 0, Math.min(1.25, 700 / 620), 0, 540, 670), pickOf([-1, 1], 'r'), 540, 670)
  return { head, html: light(b, 480, 700) + land(b, NAME) + title(head, b) + (post_ ? lawn : hang)() + sign_(b, foot) }
})
export const ask = wrap('שאלות', (b, o, q, foot) => {
  const l = q.split('\n'), c = glowing || (dark(b) || b === M ? W : N), k = on(c)
  if (hash(NAME + 'ask') % 2) { const z = Math.min(l.length > 2 ? 154 : 190, ...l.map((x) => heavy(x, 190, 905))), y = 520 - l.length * z * .52 + 220, a = acc(b); return { head: q, html: light(b, 220, 420) + thick(tilt(tc('?', 260, -196, 1060, a, 800, 1), -10, 260, 400), a, 7, 6) + tr(q, 80, Math.round(Math.max(684, Math.min(y, 1130 - l.length * z * 1.02))), z, ink(b), 800, 1.06) + sign_(b, foot) } }
  const z = Math.min(...l.map((x) => heavy(x, 200, 800))), h = l.length * z * 1.04 + 190, y = Math.round(Math.max(90, 500 - h / 2)), a = b === D ? T : b === M ? D : glowing ? (b === N ? T : N) : acc(b), y2 = y + h + 84
  return { head: q, html: glowSpot(b) + light(b, 540, 560) + slab(60, y, 960, h, c, 70, 18) + sv(P(`M800 ${y + h - 6}H940Q930 ${y + h + 90} 985 ${y + h + 124}Q860 ${y + h + 110} 800 ${y + h - 6}Z`, own(c))) + tr(q, 140, Math.round(y + 88), z, k, 800, 1.06) + slab(80, y2, 280, 140, a, 70, 12) + [150, 220, 290].map((x) => knob(x, y2 + 70, 17, on(own(a)))).join('') + sign_(b, foot) }
})
// wishes on a mixing desk: [right word, left word, 0..100 from the right]
export const sliders = wrap('מה חשוב לכם', (b, o, head, rows, foot) => host(b, o, head, foot, (x, y, w, h, s) => {
  const st = h / rows.length, z = fit(rows.flatMap((r) => [r[0], r[1]]), 58, w / 2 - 24)
  return rows.map(([p, q, v], i) => { const Y = y + st * i + st / 2 + 34, X = x + w - 40 - (w - 80) * v / 100; return box(x, Math.round(Y - 13), w, 26, `border-radius:13px;background:${s.q};box-shadow:inset 0 5px 8px rgba(5,5,16,.3)`) + box(Math.round(X), Math.round(Y - 13), Math.round(x + w - X), 26, `border-radius:13px;background:${mix(own(s.a), '#ffffff', 0)}`) + knob(Math.round(X), Math.round(Y), 37, s.a === Z ? Z : s.a) + tr(p, 1080 - x - w, Math.round(Y - 44 - z * 1.1), z, s.k, 700, 1.15) + tl(q, x, Math.round(Y - 44 - z * 1.1), z, s.k, 700, 1.15) }).join('')
}, ['card', 'card', 'phone']))
// a sheet of paper with a marker on the line that matters
export const paper = wrap('מסמכים במילים פשוטות', (b, o, head, name, lines, mark, foot) => {
  const st = 480 / lines.length, z = fit(lines, 62, 600), hl = glowing || (b === M ? D : M), r = pickOf([-2.2, 1.8], 'r'), sheet = '#fbfaf5'
  const page = tilt(box(190, 404, 700, 730, 'background:#d9d5c8;border-radius:10px;box-shadow:0 20px 40px rgba(5,5,16,.3)'), -r * 2.4, 540, 770) + tilt(box(170, 392, 720, 736, `background:linear-gradient(160deg,#ffffff,${sheet} 60%,#ebe7da);border-radius:10px;box-shadow:0 26px 50px rgba(5,5,16,.34);clip-path:none`) + sv(P('M170 392H262L170 484Z', deep(M)), P('M262 392V474Q262 484 252 484H170Z', '#e2decf')) + tr(name, 230, 432, fit([name], 66, 480), N, 800, 1.1) + sv(R(230, 526, 620, 6, N, 3))
    + box(212, Math.round(566 + st * mark), 650, Math.round(st - 22), `background:${mix(hl, '#ffffff', 0)};border-radius:18px 8px 22px 10px;transform:rotate(-.7deg)`) + lines.map((t, i) => tr(t, 236, Math.round(566 + st * i + (st - 22) / 2 - z * .6), z, i === mark && hl === D ? W : N, i === mark ? 800 : 600, 1.2)).join(''), r, 540, 770)
  const pen = solid(sv(`<g transform="translate(150 ${Math.round(566 + st * (mark + .5)) + 6}) rotate(-62) scale(1.5)">${R(-24, -140, 48, 170, glowing ? N : own(D), 10) + R(-20, 30, 40, 26, W) + P('M-14 56H14L6 84H-10Z', hl)}</g>`), b)
  return { head, html: stage(b, o, head, foot, page + pen, [0, 0, 2]) }
})
// up to three drawings, each on its own stand
export const scene = wrap('איורים', (b, o, head, items, foot) => {
  const n = items.length, w = [0, 560, 410, 290][n], names = items.map((x) => x[1] || ''), tag = lay(names, w - 34, 64, 44, 2), x = (i) => n === 1 ? 540 : 1000 - w / 2 - i * (n === 2 ? 510 : 315), s0 = [0, 2.7, 1.95, 1.4][n], c = back(b) === W ? T : back(b), up = pickOf([[0, 46, 0], [46, 0, 46], [0, 40, 80], [80, 40, 0]], 'up'), g_ = (g) => glowing && dark(b) ? g.replaceAll(D, Z) : g
  return { head, html: stage(b, o, head, foot, items.map(([g, word, s], i) => { const k = Math.min(s || s0, n === 1 ? 2.7 : n === 2 ? 2.1 : 1.5), t = 890 - (n === 1 ? 0 : up[i]), X = Math.round(x(i)); return box(X - w / 2, t, w, 1116 - t, `border-radius:0 0 50% 50%/0 0 34px 34px;background:linear-gradient(90deg,${mix(c, '#07071c', .3)},${mix(c, '#ffffff', c === D ? 0 : .14)} 34%,${mix(c, '#07071c', .22)});box-shadow:0 26px 40px rgba(5,5,16,.28)`) + box(X - w / 2, t - 34, w, 68, `border-radius:50%;background:${mix(c, '#ffffff', .22)}`) + contact(X, t + 4, w * .8, .5) + solid(own(sv(G(X, Math.round(t - 98 * k), k, g_(g)))), b) + (word ? tc(tag.l[i], X, Math.round(t + 104 - tag.l[i].split('\n').length * tag.z * .43), tag.z, on(c), 800, 1.08) : '') }).join(''), [0, 1]) }
})

// ---------- made for the green mark (glow.mjs). One neon thing in each picture, the rest stays quiet
const STARS = [[90, 420], [200, 520], [960, 470], [1010, 600], [60, 640], [905, 398], [150, 760], [985, 760]]
// a building or a street, and one lit window or house
export const lit = wrap('חלון מואר', (b, o, head, kind, i0, foot) => {
  const c = dark(b) ? (b === N ? T : N) : N, off = b === N ? N : b === T ? T : dark(b) ? D : M, a = acc(b), halo = (x, y, r) => box(x - r, y - r, r * 2, r * 2, `background:radial-gradient(closest-side,${rgba(a, .55)},${rgba(a, 0)})`)
  const sky = sv(dark(b) ? [STARS.map(([x, y], i) => C(x, y, i % 3 ? 4 : 6, W, 'opacity=".7"')), C(925, 520, 0, W)] : '')
  if (kind === 'houses') { const X = (i) => 34 + i * 206; return { head, html: light(b, 540, 780) + sky + land(b, NAME) + title(head, b) + halo(X(i0) + 94, 900, 330) + art(seq(5, (i) => { const x = X(i), h = [330, 450, 370, 470, 340][i], me = i === i0, f = me ? a : c, w = me ? N : off; return [P(`M${x} 1110V${1110 - h * .64}L${x + 94} ${1110 - h}L${x + 188} ${1110 - h * .64}V1110Z`, f), R(x + 130, 1110 - h * .98, 26, h * .24, f), R(x + 66, 1010, 56, 100, w, 6), R(x + 28, 1110 - h * .56, 46, 52, me ? N : off, 5), R(x + 114, 1110 - h * .56, 46, 52, me ? N : off, 5)] })) + sign_(b, foot) } }
  const wx = (i) => 176 + (i % 5) * 118, wy = (i) => 480 + Math.floor(i / 5) * 172
  const bld = sv(P('M790 420L960 486V1112H790Z', deep(own(c))), seq(3, (r) => seq(2, (k) => P(`M${822 + k * 70} ${492 + r * 172 + k * 26}l42 15v104l-42 -8Z`, off, 'opacity=".32"')))) + art(R(130, 420, 660, 692, c, 10), R(110, 402, 700, 34, c, 8), seq(15, (i) => i === i0 ? '' : [R(wx(i), wy(i), 88, 116, off, 8), R(wx(i) - 6, wy(i) + 118, 100, 12, off, 4)]), R(410, 990, 100, 122, off, 8))
  return { head, html: light(b, 480, 760) + sky + land(b, NAME) + title(head, b) + bld + halo(wx(i0) + 44, wy(i0) + 58, 210) + slab(wx(i0) - 5, wy(i0) - 5, 98, 126, a, 9, 4) + sv(L(`M${wx(i0) + 44} ${wy(i0)}V${wy(i0) + 116} M${wx(i0)} ${wy(i0) + 52}H${wx(i0) + 88}`, on(own(a)), 5, 'opacity=".45"')) + sign_(b, foot) }
})
// a way through the streets, on a map that lies on the table or on the phone
export const route = wrap('הדרך', (b, o, head, from, to, foot) => {
  const s = b === N || o.day ? W : N, f = face(s), road = s === W ? '#f8f6ef' : '#34375c', land_ = s === W ? '#d9d4c5' : '#151628', park = s === W ? '#b9c6a8' : '#23304a', sea = s === W ? '#a9b4e6' : '#2c3570', a = glowing || D
  const map = (x, y, w, h, r) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;overflow:hidden"><svg viewBox="0 0 920 724" style="position:absolute;left:0px;top:0px;width:${w}px;height:${h}px;" preserveAspectRatio="xMidYMid slice" fill="none">${R(0, 0, 920, 724, land_) + P('M0 0H150Q90 160 170 330T120 724H0Z', sea) + R(520, 60, 210, 150, park, 26) + R(300, 500, 190, 180, park, 26) + ['M-20 260H940', 'M-20 470H940', 'M250 -20V744', 'M490 -20V744', 'M770 -20V744', 'M250 260L-20 640', 'M490 60H940', 'M770 620H490'].map((d) => L(d, road, 30)).join('') + L('M770 610V470H490V260H250V170', s === W ? N : '#05050c', 36) + L('M770 610V470H490V260H250V170', a, 22)}</svg></div>`
  const tag = (t, cx, y, c) => { const z = fit([t], 50, 330), w = wide(t) * z + 72; return slab(cx - w / 2, y, w, 82, c, 41, 7) + tc(t, cx, Math.round(y + 41 - z * .58), z, on(c), 800, 1.14) }
  // where the ends of the way are on the page, for a map at x y of width w
  const over = (x, y, w, h) => { const half = (t) => (wide(t) * fit([t], 50, 330) + 72) / 2, k = Math.max(w / 920, h / 724), ox = x + (w - 920 * k) / 2, oy = y + (h - 724 * k) / 2, p = (q, r) => [ox + q * k, oy + r * k], [sx, sy] = p(770, 610), [ex, ey] = p(250, 170); return knob(Math.round(sx), Math.round(sy), 24, a) + tag(from, Math.round(Math.min(sx, x + w - 20 - half(from))), Math.round(sy - 140), s === W ? N : W) + solid(sv(G(Math.round(ex), Math.round(ey - 92), .95, I.pin(s === W ? N : W, a))), b) + tag(to, Math.round(Math.max(ex + 190, ex + 92 + half(to))), Math.round(ey - 60), s === W ? N : W) }
  if (hash(NAME + 'route') % 2) return { head, html: stage(b, { v: 1 }, head, foot, move(device((x, y, w, h) => map(142, 168, 796, 640, 0) + over(142, 168, 796, 640), f), 0, 312)) }
  return { head, html: stage(b, o, head, foot, tilt(slab(60, 392, 960, 728, s, 46) + map(80, 412, 920, 688, 32) + over(80, 412, 920, 688), pickOf([-2, 2], 'r')), [0, 0, 2]) }
})
const switch_ = (x, y, w, on_, s) => { const h = Math.round(w * .54); return box(x, Math.round(y - h / 2), w, h, `border-radius:${h / 2}px;background:${on_ ? mix(own(s.a), '#ffffff', 0) : s.q};box-shadow:inset 0 6px 10px rgba(5,5,16,.28)`) + knob(Math.round(on_ ? x + h / 2 : x + w - h / 2), Math.round(y), Math.round(h / 2 - 8), '#fbfaf5') }
// switches: [words, on?]
export const toggle = wrap('מתגים', (b, o, head, rows, foot) => host(b, o, head, foot, (x, y, w, h, s) => {
  const st = h / rows.length, z = fit(rows.map((r) => r[0]), 62, w - 210)
  return sv(rows.map((_, i) => i ? L(`M${x} ${y + st * i}H${x + w}`, s.q, 4) : '')) + rows.map(([t, v], i) => switch_(x, y + st * (i + .5), 168, v, s) + tr(t, 1080 - x - w, Math.round(y + st * (i + .5) - z * .6), z, s.k, v ? 800 : 600, 1.2)).join('')
}, ['card', 'phone', 'phone']))
// a search box and what people really look for
export const search = wrap('חיפוש', (b, o, head, typed, rows, foot) => {
  const lens = (x, y, r, c, w) => [C(x, y, r, 'none', `stroke="${c}" stroke-width="${w}"`), L(`M${x + r * .72} ${y + r * .72}L${x + r * 1.7} ${y + r * 1.7}`, c, w + 1)]
  const inside = (x, y, w, h, s) => { const z = fit([typed], 62, w - 200), zr = fit(rows, 60, w - 100), st = (h - 170) / rows.length, a = glowing || s.a
    return box(x - 14, y, w + 28, 130, `border-radius:65px;background:${s.q};box-shadow:inset 0 5px 10px rgba(5,5,16,.22)`) + slab(x - 2, y + 13, 104, 104, a, 52, 6) + sv(lens(x + 45, y + 60, 18, on(own(a)), 8)) + tr(typed, 1080 - x - w + 24, Math.round(y + 65 - z * .6), z, s.k, 800, 1.2) + box(x + w - 24 - Math.round(wide(typed) * z) - 18, y + 32, 6, 66, `background:${mix(own(a), '#ffffff', 0)};border-radius:3px`)
      + sv(rows.map((_, i) => [lens(x + w - 36, y + 162 + st * (i + .5), 14, s.s, 6), i ? L(`M${x} ${y + 166 + st * i}H${x + w}`, s.q, 4) : ''])) + rows.map((t, i) => tr(t, 1080 - x - w + 84, Math.round(y + 166 + st * (i + .5) - zr * .6), zr, s.k, 600, 1.2)).join('') }
  return host(b, o, head, foot, inside, ['card', 'phone'])
})
// notifications that come out of a locked phone: [title, words]. mark = the one that matters
export const note = wrap('התראות', (b, o, head, rows, mark, foot) => {
  const n = rows.length, h = 164, st = 178, y0 = 806 - st * n, z = fit(rows.map((r) => r[1]), 56, 720), s = face(b === N ? T : N), S = { ...s, bg: b === N ? T : N, k: W, s: W }
  const ph = device((x, y, w) => tc('20:47', 540, 152, n > 3 ? 76 : 104, W, 500, 1), S) + rows.map(([t, m], i) => { const me = i === mark, c = me ? glowing || M : W, y = y0 + st * i, w = me ? 1000 : 940, X = 540 - w / 2; return slab(X, y, w, h, c, 44, 9) + slab(X + w - 126, y + 32, 98, 98, me ? N : T, 28, 5) + `<img src="i/lw.png" alt="" style="position:absolute;left:${X + w - 112}px;top:${y + 56}px;width:70px">` + tr(t, 1080 - X - w + 154, y + 20, 44, N, 600, 1.15) + tr(m, 1080 - X - w + 154, y + 72, z, N, 800, 1.15) }).join('')
  return { head, html: stage(b, { v: 1 }, head, foot, move(ph, 0, 312)) }
})
