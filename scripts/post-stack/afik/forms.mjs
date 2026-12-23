// The posts of Afik HaNahal: only brokerage, property and the Sharon. The formats of ../forms.mjs in Afik's colours, logo and font, and a few
// formats of its own. A post is written with the same colour names (N T M E W D); afik() turns them into Afik's palette at the end.
import * as F from '../forms.mjs'
import { N, T, M, E, W, D, dark } from '../lib.mjs'
const { R, C, P, L, sv, seq, tr, tc, I: J, G, post } = F
export { N, T, M, E, W, D, R, C, P, L, sv, seq, tr, tc, G }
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
const fit = (l, max, w = 900) => Math.min(max, Math.floor(w / (Math.max(...l.map((s) => s.length)) * 0.45)))
const ink = (b) => dark(b) ? W : N, soft = (bg) => bg === D || bg === T ? W : dark(bg) ? M : bg === M ? N : T
const acc = (bg) => bg === D ? N : bg === T ? M : D

// ---------- colours, font and logo
const PAL = { [N]: '#09090f', [T]: '#3e4796', [M]: '#8490d8', [E]: '#f6f4ec', [W]: '#e8e4d8', [D]: '#5a63be' }
const TAG = { 'קונים': '#אפיקהנחל #נדלן #קונים_דירה #השרון', 'מוכרים': '#אפיקהנחל #נדלן #מוכרים_דירה #השרון', 'תיווך': '#אפיקהנחל #תיווך #נדלן #השרון', 'השרון': '#אפיקהנחל #השרון #נדלן_בשרון', 'מגרשים': '#אפיקהנחל #מגרשים #קרקע #נדלן #השרון', 'בית וחיים': '#אפיקהנחל #בית #נדלן #השרון' }
const FMT = {}
export function afik(p, fmt) {
  const accent = p.bg === T ? PAL[N] : PAL[D], col = (h) => h.replace(/#[0-9a-f]{6}\b/gi, (m) => m.toLowerCase() === D ? accent : PAL[m.toLowerCase()] || m)
  // Rubik is wider than Almoni: letters are a little smaller, so every line keeps its room
  const html = col(p.html).replace(/font-size:([\d.]+)px;/g, (m, z) => `font-family:Rubik;font-size:${+(z * 0.88).toFixed(1)}px;`).replace(/i\/l([wd])\.png/g, 'i/af$1.svg')
  if (!TAG[p.cat]) throw new Error('unknown subject ' + p.cat)
  return { ...p, tags: p.tags && !/קורקוס/.test(p.tags) ? p.tags : TAG[p.cat], bg: PAL[p.bg], html, fmt }
}
const wrap = (fmt, f) => (...a) => afik(f(...a), fmt)
export const pick = wrap('סקרים', F.pick), quiz = wrap('נכון או לא', (a, b, c, d, e, f, g, h, i, o) => F.quiz(a, b, c, d, e, f, g, h, i, o, -1)) /* no answer is marked: it is in the text */, say = wrap('דעות', F.say), list = wrap('רשימות לשמירה', F.list), bars = wrap('גרפים עם חיוך', F.bars), pie = wrap('גרפים עם חיוך', F.pie), chat = wrap('צ׳אטים', F.chat), says = wrap('אומרים ומתכוונים', F.says), num = wrap('מספרים', F.num)

// ---------- formats of its own
// a city: its name fills the width, a drawing under it. art = list of [icon markup, scale]
export const city = wrap('ערים בשרון', (cat, name, bg, town, head, art, foot, idea, cap, cta, o = {}) => {
  const z = fit([town], 230, 890), n = art.length, y = 200 + z
  return post(cat, name, bg, head, foot, sv(R(0, 1040, 1080, 6, soft(bg)), art.map(([g, s = 1.5], i) => G(n === 1 ? 540 : 200 + i * (680 / (n - 1)), 1040 - 100 * s, s, g)))
    + tr(town, 80, 90, z, dark(bg) ? W : N, 700, 1) + tr(head, 80, Math.round(y - 60), fit(head.split('\n'), 64, 900), dark(bg) ? (bg === N ? M : W) : bg === M ? N : T, 400, 1.18), idea, cap, cta, { ...o, nohead: 1 })
})
// numbered steps, up to five
export const steps = wrap('צעד אחר צעד', (cat, name, bg, head, items, foot, idea, cap, cta, o = {}) => {
  const st = 640 / items.length, z = fit(items, 54, 760), a = acc(bg)
  return post(cat, name, bg, head, foot, sv(L(`M940 ${440 + st / 2}V${440 + st * (items.length - 0.5)}`, soft(bg), 6), items.map((_, i) => C(940, 440 + st * (i + 0.5), 44, i === items.length - 1 ? a : ink(bg))))
    + items.map((s, i) => tc(String(i + 1), 940, Math.round(440 + st * (i + 0.5) - 25), 46, i === items.length - 1 ? (a === M ? N : W) : dark(bg) ? N : W, 700, 1.05) + tr(s, 220, Math.round(440 + st * (i + 0.5) - z * 0.6), z, ink(bg), i === items.length - 1 ? 700 : 400, 1.2)).join(''), idea, cap, cta, o)
})
// a sign on a post, with words on it
export const sign = wrap('שלטים', (cat, name, bg, head, words, foot, idea, cap, cta, o = {}) => {
  const l = words.split('\n'), z = fit(l, 130, 640), b = dark(bg) ? W : N, h = Math.max(300, l.length * z * 1.12 + 110)
  return post(cat, name, bg, head, foot, sv(R(860, 420, 30, 660, soft(bg)), R(140, 440, 750, 26, soft(bg)), L('M260 466V520 M760 466V520', soft(bg), 9), R(150, 520, 690, h, b, 18)) + tc(words, 495, Math.round(520 + h / 2 - l.length * z * 0.56), z, b === W ? N : W, 700, 1.12), idea, cap, cta, o)
})
// one question in a speech bubble
export const ask = wrap('שאלות', (cat, name, bg, q, foot, idea, cap, cta, o = {}) => {
  const l = q.split('\n'), z = fit(l, 118, 780), h = l.length * z * 1.14 + 170, b = bg === D ? N : dark(bg) ? W : bg === M ? N : T, y = Math.round(500 - h / 2 + 60)
  return post(cat, name, bg, q, foot, sv(R(80, y, 920, h, b, 46), P(`M800 ${y + h - 4}H920L900 ${y + h + 110}Z`, b)) + tr(q, 150, y + 85, z, dark(b) ? W : N, 700, 1.14), idea, cap, cta, { ...o, nohead: 1 })
})
// wishes as sliders: [right word, left word, 0..100 from the right]
export const sliders = wrap('מה חשוב לכם', (cat, name, bg, head, rows, foot, idea, cap, cta, o = {}) => {
  const st = 640 / rows.length
  return post(cat, name, bg, head, foot, sv(rows.map(([, , v], i) => [R(80, 440 + st * i + 88, 920, 14, soft(bg), 7), C(975 - 8.7 * v, 440 + st * i + 95, 34, acc(bg))]))
    + rows.map(([a, b], i) => tr(a, 80, Math.round(440 + st * i), 44, ink(bg), 700, 1.15) + F.tl(b, 80, Math.round(440 + st * i), 44, ink(bg), 700, 1.15)).join(''), idea, cap, cta, o)
})
// a sheet of paper: a title and lines. mark = the line that matters
export const paper = wrap('מסמכים במילים פשוטות', (cat, name, bg, head, title, lines, mark, foot, idea, cap, cta, o = {}) => {
  const b = dark(bg) || bg === M ? W : N, k = b === W ? N : W, st = 470 / lines.length, z = fit(lines, 46, 640)
  return post(cat, name, bg, head, foot, sv(P('M190 430H800L910 540V1080H190Z', b), P('M800 430V540H910Z', b === W ? M : T), R(230, 590 + st * mark, 640, st - 14, b === W ? D : M, 10)) + tr(title, 300, 480, fit([title], 56, 480), k, 700, 1.1)
    + lines.map((s, i) => tr(s, 235, Math.round(590 + st * i + (st - 14) / 2 - z * 0.6), z, i === mark ? (b === W ? W : N) : k, i === mark ? 700 : 400, 1.2)).join(''), idea, cap, cta, o)
})
// up to three drawings in a row, a word under each
export const scene = wrap('איורים', (cat, name, bg, head, items, foot, idea, cap, cta, o = {}) => {
  const n = items.length, x = (i) => n === 1 ? 540 : 1080 - (n === 2 ? 300 + i * 480 : 200 + i * 340), s0 = [0, 3, 2, 1.45][n]
  return post(cat, name, bg, head, foot, sv(items.map(([g, , s = s0], i) => G(x(i), 720, s, g))) + items.map(([, w], i) => w ? tc(w, x(i), 980, fit([w], 50, n === 3 ? 310 : 440), ink(bg), 700, 1.1) : '').join(''), idea, cap, cta, o)
})
