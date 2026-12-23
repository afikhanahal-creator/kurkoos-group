// The formats of the "opinion" series (d.mjs, e.mjs, f.mjs): polls, true or false, opinions, checklists, charts, chats, puzzles, translations, numbers.
// Everything is drawn from the same helpers as the rest of the stack, so every layer stays editable.
import { N, T, M, E, W, D, dark, R, C, P, L, sv, seq, tr, tc, tl, post } from './lib.mjs'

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

// ---------- formats
// the one marked thing of a post: brand red (navy on red). glow(f) draws f with the mark in another colour, used for the green posts of Afik
let HI = null
export const glow = (c, f) => { HI = c; try { return f() } finally { HI = null } }
export const hi_ = (bg, d = D) => HI || (bg === D ? N : d), on_ = (c) => dark(c) ? W : N
const fit = (l, max, w = 900) => Math.min(max, Math.floor(w / (Math.max(...l.map((s) => s.length)) * 0.45)))
// two halves: a poll. art = icon markup, one of each side
export const pick = (cat, name, bg, head, r, l, foot, idea, cap, cta, o = {}) => {
  const y = 450, h = 620, ink = (b) => dark(b) ? W : N
  return post(cat, name, bg, head, foot, sv(R(545, y, 455, h, r[1], 28), R(80, y, 455, h, l[1], 28), G(772, 710, r[3] || 1.75, r[2]), G(307, 710, l[3] || 1.75, l[2]))
    + tc(r[0], 772, 950, fit([r[0]], 62, 400), ink(r[1])) + tc(l[0], 307, 950, fit([l[0]], 62, 400), ink(l[1])), idea, cap, cta, o)
}
// a claim and three answers. The caption gives the answer
export const quiz = (cat, name, bg, head, icon, foot, idea, cap, cta, o = {}, hi = 1) => {
  const dk = dark(bg), a = dk ? W : N, box = (t, i) => R(560, 520 + i * 180, 440, 140, i == hi ? hi_(bg) : dk ? W : N, 70)
  return post(cat, name, bg, head, foot, sv(seq(3, (i) => box('', i)), G(285, 770, 1.85, icon))
    + ['נכון', 'לא נכון', 'תלוי'].map((t, i) => tc(t, 780, 555 + i * 180, 62, i == hi ? on_(hi_(bg)) : dk ? N : W)).join(''), idea, cap, cta, o)
}
// big type. a line may be plain, marked (=), struck out (~) or quiet (^)
export const say = (cat, name, bg, lines, foot, idea, cap, cta, o = {}) => {
  const t = lines.map((s) => s.replace(/^[=~^]/, '')), z = o.z || fit(t, 200), dk = dark(bg), c = dk ? W : N, q = dk ? (bg === N ? M : W) : T
  let y = o.y || 120
  const html = lines.map((s, i) => {
    const k = s[0], w = Math.round(z * 1.16), at = y; y += w + (k === '=' ? 26 : 0)
    const st = k === '=' ? `padding:0 26px;background:${hi_(bg)};color:${on_(hi_(bg))};` : k === '~' ? `color:${q};text-decoration:line-through;text-decoration-color:${hi_(bg)};text-decoration-thickness:${Math.round(z / 9)}px;` : k === '^' ? `color:${q};font-weight:300;` : `color:${c};`
    return `<div style="position:absolute;right:${k === '=' ? 62 : 80}px;top:${at}px;font-size:${z}px;line-height:1.12;font-weight:700;letter-spacing:-.02em;white-space:pre;text-align:right;${st}">${t[i]}</div>`
  }).join('')
  return post(cat, name, bg, (o.head || t.join(' ')), foot, (o.art || '') + html, idea, cap, cta, { ...o, nohead: 1 })
}
// a list worth saving
export const list = (cat, name, bg, head, items, foot, idea, cap, cta, o = {}) => {
  const card = dark(bg) || bg === M ? W : N, ink = card === N ? W : N, h = 640, y = 440, step = (h - 40) / items.length, z = Math.min(50, fit(items, 50, 760))
  return post(cat, name, bg, head, foot, sv(R(80, y, 920, h, card, 24), items.map((s, i) => [
    C(925, y + 20 + step * (i + 0.5), 25, i === (o.red ?? items.length - 1) ? HI || D : 'none', `stroke="${i === (o.red ?? items.length - 1) ? HI || D : ink}" stroke-width="6"`),
    i < items.length - 1 ? L(`M130 ${y + 20 + step * (i + 1)}H950`, card === N ? T : E, 4) : '']))
    + items.map((s, i) => tr(s, 210, Math.round(y + 20 + step * (i + 0.5) - z * 0.6), z, ink, 700, 1.2)).join(''), idea, cap, cta, o)
}
// bars from the right, honest about being a joke in the footer
export const bars = (cat, name, bg, head, rows, foot, idea, cap, cta, o = {}) => {
  const step = 620 / rows.length, dk = dark(bg), ink = dk ? W : N, col = dk ? [M, W, M, W, M] : [N, T, N, T, N]
  return post(cat, name, bg, head, foot, sv(rows.map(([, v], i) => R(1000 - 9.2 * v, 440 + i * step + 58, 9.2 * v, step - 82, i === (o.red ?? rows.length - 1) ? hi_(bg) : col[i % 5], 8)))
    + rows.map(([t], i) => tr(t, 80, Math.round(440 + i * step + 4), 42, ink, 700, 1.1)).join(''), idea, cap, cta, o)
}
// a pie: [label, percent, colour], labels under it as a legend
export const pie = (cat, name, bg, head, parts, foot, idea, cap, cta, o = {}) => {
  let a = -Math.PI / 2; const ink = dark(bg) ? W : N, X = 310, Y = 750, r = 230
  const arcs = parts.map(([, v, c]) => { const b = a + v / 100 * Math.PI * 2, d = `M${X} ${Y}L${(X + r * Math.cos(a)).toFixed(1)} ${(Y + r * Math.sin(a)).toFixed(1)}A${r} ${r} 0 ${v > 50 ? 1 : 0} 1 ${(X + r * Math.cos(b)).toFixed(1)} ${(Y + r * Math.sin(b)).toFixed(1)}Z`; a = b; return P(d, c === D && HI || c, `stroke="${bg}" stroke-width="6"`) })
  const st = 440 / parts.length, y0 = 540
  return post(cat, name, bg, head, foot, sv(arcs, parts.map(([, , c], i) => R(960, y0 + i * st, 40, 40, c === D && HI || c, 6))) + parts.map(([t], i) => tr(t, 140, Math.round(y0 + i * st - 4), fit(parts.map((p) => p[0]), 44, 380), ink, 700, 1.15)).join(''), idea, cap, cta, o)
}
// a chat: ['a' the one on the right | 'b', text]
export const chat = (cat, name, bg, head, msgs, foot, idea, cap, cta, o = {}) => {
  const dk = dark(bg), mine = bg === D ? N : dk ? M : T, his = dk ? W : bg === M ? W : N
  // the whole chat has to end above the logo
  const tall = (q) => msgs.reduce((v, [, x]) => v + x.split('\n').length * q * 1.2 + q * 1.75, 0)
  let z = 50; while (tall(z) > 680) z--
  let y = 430; const s = [], t = []
  for (const [k, x] of msgs) { const last = x === msgs.at(-1)[1] && HI
    const ls = x.split('\n'), w = Math.min(860, Math.max(...ls.map((q) => q.length)) * z * 0.47 + 90), h = ls.length * z * 1.2 + z * 1.2, a = k === 'a', f = last || (a ? mine : his), X = a ? 1000 - w : 80
    s.push(R(X, y, w, h, f, 34), R(a ? 960 : 80, y, 40, 40, f, 6)); t.push(tc(x, X + w / 2, Math.round(y + z * 0.56), z, dark(f) ? W : N, 700, 1.2)); y += h + z * 0.55
  }
  return post(cat, name, bg, head, foot, sv(s) + t.join(''), idea, cap, cta, o)
}
// what they say | what it means
export const says = (cat, name, bg, head, cols, rows, foot, idea, cap, cta, o = {}) => {
  const dk = dark(bg), step = 540 / rows.length, a = dk ? W : N, b = dk ? N : W, z = fit(rows.flat(), 42, 380)
  return post(cat, name, bg, head, foot, sv(rows.map((_, i) => [R(548, 530 + i * step, 452, step - 18, a, 14), R(80, 530 + i * step, 452, step - 18, i === (o.red ?? rows.length - 1) ? hi_(bg) : bg === M ? T : dk && bg === N ? T : bg === T ? N : bg === D ? T : T, 14)]))
    + tc(cols[0], 774, 462, 40, dk ? W : N, 400) + tc(cols[1], 306, 462, 40, dk ? W : N, 400)
    + rows.map(([x, w], i) => { const m = Math.round(530 + i * step + (step - 18) / 2 - z * 0.58); return tc(x, 774, m, z, b, 700, 1.16) + tc(w, 306, m, z, i === (o.red ?? rows.length - 1) ? on_(hi_(bg)) : W, 700, 1.16) }).join(''), idea, cap, cta, o)
}
// one number that fills the picture
export const num = (cat, name, bg, n, unit, head, foot, idea, cap, cta, o = {}) => {
  const dk = dark(bg), z = Math.min(520, Math.floor(900 / (n.length * 0.5)))
  return post(cat, name, bg, head, foot, (o.art || '') + tc(n, 540, Math.round(700 - z * 0.52), z, o.nc || (dk ? HI || W : D), 700, 1) + tc(unit, 540, Math.round(715 + z * 0.4 + (o.uy || 0)), 60, dk ? (bg === N ? M : W) : N, 400), idea, cap, cta, o)
}
export { N, T, M, E, W, D, R, C, P, L, sv, seq, tr, tc, tl, post }
