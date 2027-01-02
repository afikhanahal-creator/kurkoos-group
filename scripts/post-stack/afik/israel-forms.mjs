// The formats of the series "ישראל על קרקעות": Israel Ben Yehuda, the 3D character of Afik HaNahal, about land, plots and plans.
// The design rules of the series:
//   1. a headline has two voices: a small opening line and a punch line as large as the width allows.
//   2. nothing floats: there is light behind him, a phone throws a shadow, and a whole figure stands on land.
//   3. the signature is always the same lockup, on the last line. A post with professional information says so right under it.
//   4. one bright thing in a picture.
//   5. a drawing is a thing, not a sticker: it has a thickness, a lit edge and a shadow (solid), because the man beside it is round.
//   6. nothing runs behind the signature, and labels never carry a blurred shadow.
//   7. on a phone the picture is a third of its size: every word is 34px or more and bold, and a line breaks where a person would pause.
//      (sizes here are written before afik() makes them 0.88 of that for Rubik: 39 here is 34 on the picture)
// The character is a cut out picture, 900x1100, feet or waist on the bottom edge: i/isr_<pose>.webp.
import { N, T, M, E, W, D, Z, dark, R, C, P, L, sv, seq, tr, tc } from '../lib.mjs'
import { afik } from './forms.mjs'
import { hash, move, box, light, land as ground, calm, deep, solid, contact } from './kit.mjs'
export { N, T, M, E, W, D }
const CAT = 'קרקעות עם ישראל', TAGS = '#אפיקהנחל #ישראל_בן_יהודה #קרקעות #מגרשים #השבחת_קרקע #נדלן'
export const PRO_LINE = 'יש להתייעץ עם איש מקצוע'
// PALE is the periwinkle of Afik made light: the second voice on the dark backgrounds. On the middle blue only the brightest cream can be read
const PALE = '#cdd1f3'
const ink = (b) => dark(b) ? E : N, soft = (b) => b === N || b === T ? PALE : dark(b) ? E : b === M || b === Z ? N : T, quiet = (b) => b === N ? T : b === T ? N : b === Z ? W : dark(b) ? T : M
// the one bright thing in a picture: neon green on dark, blue on light
const acc = (b, g) => b === Z ? N : dark(b) && g !== 0 ? Z : b === D ? W : dark(b) ? M : D

let NAME = '', PRO = 0
const land = (b) => ground(b, NAME)
const pick = (l, salt = '') => l[hash(NAME + salt) % l.length]
// ---------- the real width of words in Rubik (hundredths of the size), bold and extra bold
const ABC = 'אבגדהוזחטיכלמנסעפצקרשתךםןףץ״׳ .,?!:0123456789()%', W7 = [63, 57, 48, 56, 65, 29, 41, 65, 65, 28, 55, 53, 67, 44, 65, 63, 58, 58, 66, 55, 76, 71, 55, 63, 28, 58, 55, 48, 26, 21, 28, 28, 60, 29, 29, 68, 50, 65, 66, 68, 65, 65, 57, 68, 64, 38, 38, 81]
const W8 = [65, 59, 50, 56, 66, 31, 42, 66, 65, 30, 54, 54, 70, 45, 65, 65, 59, 61, 68, 56, 78, 73, 55, 64, 30, 59, 57, 53, 28, 20, 30, 29, 62, 31, 31, 70, 53, 68, 68, 71, 67, 67, 60, 69, 66, 40, 40, 83]
const wide = (s, t = W7) => ([...s].reduce((v, c) => v + (t[ABC.indexOf(c)] ?? 65) - 2, 0)) / 100 * 0.88
// the largest size, up to max, in which all the lines fit in w. fit is for bold words, heavy for the punch line
const fit = (l, max, w) => Math.min(max, Math.floor(w / Math.max(...l.map((x) => wide(x))) * 0.99)), heavy = (s, max, w) => Math.min(max, Math.floor(w / wide(s, W8) * 0.99))
// where a line may not end: these words belong to the next one
const HANG = new Set('של את לא עם על אל גם רק כל מה כי אם או זה זו הוא היא אין יש בלי עד בין לפני אחרי יותר כמה איך למה מי הכי כבר עוד אז שני שתי'.split(' '))
// cuts words into lines where a person would pause. Returns the lines and their size: few lines, close in length, no word left alone
const wrap = (s, max, w, most = 3, t = W7) => {
  const x = s.split(' '), all = (i, n) => n === 1 ? [[x.slice(i).join(' ')]] : seq(x.length - i - n + 1, (k) => all(i + k + 1, n - 1).map((r) => [x.slice(i, i + k + 1).join(' '), ...r])).flat()
  let best
  for (let n = 1; n <= Math.min(most, x.length); n++) for (const l of all(0, n)) {
    const v = l.map((a) => wide(a, t)), z = Math.min(max, Math.floor(w / Math.max(...v) * 0.99)), bad = l.slice(0, -1).filter((a) => HANG.has(a.split(' ').at(-1))).length + (n > 1 && v.at(-1) < Math.max(...v) * 0.45 ? 1 : 0)
    const k = z / max * [1, 1, 0.82, 0.55, 0.45][n] * 0.55 ** bad * (1 + 0.04 * Math.min(...v) / Math.max(...v)) * (l.slice(0, -1).some((a) => /[.,:?]$/.test(a)) ? 1.06 : 1); if (!best || k > best.k) best = { k, z, l }
  }
  return best
}
// ---------- him
// poses that say the same thing: waist up, and the whole body for the small figure
const LIKE = { phone: ['phone', 'phone', 'laugh'], iphone: ['iphone', 'look', 'iphone'], look: ['look', 'glasses'], think: ['think', 'doubt', 'glasses'], arms: ['arms', 'thumb', 'doubt'], point: ['point'], coffee: ['coffee', 'coffee', 'thumb'], plan: ['plan', 'glasses', 'plan'], walk: ['walk'], field: ['field'] }
const FULL = { phone: ['f_call'], iphone: ['f_crate', 'f_call'], look: ['f_crate', 'f_lean'], think: ['f_lean', 'f_crouch'], arms: ['f_spade', 'f_lean', 'f_call'], point: ['f_up'], coffee: ['f_crate', 'f_lean', 'f_stride'], plan: ['f_stride', 'f_up'], walk: ['f_stride', 'f_spade'], field: ['f_crouch', 'f_spade'] }
// very close: only the face and the collar
const FACE = { phone: ['face_laugh', 'face_wow'], iphone: ['face_wow', 'face_laugh'], look: ['face_wow', 'face_wink'], think: ['face_wow', 'think'], arms: ['face_wink', 'face_laugh'], coffee: ['face_laugh', 'face_wink'], point: ['face_wink', 'face_wow'], plan: ['face_wow', 'face_laugh'], walk: ['face_laugh'], field: ['face_laugh'] }
const face = (pose) => pick(FACE[pose] || ['face_wink'], 'face')

// a figure by the middle of its body (cx), its height, where its feet are, and mirrored or not
// elbows out: these stand a little further from the phone or the drawing
const WIDE = new Set(['glasses', 'doubt', 'thumb'])
const fig = (pose, cx, h, flip = 0, foot = 1350) => `<img src="i/isr_${pose}.webp" alt="ישראל בן יהודה" style="position:absolute;left:${cx + (WIDE.has(pose) ? Math.round(h * (cx > 540 ? 0.085 : -0.04)) : 0)}px;top:${foot - h}px;height:${h}px;max-width:none;transform:translateX(-50%)${flip ? ' scaleX(-1)' : ''}">`
const big = (pose) => pick(LIKE[pose] || [pose], 'pose'), small = (pose) => pick(FULL[pose] || [pose], 'full')
const SEAT = 0.41 // how much of the sitting figure hangs below the seat
// a crouching or sitting man is shorter than a standing one
const TALL = { f_crouch: 0.66, f_crate: 0.88 }
const tiny = (pose, cx, h, foot = 1312) => { const p = small(pose), q = Math.round(h * (TALL[p] || 1)); return contact(cx, foot - 8, h * .52) + fig(p, cx, q, 0, foot) }

// ---------- words
// the signature: logo and name, one lockup. dx moves it to the left side
const mark = (b, y) => `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;right:80px;top:${y}px;height:92px">`
const who = (b, r, y) => tr('ישראל בן יהודה', r, y, 49, ink(b), 800, 1.15) + tr('יזמות והשבחת מקרקעין', r, y + 53, 39.5, soft(b), 600, 1.15), pro = (b, z = 42) => PRO ? tr(PRO_LINE, 80, 1250, z, ink(b), 700, 1.15) : ''
const foot = (b, dx = 0) => { const y = PRO ? 1136 : 1186, h = mark(b, y) + who(b, 216, y - 2) + pro(b); return dx ? move(h, dx) : h }
const LEFT = -460
// one under the other, for the narrow column beside a phone that stands on the bottom edge
const footS = (b) => { const y = PRO ? 1030 : 1082; return mark(b, y) + who(b, 80, y + 106) + pro(b, 40) }
// two voices: what opens, and the punch line. The opening is bold too, so its size and its colour keep it second
const split = (s) => { const l = s.split('\n'); return [l.slice(0, -1).join(' '), l.at(-1)] }
const title = (s, b, top = 152) => { const [a, p] = split(s), z2 = heavy(p, top, 916), z1 = a ? fit([a], Math.max(56, Math.min(72, Math.round(z2 * 0.72))), 916) : 0, y = 76 + (a ? Math.round(z1 * 1.02) + 8 : 0); return (a ? tr(a, 80, 76, z1, soft(b), 700, 1.15) : '') + tr(p, 80, y, z2, ink(b), 800, 1.06) }
// the same in one column on the right, a few lines one under the other
const column = (s, b, w = 460) => {
  const [a, p] = split(s), A = a ? wrap(a, 69, w, 2) : { l: [], z: 0 }, B = wrap(p, 136, w, 4, W8), y = 80 + (a ? A.l.length * A.z * 1.02 + 24 : 0)
  return (a ? tr(A.l.join('\n'), 80, 80, A.z, soft(b), 700, 1.16) : '') + tr(B.l.join('\n'), 80, Math.round(y), B.z, ink(b), 800, 1.06)
}

// ---------- shapes behind him: the second colour of a background
const back = (b) => ({ [N]: T, [T]: D, [D]: T, [M]: W, [E]: M, [W]: M, [Z]: W })[b]
const SHAPE = {
  none: () => '',
  sun: (c, x) => C(x, 1010, 400, c),
  ring: (c, x) => [C(x, 1000, 330, c), C(x, 1000, 400, 'none', `stroke="${c}" stroke-width="16"`)],
  arch: (c, x) => { const r = x > 540 ? 260 : 290; return P(`M${x - r} 1350V880a${r} ${r} 0 0 1 ${2 * r} 0V1350Z`, c) },
  topo: (c, x) => seq(6, (i) => `<ellipse cx="${x - 20 + i * 10}" cy="${1010 - i * 6}" rx="${110 + i * 78}" ry="${90 + i * 66}" fill="none" stroke="${c}" stroke-width="8" transform="rotate(-14 ${x} 1010)"/>`),
  lots: (c, x) => `<g transform="translate(${x} 1000) rotate(-12)">${[[-330, -330, 200, 260], [-110, -330, 260, 170], [-330, -50, 200, 420], [-110, -140, 260, 230], [170, -330, 160, 400], [-110, 110, 260, 260], [170, 90, 160, 280]].map(([x, y, w, h]) => R(x, y, w, h, c, 10)).join('')}</g>`,
}
const shape = (b, x, list = Object.keys(SHAPE)) => sv(SHAPE[pick(list, 'back')](back(b), x)) + light(b, x) + calm(b, x < 540 ? 800 : 330)

// the magazine cover: he and the thing stand behind a wall of a second colour, and the words are on the wall
const WALL = { [N]: D, [T]: N, [D]: N, [M]: N, [E]: T, [W]: T, [Z]: N }, WY = 876
const cover = (b, head, thing, pose) => { const w = WALL[b], f = pick([0, 0, 1], 'near'); return move(sv(SHAPE[pick(['sun', 'ring', 'none'], 'back')](back(b), 250)), 0, -440) + light(b, 260, 430) + (f ? fig(face(pose), 205, 850, 0, WY + 20) : fig(big(pose), 236, 830, 0, WY + 20)) + thing
  + box(0, WY, 1080, 1350 - WY, `background:${w};box-shadow:0 -18px 44px rgba(5,5,16,.34)`) + box(0, WY, 1080, 4, 'background:rgba(255,255,255,.22)') + move(title(head, w, 122), 0, WY - 40) + foot(w) }

// a picture (art drawn for x 490..1006, y 372..1012) with him around it
const around = (b, o, pose, head, art, h = 780) => {
  const v = o.v ?? pick([0, 1, 1, 2, 2, 2, 3, 3, 7, 7, 7], 'art'), T0 = title(head, b)
  art = solid(art, b)
  if (v === 7) return cover(b, head, move(art, 0, -300, 1.06, 0, 1006, 372), pose)
  if (v === 1) return shape(b, 830, ['none', 'sun', 'arch', 'ring']) + T0 + move(art, -414, 0, 1.04, 0, 490, 350) + fig(big(pose), 832, h + 40, 1) + foot(b, LEFT)
  if (v === 2) return light(b, 700) + land(b) + T0 + move(art, 0, 0, 1.12, 0, 1006, 340) + tiny(pose, 218, o.fh || 790) + foot(b)
  if (v === 3) return shape(b, 200, ['sun', 'ring', 'topo', 'none']) + T0 + fig(face(pose), 168, 930) + move(art, 0, 0, 1.06, 0, 1006, 340) + foot(b)
  return shape(b, 260, ['sun', 'arch', 'lots', 'ring']) + T0 + move(art, 0, 0, 1.06, 0, 1006, 340) + fig(big(pose), 216, h + 40) + foot(b)
}
const make = (fmt, f, green = 0) => (name, bg, ...a) => {
  const o = typeof a.at(-1) === 'object' && !Array.isArray(a.at(-1)) ? a.pop() : {}
  NAME = name; PRO = o.chk ? 1 : 0
  // now and then the whole wall is neon green
  if (green && o.z !== 0 && (o.z || hash(name + 'wall') % green === 0)) bg = Z
  const cta = a.pop(), cap = a.pop(), idea = a.pop(), { head, html } = f(bg, o, ...a)
  const p = afik({ cat: 'מגרשים', name, idea, head: head.replace(/\n/g, ' ').replace(/[.]$/, ''), cap: cap.split('|').join('\n\n').split('^').join('\n'), cta, tags: TAGS, bg, html, ...(o.chk ? { chk: 1 } : {}) }, fmt)
  return { ...p, cat: CAT, tags: TAGS, ...(p.html.includes(Z) || p.bg === Z ? { glow: 1 } : {}) }
}

const termArt = (b, o, pose, word, lines, z, zl, a) => {
  const v = o.v ?? pick([0, 1, 1, 2, 2, 3], 'term'), kick = tr('מילון הקרקעות של ישראל', 80, 74, 45, soft(b), 700, 1.2), w = tr(word, 80, 128, z, a, 800, 1.05), y = Math.round(128 + z * 0.96 + 44)
  // the word is the ground he stands on
  if (v === 1) { const zz = Math.min(z, 330), end = PRO ? 1086 : 1138, g = Math.round(end - zz * 0.88), top = Math.round(g + zz * 0.17); return light(b, 270, 700) + kick + tr(lines, 80, 152, fit(lines.split('\n'), 69, 500), ink(b), 700, 1.26) + `<div style="text-shadow:0 5px 0 ${deep(a)},0 10px 0 ${deep(a)},0 14px 0 ${deep(a)}">${tr(word, 80, g, zz, a, 800, 1.05)}</div>` + tiny(pose, 262, Math.min(760, top - 160), top) + foot(b) }
  if (v === 2) return shape(b, 220, ['sun', 'ring', 'topo', 'arch']) + kick + w + fig(face(pose), 168, Math.min(940, 1350 - y + 60)) + tr(lines, 80, y, zl, ink(b), 700, 1.28) + foot(b)
  if (v === 3) return shape(b, 820, ['sun', 'arch', 'lots']) + kick + w + fig(big(pose), pose === 'field' ? 905 : 835, Math.min(840, 1350 - y + 40), 1) + `<div style="position:absolute;left:0px;top:${y}px;width:560px;height:360px">${tr(lines, 0, 0, zl, ink(b), 700, 1.28)}</div>` + foot(b, LEFT)
  return shape(b, 280, ['lots', 'ring', 'none']) + kick + w + fig(big(pose), 226, Math.min(850, 1350 - y + 40)) + tr(lines, 80, y, zl, ink(b), 700, 1.28) + foot(b)
}
// one word of the trade, explained
export const term = make('מילון הקרקעות', (b, o, pose, word, lines) => {
  const z = heavy(word, 300, 900), l = lines.split('\n'), zl = fit(l, b === D ? 69 : 62, 490), a = b === M ? N : acc(b, o.g)
  return { head: word + (o.t || ' במילים פשוטות'), html: termArt(b, o, pose, word, lines, z, zl, a) }
}, 4)
const man = (pose, x, h) => `<img src="i/isr_${pose}.webp" alt="ישראל בן יהודה" style="position:absolute;left:${x}px;top:${1350 - h}px;height:${h}px">`

// a drawing of parcels from above, one of them marked
const MAP = {
  one: (q, a) => [R(520, 400, 230, 190, q), R(770, 400, 230, 190, q), R(520, 610, 230, 190, q), R(770, 610, 230, 190, a), R(520, 820, 230, 190, q), R(770, 820, 230, 190, q)],
  road: (q, a, k) => [R(770, 400, 230, 280, a), R(520, 400, 230, 280, q), R(520, 760, 230, 250, q), R(770, 760, 230, 250, q), L('M520 720H1000', k, 8, 'stroke-dasharray="34 26"')],
  lines: (q, a, k) => [R(560, 400, 440, 610, q), R(640, 490, 280, 400, a), L('M640 490V400 M920 890V1010 M640 700H560 M920 700H1000', k, 7)],
  join: (q, a) => [P('M560 400H790L720 1010H560Z', a), P('M812 400H1000V1010H742Z', q)],
  share: (q, a, k) => [R(560, 400, 440, 610, q), seq(6, (i) => L(`M${560 + (i % 3) * 147 + 73} ${480 + Math.floor(i / 3) * 300}v0`, i === 2 ? a : k, 92))],
  pub: (q, a, k) => [R(560, 400, 440, 610, a), R(560, 400, 440, 130, q), R(560, 530, 110, 480, q), L('M700 465H860', k, 8, 'stroke-dasharray="34 26"')],
  field: (q, a, k) => [R(540, 400, 460, 610, q), seq(7, (i) => L(`M575 ${450 + i * 85}q55 -26 110 0t110 0t110 0t60 -14`, i === 3 ? a : k, 12))],
  stack: (q, a, k) => [seq(4, (i) => P(`M560 ${560 + i * 118}L780 ${470 + i * 118}L1000 ${560 + i * 118}L780 ${650 + i * 118}Z`, i === 0 ? a : i % 2 ? q : k))],
}
export const plot = make('מגרש מלמעלה', (b, o, pose, head, kind) => ({ head, html: around(b, o, pose, head, sv(MAP[kind](quiet(b), acc(b, o.g), soft(b)))) }))
// Israel out in the field (or at his desk), drawn in the colours of the brand: [sky art, the pose, what stands in front of him]
const tree = (x, y, r, k, f) => R(x - 9, y, 18, r * 1.7, k) + C(x, y, r, f)
const SCENE = {
  field: [(k) => [seq(12, (i) => { const t = Math.PI * (i + .5) / 12; return L(`M${640 + 190 * Math.cos(t)} ${760 - 190 * Math.sin(t)}L${640 + 250 * Math.cos(t)} ${760 - 250 * Math.sin(t)}`, Z, 12) }), C(640, 760, 150, Z), P('M0 780Q300 690 620 770T1080 740V1350H0Z', D), P('M0 900Q420 800 1080 890V1350H0Z', T), seq(4, (i) => L(`M0 ${930 + i * 34}Q420 ${838 + i * 34} 1080 ${922 + i * 34}`, D, 7)), P('M0 1030Q420 960 1080 1030V1350H0Z', N)], 'coffee', () => []],
  desk: [(k) => [R(600, 400, 400, 420, N, 14), R(622, 422, 170, 376, M), R(808, 422, 170, 376, M), P('M622 798V700Q710 640 792 690V798Z M808 798V694Q890 650 978 720V798Z', D)], 'think', () => [R(0, 1040, 1080, 310, N), P('M560 880L1000 860L1050 1040H500Z', E), L('M600 1000L640 915H790L775 1000Z M790 940L985 905 M840 1000L880 930 M960 1000L930 915', D, 7), P('M662 930H770L760 985H636Z', Z)]],
  call: [(k) => [L('M880 640V860', E, 14), P('M880 640L842 860H918Z', E), seq(3, (i) => L(`M${820 - i * 38} ${560 - i * 14}Q${790 - i * 48} 640 ${820 - i * 38} ${720 + i * 14} M${940 + i * 38} ${560 - i * 14}Q${970 + i * 48} 640 ${940 + i * 38} ${720 + i * 14}`, i ? T : Z, 12)), C(880, 640, 24, Z), P('M0 1010Q300 820 640 900T1080 820V1350H0Z', D), P('M0 1130Q400 960 1080 1060V1350H0Z', T)], 'phone', () => []],
  orchard: [(k) => [P('M0 760Q540 700 1080 760V1350H0Z', D), seq(4, (i) => tree(500 + i * 170, 700, 58, N, N)), seq(3, (i) => [tree(440 + i * 270, 800, 112, N, M), seq(6, (j) => C(440 + i * 270 + 72 * Math.cos(j * 1.05 + i), 800 + 72 * Math.sin(j * 1.05 + i), 15, Z))]), P('M0 1020Q540 950 1080 1020V1350H0Z', N)], 'look', () => []],
  sunset: [(k) => [C(700, 800, 230, M), C(700, 800, 165, E), C(700, 800, 100, Z), P('M0 820H1080V1350H0Z', D), seq(5, (i) => R(700 - 200 + i * 34, 850 + i * 34, 400 - i * 68, 12, i ? T : Z, 6)), P('M0 1010Q400 930 1080 1000V1350H0Z', N)], 'arms', () => []],
}
export const scene = make('ישראל בשטח', (b, o, kind, head) => { const [back, pose, front] = SCENE[kind]; return { head, html: light(b, 620, 640) + sv(back()) + title(head, b) + man(o.pose || pose, kind === 'desk' ? -20 : -92, o.h || 880) + (front().length ? sv(front()) : '') + foot(N) } })

// ---------- the iPhone of Israel: every post is another screen of his phone
const X0 = 512, Y0 = 326, PW = 488, PH = 730, RR = 1080 - X0 - PW + 34 // the phone, and the right margin of its text
const SCR = (b) => b === N ? { bg: W, k: N, s: T, q: E, a: D, p: T, on: E } : { bg: N, k: E, s: PALE, q: T, a: Z, p: Z, on: N }
const txt = (s, y, z, c, k = 700, r = RR, lh = 1.18) => tr(s, r, Math.round(y), z, c, k, lh)
const RED = '#ec5a5e', horn = (x, y, c, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(1.05)">${P('M-20 -10Q-22 -20 -12 -21L-5 -20L-2 -9L-8 -4Q-4 6 5 10L10 4L21 7L22 14Q20 23 10 21Q-16 15 -20 -10Z', c)}</g>`
// the body: a metal frame with its buttons, a shadow, the island, battery and signal, and light on the glass
const handset = (c, inside) => box(X0 - 12, Y0 - 12, PW + 24, PH + 24, 'border-radius:76px;background:linear-gradient(125deg,#8c8fae,#23243a 22%,#4c4e6b 52%,#14152a 78%,#777a99);box-shadow:0 24px 44px rgba(5,5,16,.34),0 10px 20px rgba(5,5,16,.26)')
  + sv(R(X0 - 17, Y0 + 130, 6, 46, '#3a3c55', 3), R(X0 - 17, Y0 + 200, 6, 82, '#3a3c55', 3), R(X0 + PW + 11, Y0 + 190, 6, 118, '#3a3c55', 3), R(X0 - 5, Y0 - 5, PW + 10, PH + 10, '#05050c', 68), R(X0, Y0, PW, PH, c.bg, 62), R(X0 + PW / 2 - 60, Y0 + 14, 120, 30, c.bg === N ? '#20223a' : '#05050c', 15),
    [10, 15, 20].map((h, i) => R(X0 + PW - 104 + i * 10, Y0 + 40 - h, 6, h, c.k, 2)), R(X0 + PW - 68, Y0 + 21, 34, 19, 'none', 5, `stroke="${c.k}" stroke-width="3"`), R(X0 + PW - 64, Y0 + 25, 20, 11, c.k, 2), R(X0 + PW / 2 - 70, Y0 + PH - 15, 140, 6, c.k, 3, 'opacity=".45"'))
  + inside + box(X0, Y0, PW, PH, `border-radius:62px;background:linear-gradient(118deg,rgba(255,255,255,${c.bg === N ? '.11' : '.30'}) 0%,rgba(255,255,255,0) 34%)`)
// how wide the words at the top of the screen may be: less when he sits on the phone and his legs hang there
let TOP = 410
const VIEW = {
  // a group chat: who, words. who '' = Israel. A long message goes on to a second line, as in a real chat
  group: (c, title, sub, msgs) => {
    const w = PW - 76, m = msgs.map(([who, t]) => { const l = t.split('\n'), z = fit(l, 43, w - 46); return [who, ...(z < 40 ? Object.values(wrap(l.join(' '), 43, w - 46, 2)).slice(1) : [z, l])] })
    const hs = m.map(([who, , l]) => (who ? 42 : 0) + l.length * 45 + 26), free = 536 - hs.reduce((x, y) => x + y, 0), gap = Math.max(8, Math.min(20, free / msgs.length)); let y = Y0 + 172
    const o = [R(X0 + 26, Y0 + 156, PW - 52, 3, c.q)], t = [txt(title, Y0 + 56, fit([title], 46, TOP), c.k), txt(sub, Y0 + 106, fit([sub], 40, TOP), c.s, 600)]
    m.forEach(([who, z, l], i) => { const me = !who, x = me ? X0 + 20 : X0 + 56, f = me ? c.p : c.q, k = me ? c.on : c.k, r = 1080 - x - w + 24; o.push(R(x, y, w, hs[i], f, 24)); if (who) t.push(txt(who, y + 10, 40, c.s, 600, r)); t.push(txt(l.join('\n'), y + (who ? 51 : 12), z, k, 700, r)); y += hs[i] + gap })
    return sv(o) + t.join('')
  },
  // a call: who is on the line, and what was said. rows: [words, mine?]
  call: (c, who, rows) => {
    const hs = rows.map(([t]) => t.split('\n').length * 47 + 32), free = 416 - hs.reduce((x, y) => x + y, 0), gap = Math.max(10, Math.min(26, free / rows.length)); let y = Y0 + 182
    const o = [C(X0 + PW - 76, Y0 + 116, 38, c.a), horn(X0 + PW - 76, Y0 + 116, c.a === D ? W : N), C(X0 + 150, Y0 + 654, 38, RED), horn(X0 + 150, Y0 + 660, W, 135), C(X0 + PW - 150, Y0 + 654, 38, Z), horn(X0 + PW - 150, Y0 + 654, N)], t = [txt(who, Y0 + 66, fit([who], 50, 306), c.k, 700, RR + 98), txt('שיחה נכנסת', Y0 + 118, 41, c.s, 600, RR + 98)]
    rows.forEach(([s, me], i) => { const x = me ? X0 + 22 : X0 + 60, w = PW - 82, f = me ? c.p : c.q; o.push(R(x, y, w, hs[i], f, 26)); t.push(txt(s, y + 15, fit(s.split('\n'), 46, 360), me ? c.on : c.k, 700, 1080 - x - w + 26, 1.17)); y += hs[i] + gap })
    return sv(o) + t.join('')
  },
  // a list with a title: [words, small words, marked?]
  list: (c, title, rows) => { const st = 564 / rows.length; return txt(title, Y0 + 60, fit([title], 56, TOP), c.k) + sv(rows.map(([, , m], i) => [m ? R(X0 + 16, Y0 + 138 + st * i, PW - 32, st - 8, c.p, 24) : i < rows.length - 1 && !rows[i + 1][2] ? L(`M${X0 + 34} ${Y0 + 134 + st * (i + 1)}H${X0 + PW - 34}`, c.q, 3) : '']))
    + rows.map(([s, u, m], i) => { const k = m ? c.on : c.k, z = fit([s], 48, 420), y = Y0 + 138 + st * i + (st - 8) / 2 - (u ? 50 : 27); return txt(s, y, z, k, 800) + (u ? txt(u, y + 53, fit([u], 41, 424), m ? k : c.s, 600) : '') }).join('') },
  // a voice message, and what it says in one line
  voice: (c, name, time, sum) => { const h = [20, 46, 30, 66, 84, 40, 58, 92, 70, 34, 50, 80, 44, 26, 62, 38, 20]; return txt(name, Y0 + 62, fit([name], 50, TOP), c.k) + txt('הודעה קולית', Y0 + 116, 41, c.s, 600) + sv(R(X0 + 26, Y0 + 180, PW - 52, 180, c.q, 30), h.map((v, i) => R(X0 + 118 + i * 19, Y0 + 270 - v / 2, 9, v, i < 5 ? c.a : c.s, 4)), C(X0 + 74, Y0 + 270, 30, c.a), P(`M${X0 + 65} ${Y0 + 254}L${X0 + 90} ${Y0 + 270}L${X0 + 65} ${Y0 + 286}Z`, c.a === D ? W : N))
    + txt(time, Y0 + 378, 76, c.a === D ? T : c.a) + txt('התמצית', Y0 + 484, 41, c.s, 600) + txt(sum, Y0 + 534, fit(sum.split('\n'), 56, 410), c.k) },
  // a word typed, and what the phone thinks he meant
  fix: (c, before, typed, wrong) => txt(before, Y0 + 84, fit(before.split('\n'), 50, TOP), c.s) + txt(typed, Y0 + 244, fit([typed], 104, 410), c.k, 800) + sv(L(`M${X0 + 40} ${Y0 + 372}H${X0 + PW - 34}`, c.a, 8, 'stroke-dasharray="2 18"'), R(X0 + 24, Y0 + 412, PW - 48, 144, c.p, 28), P(`M${X0 + PW - 150} ${Y0 + 416}l34 -36l34 36Z`, c.p), seq(24, (i) => R(X0 + 30 + (i % 8) * 54, Y0 + 574 + Math.floor(i / 8) * 43, 46, 35, c.q, 8)))
    + txt('התכוונתם אל', Y0 + 426, 41, c.on, 600, RR + 14) + txt(wrong, Y0 + 472, fit([wrong], 66, 390), c.on, 800, RR + 14),
  // a way that ends before the place
  nav: (c, line, small) => sv(R(X0 + 14, Y0 + 50, PW - 28, 394, c.q, 26), L(`M${X0 + 30} ${Y0 + 150}H${X0 + PW - 30} M${X0 + 180} ${Y0 + 66}V${Y0 + 430}`, c.bg, 20), L(`M${X0 + 180} ${Y0 + 414}V${Y0 + 290}H${X0 + 285}`, c.a, 20), L(`M${X0 + 310} ${Y0 + 290}H${X0 + 385}V${Y0 + 262}`, c.s, 10, 'stroke-dasharray="1 24"'), P(`M${X0 + 385} ${Y0 + 246}c-60 -62 -46 -128 0 -128s60 66 0 128Z`, c.k), C(X0 + 385, Y0 + 166, 15, c.q)) + txt(line, Y0 + 462, fit(line.split('\n'), 54, 410), c.k, 800) + txt(small, Y0 + 592, fit(small.split('\n'), 44, 416), c.s, 600),
  // a calculator: the sum, and the answer
  calc: (c, sum, ans) => txt(sum, Y0 + 74, fit(sum.split('\n'), 50, TOP), c.s, 600, RR, 1.3) + txt(ans, Y0 + 264, fit([ans], 82, 412), c.k, 800) + sv(seq(16, (i) => C(X0 + 74 + (i % 4) * 113, Y0 + 418 + Math.floor(i / 4) * 78, 34, i % 4 === 3 ? c.a : c.q))),
  // the camera over a field, with notes on what is not seen
  cam: (c, notes) => sv(R(X0 + 14, Y0 + 50, PW - 28, 560, M, 26), P(`M${X0 + 14} ${Y0 + 330}Q${X0 + 230} ${Y0 + 270} ${X0 + PW - 14} ${Y0 + 340}V${Y0 + 584}a26 26 0 0 1 -26 26H${X0 + 40}a26 26 0 0 1 -26 -26Z`, T), C(X0 + 100, Y0 + 130, 34, W), L(`M${X0 + 180} ${Y0 + 66}V${Y0 + 594} M${X0 + 320} ${Y0 + 66}V${Y0 + 594}`, W, 2, 'opacity=".5"'), notes.map((_, i) => R(X0 + 40 + (i % 2) * 40, Y0 + 206 + i * 126, 368, 94, i === 1 ? (c.a === D ? W : Z) : N, 20)), C(X0 + PW / 2, Y0 + 668, 34, c.k), C(X0 + PW / 2, Y0 + 668, 26, c.bg)) + notes.map((s, i) => { const z = fit([s], 48, 336); return tc(s, X0 + 224 + (i % 2) * 40, Math.round(Y0 + 206 + i * 126 + 47 - z * 0.475), z, i === 1 ? N : E, 700) }).join(''),
}
const onPhone = (b, o, pose, head, view, ...a) => {
  // a long title on the screen would be hidden behind his legs
  const wide = view === 'list' && a[0].length > 10, c = SCR(b), v = o.v ?? pick([0, 1, 1, 2, 2, 3, 3, 4, 7, 7, 7, ...(wide ? [4, 4] : [5, 5])], 'phone'); TOP = v === 5 ? 268 : 410; const PHONE = handset(c, VIEW[view](c, ...a))
  const K = 0.98, Y5 = 606, S = PRO ? 1.03 : 1.08, low = move(PHONE, 76 - X0 * K, Y5 - Y0 * K, K)
  if (v === 7) return cover(b, head, move(PHONE, 0, -258, 1.06, 0, 1000, Y0), pose)
  if (v === 1) return shape(b, 830) + title(head, b) + fig(big(pose), 842, 830, 1) + move(PHONE, 84 - X0, 16, S, 0, X0, Y0) + foot(b, LEFT)               // turned around
  if (v === 2) return light(b, 720) + land(b) + title(head, b) + move(PHONE, -6, PRO ? 0 : 10, PRO ? 1 : 1.05, -4, 1000, 326) + tiny(pose, 215, o.fh || 740) + foot(b)            // a large phone, a small man on his land
  if (v === 3) return shape(b, 200, ['sun', 'ring', 'topo']) + title(head, b) + fig(face(pose), 172, 940) + move(PHONE, 0, PRO ? 12 : 32, PRO ? 1.02 : 1.04, 2.5, 756, 690) + foot(b) // close to him
  if (v === 4) return sv(SHAPE[pick(['sun', 'arch', 'ring'], 'back')](back(b), 300)) + light(b, 300, 520) + fig(big(pose), 262, 1130) + low + column(head, b) + footS(b)          // behind the phone
  if (v === 5) return sv(SHAPE[pick(['sun', 'ring', 'none'], 'back')](back(b), 290)) + light(b, 300, 480) + low + contact(164, Y5 - 6, 250, .6) + fig('f_sit', 164, 500, 0, Math.round(Y5 - 8 + 500 * SEAT)) + column(head, b, 540) + footS(b) // sitting on the phone
  return shape(b, 270) + title(head, b) + fig(big(pose), 216, 830) + move(PHONE, 0, 16, S, 0, 1000, Y0) + foot(b)
}
export const iphone = make('האייפון של ישראל', (b, o, pose, head, view, ...a) => ({ head, html: onPhone(b, o, pose, head, view, ...a) }), 11)
// a call on the iPhone. Sometimes there is no phone at all: only the words, large
export const call = make('ישראל בטלפון', (b, o, head, who, rows) => {
  const pose = o.pose || 'phone', v = o.v ?? pick([0, 1, 2, 2, 3, 6, 6, 7, 7], 'call'); if (v !== 6) return { head, html: onPhone(b, { ...o, v }, pose, head, 'call', who, rows) }
  const A = acc(b, 1), h = rows.map(([s]) => s.split('\n').length * 62 + 60), z = fit(rows.flatMap((r) => r[0].split('\n')), 62, 540), sum = h.reduce((x, n) => x + n, 0), gap = sum > 480 ? 30 : 42; let y = 330
  return { head, html: light(b, 300, 1000) + land(b) + title(head, b) + rows.map(([s, me], i) => { const x = me ? 80 : 380, f = me ? A : back(b), t = box(x, y, 620, h[i], `border-radius:44px;box-shadow:0 22px 44px rgba(5,5,16,.22)`) + sv(R(x, y, 620, h[i], f, 44), P(me ? `M${x + 70} ${y + h[i] - 4}h70l-90 46Z` : `M${x + 550} ${y + h[i] - 4}h-70l90 46Z`, f)) + tr(s, 1080 - x - 620 + 42, y + 30, z, me ? (A === Z || A === M || A === W ? N : E) : ink(back(b)), 700, 1.12); y += h[i] + gap; return t }).join('')
    + tr(who, 80, y + 20, 46, soft(b), 700, 1.15) + fig(big(pose), 290, Math.min(700, 1350 - y + 80)) + foot(b) }
})
// a drawing made for one post only: art(colours) gives the picture
export const one = make('רעיון אחד', (b, o, pose, head, art) => ({ head, html: around(b, o, pose, head, art({ k: ink(b), s: soft(b), q: quiet(b), a: acc(b, o.g) })) }))
export { R, C, P, L, sv, seq, tr, tc }
