// The posts of Kurkoos with the character of Shlomi (shlomi.mjs): the developer, the contractor and the supervisor.
// The pictures are the approved character only (kurkoos-animation-studio, character bible): sh_<scene> is a whole scene of 1440x810, sh_c_<pose> is cut out of its background.
// He is a real person: the words are always about him or about the work, never a quote of his.
import { N, T, M, E, W, D, dark, R, C, L, sv, tr, tc } from './lib.mjs'
import { hash, box, ink, soft, wide, fit, heavy, title, strip, paper, slab, bolt, mid, rgba, mix, contact, wall, move } from './kit.mjs'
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
}
export const shlomi = (role, name, bg, kind, head, foot, k, idea, cap, cta, o = {}) => make(ROLE[role][1], name, bg, head, form[kind](bg, name, role, head, foot, k, o), idea, cap, cta, { tags: ROLE[role][2], ...(o.chk ? { chk: o.chk } : {}) })
