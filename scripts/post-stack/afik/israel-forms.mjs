// The formats of the series "ישראל על קרקעות": Israel Ben Yehuda, the 3D character of Afik HaNahal, about land, plots and plans.
// The design rules of the series:
//   1. a headline has two voices: a small opening line and a punch line as large as the width allows.
//   2. nothing floats: there is light behind him, a phone throws a shadow, and a whole figure stands on land.
//   3. the signature is always the same lockup, on the last line. A post with professional information says so right under it.
//   4. one bright thing in a picture.
//   5. a drawing is a thing, not a sticker: it has a thickness, a lit edge and a shadow (solid), because the man beside it is round.
//   6. nothing runs behind the signature, and labels never carry a blurred shadow.
// The character is a cut out picture, 900x1100, feet or waist on the bottom edge: i/isr_<pose>.webp.
import { N, T, M, E, W, D, Z, dark, R, C, P, L, sv, seq, tr, tc } from '../lib.mjs'
import { afik, PAL } from './forms.mjs'
export { N, T, M, E, W, D }
const CAT = 'קרקעות עם ישראל', TAGS = '#אפיקהנחל #ישראל_בן_יהודה #קרקעות #מגרשים #השבחת_קרקע #נדלן'
export const PRO_LINE = 'יש להתייעץ עם איש מקצוע'
const fit = (l, max, w) => Math.min(max, Math.floor(w / (Math.max(...l.map((s) => s.length)) * 0.45)))
const ink = (b) => dark(b) ? W : N, soft = (b) => b === N ? M : dark(b) ? W : b === M || b === Z ? N : T, quiet = (b) => b === N ? T : b === T ? N : b === Z ? W : dark(b) ? T : M
// the one bright thing in a picture: neon green on dark, blue on light
const acc = (b, g) => b === Z ? N : dark(b) && g !== 0 ? Z : b === D ? W : dark(b) ? M : D

let NAME = '', PRO = 0
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0 }
const pick = (l, salt = '') => l[hash(NAME + salt) % l.length]
const move = (html, dx, dy = 0, k = 1, rot = 0, ox = 0, oy = 0) => `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;transform-origin:${ox}px ${oy}px;transform:translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${k})">${html}</div>`
const box = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`

// ---------- light, land and shadow
// a soft light behind him at x, and a little dark (or colour) at the edges
const light = (b, x, y = 760) => box(0, 0, 1080, 1350, `background:radial-gradient(circle at ${x}px ${y}px,${b === N ? 'rgba(126,138,224,.52)' : dark(b) ? 'rgba(150,162,246,.42)' : 'rgba(255,255,255,.55)'},${b === N ? 'rgba(126,138,224,0)' : dark(b) ? 'rgba(150,162,246,0)' : 'rgba(255,255,255,0)'} 640px)`)
  + box(0, 0, 1080, 1350, `background:linear-gradient(180deg,rgba(9,9,15,0) 55%,rgba(9,9,15,${dark(b) ? '.34' : '.07'}))`)
// the ground is a shade of the background, so the signature on it reads the same
const SOIL = { [N]: '#1b1c33', [T]: '#323a80', [D]: '#4b54a8', [M]: '#7581cc', [E]: '#e4e0d2', [W]: '#d5d0bf', [Z]: '#6be068' }
const LINE = (b) => dark(b) ? 'rgba(255,255,255,.08)' : 'rgba(9,9,15,.08)'
const FAR = [
  (c) => [seq(5, (i) => `<ellipse cx="${70 + i * 46}" cy="${1068 - (i % 2) * 10}" rx="15" ry="${66 + (i % 3) * 12}" fill="${c}"/>`)],                                  // cypresses
  (c) => [P('M52 1130V1072L104 1030L156 1072V1130Z', c), P('M176 1130V1086L212 1056L248 1086V1130Z', c), C(306, 1086, 34, c), R(300, 1100, 12, 34, c)],                 // houses and a tree
  (c) => [P('M96 1130L118 1000H162L184 1130H168L156 1060H124L112 1130Z', c), P('M84 1004V940Q140 910 196 940V1004Z', c), seq(3, (i) => C(290 + i * 74, 1100, 30, c))], // a water tower
  (c) => [seq(6, (i) => [C(50 + i * 78, 1092, 36, c), R(45 + i * 78, 1110, 10, 24, c)])],                                                                              // an orchard
]
const land = (b) => sv(FAR[hash(NAME + 'far') % FAR.length](SOIL[b]), P('M0 1128Q420 1096 1080 1122V1350H0Z', SOIL[b]), seq(13, (i) => `<path d="M${460 + (i - 6) * 26} 1114Q${450 + (i - 6) * 90} 1190 ${430 + (i - 6) * 250} 1350" fill="none" stroke="${LINE(b)}" stroke-width="${5 + Math.abs(i - 6) * .6}"/>`))
// (a colour of the library is read as the colour of Afik it will become)
const rgb = (c) => { const h = PAL[c] || c; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }, rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`
// a quiet place for the signature, so that no ring or parcel line runs through the name
const calm = (b, x) => box(x - 420, 1080, 840, 270, `background:radial-gradient(closest-side,${rgba(b, .96)} 45%,${rgba(b, 0)})`)
// thickness: the same drawing below itself in a darker shade, and a thin lit edge above it. Bare lines stay flat
const mix = (h, to, k) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * k).toString(16).padStart(2, '0')).join('')
const deep = (h) => rgb(h).reduce((a, v) => a + v) < 110 ? '#34375c' : mix(h, '#07071c', .46)
const solid = (art, b) => art.replace(/(<svg[^>]*)>([\s\S]*?)<\/svg>/g, (all, tag, body) => {
  const flat = body.replace(/<(path|circle|ellipse|rect|line)\b[^>]*fill="none"[^>]*\/>/g, ''), paint = (f) => flat.replace(/#[0-9a-f]{6}\b/gi, f)
  return `${tag}><g transform="translate(0 11)">${paint(deep)}</g><g transform="translate(0 -3)">${paint((h) => mix(h, '#ffffff', .5))}</g>${body}</svg>`.replace('style="', `style="filter:drop-shadow(0px 20px 20px rgba(5,5,16,${dark(b) ? '.4' : '.2'}));`)
})
const contact = (x, y, w, k = .5) => box(Math.round(x - w / 2), Math.round(y - w * .09), Math.round(w), Math.round(w * .18), `background:radial-gradient(closest-side,rgba(5,5,16,${k}),rgba(5,5,16,0));border-radius:50%`)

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
const SEAT = 0.36 // how much of the sitting figure hangs below the seat
// a crouching or sitting man is shorter than a standing one
const TALL = { f_crouch: 0.66, f_crate: 0.88 }
const tiny = (pose, cx, h, foot = 1312) => { const p = small(pose), q = Math.round(h * (TALL[p] || 1)); return contact(cx, foot - 8, h * .52) + fig(p, cx, q, 0, foot) }

// ---------- words
// the signature: logo and name, one lockup. dx moves it to the left side
const foot = (b, dx = 0) => { const y = PRO ? 1158 : 1196, h = `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;right:80px;top:${y}px;height:100px">` + tr('ישראל בן יהודה', 234, y + 8, 40, ink(b), 700, 1.15) + tr('יזמות והשבחת מקרקעין', 234, y + 54, 30, soft(b), 400, 1.15) + (PRO ? tr(PRO_LINE, 80, 1284, 35, ink(b), 500, 1.15) : ''); return dx ? move(h, dx) : h }
const LEFT = -462
// one under the other, for the narrow column beside a phone that stands on the bottom edge
const footS = (b) => { const y = PRO ? 1062 : 1108; return `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;right:80px;top:${y}px;height:100px">` + tr('ישראל בן יהודה', 80, y + 116, 40, ink(b), 700, 1.15) + tr('יזמות והשבחת מקרקעין', 80, y + 162, 30, soft(b), 400, 1.15) + (PRO ? tr(PRO_LINE, 80, 1284, 35, ink(b), 500, 1.15) : '') }
// two voices: what opens, and the punch line
const split = (s) => { const l = s.split('\n'); return [l.slice(0, -1).join(' '), l.at(-1)] }
const heavy = (s, max, w) => Math.min(max, Math.floor(w / (s.length * 0.485)))
const title = (s, b, top = 158) => { const [a, p] = split(s), z1 = a ? fit([a], 66, 900) : 0, z2 = heavy(p, top, 916), y = 76 + (a ? Math.round(z1 * 1.02) + 8 : 0); return (a ? tr(a, 80, 76, z1, soft(b), 400, 1.15) : '') + tr(p, 80, y, z2, ink(b), 800, 1.06) }
// the same in one narrow column on the right, word under word
const column = (s, b, w = 450) => {
  const [a, p] = split(s), wrap = (t, z, f) => { const max = Math.floor(w / (z * f)), l = []; for (const x of t.split(' ')) { if (l.length && (l.at(-1) + ' ' + x).length <= max) l[l.length - 1] += ' ' + x; else l.push(x) } return l }
  let z = Math.min(136, Math.floor(w / (Math.max(...p.split(' ').map((x) => x.length)) * 0.5))); while (z > 84 && wrap(p, z, 0.5).length > 4) z--
  const top = a ? wrap(a, 58, 0.46) : [], y = 80 + top.length * 58 * 1.02 + (a ? 22 : 0), l = wrap(p, z, 0.5)
  return (a ? tr(top.join('\n'), 80, 80, 58, soft(b), 400, 1.16) : '') + tr(l.join('\n'), 80, Math.round(y), z, ink(b), 800, 1.06)
}

// ---------- shapes behind him: the second colour of a background
const back = (b) => ({ [N]: T, [T]: D, [D]: T, [M]: W, [E]: M, [W]: M, [Z]: W })[b]
const SHAPE = {
  none: () => '',
  sun: (c, x) => C(x, 1010, 400, c),
  ring: (c, x) => [C(x, 1000, 330, c), C(x, 1000, 400, 'none', `stroke="${c}" stroke-width="16"`)],
  arch: (c, x) => P(`M${x - 290} 1350V880a290 290 0 0 1 580 0V1350Z`, c),
  topo: (c, x) => seq(6, (i) => `<ellipse cx="${x - 20 + i * 10}" cy="${1010 - i * 6}" rx="${110 + i * 78}" ry="${90 + i * 66}" fill="none" stroke="${c}" stroke-width="8" transform="rotate(-14 ${x} 1010)"/>`),
  lots: (c, x) => `<g transform="translate(${x} 1000) rotate(-12)">${[[-330, -330, 200, 260], [-110, -330, 260, 170], [-330, -50, 200, 420], [-110, -140, 260, 230], [170, -330, 160, 400], [-110, 110, 260, 260], [170, 90, 160, 280]].map(([x, y, w, h]) => R(x, y, w, h, c, 10)).join('')}</g>`,
}
const shape = (b, x, list = Object.keys(SHAPE)) => sv(SHAPE[pick(list, 'back')](back(b), x)) + light(b, x) + calm(b, x < 540 ? 800 : 330)

// the magazine cover: he and the thing stand behind a wall of a second colour, and the words are on the wall
const WALL = { [N]: D, [T]: N, [D]: N, [M]: N, [E]: T, [W]: T, [Z]: N }, WY = 906
const cover = (b, head, thing, pose) => { const w = WALL[b], f = pick([0, 0, 1], 'near'); return move(sv(SHAPE[pick(['sun', 'ring', 'none'], 'back')](back(b), 250)), 0, -440) + light(b, 260, 430) + (f ? fig(face(pose), 205, 850, 0, WY + 20) : fig(big(pose), 236, 830, 0, WY + 20)) + thing
  + box(0, WY, 1080, 1350 - WY, `background:${w};box-shadow:0 -18px 44px rgba(5,5,16,.34)`) + box(0, WY, 1080, 4, 'background:rgba(255,255,255,.22)') + move(title(head, w, 122), 0, WY - 40) + foot(w) }

// a picture (art drawn for x 490..1006, y 372..1012) with him around it
const around = (b, o, pose, head, art, h = 780) => {
  const v = o.v ?? pick([0, 1, 1, 2, 2, 2, 3, 3, 7, 7, 7], 'art'), T0 = title(head, b)
  art = solid(art, b)
  if (v === 7) return cover(b, head, move(art, 0, -300, 1.06, 0, 1006, 372), pose)
  if (v === 1) return shape(b, 830, ['none', 'sun', 'arch', 'ring']) + T0 + move(art, -414, 0, 1.04, 0, 490, 350) + fig(big(pose), 832, h + 40, 1) + foot(b, LEFT)
  if (v === 2) return light(b, 700) + land(b) + T0 + move(art, 0, 0, 1.12, 0, 1006, 340) + tiny(pose, 218, o.fh || 790) + foot(b)
  if (v === 3) return shape(b, 200, ['sun', 'ring', 'topo', 'none']) + T0 + fig(face(pose), 185, 930) + move(art, 0, 0, 1.06, 0, 1006, 340) + foot(b)
  return shape(b, 260, ['sun', 'arch', 'lots', 'ring']) + T0 + move(art, 0, 0, 1.06, 0, 1006, 340) + fig(big(pose), 232, h + 40) + foot(b)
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
  const v = o.v ?? pick([0, 1, 1, 2, 2, 3], 'term'), kick = tr('מילון הקרקעות של ישראל', 80, 78, 38, soft(b), 400, 1.2), w = tr(word, 80, 128, z, a, 800, 1.05), y = Math.round(128 + z * 0.96 + 44)
  // the word is the ground he stands on
  if (v === 1) { const zz = Math.min(z, 330), end = PRO ? 1120 : 1150, g = Math.round(end - zz * 0.88), top = Math.round(g + zz * 0.17); return light(b, 270, 700) + kick + tr(lines, 80, 150, Math.min(66, zl + 14), ink(b), 400, 1.28) + `<div style="text-shadow:0 5px 0 ${deep(a)},0 10px 0 ${deep(a)},0 14px 0 ${deep(a)}">${tr(word, 80, g, zz, a, 800, 1.05)}</div>` + tiny(pose, 262, Math.min(760, top - 160), top) + foot(b) }
  if (v === 2) return shape(b, 220, ['sun', 'ring', 'topo', 'arch']) + kick + w + fig(face(pose), 205, Math.min(960, 1350 - y + 60)) + tr(lines, 80, y, Math.min(zl, 50), ink(b), 400, 1.32) + foot(b)
  if (v === 3) return shape(b, 820, ['sun', 'arch', 'lots']) + kick + w + fig(big(pose), pose === 'field' ? 905 : 835, Math.min(840, 1350 - y + 40), 1) + `<div style="position:absolute;left:0px;top:${y}px;width:560px;height:360px">${tr(lines, 0, 0, Math.min(zl, 50), ink(b), 400, 1.32)}</div>` + foot(b, LEFT)
  return shape(b, 280, ['lots', 'ring', 'none']) + kick + w + fig(big(pose), 255, Math.min(850, 1350 - y + 40)) + tr(lines, 80, y, zl, ink(b), 400, 1.32) + foot(b)
}
// one word of the trade, explained
export const term = make('מילון הקרקעות', (b, o, pose, word, lines) => {
  const z = heavy(word, 300, 900), l = lines.split('\n'), zl = fit(l, 54, 480), a = b === M ? N : acc(b, o.g)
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
const SCR = (b) => b === N ? { bg: W, k: N, s: T, q: E, a: D } : { bg: N, k: W, s: M, q: T, a: Z }
const txt = (s, y, z, c, k = 400, r = RR, lh = 1.18) => tr(s, r, Math.round(y), z, c, k, lh)
const RED = '#ec5a5e', horn = (x, y, c, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(1.05)">${P('M-20 -10Q-22 -20 -12 -21L-5 -20L-2 -9L-8 -4Q-4 6 5 10L10 4L21 7L22 14Q20 23 10 21Q-16 15 -20 -10Z', c)}</g>`
// the body: a metal frame with its buttons, a shadow, the island, battery and signal, and light on the glass
const handset = (c, inside) => box(X0 - 12, Y0 - 12, PW + 24, PH + 24, 'border-radius:76px;background:linear-gradient(125deg,#8c8fae,#23243a 22%,#4c4e6b 52%,#14152a 78%,#777a99);box-shadow:0 46px 80px rgba(5,5,16,.42),0 12px 24px rgba(5,5,16,.28)')
  + sv(R(X0 - 17, Y0 + 130, 6, 46, '#3a3c55', 3), R(X0 - 17, Y0 + 200, 6, 82, '#3a3c55', 3), R(X0 + PW + 11, Y0 + 190, 6, 118, '#3a3c55', 3), R(X0 - 5, Y0 - 5, PW + 10, PH + 10, '#05050c', 68), R(X0, Y0, PW, PH, c.bg, 62), R(X0 + PW / 2 - 60, Y0 + 14, 120, 30, c.bg === N ? '#20223a' : '#05050c', 15),
    [10, 15, 20].map((h, i) => R(X0 + PW - 104 + i * 10, Y0 + 40 - h, 6, h, c.k, 2)), R(X0 + PW - 68, Y0 + 21, 34, 19, 'none', 5, `stroke="${c.k}" stroke-width="3"`), R(X0 + PW - 64, Y0 + 25, 20, 11, c.k, 2), R(X0 + PW / 2 - 70, Y0 + PH - 15, 140, 6, c.k, 3, 'opacity=".45"'))
  + inside + box(X0, Y0, PW, PH, `border-radius:62px;background:linear-gradient(118deg,rgba(255,255,255,${c.bg === N ? '.11' : '.30'}) 0%,rgba(255,255,255,0) 34%)`)
const VIEW = {
  // a group chat: who, words. who '' = Israel
  group: (c, title, sub, msgs) => {
    const hs = msgs.map(([w, t]) => (w ? 40 : 0) + t.split('\n').length * 38 + 30), free = 560 - hs.reduce((x, y) => x + y, 0), gap = Math.max(10, Math.min(22, free / msgs.length)); let y = Y0 + 160
    const o = [R(X0 + 26, Y0 + 138, PW - 52, 3, c.q)], t = [txt(title, Y0 + 56, fit([title], 38, 380), c.k, 700), txt(sub, Y0 + 98, 30, c.s)]
    msgs.forEach(([w, s], i) => { const me = !w, x = me ? X0 + 22 : X0 + 78, f = me ? c.a : c.q, k = me ? (c.a === D ? W : N) : c.k; o.push(R(x, y, PW - 100, hs[i], f, 24)); const r = 1080 - x - (PW - 100) + 26; if (w) t.push(txt(w, y + 12, 30, c.s, 700, r)); t.push(txt(s, y + (w ? 50 : 14), fit(s.split('\n'), 34, 330), k, me ? 700 : 400, r)); y += hs[i] + gap })
    return sv(o) + t.join('')
  },
  // a call: who is on the line, and what was said. rows: [words, mine?]
  call: (c, who, rows) => {
    const hs = rows.map(([t]) => t.split('\n').length * 43 + 36), free = 400 - hs.reduce((x, y) => x + y, 0), gap = Math.max(12, Math.min(26, free / rows.length)); let y = Y0 + 188
    const o = [C(X0 + PW - 76, Y0 + 116, 38, c.a), horn(X0 + PW - 76, Y0 + 116, c.a === D ? W : N), C(X0 + 150, Y0 + 654, 38, RED), horn(X0 + 150, Y0 + 660, W, 135), C(X0 + PW - 150, Y0 + 654, 38, Z), horn(X0 + PW - 150, Y0 + 654, N)], t = [txt(who, Y0 + 76, fit([who], 42, 300), c.k, 700, RR + 98), txt('שיחה נכנסת', Y0 + 122, 31, c.s, 400, RR + 98)]
    rows.forEach(([s, me], i) => { const x = me ? X0 + 22 : X0 + 70, w = PW - 92, f = me ? c.a : c.q; o.push(R(x, y, w, hs[i], f, 26)); t.push(txt(s, y + 17, fit(s.split('\n'), 41, 350), me ? (c.a === D ? W : N) : c.k, me ? 700 : 400, 1080 - x - w + 28, 1.19)); y += hs[i] + gap })
    return sv(o) + t.join('')
  },
  // a list with a title: [words, small words, marked?]
  list: (c, title, rows) => { const st = 560 / rows.length; return txt(title, Y0 + 62, fit([title], 54, 400), c.k, 700) + sv(rows.map(([, , m], i) => [m ? R(X0 + 18, Y0 + 146 + st * i, PW - 36, st - 10, c.a, 24) : i < rows.length - 1 && !rows[i + 1][2] ? L(`M${X0 + 34} ${Y0 + 141 + st * (i + 1)}H${X0 + PW - 34}`, c.q, 3) : '']))
    + rows.map(([s, u, m], i) => { const k = m ? (c.a === D ? W : N) : c.k, y = Y0 + 146 + st * i + (st - 10) / 2 - (u ? 43 : 23); return txt(s, y, fit([s], 41, 408), k, 700) + (u ? txt(u, y + 48, fit([u], 34, 408), m ? k : c.s) : '') }).join('') },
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
const onPhone = (b, o, pose, head, view, ...a) => {
  // a long title on the screen would be hidden behind his legs
  const wide = view === 'list' && a[0].length > 10, c = SCR(b), v = o.v ?? pick([0, 1, 1, 2, 2, 3, 3, 4, 7, 7, 7, ...(wide ? [4, 4] : [5, 5])], 'phone'), PHONE = handset(c, VIEW[view](c, ...a))
  const K = 0.97, Y5 = 612, low = move(PHONE, 76 - X0 * K, Y5 - Y0 * K, K)
  if (v === 7) return cover(b, head, move(PHONE, 0, -258, 1.06, 0, 1000, Y0), pose)
  if (v === 1) return shape(b, 830) + title(head, b) + fig(big(pose), 842, 830, 1) + move(PHONE, 84 - X0, 6, 1.09, 0, X0, Y0) + foot(b, LEFT)               // turned around
  if (v === 2) return light(b, 720) + land(b) + title(head, b) + move(PHONE, -6, 12, 1.05, -4, 1000, 326) + tiny(pose, 215, o.fh || 740) + foot(b)            // a large phone, a small man on his land
  if (v === 3) return shape(b, 200, ['sun', 'ring', 'topo']) + title(head, b) + fig(face(pose), 195, 940) + move(PHONE, 0, 34, 1.04, 2.5, 756, 690) + foot(b) // close to him
  if (v === 4) return sv(SHAPE[pick(['sun', 'arch', 'ring'], 'back')](back(b), 300)) + light(b, 300, 520) + fig(big(pose), 262, 1130) + low + column(head, b) + footS(b)          // behind the phone
  if (v === 5) return sv(SHAPE[pick(['sun', 'ring', 'none'], 'back')](back(b), 290)) + light(b, 300, 480) + low + contact(200, Y5 - 6, 250, .6) + fig('f_sit', 200, 500, 0, Math.round(Y5 - 8 + 500 * SEAT)) + column(head, b) + footS(b) // sitting on the phone
  return shape(b, 270) + title(head, b) + fig(big(pose), 236, 830) + move(PHONE, 0, 6, 1.09, 0, 1000, Y0) + foot(b)
}
export const iphone = make('האייפון של ישראל', (b, o, pose, head, view, ...a) => ({ head, html: onPhone(b, o, pose, head, view, ...a) }), 11)
// a call on the iPhone. Sometimes there is no phone at all: only the words, large
export const call = make('ישראל בטלפון', (b, o, head, who, rows) => {
  const pose = o.pose || 'phone', v = o.v ?? pick([0, 1, 2, 2, 3, 6, 6, 7, 7], 'call'); if (v !== 6) return { head, html: onPhone(b, { ...o, v }, pose, head, 'call', who, rows) }
  const A = acc(b, 1), h = rows.map(([s]) => s.split('\n').length * 62 + 60), z = fit(rows.flatMap((r) => r[0].split('\n')), 56, 540), sum = h.reduce((x, n) => x + n, 0), gap = sum > 480 ? 30 : 42; let y = 330
  return { head, html: light(b, 300, 1000) + land(b) + title(head, b) + rows.map(([s, me], i) => { const x = me ? 80 : 380, f = me ? A : back(b), t = box(x, y, 620, h[i], `border-radius:44px;box-shadow:0 22px 44px rgba(5,5,16,.22)`) + sv(R(x, y, 620, h[i], f, 44), P(me ? `M${x + 70} ${y + h[i] - 4}h70l-90 46Z` : `M${x + 550} ${y + h[i] - 4}h-70l90 46Z`, f)) + tr(s, 1080 - x - 620 + 42, y + 30, z, me ? (A === Z || A === M || A === W ? N : W) : ink(back(b)), me ? 700 : 400, 1.15); y += h[i] + gap; return t }).join('')
    + tr(who, 80, y + 4, 36, soft(b), 400, 1.15) + fig(big(pose), 290, Math.min(700, 1350 - y + 80)) + foot(b) }
})
// a drawing made for one post only: art(colours) gives the picture
export const one = make('רעיון אחד', (b, o, pose, head, art) => ({ head, html: around(b, o, pose, head, art({ k: ink(b), s: soft(b), q: quiet(b), a: acc(b, o.g) })) }))
export { R, C, P, L, sv, seq, tr, tc }
