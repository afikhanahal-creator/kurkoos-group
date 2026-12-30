// The posts of Kurkoos with the character of Shlomi (shlomi.mjs): the developer, the contractor and the supervisor.
// The pictures are the approved character only (kurkoos-animation-studio, character bible): sh_<scene> is a whole scene of 1440x810, sh_c_<pose> is cut out of its background.
// He is a real person: the words are always about him or about the work, never a quote of his.
import { N, T, M, E, W, D, dark, R, C, P, L, sv, tr, tc } from './lib.mjs'
import { hash, box, ink, deep, soft, wide, fit, heavy, title, strip, paper, slab, bolt, mid, rgba, mix, contact, wall, move } from './kit.mjs'
import { make } from './post.mjs'

export const ROLE = { dev: ['היזם', 'שוק', '#קבוצת_קורקוס #יזמות #נדלן #השרון'], con: ['הקבלן', 'תהליך', '#קבוצת_קורקוס #קבלן_מפתח #בונים_בית #השרון'], sup: ['המפקח', 'סמכות', '#קבוצת_קורקוס #פיקוח_בנייה #בונים_בית #השרון'] }
const pic = (k, x, y, w, h, pos = '50% 50%', css = '') => box(x, y, w, h, `background:url(i/sh_${k}.webp) ${pos}/cover;${css}`)
const man = (k, cx, foot, h, flip) => `<img src="i/sh_c_${k}.webp" alt="שלומי" style="position:absolute;left:${cx}px;top:${foot - h}px;height:${h}px;max-width:none;transform:translateX(-50%)${flip ? ' scaleX(-1)' : ''};filter:drop-shadow(0px 14px 26px rgba(2,13,20,.38))">`
// the tag he wears on every post, so the three jobs are told apart in the feed
const plate = (role, x, y) => { const s = 'שלומי, ' + ROLE[role][0], w = Math.round(wide(s) * 38 + 86); return slab(x, y, w, 68, W, 12, 7) + sv(C(x + w - 32, y + 34, 9, D)) + `<div style="position:absolute;left:${x}px;width:${w - 54}px;top:${y + 12}px;text-align:right;font-size:38px;line-height:1.1;font-weight:700;color:${N};letter-spacing:-.02em;white-space:pre;">${s}</div>` }
const red = (y) => box(0, y, 1080, 8, `background:${D}`)
const base = (b, name) => wall(b, hash(name + 'red') % 3 === 0)
// a floor of colour he stands behind, with the closing words on it
const floor = (y, c) => box(0, y, 1080, 1350 - y, `background:${c};box-shadow:0 -14px 40px rgba(2,13,20,.34)`) + box(0, y, 1080, 4, 'background:rgba(255,255,255,.22)')

export const form = {
  // a whole scene. v 0: the picture above and the words on a wall. 1: the words above. 2: a print taped to the drawing. 3: through a lens
  scene: (b, name, role, head, foot, k, o) => {
    const v = o.v ?? hash(name + 'scene') % 3, c = base(b, name), pos = o.pos || '50% 50%'
    if (v === 0) return pic(k, 0, 0, 1080, 800, pos) + red(800) + box(0, 808, 1080, 542, `background:${c}`) + title(head, c, 846, 158).html + strip(c, foot) + plate(role, 56, 700)
    if (v === 1) return box(0, 0, 1080, 408, `background:${c}`) + title(head, c, 60, 158).html + red(400) + pic(k, 0, 408, 1080, 712, pos) + box(0, 1120, 1080, 230, `background:${b}`) + strip(b, foot, 0) + plate(role, 56, 1020)
    if (v === 3) return paper(b, name) + title(head, b).html + contact(540, 1108, 560, .4) + box(182, 384, 716, 716, `border-radius:50%;background:linear-gradient(145deg,${mix(M, '#ffffff', .7)},${T} 60%,${N});box-shadow:0 26px 50px rgba(2,13,20,.4)`) + pic(k, 212, 414, 656, 656, pos, 'border-radius:50%;box-shadow:inset 0 0 60px rgba(2,13,20,.5);') + strip(b, foot) + plate(role, 396, 1030)
    const d = hash(name) % 2 ? 1.6 : -1.6
    return paper(b, name) + title(head, b).html + move(box(70, 404, 940, 676, 'background:#fdfdfb;box-shadow:0 26px 54px rgba(2,13,20,.4)') + pic(k, 96, 430, 888, 580, pos) + box(430, 376, 220, 56, `background:${rgba(D, .92)};transform:rotate(-2deg);box-shadow:0 5px 10px rgba(2,13,20,.25)`), 0, 0, 1, d, 540, 740) + strip(b, foot) + plate(role, 120, 996)
  },
  // three moments of one scene. v 0: one under the other, each with its words. 1: two small ones, and the last one large
  film: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), side = hash(name + 'side') % 2, v = o.v ?? hash(name + 'film') % 2, pos = o.pos || '50% 30%'
    if (v) {
      const tag = (s, x, y, on) => { const z = on ? 60 : 42, w = Math.round(wide(s) * z + (on ? 72 : 48)), h = on ? 96 : 66; return slab(x - w, y, w, h, on ? D : W, 12, 8) + mid(s, x - w / 2, y + h / 2 - 2, z, on ? W : N) }
      const cell = (n, x, y, w, h) => box(x, y, w, h, 'border-radius:16px;box-shadow:0 18px 34px rgba(2,13,20,.32)') + pic(k + n, x, y, w, h, pos, `border-radius:16px;box-shadow:inset 0 0 0 4px ${W};`)
      return paper(b, name) + title(head, b, 66, 150).html + cell(0, 550, 348, 450, 250) + cell(1, 80, 348, 450, 250) + cell(2, 80, 618, 920, 484) + tag(o.say[0], 982, 366) + tag(o.say[1], 512, 366) + tag(o.say[2], 972, 984, 1) + strip(b, foot) + plate(role, 108, 1012)
    }
    const z = fit(o.say, 62, 340)
    return paper(b, name) + title(head, b, 66, 150).html + o.say.map((s, i) => { const y = 344 + i * 242, on = i === 2; return slab(80, y, 920, 222, on ? c : dark(b) ? W : '#fdfdfb', 14, 9) + pic(k + i, side ? 80 : 528, y, 472, 222, pos, `border-radius:${side ? '14px 0 0 14px' : '0 14px 14px 0'};`) + mid(s, side ? 776 : 304, y + 109, z, on ? ink(c) : N, on ? 700 : 400, 1.14) }).join('') + strip(b, foot) + plate(role, side ? 104 : 552, 1026)
  },
  // he stands behind a wall that carries the headline. tags hang beside him
  cover: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), H = o.h || 740, t = o.tags || [], side = o.x || (t.length ? 330 : 540)
    const z = t.length ? fit(t, 54, 330) : 0
    return paper(b, name) + sv(C(side, 560, 380, dark(b) ? T : W, 'opacity=".55"')) + man(k, side, o.foot || 860, H, o.flip) + t.map((s, i) => { const y = 176 + i * (t.length > 3 ? 158 : 196); return slab(610, y, 390, 118, i === (o.hot ?? -1) ? D : W, 12, 10) + bolt(972, y + 59, 9) + mid(s, 790, y + 57, z, i === (o.hot ?? -1) ? W : N) }).join('') + floor(850, c) + title(head, c, 884, 156).html + strip(c, foot) + plate(role, 56, 764)
  },
  // a clipboard with a list, and he is beside it
  list: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), it = o.items, st = 610 / it.length, z = fit(it, 54, 400)
    return paper(b, name) + title(head, b, 66, 156).html + slab(470, 372, 540, 712, '#fdfdfb', 22, 14) + box(640, 342, 200, 62, 'border-radius:16px 16px 8px 8px;background:linear-gradient(180deg,#d4dee3,#7f97a3 55%,#b4c4cc);box-shadow:0 8px 14px rgba(2,13,20,.35)')
      + sv(it.map((_, i) => { const y = 430 + st * (i + .5); return [R(930, y - 24, 48, 48, 'none', 9, `stroke="${T}" stroke-width="5"`), i < (o.done ?? it.length) ? L(`M938 ${y}L950 ${y + 14}L974 ${y - 18}`, D, 9) : '', i ? L(`M560 ${430 + st * i}H978`, '#d3dee3', 3) : ''] })) + it.map((s, i) => tr(s, 170, Math.round(430 + st * (i + .5) - z * .6), z, N, 400, 1.2)).join('')
      + man(k, o.x || 262, 1124, o.h || 690, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // two boards and he is between them
  two: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), z = Math.min(...o.pair.map((s) => fit(s.split('\n'), 84, 300))), side = b === D ? W : D, q = b === W || b === E ? T : W
    return paper(b, name) + title(head, b, 66, 156).html + [[o.pair[0], 556, q], [o.pair[1], 84, side]].map(([s, x, f]) => slab(x, 380, 440, 520, f, 16, 16) + bolt(x + 28, 408) + bolt(x + 412, 408) + mid(s, x + (x > 300 ? 262 : 178), 516, z, ink(f), 700, 1.06)).join('') + man(k, 540, 1124, o.h || 620, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // one large number, and he is beside it
  num: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), f = b === D ? W : dark(b) ? M : D, z = Math.min(520, heavy(o.n, 520, 520))
    return paper(b, name) + title(head, b, 66, 156).html + `<div style="text-shadow:0 6px 0 ${mix(f, '#020d14', .4)},0 12px 0 ${mix(f, '#020d14', .4)},0 34px 50px rgba(2,13,20,.35)">${tc(o.n, 735, Math.round(660 - z * .56), z, f, 700, 1)}</div>` + mid(o.unit, 735, 660 + z * .48 + 34, fit(o.unit.split('\n'), 64, 480), ink(b), 400, 1.15) + man(k, 270, 1124, o.h || 700, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // a guide on the site: the question, three things that are in it, and he is reading or explaining beside them
  article: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), z = fit(o.items, 52, 450)
    return paper(b, name) + slab(34, 56, 1012, 1010, '#fdfdfb', 20, 14) + box(34, 56, 1012, 14, `background:${D};border-radius:20px 20px 0 0`) + mid('כתבה באתר', 890, 122, 34, D, 700) + sv(L('M110 124H770', '#c9d6dd', 3)) + title(head, W, 164, 150).html
      + sv(o.items.map((_, i) => { const y = 548 + i * 156; return [C(948, y, 30, i === 1 ? D : T), i ? L(`M948 ${y - 122}V${y - 36}`, '#c9d6dd', 5) : ''] })) + o.items.map((s, i) => mid(String(i + 1), 948, 546 + i * 156, 38, W) + tr(s, 184, Math.round(548 + i * 156 - z * .62 * s.split('\n').length), z, N, 400, 1.14)).join('')
      + man(k, o.x || 270, 1124, o.h || 640, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // close: he fills the lower half, and the words are above
  big: (b, name, role, head, foot, k, o) => {
    const c = base(b, name)
    return paper(b, name) + sv(C(o.x || 540, 860, 470, dark(b) ? T : W, 'opacity=".5"')) + title(head, b, 62, 168).html + man(k, o.x || 540, o.foot || 1330, o.h || 940, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // what people say, in a bubble, and under it what is checked
  myth: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), z = fit(o.say.split('\n'), 74, 500), f = b === D ? W : dark(b) ? W : N
    return paper(b, name) + man(k, o.x || 262, o.foot || 870, o.h || 640, o.flip) + slab(446, 96, 574, 470, f, 40, 14) + sv(P('M500 540L430 660L620 556Z', deep(f)), P('M500 526L430 646L620 542Z', f)) + mid('שומעים הרבה', 733, 168, 40, f === N ? M : D, 700) + mid(o.say, 733, 344, z, ink(f), 700, 1.14)
      + floor(850, c) + title(head, c, 884, 156).html + strip(c, foot) + plate(role, 56, 764)
  },
  // a word of the trade and what it means, on a card he stands behind
  term: (b, name, role, head, foot, k, o) => {
    const c = b === W || b === E || b === M ? N : W, zw = Math.min(180, heavy(o.word, 180, 820)), l = o.mean.split('\n'), z = fit(l, 52, 820)
    return paper(b, name) + sv(C(o.x || 380, 440, 350, dark(b) ? T : W, 'opacity=".55"')) + man(k, o.x || 380, 700, o.h || 610, o.flip) + slab(690, 120, 310, 92, D, 14, 9) + mid('מילון הבנייה', 845, 164, 44, W) + slab(60, 660, 960, 426, c, 24, 16) + bolt(100, 700) + bolt(980, 700) + tr(o.word, 130, 690, zw, ink(c), 700, 1.06) + sv(R(130, Math.round(706 + zw * 1.06), 820, 5, D)) + tr(o.mean, 130, Math.round(728 + zw * 1.06), z, ink(c), 400, 1.18) + strip(b, foot, 0) + plate(role, 100, 592)
  },
  // a choice: the reader answers with a letter
  poll: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), z = fit(o.items, 58, 370), st = o.items.length > 2 ? 232 : 300, q = o.items.length > 2 ? 184 : 220
    return paper(b, name) + title(head, b, 62, 160).html + o.items.map((s, i) => { const y = 392 + i * st, f = [W, b === T ? N : T, b === D ? N : D][i], x = 470 - i % 2 * 24; return slab(x, y, 540, q, f, 30, 13) + sv(C(x + 460, y + q / 2, 52, ink(f) === W ? W : N)) + mid('אבג'[i], x + 460, y + q / 2 - 3, 64, ink(f) === W ? f : W) + mid(s, x + 205, y + q / 2 - 2, z, ink(f), 700, 1.12) }).join('') + man(k, o.x || 250, 1124, o.h || 680, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // a board he points at: an order of things, one leading to the next
  board: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), f = b === N ? T : N, n = o.items.length, st = 620 / n, z = fit(o.items, 58, 400)
    return paper(b, name) + title(head, b, 62, 156).html + sv(L('M560 1040L500 1120M920 1040L980 1120', '#8a6a4a', 16)) + slab(440, 372, 580, 690, W, 16, 14) + box(462, 394, 536, 646, `background:${f};border-radius:6px;box-shadow:inset 0 0 50px rgba(2,13,20,.45)`)
      + sv(o.items.map((_, i) => { const y = 407 + st * (i + .5); return i < n - 1 ? L(`M928 ${y + 44}V${y + st - 50}M914 ${y + st - 66}L928 ${y + st - 50}L942 ${y + st - 66}`, M, 5) : '' }), o.items.map((_, i) => C(928, 407 + st * (i + .5), 38, i === n - 1 ? D : W))) + o.items.map((s, i) => mid(String(i + 1), 928, 405 + st * (i + .5), 46, i === n - 1 ? W : N) + tr(s, 210, Math.round(407 + st * (i + .5) - z * .6 * s.split('\n').length), z, W, 400, 1.18)).join('')
      + man(k, o.x || 236, 1124, o.h || 690, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // a phone with the messages everybody gets
  phone: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), z = fit(o.items.flatMap((s) => s.split('\n')), 46, 350); let y = 494
    return paper(b, name) + title(head, b, 62, 156).html + box(510, 356, 490, 900, 'border-radius:62px;background:linear-gradient(145deg,#3a4a54,#0b151b 40%,#1d2a32);box-shadow:0 26px 50px rgba(2,13,20,.45),inset 0 0 0 3px #6d7f8a') + box(526, 372, 458, 880, 'border-radius:48px;background:#e3ebef') + box(680, 388, 150, 32, 'border-radius:16px;background:#0b151b') + mid(o.who, 755, 450, 34, N, 700)
      + o.items.map((s, i) => { const n = s.split('\n').length, h = Math.round(n * z * 1.14 + 44), w = Math.min(424, Math.round(Math.max(...s.split('\n').map((t) => wide(t))) * z + 56)), on = i === o.items.length - 1, at = y; y += h + 20; return box(on ? 544 : 966 - w, at, w, h, `border-radius:24px;background:${on ? T : W};box-shadow:0 5px 12px rgba(2,13,20,.18)`) + mid(s, (on ? 544 : 966 - w) + w / 2, at + h / 2 - 2, z, on ? W : N, 400, 1.14) }).join('')
      + man(k, o.x || 262, 1124, o.h || 700, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
  // a poster of words: every line as wide as the column, and he stands beside it
  stack: (b, name, role, head, foot, k, o) => {
    const c = base(b, name), side = b === D ? N : b === N ? D : b === T ? N : T; let y = 84
    const zs = o.lines.map((s) => heavy(s, 250, 520)), sum = zs.reduce((a, v) => a + v * 1.04, 0), g = Math.min(1, 960 / sum)
    return paper(b, name) + box(0, 0, 410, 1130, `background:linear-gradient(180deg,${mix(side, '#ffffff', .1)},${side});box-shadow:12px 0 34px rgba(2,13,20,.3)`) + o.lines.map((s, i) => { const z = Math.floor(zs[i] * g), at = y; y += z * 1.04 + (960 - sum * g) / o.lines.length; return tr(s, 70, Math.round(at), z, i === (o.hot ?? o.lines.length - 1) ? (dark(b) ? W : D) : i % 2 ? soft(b) : ink(b), 700, 1.04) }).join('') + man(k, o.x || 214, 1124, o.h || 850, o.flip) + floor(1116, c) + strip(c, foot, 0) + plate(role, 56, 1028)
  },
}
export const shlomi = (role, name, bg, kind, head, foot, k, idea, cap, cta, o = {}) => make(ROLE[role][1], name, bg, head, form[kind](bg, name, role, head, foot, k, o), idea, cap, cta, { tags: ROLE[role][2], ...(o.chk ? { chk: o.chk } : {}), ...(o.guide ? { guide: o.guide } : {}) })
