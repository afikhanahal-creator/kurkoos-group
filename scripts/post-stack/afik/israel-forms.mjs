// The formats of the series "ישראל על קרקעות": Israel Ben Yehuda, the 3D character of Afik HaNahal, about land, plots and plans.
// The character is a cut out picture, 900x1100, feet or waist on the bottom edge: i/isr_<pose>.webp. A scene is a full picture: i/isrs_<name>.webp.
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
const make = (fmt, f) => (name, bg, ...a) => {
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
// one word of the trade, explained
export const term = make('מילון הקרקעות', (b, o, pose, word, lines) => {
  const z = fit([word], 210, 900), l = lines.split('\n'), zl = fit(l, 50, 480), a = acc(b, o.g)
  return { head: word + (o.t || ' במילים פשוטות'), html: tr('מילון הקרקעות של ישראל', 80, 84, 36, soft(b), 400, 1.2) + tr(word, 80, 140, z, a, 700, 1.05) + tr(lines, 80, Math.round(140 + z * 1.05 + 60), zl, ink(b), 400, 1.32) + man(pose, -40, o.h || 800) + by(b) + logo(b) }
})
// a call on the iPhone: who is calling, and what was said. rows: [words, mine?]
export const call = make('ישראל בטלפון', (b, o, head, who, rows) => {
  const body = b === N ? W : N, k = body === W ? N : W, a = body === W ? D : Z, st = 420 / rows.length, z = fit(rows.flatMap((r) => r[0].split('\n')), 38, 330)
  return { head, html: title(head, b, 104) + sv(R(566, 372, 434, 676, body, 54), R(714, 390, 138, 26, k, 13), C(945, 480, 30, a), L('M934 468q-2 22 22 24', body === W ? W : N, 7))
    + tr(who, 186, 446, fit([who], 36, 250), k, 700, 1.15) + tr('שיחה נכנסת', 186, 488, 30, body === W ? T : M, 400, 1.15)
    + sv(rows.map(([, me], i) => R(me ? 596 : 640, 556 + st * i, 330, st - 16, me ? a : body === W ? E : T, 24))) + rows.map(([s, me], i) => { const n = s.split('\n').length; return tr(s, me ? 174 : 130, Math.round(556 + st * i + (st - 16) / 2 - n * z * 0.57), z, me ? (a === Z ? N : W) : body === W ? N : W, me ? 700 : 400, 1.14) }).join('') + man(o.pose || 'phone', -50, o.h || 780) + by(b) + logo(b) }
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
export const plot = make('מגרש מלמעלה', (b, o, pose, head, kind) => ({ head, html: title(head, b) + sv(MAP[kind](quiet(b), acc(b, o.g), soft(b))) + man(pose, -60, o.h || 760) + by(b) + logo(b) }))
// one big number
export const count = make('ישראל סופר', (b, o, pose, n, head, lines) => {
  const l = lines.split('\n')
  return { head, html: title(head, b) + tr(String(n), 80, 370, 380, acc(b, o.g), 700, 1) + tr(lines, 80, 800, fit(l, 48, 460), ink(b), 400, 1.25) + man(pose, -30, o.h || 800) + by(b) + logo(b) }
})
// a full picture with the headline over its quiet upper part
export const scene = make('ישראל בשטח', (b, o, pic, head) => ({ head, html: `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;background:url(i/isrs_${pic}.webp) 50% 50%/cover;"></div>`
  + `<div style="position:absolute;left:0px;top:0px;width:1080px;height:560px;background:linear-gradient(#09090ff2,#09090fb8 55%,transparent);"></div><div style="position:absolute;left:0px;top:930px;width:1080px;height:420px;background:linear-gradient(transparent,#09090ff5 62%);"></div>` + title(head, N) + by(N, 1072, W, W) + logo(N) }))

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
export const iphone = make('האייפון של ישראל', (b, o, pose, head, view, ...a) => { const c = SCR(b); return { head, html: title(head, b, 100) + man(pose, -60, o.h || 780) + sv(R(X0 - 10, Y0 - 10, PW + 20, PH + 20, b === N ? T : dark(b) ? M : N, 70), R(X0, Y0, PW, PH, c.bg, 62), R(X0 + PW / 2 - 62, Y0 + 16, 124, 26, b === N ? N : T, 13)) + VIEW[view](c, ...a) + by(b) + logo(b) } })
// a drawing made for one post only: art(colours) gives the picture
export const one = make('רעיון אחד', (b, o, pose, head, art) => ({ head, html: title(head, b) + art({ k: ink(b), s: soft(b), q: quiet(b), a: acc(b, o.g) }) + man(pose, o.x ?? -50, o.h || 700) + by(b) + logo(b) }))
export { R, C, P, L, sv, seq, tr, tc }
