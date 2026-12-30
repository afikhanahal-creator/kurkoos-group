// The formats of the "opinion" series of Kurkoos (d.mjs, e.mjs, f.mjs): polls, true or false, opinions, checklists, charts, chats, translations, numbers.
// Second generation (30.12.2026): every format is a real thing from the building site, with thickness, light and a shadow (kit.mjs). Every layer stays editable.
import { N, T, M, E, W, D, dark, R, C, P, L, sv, seq, tr, tc, tl } from './lib.mjs'
import { hash, move, box, rgba, mix, deep, ink, soft, wide, fitB, halve, lead, heavy, title, strip, light, grid, paper, solid, contact, slab, bolt, thick, mid, measure, stage } from './kit.mjs'
import { make, post } from './post.mjs'

// ---------- icons, drawn around 0,0 in a box of about 200. c main, a accent, b detail
export const G = (x, y, s, a) => `<g transform="translate(${x} ${y}) scale(${s})">${[a].flat(9).join('')}</g>`
export const I = {
  house: (c, a = D) => P('M-90 90V-10L0 -90L90 -10V90Z', c) + R(-22, 25, 44, 65, a),
  sofa: (c, a = c) => R(-80, -50, 160, 80, a, 24) + R(-105, -15, 45, 85, c, 20) + R(60, -15, 45, 85, c, 20) + R(-80, 15, 160, 55, c, 10) + R(-80, 70, 14, 20, c) + R(66, 70, 14, 20, c),
  lamp: (c, a = D) => L('M0 -100V-40', c, 8) + P('M-70 30L-35 -45H35L70 30Z', c) + C(0, 42, 22, a),
  bath: (c, a = M) => P('M-100 0H100C100 60 70 80 40 80H-40C-70 80 -100 60 -100 0Z', c) + L('M-80 0V-70C-80 -100 -40 -100 -40 -70', c, 12) + C(20, -25, 16, a) + C(50, -38, 11, a) + C(-8, -45, 9, a),
  shower: (c, a = M) => L('M-60 100V-80H20V-50', c, 12) + P('M-25 -20A45 45 0 0 1 65 -20Z', c) + seq(9, (i) => L(`M${-10 + (i % 3) * 30} ${5 + Math.floor(i / 3) * 34}v14`, a, 8)).join(''),
  key: (c, a = D) => C(-50, 0, 48, c) + C(-50, 0, 20, a) + R(-10, -12, 115, 24, c) + R(55, 5, 18, 38, c) + R(87, 5, 18, 28, c),
  door: (c, a = D) => R(-55, -100, 110, 200, c, 6) + C(-30, 5, 9, a),
  window: (c, a = M) => R(-80, -80, 160, 160, a) + L('M-80 -80H80V80H-80Z M0 -80V80 M-80 0H80', c, 14),
  stairs: (c) => P('M-100 90V60H-60V25H-20V-10H20V-45H60V-80H100V90Z', c),
  spiral: (c, a = M) => R(-8, -100, 16, 190, c) + seq(6, (i) => P(`M0 ${70 - i * 32}L${i % 2 ? -85 : 85} ${62 - i * 32}V${76 - i * 32}L0 ${84 - i * 32}Z`, i % 2 ? c : a)).join(''),
  tree: (c, a = N) => R(-9, 20, 18, 80, a) + C(0, -30, 60, c) + C(-40, 5, 36, c) + C(40, 5, 36, c),
  sun: (c) => C(0, 0, 48, c) + seq(8, (i) => L(`M${70 * Math.cos(i * Math.PI / 4)} ${70 * Math.sin(i * Math.PI / 4)}L${96 * Math.cos(i * Math.PI / 4)} ${96 * Math.sin(i * Math.PI / 4)}`, c, 12)).join(''),
  rain: (c, a = M) => C(-40, -20, 42, c) + C(10, -40, 52, c) + C(55, -12, 36, c) + R(-60, -20, 130, 45, c, 22) + seq(4, (i) => L(`M${-45 + i * 34} 48l-10 30`, a, 9)).join(''),
  cup: (c, a = D) => P('M-60 -30H50V30C50 65 25 80 -5 80C-35 80 -60 65 -60 30Z', c) + L('M50 -10C95 -10 95 45 46 42', c, 12) + L('M-30 -50q-12 -18 0 -36 M5 -50q-12 -18 0 -36', a, 8),
  hammer: (c, a = D) => R(-70, -85, 120, 48, c, 6) + P('M50 -85L88 -60L50 -37Z', c) + R(-22, -40, 24, 135, a, 8),
  helmet: (c, a = W) => P('M-85 35C-85 -45 -45 -75 0 -75C45 -75 85 -45 85 35Z', c) + R(-105, 32, 210, 22, c, 11) + R(-12, -78, 24, 80, a, 8),
  socket: (c, a = N) => R(-75, -75, 150, 150, c, 22) + C(-26, 0, 14, a) + C(26, 0, 14, a),
  drop: (c) => P('M0 -90C35 -35 60 0 60 35A60 60 0 0 1 -60 35C-60 0 -35 -35 0 -90Z', c),
  clock: (c, a = N, h = 'M0 0V-50 M0 0L34 20') => C(0, 0, 88, c) + L(h, a, 12),
  phone: (c, a = M) => R(-55, -100, 110, 200, c, 20) + R(-43, -80, 86, 150, a, 4) + C(0, 85, 7, a),
  doc: (c, a = N) => P('M-65 -95H35L65 -65V95H-65Z', c) + L('M-35 -40H35 M-35 -5H35 M-35 30H10', a, 9),
  mag: (c, a = W) => C(-15, -15, 62, c) + C(-15, -15, 42, a) + L('M34 34L88 88', c, 24),
  level: (c, a = M, d = 0) => R(-105, -28, 210, 56, c, 8) + R(-45, -14, 90, 28, a, 14) + C(d, 0, 12, W) + L('M-20 -14V14 M20 -14V14', c, 4),
  plant: (c, a = D) => P('M-45 30H45L32 95H-32Z', a) + L('M0 30V-45', c, 9) + P('M0 -5C-60 -5 -75 -45 -72 -75C-30 -72 0 -50 0 -5Z', c) + P('M0 -25C50 -25 66 -65 64 -92C26 -90 0 -65 0 -25Z', c),
  car: (c, a = N, w = W) => P('M-105 40V0L-70 -10L-40 -50H40L70 -10L105 5V40Z', c) + P('M-50 -10L-30 -38H-4V-10Z M8 -38H32L52 -10H8Z', w) + C(-58, 42, 24, a) + C(58, 42, 24, a),
  dog: (c, a = D) => P('M-80 80V0C-80 -20 -60 -25 -40 -25H30L40 -70L65 -45H95V-20L65 -5V80H40V35H-50V80Z', c) + L('M-80 -5C-105 -20 -105 -50 -95 -60', c, 12) + C(94, -38, 8, a),
  bed: (c, a = M, b = W) => R(-105, -60, 18, 140, c, 5) + R(-90, 5, 195, 45, c) + R(-80, -28, 62, 34, a, 14) + P('M-10 6C-10 -20 10 -26 40 -26H105V6Z', b) + R(92, 5, 14, 75, c, 5),
  coin: (c, a = W) => C(0, 0, 85, c) + C(0, 0, 66, 'none', `stroke="${a}" stroke-width="7"`),
  crane: (c, a = D) => R(-40, -90, 20, 185, c) + R(-85, -82, 190, 16, c) + L('M-30 -110L95 -78 M-30 -110L-80 -78', c, 6) + L('M70 -70V-10', c, 5) + R(48, -10, 44, 36, a) + R(-85, -66, 30, 26, c),
  wall: (c, a = D, n = 4) => seq(n, (r) => seq(3, (i) => R(-100 + i * 68 + (r % 2 ? -0 : 0), -80 + r * 42, r % 2 && i == 0 ? 30 : 62, 36, r == 1 && i == 1 ? a : c))).join(''),
  roller: (c, a = D) => R(-80, -80, 150, 56, a, 10) + L('M70 -52H95V-5H0V25', c, 11) + R(-14, 25, 28, 75, c, 10),
  fan: (c, a = D) => seq(3, (i) => `<g transform="rotate(${i * 120})">${P('M0 0C-45 -25 -45 -85 0 -95C30 -80 30 -30 0 0Z', c)}</g>`).join('') + C(0, 0, 16, a),
  fridge: (c, a = N) => R(-55, -100, 110, 200, c, 14) + L('M-55 -25H55', a, 6) + L('M-34 -65V-45 M-34 0V35', a, 9),
  pool: (c, a = M) => R(-105, -60, 210, 120, c, 12) + L('M-70 -15q18 -18 35 0t35 0t35 0 M-50 25q18 -18 35 0t35 0t35 0', a, 9),
  cat: (c, a = D) => P('M-55 90V-20L-55 -85L-22 -55H22L55 -85V-20V90Z', c) + C(-20, -18, 8, a) + C(20, -18, 8, a) + L('M55 80C100 80 100 30 88 10', c, 13),
  bell: (c, a = D) => P('M-70 50C-50 30 -50 0 -48 -20C-45 -60 -25 -75 0 -75C25 -75 45 -60 48 -20C50 0 50 30 70 50Z', c) + C(0, 66, 17, a),
  heart: (c) => P('M0 80C-90 20 -95 -20 -90 -40C-80 -80 -25 -80 0 -35C25 -80 80 -80 90 -40C95 -20 90 20 0 80Z', c),
  bulb: (c, a = D) => C(0, -25, 62, c) + R(-26, 32, 52, 22, a, 4) + R(-20, 60, 40, 18, a, 6),
  box: (c, a = D) => R(-85, -45, 170, 130, c) + R(-95, -70, 190, 36, c, 4) + R(-16, -70, 32, 155, a),
}

// ---------- parts
// what is marked on a background, and the plain thing beside it
const hot = (b) => b === D ? N : D, plain = (b) => dark(b) || b === M ? W : N, second = (b) => b === N ? T : b === T ? N : b === D ? W : b === M ? N : T
const tilt = (html, deg, cx = 540, cy = 740) => move(html, 0, 0, 1, deg, cx, cy)
const one = (l, name, salt = '') => l[hash(name + salt) % l.length]
// labels under or beside a drawing: all of one size, each on one line or on two that look like a pair (never one tiny word above a long one)
const labels = (t, max, w) => {
  const two = t.map((s) => { const h = halve(s).split('\n'), k = h.map((x) => wide(x)); return h.length > 1 && Math.min(...k) > Math.max(...k) * .42 ? h : [s] }), z = Math.min(...t.map((s, i) => Math.max(fitB([s], max, w), fitB(two[i], max, w))))
  return { z, l: t.map((s, i) => fitB([s], max, w) >= z ? [s] : two[i]) }
}
const tick = (x, y, c, w = 11) => L(`M${x - 20} ${y}L${x - 5} ${y + 17}L${x + 24} ${y - 22}`, c, w)
// a sheet of drawing paper: { bg, k words, q lines, a the marked thing }
const face = (b) => b === W || b === E ? { bg: N, k: W, s: M, q: '#1d4a60', a: D } : { bg: '#fdfdfb', k: N, s: T, q: '#d3dee3', a: D }
// where a list lies: a clipboard, a sheet held with red tape, or a phone behind the wall
const clip = (in_, f, r) => tilt(slab(110, 414, 860, 668, f.bg, 26) + in_(150, 480, 780, 580, f) + box(400, 380, 280, 78, 'border-radius:20px 20px 8px 8px;background:linear-gradient(180deg,#d4dee3,#7f97a3 55%,#b4c4cc);box-shadow:0 10px 18px rgba(2,13,20,.4)') + box(505, 394, 70, 32, `border-radius:16px;background:${f.bg}`), r)
const sheet = (in_, f, r) => tilt(box(104, 408, 872, 668, `background:${mix(f.bg, '#8fb6c8', .35)};transform:rotate(${-r * 2.2}deg);box-shadow:0 14px 30px rgba(2,13,20,.25)`) + box(100, 400, 880, 682, `background:linear-gradient(160deg,${mix(f.bg, '#ffffff', .06)},${f.bg} 60%,${mix(f.bg, '#020d14', .07)});box-shadow:0 26px 50px rgba(2,13,20,.36)`)
  + sv(L('M122 422H958V1060H122Z', f.q, 4)) + in_(160, 446, 760, 596, f) + box(440, 374, 200, 52, `background:${rgba(D, .92)};transform:rotate(-2deg);box-shadow:0 5px 10px rgba(2,13,20,.25)`), r)
const device = (in_, f) => box(118, 54, 844, 1500, 'border-radius:118px;background:linear-gradient(125deg,#8fa7b4,#13303f 20%,#3f6275 50%,#071c28 76%,#7d97a5);box-shadow:0 46px 80px rgba(2,13,20,.45)')
  + sv(R(110, 330, 10, 150, '#26475a', 5), R(960, 270, 10, 90, '#26475a', 5), R(960, 390, 10, 150, '#26475a', 5), R(130, 66, 820, 1476, '#03090d', 108), R(142, 78, 796, 1452, f.bg, 98), R(440, 104, 200, 46, f.bg === N ? '#1d4a60' : '#03090d', 23), [16, 24, 32].map((h, i) => R(806 + i * 15, 142 - h, 9, h, f.k, 3)), R(212, 118, 60, 26, 'none', 8, `stroke="${f.k}" stroke-width="4"`), R(218, 124, 38, 14, f.k, 3), R(275, 126, 5, 10, f.k, 2))
  + in_(186, 192, 708, 580, f) + box(142, 78, 796, 900, `border-radius:98px 98px 0 0;background:linear-gradient(118deg,rgba(255,255,255,${f.bg === N ? '.1' : '.3'}),rgba(255,255,255,0) 32%)`)
const host = (bg, name, head, foot, in_, kinds) => {
  const k = one(kinds, name, 'host'), f = face(bg), r = one([1.2, -1.2], name, 'r')
  return k === 'phone' ? stage(bg, name, head, foot, move(device(in_, bg === N ? face(N) : hash(name + 'lit') % 2 ? face(N) : face(W)), 0, 332), { v: 1, red: false }) : stage(bg, name, head, foot, k === 'clip' ? clip(in_, f, r) : sheet(in_, f, r), { allow: [0, 2] })
}

// ---------- formats
// a poll. Two slabs hang from a crane, or two wide boards, or two doors side by side. art = icon markup, one of each side
export const pick = (cat, name, bg, head, r, l, foot, idea, cap, cta, o = {}) => {
  const coin = r[1] === D || l[1] === D ? (bg === W || bg === E || [r[1], l[1]].includes(W) ? N : W) : D, or = (x, y) => slab(x - 52, y - 52, 104, 104, coin, 52, 10) + mid('או', x, y - 2, 60, ink(coin))
  const rope = bg === N ? M : dark(bg) ? W : N
  const crane = () => { const p = (s, x, y, deg) => tilt(sv(L(`M${x} 384V${y - 60} M${x - 150} ${y + 6}L${x} ${y - 62}L${x + 150} ${y + 6}`, rope, 7), C(x, y - 62, 14, D)) + slab(x - 218, y, 436, 1086 - y - (y > 480 ? 0 : 34), s[1], 16, 18) + bolt(x - 150, y + 24, 11) + bolt(x + 150, y + 24, 11) + solid(sv(G(x, y + 232, (s[3] || 1.75) * .98, s[2])), s[1], 9) + mid(s[0], x, y + 470, fitB([s[0]], 98, 370), ink(s[1])), deg, x, 384); return p(r, 766, 500, 1.1) + p(l, 314, 466, -1.3) + or(540, 760) }
  const boards = () => [[r, 392], [l, 752]].map(([s, y], i) => slab(80, y, 920, 324, s[1], 16, 18) + bolt(108, y + 28) + bolt(972, y + 28) + bolt(108, y + 296) + bolt(972, y + 296) + solid(sv(G(292, y + 162, (s[3] || 1.75) * .78, s[2])), s[1], 9) + tr(s[0], 150, Math.round(y + 162 - heavy(s[0], 132, 440) * .56), heavy(s[0], 132, 440), ink(s[1]), 700, 1.12)).join('') + or(540, 734)
  const same = [r[1], l[1]].includes(bg)
  return make(cat, name, bg, head, stage(bg, name, head, foot, (same ? boards : one([crane, crane, boards], name, 'pair'))(), { allow: [0, 1], red: false }), idea, cap, cta, o)
}
// a claim and three answers, as the buttons of a lift. No answer is marked: the caption gives it
export const quiz = (cat, name, bg, head, icon, foot, idea, cap, cta, o = {}) => {
  const p = plain(bg), A = ['נכון', 'לא נכון', 'תלוי'], a = hot(bg), q = (x, y, z, deg) => tilt(thick(mid('?', x, y, z, a, 700, 1), a, 5, 5), deg, x, y)
  const key = (t, x, y, w, h) => slab(x, y, w, h, p, h / 2, 16) + mid(t, x + w / 2, y + h / 2 - 3, Math.min(78, h * .5), ink(p))
  const panel = () => slab(556, 392, 444, 700, second(bg) === bg ? T : bg === M || !dark(bg) ? mix(M, '#ffffff', bg === M ? .35 : .1) : second(bg) === W ? '#7d0708' : second(bg), 34, 16) + bolt(588, 424) + bolt(968, 424) + bolt(588, 1060) + bolt(968, 1060) + A.map((t, i) => key(t, 602, 462 + i * 196, 352, 152)).join('') + contact(300, 1050, 400, .4) + solid(sv(G(300, 850, 1.85, icon)), bg) + q(300, 510, 300, -10)
  const row = () => contact(540, 862, 460, .42) + solid(sv(G(540, 636, 2.05, icon)), bg) + q(166, 620, 380, -14) + q(916, 640, 300, 12) + A.map((t, i) => key(t, 1000 - 292 - i * 314, 924, 292, 150)).join('')
  return make(cat, name, bg, head, stage(bg, name, head, foot, one([panel, row], name, 'quiz')(), { allow: [0, 1], red: false }), idea, cap, cta, o)
}
// words that fill the picture. a line may be plain, marked (=, a red board), struck out (~) or quiet (^)
export const say = (cat, name, bg, lines, foot, idea, cap, cta, o = {}) => {
  const t = lines.map((s) => s.replace(/^[=~^]/, '')), a = hot(bg), room = o.art ? 480 : 1000, end = lines.length - 1
  const z = lines.map((s, i) => heavy(t[i], s[0] === '^' ? 200 : 330, s[0] === '=' ? 810 : 916)), gap = (s) => s[0] === '=' ? 52 : 4, tail = (i) => lines[i + 1]?.[0] === '=' && lines[i][0] !== '=' ? /[קךןףץ,]/.test(t[i]) ? z[i] * .2 : 22 : 0, all = () => z.reduce((v, x, i) => v + x * .96 + gap(lines[i]) + tail(i), 0)
  while (all() > room) z.forEach((x, i) => { if (x === Math.max(...z)) z[i] = x - 4 })
  const air = Math.min(34, (room - all()) / (end + 3)); let y = Math.round(84 + (room - all() - air * end) * .45)
  const html = lines.map((s, i) => {
    const k = s[0], q = z[i], at = Math.round(y); y += q * .96 + gap(s) + tail(i) + air
    if (k === '=') { const w = Math.round(wide(t[i]) * q + 110), h = Math.round(q * .98 + 16), x = 1022 - w; return tilt(slab(x, at + 14, w, h, a, 10, 18) + bolt(x + 24, at + 38, 8) + bolt(x + w - 24, at + 38, 8) + mid(t[i], x + w / 2, at + 14 + h / 2, q, ink(a), 700, 1.06), i === end ? one([-1.8, 1.6, -1.2], name, 'r') : one([1, -1], name, 'r' + i), x + w / 2, at + q / 2) }
    const c = k === '^' ? lead(bg) : ink(bg)
    return tr(k === '~' ? `<s style="text-decoration-color:${a};text-decoration-thickness:${Math.round(q / 21)}px">${t[i]}</s>` : t[i], 80, at, q, c, 700, 1.06)
  }).join('')
  const h = o.head || t.join(' ')
  return make(cat, name, bg, h, paper(bg, name) + (o.art ? solid(o.art, bg) : '') + html + strip(bg, foot), idea, cap, cta, o)
}
// a list worth saving, on something that is really carried around the site
export const list = (cat, name, bg, head, items, foot, idea, cap, cta, o = {}) => {
  const mark = o.red ?? items.length - 1
  return make(cat, name, bg, head, host(bg, name, head, foot, (x, y, w, h, f) => {
    const st = h / items.length, z = fitB(items, 64, w - 112)
    return slab(x - 16, y + st * mark + 6, w + 32, st - 16, f.a, 14, 9) + sv(items.map((_, i) => { const cy = y + st * (i + .5), c = i === mark ? W : f.k; return [R(x + w - 58, cy - 27, 54, 54, 'none', 10, `stroke="${c}" stroke-width="6"`), i === mark ? tick(x + w - 30, cy - 2, c) : '', i < items.length - 1 && i !== mark && i + 1 !== mark ? L(`M${x} ${y + st * (i + 1)}H${x + w}`, f.q, 4) : ''] }))
      + items.map((t, i) => tr(t, 1080 - x - w + 88, Math.round(y + st * (i + .5) - z * .6), z, i === mark ? W : f.k, 700, 1.2)).join('')
  }, ['clip', 'sheet', 'sheet', 'phone']), idea, cap, cta, o)
}
// a chart is a building site: concrete columns with their iron still out, or timber boards. A joke says so in the footer
export const bars = (cat, name, bg, head, rows, foot, idea, cap, cta, o = {}) => {
  const n = rows.length, mark = o.red ?? n - 1, a = hot(bg), p = bg === N ? M : bg === T ? M : bg === D ? W : bg === M ? N : T, cw = 920 / n, { z, l } = labels(rows.map((r) => r[0]), 58, cw - 18)
  const columns = () => { const base = 968, bw = Math.min(190, cw - 50), iron = bg === N ? W : dark(bg) ? W : N; return solid(sv(rows.map(([, v], i) => { const h = Math.max(56, v * 4.9), X = 1000 - cw * (i + .5) - bw / 2, c = i === mark ? a : p; return [seq(4, (k) => R(X + bw * (.14 + k * .22), base - h - 46 - (k % 2) * 12, 8, 66, iron, 3)), P(`M${X + bw} ${base - h}l24 -18V${base - 18}L${X + bw} ${base}Z`, deep(c)), P(`M${X} ${base - h}l24 -18H${X + bw + 24}L${X + bw} ${base - h}Z`, mix(c, '#ffffff', .35)), R(X, base - h, bw, h, c), seq(Math.max(0, Math.floor((h - 30) / 104)), (r) => [R(X, base - h + 92 + r * 104, bw, 5, deep(c), 0, 'opacity=".45"'), C(X + bw * .24, base - h + 46 + r * 104, 7, deep(c), 'opacity=".6"'), C(X + bw * .76, base - h + 46 + r * 104, 7, deep(c), 'opacity=".6"')])] })), bg, 8) + sv(R(60, base, 960, 10, ink(bg), 3))
    + l.map((t, i) => tc(t.join('\n'), Math.round(1000 - cw * (i + .5)), base + 22, z, ink(bg), 700, 1.08)).join('') }
  const boards = () => { const st = 716 / n, h = Math.min(82, st - 96); return rows.map(([t, v], i) => { const w = Math.max(80, 9.2 * v), y = Math.round(388 + st * i), c = i === mark ? a : p; return tr(t, 80, y, Math.min(58, st * .36), ink(bg), 700, 1.1) + slab(1000 - w, y + Math.min(68, st * .42), w, h, c, 6, 14) + bolt(976, y + Math.min(68, st * .42) + h / 2, 9) + (w > 160 ? bolt(1000 - w + 24, y + Math.min(68, st * .42) + h / 2, 9) : '') }).join('') }
  const ok = z >= 46
  return make(cat, name, bg, head, stage(bg, name, head, foot, (ok && hash(name + 'bars') % 4 ? columns : boards)(), { allow: [0, 1], red: false }), idea, cap, cta, o)
}
// a pie with thickness, its marked slice pulled out: [label, percent, colour]
export const pie = (cat, name, bg, head, parts, foot, idea, cap, cta, o = {}) => {
  let a = -Math.PI / 2; const X = 330, Y = 700, r = 262, KY = .86, big = Math.max(0, parts.findIndex((p) => p[2] === D)) || parts.length - 1, S = Math.sin, K = Math.cos
  const cut = parts.map(([, v, c], i) => { const e = a + v / 100 * Math.PI * 2, m = (a + e) / 2, f = i === big ? 34 : 0, x = X + f * K(m), y = Y + f * S(m) * KY, pt = (t) => `${(x + r * K(t)).toFixed(1)} ${(y + r * S(t) * KY).toFixed(1)}`, d = `M${x.toFixed(1)} ${y.toFixed(1)}L${pt(a)}A${r} ${(r * KY).toFixed(1)} 0 ${v > 50 ? 1 : 0} 1 ${pt(e)}Z`; a = e; return [d, c === bg ? second(bg) : c] })
  const st = 560 / parts.length, { z, l } = labels(parts.map((p) => p[0]), 60, 304)
  const html = contact(X, Y + 296, 620, .5) + sv(seq(8, (i) => cut.map(([d, c]) => `<g transform="translate(0 ${64 - i * 8})">${P(d, deep(c))}</g>`)), cut.map(([d, c]) => P(d, c, 'stroke="rgba(255,255,255,.4)" stroke-width="3"')))
    + parts.map((_, i) => slab(936, 470 + st * i, 64, 64, cut[i][1], 12, 9) + tr(l[i].join('\n'), 170, Math.round(470 + st * i + 32 - l[i].length * z * .56), z, ink(bg), 700, 1.1)).join('')
  return make(cat, name, bg, head, stage(bg, name, head, foot, html, { allow: [0, 1], red: false }), idea, cap, cta, o)
}
// a chat: ['a' the one on the right | 'b', text], open on the wall or in a phone
export const chat = (cat, name, bg, head, msgs, foot, idea, cap, cta, o = {}) => {
  const talk = (x, y, w, h, f, open) => {
    // a message stands on one line when it fits, so the letters can grow. Only the last one of a speaker has a tail, as in a real chat
    const n = msgs.length, last = (i) => i === n - 1 || msgs[i + 1][0] !== msgs[i][0], gap = (i) => i === n - 1 ? 0 : last(i) ? 25 : 12, pad = (open ? .72 : .62) - (n > 5 ? .1 : 0), side = open ? 84 : 68
    const cut = (z) => msgs.map(([, t]) => { const s = t.replace(/\n/g, ' '); return wide(s) * z + side <= w * .88 ? [s] : t.split('\n') }), tall = (z) => cut(z).reduce((v, l, i) => v + z * (l.length * 1.12 + pad) + gap(i), 0)
    let z = open ? 72 : 60; while (tall(z) > h || cut(z).flat().some((l) => wide(l) * z + side > w)) z--
    const ls = cut(z), air = Math.min(16, (h - tall(z)) / n); let at = Math.round(y + (open ? 0 : 4))
    return msgs.map(([k], i) => { const me = k === 'a', c = me ? (open ? (bg === D ? N : dark(bg) ? D : T) : f.bg === N ? D : T) : open ? (dark(bg) || bg === M ? W : N) : f.bg === N ? '#1d4a60' : '#d3dee3', bw = Math.max(open ? 150 : 124, Math.round(Math.max(...ls[i].map((l) => wide(l))) * z + side)), bh = Math.round(z * (ls[i].length * 1.12 + pad)), X = me ? x + w - bw : x, dz = open ? 11 : 6
      const out = slab(X, at, bw, bh, c, Math.min(40, bh / 2), dz) + (last(i) ? sv(P(me ? `M${X + bw - 62} ${at + bh - 8}h46q-2 24 11 32q-40 -2 -64 -28Z` : `M${X + 62} ${at + bh - 8}h-46q2 24 -11 32q40 -2 64 -28Z`, c)) : '') + mid(ls[i].join('\n'), X + bw / 2, at + bh / 2 - 2, z, c === '#d3dee3' ? N : c === '#1d4a60' ? W : ink(c)); at = Math.round(at + bh + gap(i) + air); return out }).join('')
  }
  const html = one([1, 0, 0], name, 'host') ? stage(bg, name, head, foot, talk(80, 392, 920, 690, face(bg), 1), { allow: [0, 1], red: false }) : stage(bg, name, head, foot, move(device((x, y, w, h, f) => talk(x, y, w, h - 10, f, 0), face(hash(name + 'lit') % 2 && bg !== N ? N : W)), 0, 332), { v: 1, red: false })
  return make(cat, name, bg, head, html, idea, cap, cta, o)
}
// what they say | what it means: two boards joined by an arrow
export const says = (cat, name, bg, head, cols, rows, foot, idea, cap, cta, o = {}) => {
  const mark = o.red ?? rows.length - 1, z = fitB(rows.flat(), 62, 400), A = plain(bg), p = bg === N ? T : bg === T ? N : bg === D ? N : T, a = bg === D ? '#5f0405' : D, st = 632 / rows.length
  const html = tc(cols[0], 776, 382, 58, lead(bg)) + tc(cols[1], 306, 382, 58, lead(bg)) + rows.map(([x, m], i) => { const y = 464 + st * i, h = st - 30, c = i === mark ? a : p, Y = y + h / 2; return slab(80, y, 530, h, c, 12) + slab(552, y, 448, h, A, 12) + sv(P(`M556 ${Y - 24}L524 ${Y}L556 ${Y + 24}Z`, A)) + mid(x, 778, Y - 2, z, ink(A)) + mid(m, 304, Y - 2, z, W) }).join('')
  return make(cat, name, bg, head, stage(bg, name, head, foot, html, { allow: [0, 1], red: false }), idea, cap, cta, o)
}
// one number: cast and measured like a wall, or on the plate of a house
export const num = (cat, name, bg, n, unit, head, foot, idea, cap, cta, o = {}) => {
  const a = dark(bg) ? W : o.nc && o.nc !== bg ? o.nc : D, uz = fitB([unit], 66, 900), z = Math.min(610, Math.floor(880 / wide(n))), w = wide(n) * z
  const cast = () => contact(540, 940, w * 1.05, .5) + thick(tc(n, 540, Math.round(676 - z * .5), z, a, 700, 1), a, 7, 6, a === W ? (bg === N ? '#2c6a86' : bg === T ? N : '#5f0405') : deep(a)) + measure(Math.round(540 - w / 2), n.includes(',') ? 988 : 966, Math.round(w), soft(bg)) + mid(unit, 540, 1050, uz, ink(bg))
  const plate = () => { const q = Math.min(460, Math.floor(560 / wide(n))), c = plain(bg), k = c === W ? D : W; return tilt(slab(180, 396, 720, 550, c, 40, 22) + box(206, 422, 668, 498, `border-radius:24px;border:9px solid ${k};box-sizing:border-box`) + [[254, 470], [826, 470], [254, 872], [826, 872]].map(([x, y]) => bolt(x, y, 13)).join('') + tc(n, 540, Math.round(674 - q * .5), q, k, 700, 1), one([-2, 1.6], name, 'r'), 540, 670) + mid(unit, 540, 1042, uz, ink(bg)) }
  return make(cat, name, bg, head, stage(bg, name, head, foot, (o.art ? sv(o.art) : '') + (n.length < 5 && hash(name + 'num') % 2 ? plate : cast)(), { allow: [0, 1, 2], red: false }), idea, cap, cta, o)
}
export { N, T, M, E, W, D, R, C, P, L, sv, seq, tr, tc, tl, post }
