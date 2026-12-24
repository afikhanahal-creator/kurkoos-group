// The formats of the series "ישראל על קרקעות": Israel Ben Yehuda, the 3D character of Afik HaNahal, about land, plots and plans.
// The character is a cut out picture, 900x1100, feet or waist on the bottom edge: i/isr_<pose>.webp.
import { N, T, M, E, W, D, Z, dark, R, C, P, L, sv, seq, tr, tc } from '../lib.mjs'
import { afik } from './forms.mjs'
export { N, T, M, E, W, D }
const CAT = 'קרקעות עם ישראל', TAGS = '#אפיקהנחל #ישראל_בן_יהודה #קרקעות #מגרשים #השבחת_קרקע #נדלן'
const fit = (l, max, w) => Math.min(max, Math.floor(w / (Math.max(...l.map((s) => s.length)) * 0.45)))
const ink = (b) => dark(b) ? W : N, soft = (b) => b === N ? M : dark(b) ? W : b === M ? N : T, quiet = (b) => b === N ? T : b === T ? N : dark(b) ? T : M
// the one bright thing in a picture: neon green on dark, blue on light
const acc = (b, g) => dark(b) && g !== 0 ? Z : b === D ? W : dark(b) ? M : D
const onAcc = (a) => a === D ? W : N
const man = (pose, x, h) => `<img src="i/isr_${pose}.webp" alt="ישראל בן יהודה" style="position:absolute;left:${x}px;top:${1350 - h}px;height:${h}px">`
const logo = (b, y = 1172) => `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;right:80px;top:${y}px;height:118px">`
const by = (b, y = 1072, c = ink(b), s = soft(b)) => tr('ישראל בן יהודה', 80, y, 38, c, 700, 1.15) + tr('יזמות והשבחת מקרקעין', 80, y + 46, 30, s, 400, 1.15)

// ---------- layouts: a post gets one of several arrangements by its name, so the same screen never looks like a template.
// v: 0.. in the options of a post picks one by hand
let NAME = ''
const SEAT = 0.36 // how much of the sitting figure hangs below the seat
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0 }
const pick = (l, salt = '') => l[hash(NAME + salt) % l.length]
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
// a crouching or sitting man is shorter than a standing one
const TALL = { f_crouch: 0.66, f_crate: 0.88 }
const tiny = (pose, cx, h, foot = 1318) => { const p = small(pose); return fig(p, cx, Math.round(h * (TALL[p] || 1)), 0, foot) }
const move = (html, dx, dy = 0, k = 1, rot = 0, ox = 0, oy = 0) => `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;transform-origin:${ox}px ${oy}px;transform:translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${k})">${html}</div>`
// the second colour of a background, for the shapes behind him
const back = (b) => ({ [N]: T, [T]: D, [D]: T, [M]: W, [E]: M, [W]: M })[b]
const SHAPE = {
  none: () => '',
  sun: (c, x) => C(x, 1010, 400, c),
  ring: (c, x) => [C(x, 1000, 330, c), C(x, 1000, 400, 'none', `stroke="${c}" stroke-width="16"`)],
  arch: (c, x) => P(`M${x - 290} 1350V880a290 290 0 0 1 580 0V1350Z`, c),
  hill: (c) => [P('M0 1120Q300 1000 620 1070T1080 1010V1350H0Z', c)],
  topo: (c, x) => seq(6, (i) => `<ellipse cx="${x - 20 + i * 10}" cy="${1010 - i * 6}" rx="${110 + i * 78}" ry="${90 + i * 66}" fill="none" stroke="${c}" stroke-width="8" transform="rotate(-14 ${x} 1010)"/>`),
  lots: (c, x) => `<g transform="translate(${x} 1000) rotate(-12)">${[[-330, -330, 200, 260], [-110, -330, 260, 170], [-330, -50, 200, 420], [-110, -140, 260, 230], [170, -330, 160, 400], [-110, 110, 260, 260], [170, 90, 160, 280]].map(([x, y, w, h]) => R(x, y, w, h, c, 10)).join('')}</g>`,
  dots: (c, x) => seq(56, (i) => C(x - 330 + (i % 8) * 94, 700 + Math.floor(i / 8) * 94, 11 + (i * 7 % 3) * 5, c)),
}
const shape = (b, x, list = Object.keys(SHAPE)) => sv(SHAPE[pick(list, 'back')](back(b), x))
const byL = (b) => `<div style="position:absolute;left:80px;top:1072px;width:360px;height:130px">` + tr('ישראל בן יהודה', 0, 0, 38, ink(b), 700, 1.15) + tr('יזמות והשבחת מקרקעין', 0, 46, 30, soft(b), 400, 1.15) + '</div>'
const logoL = (b) => `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;left:308px;top:1172px;height:118px">`
// name and logo side by side on the last line, for pictures that need the height
const foot = (b) => logo(b) + tr('ישראל בן יהודה', 250, 1194, 38, ink(b), 700, 1.15) + tr('יזמות והשבחת מקרקעין', 250, 1240, 30, soft(b), 400, 1.15)
// a headline in one narrow column on the right, word under word
const column = (s, b, w = 450) => {
  const words = s.replace(/\n/g, ' ').split(' '), wrap = (z) => { const max = Math.floor(w / (z * 0.45)), l = []; for (const x of words) { if (l.length && (l.at(-1) + ' ' + x).length <= max) l[l.length - 1] += ' ' + x; else l.push(x) } return l }
  // smaller type before more than five short lines
  let z = Math.min(128, Math.floor(w / (Math.max(...words.map((x) => x.length)) * 0.47))); while (z > 84 && wrap(z).length > 5) z--
  const l = wrap(z); return { html: tr(l.join('\n'), 80, 84, z, ink(b), 700, 1.08), end: 84 + l.length * z * 1.08 }
}
// a picture (art drawn for x 490..1006, y 372..1012) with him around it
const around = (b, o, pose, head, art, h = 700) => {
  const v = o.v ?? pick([0, 1, 1, 2, 2, 2, 3, 3], 'art'), T0 = title(head, b)
  if (v === 1) return T0 + shape(b, 820, ['none', 'sun', 'arch', 'ring', 'hill']) + move(art, -420) + fig(big(pose), 800, h + 60, 1) + byL(b) + logoL(b)
  if (v === 2) return T0 + move(art, 0, 0, 1.2, 0, 1006, 340) + tiny(pose, 215, o.fh || 640) + foot(b)
  if (v === 3) return T0 + shape(b, 200, ['sun', 'ring', 'topo', 'dots']) + fig(face(pose), 200, 880) + art + by(b) + logo(b)
  return T0 + shape(b, 260, ['sun', 'arch', 'hill', 'lots']) + art + fig(big(pose), 255, h + 20) + by(b) + logo(b)
}
const make = (fmt, f) => (name, bg, ...a) => {
  NAME = name
  const o = typeof a.at(-1) === 'object' && !Array.isArray(a.at(-1)) ? a.pop() : {}
  const cta = a.pop(), cap = a.pop(), idea = a.pop(), { head, html } = f(bg, o, ...a)
  const p = afik({ cat: 'מגרשים', name, idea, head: head.replace(/\n/g, ' ').replace(/[.]$/, ''), cap: cap.split('|').join('\n\n').split('^').join('\n'), cta, tags: TAGS, bg, html, ...(o.chk ? { chk: 1 } : {}) }, fmt)
  return { ...p, cat: CAT, tags: TAGS, ...(p.html.includes(Z) ? { glow: 1 } : {}) }
}
const title = (s, b, max = 118) => { const l = s.split('\n'); return tr(s, 80, 84, fit(l, max, 900), ink(b), 700, 1.08) }

// a thought in a speech bubble
export const talk = make('ישראל אומר', (b, o, pose, q) => {
  const l = q.split('\n'), z = fit(l, 104, 780), h = l.length * z * 1.14 + 120, a = b === M ? N : acc(b, o.g), k = onAcc(a) === W || a === N ? W : N
  return { head: q, html: sv(R(80, 80, 920, h, a, 46), P(`M430 ${76 + h}H560L400 ${80 + h + 90}Z`, a)) + tr(q, 150, 80 + 56, z, k, 700, 1.14) + man(pose, -10, o.h || 800) + by(b) + logo(b) }
})
// a headline and three or four short lines
export const tips = make('טיפ מישראל', (b, o, pose, head, items) => {
  const st = 560 / items.length, z = fit(items.flatMap((s) => s.split('\n')), 46, 400), a = acc(b, o.g)
  return { head, html: title(head, b) + sv(items.map((_, i) => C(970, 440 + st * (i + 0.5), 30, a))) + items.map((s, i) => { const n = s.split('\n').length, y = 440 + st * (i + 0.5); return tc(String(i + 1), 970, Math.round(y - 20), 36, onAcc(a), 700, 1.05) + tr(s, 160, Math.round(y - z * n * 0.56), z, ink(b), 700, 1.12) }).join('') + man(pose, -40, o.h || 780) + by(b) + logo(b) }
})
const termArt = (b, o, pose, word, lines, z, zl, a) => {
  const v = o.v ?? pick([0, 1, 1, 2, 2, 3], 'term'), kick = tr('מילון הקרקעות של ישראל', 80, 84, 36, soft(b), 400, 1.2), w = tr(word, 80, 140, z, a, 700, 1.05), y = Math.round(140 + z * 1.05 + 60)
  // the word is the ground he stands on
  if (v === 1) { const g = 1108 - z * 0.92; return kick + tr(lines, 80, 160, Math.min(58, zl + 8), ink(b), 400, 1.32) + sv(R(80, 1118, 920, 8, back(b), 4)) + tr(word, 80, Math.round(g), z, a, 700, 1.05) + tiny(pose, 270, Math.min(680, Math.round(g + z * 0.26 - 190)), Math.round(g + z * 0.26)) + foot(b) }
  if (v === 2) return kick + w + shape(b, 220, ['sun', 'ring', 'topo', 'arch']) + fig(face(pose), 230, 900) + tr(lines, 80, y, Math.min(zl, 46), ink(b), 400, 1.32) + by(b) + logo(b)
  if (v === 3) return kick + w + shape(b, 800, ['sun', 'arch', 'lots', 'hill']) + fig(big(pose), 800, 800, 1) + `<div style="position:absolute;left:0px;top:${y}px;width:560px;height:360px">${tr(lines, 0, 0, Math.min(zl, 48), ink(b), 400, 1.32)}</div>` + byL(b) + logoL(b)
  return kick + w + shape(b, 280, ['lots', 'hill', 'dots', 'none']) + fig(big(pose), 285, 800) + tr(lines, 80, y, zl, ink(b), 400, 1.32) + by(b) + logo(b)
}
// one word of the trade, explained
export const term = make('מילון הקרקעות', (b, o, pose, word, lines) => {
  const z = fit([word], 210, 900), l = lines.split('\n'), zl = fit(l, 50, 480), a = b === M ? N : acc(b, o.g)
  return { head: word + (o.t || ' במילים פשוטות'), html: termArt(b, o, pose, word, lines, z, zl, a) }
})
// a call on the iPhone: who is calling, and what was said. rows: [words, mine?]
export const call = make('ישראל בטלפון', (b, o, head, who, rows) => {
  const body = b === N ? W : N, k = body === W ? N : W, a = body === W ? D : Z, st = 420 / rows.length, z = fit(rows.flatMap((r) => r[0].split('\n')), 38, 330)
  const v = o.v ?? pick([0, 1, 1, 2, 2, 3], 'call')
  // no phone at all: only the words, large
  if (v === 2) { const A = acc(b, 1), h = rows.map(([s]) => s.split('\n').length * 62 + 62), Z2 = fit(rows.flatMap((r) => r[0].split('\n')), 54, 520); let y = 335; const gap = h.reduce((x, n) => x + n, 0) > 480 ? 28 : 40; return { head, html: title(head, b, 104) + rows.map(([s, me], i) => { const x = me ? 80 : 400, t = sv(R(x, y, 600, h[i], me ? A : back(b), 40), P(me ? `M${x + 70} ${y + h[i] - 4}h70l-90 46Z` : `M${x + 530} ${y + h[i] - 4}h-70l90 46Z`, me ? A : back(b))) + tr(s, 1080 - x - 600 + 40, y + 31, Z2, me ? onAcc(A) : ink(back(b)), me ? 700 : 400, 1.15); y += h[i] + gap; return t }).join('') + tr(who, 80, y + (gap < 40 ? 6 : 12), 34, soft(b), 400, 1.15) + fig(big(o.pose || 'phone'), 300, Math.min(700, 1350 - y + 90)) + by(b) + logo(b) } }
  const PH = sv(R(566, 372, 434, 676, body, 54), R(714, 390, 138, 26, k, 13), C(945, 480, 30, a), L('M934 468q-2 22 22 24', body === W ? W : N, 7))
    + tr(who, 186, 446, fit([who], 36, 250), k, 700, 1.15) + tr('שיחה נכנסת', 186, 488, 30, body === W ? T : M, 400, 1.15)
    + sv(rows.map(([, me], i) => R(me ? 596 : 640, 556 + st * i, 330, st - 16, me ? a : body === W ? E : T, 24))) + rows.map(([s, me], i) => { const n = s.split('\n').length; return tr(s, me ? 174 : 130, Math.round(556 + st * i + (st - 16) / 2 - n * z * 0.57), z, me ? (a === Z ? N : W) : body === W ? N : W, me ? 700 : 400, 1.14) }).join(''), T0 = title(head, b, 104)
  if (v === 1) return { head, html: T0 + shape(b, 810) + move(PH, -486) + fig(big(o.pose || 'phone'), 800, 800, 1) + byL(b) + logoL(b) }
  if (v === 3) return { head, html: T0 + shape(b, 220, ['sun', 'ring', 'dots', 'topo']) + fig(face(o.pose || 'phone'), 225, 860) + move(PH, 0, 0, 1, 3, 783, 710) + by(b) + logo(b) }
  return { head, html: T0 + shape(b, 270) + PH + fig(big(o.pose || 'phone'), 270, 790) + by(b) + logo(b) }
})
// what people say, and what is really so
export const myth = make('אומרים ובודקים', (b, o, pose, says, truth) => {
  const c1 = quiet(b), a = acc(b, o.g), s = says.split('\n'), t = truth.split('\n'), z1 = fit(s, 60, 800), z2 = fit(t, 66, 800), h1 = 86 + s.length * z1 * 1.15 + 36, y2 = 80 + h1 + 24, h2 = 86 + t.length * z2 * 1.15 + 36
  return { head: says, html: sv(R(80, 80, 920, h1, c1, 34), R(80, y2, 920, h2, a, 34)) + tr('אומרים', 130, 104, 34, c1 === M ? N : M, 400, 1.2) + tr(says, 130, 160, z1, c1 === M ? N : W, 400, 1.15) + tr('ישראל בודק', 130, y2 + 24, 34, onAcc(a), 400, 1.2) + tr(truth, 130, y2 + 80, z2, onAcc(a), 700, 1.15) + man(pose, -10, o.h || 700) + by(b) + logo(b) }
})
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
export const plot = make('מגרש מלמעלה', (b, o, pose, head, kind) => ({ head, html: around(b, o, pose, head, sv(MAP[kind](quiet(b), acc(b, o.g), soft(b))), 760) }))
// one big number
export const count = make('ישראל סופר', (b, o, pose, n, head, lines) => {
  const l = lines.split('\n')
  return { head, html: title(head, b) + tr(String(n), 80, 370, 380, acc(b, o.g), 700, 1) + tr(lines, 80, 800, fit(l, 48, 460), ink(b), 400, 1.25) + man(pose, -30, o.h || 800) + by(b) + logo(b) }
})
// Israel out in the field (or at his desk), drawn in the colours of the brand: [sky art, the pose, what stands in front of him]
const tree = (x, y, r, k, f) => R(x - 9, y, 18, r * 1.7, k) + C(x, y, r, f)
const SCENE = {
  field: [(k) => [seq(12, (i) => { const t = Math.PI * (i + .5) / 12; return L(`M${640 + 190 * Math.cos(t)} ${760 - 190 * Math.sin(t)}L${640 + 250 * Math.cos(t)} ${760 - 250 * Math.sin(t)}`, Z, 12) }), C(640, 760, 150, Z), P('M0 780Q300 690 620 770T1080 740V1350H0Z', D), P('M0 900Q420 800 1080 890V1350H0Z', T), seq(4, (i) => L(`M0 ${930 + i * 34}Q420 ${838 + i * 34} 1080 ${922 + i * 34}`, D, 7)), P('M0 1030Q420 960 1080 1030V1350H0Z', N)], 'coffee', () => []],
  desk: [(k) => [R(600, 400, 400, 420, N, 14), R(622, 422, 170, 376, M), R(808, 422, 170, 376, M), P('M622 798V700Q710 640 792 690V798Z M808 798V694Q890 650 978 720V798Z', D)], 'think', () => [R(0, 1040, 1080, 310, N), P('M560 880L1000 860L1050 1040H500Z', E), L('M600 1000L640 915H790L775 1000Z M790 940L985 905 M840 1000L880 930 M960 1000L930 915', D, 7), P('M662 930H770L760 985H636Z', Z)]],
  call: [(k) => [L('M880 640V860', E, 14), P('M880 640L842 860H918Z', E), seq(3, (i) => L(`M${820 - i * 38} ${560 - i * 14}Q${790 - i * 48} 640 ${820 - i * 38} ${720 + i * 14} M${940 + i * 38} ${560 - i * 14}Q${970 + i * 48} 640 ${940 + i * 38} ${720 + i * 14}`, i ? T : Z, 12)), C(880, 640, 24, Z), P('M0 1010Q300 820 640 900T1080 820V1350H0Z', D), P('M0 1130Q400 960 1080 1060V1350H0Z', T)], 'phone', () => []],
  orchard: [(k) => [P('M0 760Q540 700 1080 760V1350H0Z', D), seq(4, (i) => tree(500 + i * 170, 700, 58, N, N)), seq(3, (i) => [tree(440 + i * 270, 800, 112, N, M), seq(6, (j) => C(440 + i * 270 + 72 * Math.cos(j * 1.05 + i), 800 + 72 * Math.sin(j * 1.05 + i), 15, Z))]), P('M0 1020Q540 950 1080 1020V1350H0Z', N)], 'look', () => []],
  sunset: [(k) => [C(700, 800, 230, M), C(700, 800, 165, E), C(700, 800, 100, Z), P('M0 820H1080V1350H0Z', D), seq(5, (i) => R(700 - 200 + i * 34, 850 + i * 34, 400 - i * 68, 12, i ? T : Z, 6)), P('M0 1010Q400 930 1080 1000V1350H0Z', N)], 'arms', () => []],
}
export const scene = make('ישראל בשטח', (b, o, kind, head) => { const [back, pose, front] = SCENE[kind]; return { head, html: title(head, b) + sv(back()) + man(o.pose || pose, kind === 'desk' ? -20 : -40, o.h || 850) + (front().length ? sv(front()) : '') + by(b, 1072, W, W) + logo(N) } })

// ---------- the iPhone of Israel: every post is another screen of his phone
const X0 = 512, Y0 = 326, PW = 488, PH = 730, RR = 1080 - X0 - PW + 34 // the phone, and the right margin of its text
const SCR = (b) => b === N ? { bg: W, k: N, s: T, q: E, a: D } : { bg: N, k: W, s: M, q: T, a: Z }
const txt = (s, y, z, c, k = 400, r = RR, lh = 1.18) => tr(s, r, Math.round(y), z, c, k, lh)
const VIEW = {
  // a group chat: who, words. who '' = Israel
  group: (c, title, sub, msgs) => {
    const hs = msgs.map(([w, t]) => (w ? 40 : 0) + t.split('\n').length * 38 + 30), free = 560 - hs.reduce((x, y) => x + y, 0), gap = Math.max(10, Math.min(22, free / msgs.length)); let y = Y0 + 160
    const o = [R(X0 + 26, Y0 + 138, PW - 52, 3, c.q)], t = [txt(title, Y0 + 56, fit([title], 38, 380), c.k, 700), txt(sub, Y0 + 98, 30, c.s)]
    msgs.forEach(([w, s], i) => { const me = !w, x = me ? X0 + 22 : X0 + 78, f = me ? c.a : c.q, k = me ? (c.a === D ? W : N) : c.k; o.push(R(x, y, PW - 100, hs[i], f, 24)); const r = 1080 - x - (PW - 100) + 26; if (w) t.push(txt(w, y + 12, 30, c.s, 700, r)); t.push(txt(s, y + (w ? 50 : 14), fit(s.split('\n'), 34, 330), k, me ? 700 : 400, r)); y += hs[i] + gap })
    return sv(o) + t.join('')
  },
  // a list with a title: [words, small words, marked?]
  list: (c, title, rows) => { const st = 560 / rows.length; return txt(title, Y0 + 62, fit([title], 52, 400), c.k, 700) + sv(rows.map(([, , m], i) => [m ? R(X0 + 18, Y0 + 146 + st * i, PW - 36, st - 10, c.a, 22) : L(`M${X0 + 34} ${Y0 + 141 + st * (i + 1)}H${X0 + PW - 34}`, c.q, 3)]))
    + rows.map(([s, u, m], i) => { const k = m ? (c.a === D ? W : N) : c.k, y = Y0 + 146 + st * i + (st - 10) / 2 - (u ? 40 : 21); return txt(s, y, fit([s], 37, 400), k, 700) + (u ? txt(u, y + 45, fit([u], 31, 400), m ? k : c.s) : '') }).join('') },
  // a voice message, and what it says in one line
  voice: (c, name, time, sum) => { const h = [20, 46, 30, 66, 84, 40, 58, 92, 70, 34, 50, 80, 44, 26, 62, 38, 20]; return txt(name, Y0 + 70, 42, c.k, 700) + txt('הודעה קולית', Y0 + 122, 32, c.s) + sv(R(X0 + 26, Y0 + 190, PW - 52, 180, c.q, 30), h.map((v, i) => R(X0 + 118 + i * 19, Y0 + 280 - v / 2, 9, v, i < 5 ? c.a : c.s, 4)), C(X0 + 74, Y0 + 280, 30, c.a), P(`M${X0 + 65} ${Y0 + 264}L${X0 + 90} ${Y0 + 280}L${X0 + 65} ${Y0 + 296}Z`, c.a === D ? W : N))
    + txt(time, Y0 + 388, 66, c.a, 700) + txt('התמצית', Y0 + 492, 32, c.s) + txt(sum, Y0 + 538, fit(sum.split('\n'), 46, 400), c.k, 700) },
  // a word typed, and what the phone thinks he meant
  fix: (c, before, typed, wrong) => txt(before, Y0 + 90, fit(before.split('\n'), 42, 400), c.s) + txt(typed, Y0 + 250, fit([typed], 100, 400), c.k, 700) + sv(L(`M${X0 + 40} ${Y0 + 376}H${X0 + PW - 34}`, c.a, 8, 'stroke-dasharray="2 18"'), R(X0 + 26, Y0 + 420, PW - 52, 130, c.a, 28), P(`M${X0 + PW - 150} ${Y0 + 424}l34 -40l34 40Z`, c.a), seq(24, (i) => R(X0 + 30 + (i % 8) * 54, Y0 + 578 + Math.floor(i / 8) * 46, 46, 38, c.q, 8)))
    + txt('התכוונתם אל', Y0 + 434, 30, c.a === D ? W : N, 400, RR + 14) + txt(wrong, Y0 + 470, fit([wrong], 54, 370), c.a === D ? W : N, 700, RR + 14),
  // a way that ends before the place
  nav: (c, line, small) => sv(R(X0 + 14, Y0 + 50, PW - 28, 420, c.q, 26), L(`M${X0 + 30} ${Y0 + 150}H${X0 + PW - 30} M${X0 + 180} ${Y0 + 66}V${Y0 + 456}`, c.bg, 20), L(`M${X0 + 180} ${Y0 + 440}V${Y0 + 290}H${X0 + 285}`, c.a, 20), L(`M${X0 + 310} ${Y0 + 290}H${X0 + 385}V${Y0 + 262}`, c.s, 10, 'stroke-dasharray="1 24"'), P(`M${X0 + 385} ${Y0 + 246}c-60 -62 -46 -128 0 -128s60 66 0 128Z`, c.k), C(X0 + 385, Y0 + 166, 15, c.q)) + txt(line, Y0 + 492, fit(line.split('\n'), 52, 400), c.k, 700) + txt(small, Y0 + 626, fit(small.split('\n'), 32, 400), c.s),
  // a calculator: the sum, and the answer
  calc: (c, sum, ans) => txt(sum, Y0 + 80, fit(sum.split('\n'), 46, 400), c.s, 400, RR, 1.35) + txt(ans, Y0 + 268, fit([ans], 76, 400), c.k, 700) + sv(seq(16, (i) => C(X0 + 74 + (i % 4) * 113, Y0 + 418 + Math.floor(i / 4) * 78, 34, i % 4 === 3 ? c.a : c.q))),
  // the camera over a field, with notes on what is not seen
  cam: (c, notes) => sv(R(X0 + 14, Y0 + 50, PW - 28, 560, M, 26), P(`M${X0 + 14} ${Y0 + 330}Q${X0 + 230} ${Y0 + 270} ${X0 + PW - 14} ${Y0 + 340}V${Y0 + 584}a26 26 0 0 1 -26 26H${X0 + 40}a26 26 0 0 1 -26 -26Z`, T), C(X0 + 100, Y0 + 130, 34, W), L(`M${X0 + 180} ${Y0 + 66}V${Y0 + 594} M${X0 + 320} ${Y0 + 66}V${Y0 + 594}`, W, 2, 'opacity=".5"'), notes.map((_, i) => R(X0 + 70 + (i % 2) * 40, Y0 + 210 + i * 126, 330, 84, i === 1 ? c.a : N, 18)), C(X0 + PW / 2, Y0 + 668, 34, c.k), C(X0 + PW / 2, Y0 + 668, 26, c.bg)) + notes.map((s, i) => tc(s, X0 + 235 + (i % 2) * 40, Y0 + 210 + i * 126 + 42 - 23, fit([s], 38, 290), i === 1 && c.a === Z ? N : W, 700)).join(''),
}
export const iphone = make('האייפון של ישראל', (b, o, pose, head, view, ...a) => {
  const c = SCR(b), v = o.v ?? pick([0, 1, 1, 2, 2, 3, 4, 5, 5], 'phone'), T0 = title(head, b, 100), PHONE = sv(R(X0 - 10, Y0 - 10, PW + 20, PH + 20, b === N ? T : dark(b) ? M : N, 70), R(X0, Y0, PW, PH, c.bg, 62), R(X0 + PW / 2 - 62, Y0 + 16, 124, 26, b === N ? N : T, 13)) + VIEW[view](c, ...a)
  let html
  if (v === 1) html = T0 + shape(b, 815) + move(PHONE, -432) + fig(big(pose), 815, 800, 1) + byL(b) + logoL(b)                                                    // turned around
  else if (v === 2) html = T0 + move(PHONE, 0, 12, 1.06, -4, 1000, 326) + tiny(pose, 225, o.fh || 700) + foot(b)                                          // a large phone, a small man
  else if (v === 3) html = T0 + shape(b, 200, ['sun', 'ring', 'topo', 'dots']) + fig(face(pose), 215, 880) + move(PHONE, 0, 0, 1, 2.5, 756, 690) + by(b) + logo(b) // close to him
  else if (v === 4) { const t = column(head, b); html = sv(SHAPE[pick(['sun', 'arch', 'ring'], 'back')](back(b), 300)) + fig(big(pose), 290, 1130) + move(PHONE, 80 - X0 * 0.86, 676 - Y0 * 0.86, 0.86) + t.html + by(b) + logo(b) } // behind the phone
  else if (v === 5) { const t = column(head, b); html = sv(SHAPE[pick(['sun', 'ring', 'dots', 'none'], 'back')](back(b), 290)) + move(PHONE, 80 - X0 * 0.86, 676 - Y0 * 0.86, 0.86) + fig('f_sit', 172, 480, 0, Math.round(676 + 480 * SEAT)) + t.html + by(b) + logo(b) }                     // sitting on the phone
  else html = T0 + shape(b, 270) + fig(big(pose), 255, 780) + PHONE + by(b) + logo(b)
  return { head, html } })
// a drawing made for one post only: art(colours) gives the picture
export const one = make('רעיון אחד', (b, o, pose, head, art) => ({ head, html: around(b, o, pose, head, art({ k: ink(b), s: soft(b), q: quiet(b), a: acc(b, o.g) })) }))
export { R, C, P, L, sv, seq, tr, tc }
