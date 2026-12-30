/* The Lottie animations of the practice, written here as data: no downloaded files, so no licence to follow. One for each thing that really happened:
   a floor came down (a right answer), the barrier closed (a mistake), a helmet (a row of right answers), a stamp (a card was solved), the key (a whole round without a mistake), the clock (time is up).
   More of them (owner, 2026-12-30), for the good moments: a spirit level, a bulb, windows that light up, a crane, a house, a flag on the roof, the sun over the street, a shield, stairs, a signed page, a tower, a paper plane, a door.
   120×120, 60 frames a second, none of them loops */
const NAVY = [0.043, 0.227, 0.314, 1], TEAL = [0.106, 0.427, 0.565, 1], MIST = [0.561, 0.714, 0.784, 1], GOLD = [0.878, 0.627, 0.188, 1], LIT = [0.949, 0.761, 0.353, 1], GREEN = [0.137, 0.451, 0.29, 1], RED = [0.663, 0.043, 0.047, 1], WHITE = [1, 1, 1, 1]
const OUT = { i: { x: [0.2], y: [1] }, o: { x: [0.3], y: [0] } }, still = (k) => ({ a: 0, k })
const keys = (l) => ({ a: 1, k: l.map(([t, v], n) => (n < l.length - 1 ? { t, s: [].concat(v), ...OUT } : { t, s: [].concat(v) })) }), anim = (v) => (Array.isArray(v) && Array.isArray(v[0]) ? keys(v) : still(v))
const tr = ({ p = [0, 0], r = 0 } = {}) => ({ ty: 'tr', p: anim(p), a: still([0, 0]), s: still([100, 100]), r: anim(r), o: still(100) })
const st = (c, w = 5) => ({ ty: 'st', c: still(c), o: still(100), w: still(w), lc: 2, lj: 2 }), fl = (c, o = 100) => ({ ty: 'fl', c: still(c), o: anim(o), r: 1 }), trim = (e, s = 0) => ({ ty: 'tm', s: anim(s), e: anim(e), o: still(0), m: 1 })
const line = (pts, closed = false) => ({ ty: 'sh', ks: still({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts, c: closed }) }), curve = (v, i, o, closed = false) => ({ ty: 'sh', ks: still({ i, o, v, c: closed }) })
const dot = (d, p = [0, 0]) => ({ ty: 'el', p: still(p), s: still([d, d]) }), box = (w, h, p = [0, 0], r = 1) => ({ ty: 'rc', p: still(p), s: still([w, h]), r: still(r) }), g = (...it) => ({ ty: 'gr', it: it.some((x) => x.ty === 'tr') ? it : [...it, tr()] })
let n = 0
const L = (shapes, { p = [60, 60], s = [100, 100], r = 0, o = 100 } = {}) => ({ ddd: 0, ind: ++n, ty: 4, nm: `l${n}`, sr: 1, ao: 0, bm: 0, ip: 0, op: 9999, st: 0, ks: { o: anim(o), r: anim(r), p: anim(Array.isArray(p[0]) ? p.map(([t, v]) => [t, [...v, 0]]) : [...p, 0]), a: still([0, 0, 0]), s: anim(Array.isArray(s[0]) ? s.map(([t, v]) => [t, [...v, 100]]) : [...s, 100]) }, shapes })
const file = (op, layers) => ({ v: '5.7.4', fr: 60, ip: 0, op, w: 120, h: 120, nm: 'kurkoos', ddd: 0, assets: [], layers })
const rays = (c, at, a = 40, b = 52, deg = [0, 60, 120, 180, 240, 300]) => deg.map((d) => { const t = (d * Math.PI) / 180, x = Math.cos(t), y = Math.sin(t); return g(line([[x * a, y * a], [x * b, y * b]]), st(c, 5), trim([[at, 0], [at + 14, 100]], [[at + 8, 0], [at + 24, 100]])) })
const bits = (at, list, from = [60, 56]) => list.map(([x, y, c], i) => L([g(box(8, 8), fl(c))], { p: [[at + i, from], [at + 34 + i * 2, [from[0] + x, from[1] + y]]], r: [[at, 0], [at + 40, 160]], s: [[at + i, [0, 0]], [at + 9 + i, [100, 100]], [at + 44 + i * 2, [0, 0]]] }))
const TICK = [[-13, 1], [-4, 10], [14, -9]], floor = (lit) => [g(box(15, 11, [-18, 0]), fl(lit)), g(box(15, 11, [0, 0]), fl(lit)), g(box(15, 11, [18, 0]), fl(lit)), g(box(62, 21), fl(WHITE), st(NAVY, 4))]

export const LOT = {
  floor: () => file(76, [
    L([g(box(15, 11, [-18, 0]), fl(LIT)), g(box(15, 11, [18, 0]), fl(LIT))], { p: [60, 64], o: [[36, 0], [44, 100]] }),
    L(floor(MIST), { p: [[0, [60, 6]], [26, [60, 66]], [32, [60, 62]], [38, [60, 64]]], s: [[26, [100, 100]], [30, [104, 88]], [38, [100, 100]]] }),
    L([g(line([[0, -70], [0, -12]]), st(GOLD, 4)), g(line([[-20, -2], [0, -14], [20, -2]]), st(GOLD, 4))], { p: [[0, [60, -4]], [26, [60, 54]], [36, [60, 50]], [56, [60, -40]]] }),
    L([...floor(LIT)], { p: [60, 87] }), L([g(line([[-46, 0], [46, 0]]), st(NAVY, 5))], { p: [60, 101] }), L(rays(GREEN, 32, 46, 56, [200, 235, 305, 340]), { p: [60, 74] }),
  ]),
  barrier: () => file(76, [
    L([g(dot(13), fl(RED, [[22, 100], [30, 25], [38, 100], [46, 25], [54, 100]]))], { p: [24, 40] }),
    L([g(box(9, 13, [14, 0]), fl(RED)), g(box(9, 13, [38, 0]), fl(RED)), g(box(9, 13, [62, 0]), fl(RED)), g(box(78, 13, [38, 0]), fl(WHITE), st(NAVY, 4))], { p: [24, 62], r: [[0, -72], [22, 4], [30, -5], [38, 0]] }),
    L([g(box(16, 46), fl(GOLD), st(NAVY, 4))], { p: [24, 78] }), L([g(line([[-48, 0], [48, 0]]), st(NAVY, 5))], { p: [60, 101] }),
  ]),
  row: () => file(92, [
    ...bits(26, [[-44, -26, GOLD], [44, -30, TEAL], [-50, 10, TEAL], [50, 8, GOLD], [-20, -46, GREEN], [22, -48, RED]]),
    L([g(line([[0, -30], [0, -8]]), st(WHITE, 6)), g(curve([[-30, 6], [0, -28], [30, 6]], [[0, 0], [-18, 0], [0, -19]], [[0, -19], [18, 0], [0, 0]], true), fl(GOLD), st(NAVY, 4)), g(box(76, 9, [0, 9], 3), fl(GOLD), st(NAVY, 4))], { p: [[0, [60, -20]], [24, [60, 70]], [31, [60, 62]], [38, [60, 66]]], r: [[0, -26], [24, 4], [38, 0]], s: [[24, [100, 100]], [28, [108, 88]], [38, [100, 100]]] }),
    L(rays(GOLD, 30, 48, 58, [190, 230, 270, 310, 350]), { p: [60, 66] }),
  ]),
  stamp: () => file(56, [
    L([g(line(TICK), st(WHITE, 8), trim([[18, 0], [32, 100]]))]), L([g(box(66, 66, [0, 0], 4), fl(GREEN))], { s: [[0, [190, 190]], [13, [92, 92]], [20, [100, 100]]], r: [[0, -22], [13, -6]], o: [[0, 0], [8, 100]] }), L(rays(GREEN, 13, 46, 56)),
  ]),
  key: () => file(120, [
    ...bits(52, [[-48, -34, LIT], [46, -38, TEAL], [-54, 6, GREEN], [54, 4, LIT], [-26, -52, RED], [28, -54, GREEN], [0, -58, LIT]]),
    L([g(dot(12, [-22, 0]), fl(WHITE), st(NAVY, 4)), g(dot(34, [-22, 0]), fl(GOLD), st(NAVY, 4)), g(box(8, 12, [16, 7]), fl(GOLD), st(NAVY, 4)), g(box(8, 16, [28, 9]), fl(GOLD), st(NAVY, 4)), g(box(44, 9, [12, 0]), fl(GOLD), st(NAVY, 4))], { p: [[0, [-30, 62]], [26, [58, 62]]], r: [[30, 0], [48, 90], [56, 82], [62, 90]] }),
    L([g(line([[-36, -12], [0, -44], [36, -12]], true), fl(RED), st(NAVY, 4)), g(box(56, 52, [0, 14]), fl(WHITE), st(NAVY, 4))], { p: [60, 60], s: [[0, [70, 70]], [14, [104, 104]], [22, [100, 100]]], o: [[0, 0], [8, 100]] }),
    L(rays(LIT, 50, 50, 60), { p: [60, 60] }),
  ]),
  clock: () => file(80, [
    L([g(line([[0, 0], [0, -22]]), st(NAVY, 6))], { r: [[0, 0], [44, 720]] }), L([g(dot(9), fl(NAVY))]), L([g(dot(70), fl(WHITE), st(NAVY, 6))], { p: [[44, [60, 60]], [48, [54, 60]], [54, [66, 60]], [60, [57, 60]], [66, [60, 60]]] }), L(rays(GOLD, 44, 46, 56)),
  ]),
  /* a right answer: the bubble finds its place */
  level: () => file(70, [
    L([g(dot(12), fl(GREEN))], { p: [[0, [44, 60]], [18, [74, 60]], [32, [54, 60]], [44, [62, 60]], [54, [60, 60]]] }), L([g(line([[-10, -9], [-10, 9]]), st(NAVY, 3)), g(line([[10, -9], [10, 9]]), st(NAVY, 3)), g(box(50, 18, [0, 0], 9), fl(WHITE), st(NAVY, 3))]),
    L([g(box(104, 34, [0, 0], 3), fl(GOLD), st(NAVY, 4))], { r: [[0, -9], [20, 6], [36, -2], [48, 0]] }), L(rays(GREEN, 46, 30, 42, [235, 270, 305, 55, 90, 125])),
  ]),
  /* an idea was found */
  bulb: () => file(70, [
    L([g(line([[-9, 4], [-4, -6], [4, 4], [9, -6]]), st(NAVY, 3), trim([[6, 0], [24, 100]]))], { p: [60, 50] }), L([g(dot(52), fl(LIT))], { p: [60, 50], o: [[20, 0], [26, 100], [30, 40], [36, 100]] }), L([g(dot(52), fl(WHITE), st(NAVY, 4))], { p: [60, 50] }),
    L([g(line([[-9, 0], [9, 0]]), st(NAVY, 4)), g(line([[-7, 8], [7, 8]]), st(NAVY, 4)), g(box(22, 10, [0, -8]), fl(GOLD), st(NAVY, 4))], { p: [60, 90] }), L(rays(LIT, 30, 36, 50, [180, 216, 252, 288, 324, 0]), { p: [60, 50] }),
  ]),
  /* several right answers in a row: window after window */
  lights: () => file(96, [
    ...[[-14, 24], [14, 24], [-14, 2], [14, 2], [-14, -20], [14, -20]].map(([x, y], i) => L([g(box(16, 14), fl(LIT))], { p: [60 + x, 62 + y], o: [[8 + i * 9, 0], [13 + i * 9, 100]] })),
    L([...[-20, 2, 24].flatMap((y) => [-14, 14].map((x) => g(box(16, 14, [x, y]), fl(MIST)))), g(box(62, 78), fl(NAVY))], { p: [60, 62] }), L([g(box(72, 6), fl(GOLD))], { p: [60, 21] }), L([g(line([[-46, 0], [46, 0]]), st(NAVY, 5))], { p: [60, 103] }), L(rays(LIT, 62, 50, 58, [200, 225, 315, 340]), { p: [60, 60] }),
  ]),
  /* a part of a chapter is finished: a floor on its way down */
  crane: () => file(100, [
    ...bits(54, [[-30, -40, GOLD], [30, -44, TEAL], [-44, -10, GREEN], [40, -6, RED]], [46, 60]),
    L([g(line([[0, -60], [0, -12]]), st(NAVY, 3)), g(box(12, 9, [-14, 0]), fl(LIT)), g(box(12, 9, [14, 0]), fl(LIT)), g(box(52, 19), fl(WHITE), st(NAVY, 4))], { p: [[0, [46, 34]], [44, [46, 65]], [50, [46, 62]], [56, [46, 63]]] }),
    L([g(box(12, 9, [-14, 0]), fl(LIT)), g(box(12, 9, [14, 0]), fl(LIT)), g(box(52, 19), fl(MIST), st(NAVY, 4))], { p: [46, 86] }),
    L([g(line([[0, 75], [0, -8], [-70, -8], [16, -8]]), st(GOLD, 5)), g(line([[0, -20], [-34, -8]]), st(GOLD, 3)), g(line([[0, -20], [14, -8]]), st(GOLD, 3)), g(box(12, 14, [14, 0]), fl(NAVY))], { p: [94, 26] }), L([g(line([[-52, 0], [52, 0]]), st(NAVY, 5))], { p: [60, 101] }),
  ]),
  /* a whole chapter: the house stands, and somebody is home */
  house: () => file(118, [
    ...bits(70, [[-48, -30, LIT], [48, -34, TEAL], [-54, 4, GREEN], [54, 0, LIT], [-24, -50, RED], [26, -52, GREEN]]),
    L([g(box(13, 13), fl(LIT))], { p: [46, 72], o: [[58, 0], [64, 100]] }), L([g(box(13, 13), fl(LIT))], { p: [74, 72], o: [[66, 0], [72, 100]] }),
    L([g(line([[-38, 0], [0, -30], [38, 0]], true), fl(RED), st(NAVY, 4))], { p: [[24, [60, -20]], [46, [60, 60]], [51, [60, 55]], [57, [60, 57]]] }),
    L([g(box(14, 22, [0, 12]), fl(TEAL)), g(box(13, 13, [-14, -6]), fl(MIST)), g(box(13, 13, [14, -6]), fl(MIST)), g(box(62, 46), fl(WHITE), st(NAVY, 4))], { p: [60, 78], s: [[0, [100, 0]], [18, [100, 106]], [26, [100, 100]]] }), L([g(line([[-50, 0], [50, 0]]), st(NAVY, 5), trim([[0, 0], [16, 100]]))], { p: [60, 103] }), L(rays(LIT, 72, 52, 60, [205, 235, 270, 305, 335]), { p: [60, 58] }),
  ]),
  /* the last floor is on: a flag on the roof */
  flag: () => file(100, [
    ...bits(52, [[-20, -30, GOLD], [40, -20, TEAL], [46, 14, GREEN], [-34, 6, LIT]], [64, 40]),
    L([g(line([[0, -12], [38, -2], [0, 10]], true), fl(RED), st(NAVY, 4))], { p: [[12, [46, 74]], [40, [46, 26]], [46, [46, 30]]], r: [[40, 0], [52, 7], [64, -4], [76, 0]] }), L([g(line([[0, 0], [0, -66]]), st(NAVY, 5), trim([[0, 0], [16, 100]]))], { p: [46, 82] }),
    L([g(box(12, 9, [-24, 2]), fl(LIT)), g(box(12, 9, [0, 2]), fl(LIT)), g(box(12, 9, [24, 2]), fl(LIT)), g(box(80, 22), fl(NAVY))], { p: [60, 92] }), L([g(line([[-50, 0], [50, 0]]), st(NAVY, 5))], { p: [60, 105] }),
  ]),
  /* a day that was kept: the sun over the street */
  sun: () => file(96, [
    L([g(box(18, 34, [-40, -17]), fl(NAVY)), g(box(20, 50, [-18, -25]), fl(TEAL)), g(box(20, 26, [6, -13]), fl(NAVY)), g(box(24, 42, [32, -21]), fl(TEAL)), g(line([[-54, 0], [54, 0]]), st(NAVY, 5))], { p: [60, 103] }),
    L([g(dot(40), fl(LIT), st(GOLD, 4))], { p: [[0, [60, 104]], [42, [60, 38]], [52, [60, 42]]] }), L(rays(GOLD, 48, 28, 40, [180, 212, 244, 276, 308, 340, 0]), { p: [60, 42] }),
  ]),
  /* an achievement */
  shield: () => file(84, [
    L([g(line([[-13, 0], [-4, 10], [14, -10]]), st(WHITE, 8), trim([[28, 0], [44, 100]]))], { p: [60, 56] }), L([g(curve([[-30, -32], [30, -32], [30, 2], [0, 38], [-30, 2]], [[0, 0], [0, 0], [0, 0], [16, -8], [0, 14]], [[0, 0], [0, 0], [0, 14], [-16, -8], [0, 0]], true), fl(TEAL), st(NAVY, 5))], { p: [60, 58], s: [[0, [20, 20]], [18, [112, 112]], [28, [100, 100]]], r: [[0, -18], [20, 4], [28, 0]] }), L(rays(GOLD, 30, 48, 58, [0, 45, 135, 180, 225, 270, 315])),
  ]),
  /* one rank up */
  stairs: () => file(96, [
    L([g(line([[0, 0], [0, -26]]), st(NAVY, 4)), g(line([[0, -26], [18, -20], [0, -13]], true), fl(RED))], { p: [92, 46], o: [[52, 0], [58, 100]] }),
    ...[14, 28, 42, 56].map((h, i) => L([g(box(21, h, [0, -h / 2]), fl([MIST, TEAL, TEAL, GOLD][i]), st(NAVY, 4))], { p: [28 + i * 21, 102], s: [[i * 11, [100, 0]], [i * 11 + 14, [100, 110]], [i * 11 + 20, [100, 100]]] })), L(rays(GOLD, 58, 20, 30, [200, 235, 270, 305]), { p: [92, 34] }),
  ]),
  /* an agreement, with a hand under it */
  sign: () => file(92, [
    L([g(curve([[-22, 4], [-8, -8], [0, 6], [12, -6], [22, 2]], [[0, 0], [-6, 0], [-5, 0], [-6, 0], [-4, 0]], [[6, 0], [6, 0], [5, 0], [5, 0], [0, 0]]), st(TEAL, 5), trim([[18, 0], [52, 100]]))], { p: [60, 82] }), L([g(line(TICK), st(WHITE, 6)), g(dot(34), fl(GREEN))], { p: [90, 30], s: [[56, [0, 0]], [68, [116, 116]], [76, [100, 100]]] }),
    L([g(line([[-22, -30], [22, -30]]), st(MIST, 4)), g(line([[-22, -18], [22, -18]]), st(MIST, 4)), g(line([[-22, -6], [8, -6]]), st(MIST, 4)), g(line([[-24, 30], [24, 30]]), st(NAVY, 3)), g(box(68, 92, [0, 0], 3), fl(WHITE), st(NAVY, 4))], { p: [[0, [60, 130]], [16, [60, 58]], [22, [60, 61]]] }),
  ]),
  /* it holds: floor on floor, up to the line */
  tower: () => file(100, [
    ...bits(64, [[-40, -20, GOLD], [42, -24, TEAL], [-46, 12, GREEN], [46, 10, LIT]], [60, 40]), L([g(line([[-48, 0], [48, 0]]), st(GREEN, 4), trim([[52, 0], [66, 100]]))], { p: [60, 24] }),
    ...[0, 1, 2, 3].map((i) => L([g(box(11, 8, [-14, 0]), fl(LIT)), g(box(11, 8, [14, 0]), fl(LIT)), g(box(54, 17), fl(i === 3 ? GREEN : NAVY), st(WHITE, 2))], { p: [[i * 12, [60, -14]], [i * 12 + 16, [60, 95 - i * 18]], [i * 12 + 20, [60, 92 - i * 18]], [i * 12 + 25, [60, 93 - i * 18]]] })), L([g(line([[-46, 0], [46, 0]]), st(NAVY, 5))], { p: [60, 104] }),
  ]),
  /* a task was sent */
  plane: () => file(84, [
    L([g(line([[-6, 6], [30, -24], [2, 14]], true), fl(MIST), st(NAVY, 4)), g(line([[-30, -4], [30, -24], [-6, 6]], true), fl(WHITE), st(NAVY, 4))], { p: [[0, [-20, 112]], [46, [80, 46]], [58, [76, 50]]], r: [[0, 10], [46, -6], [58, 0]] }), L([g(curve([[6, 100], [30, 90], [56, 66]], [[0, 0], [-10, 6], [-8, 10]], [[8, 0], [9, -5], [0, 0]]), st(TEAL, 4), trim([[14, 0], [50, 100]]))], { p: [0, 0] }), L(rays(GREEN, 50, 14, 24, [250, 290, 330, 10]), { p: [100, 34] }),
  ]),
  /* something was opened */
  door: () => file(84, [
    L([g(dot(5, [12, 2]), fl(GOLD)), g(box(42, 72), fl(RED), st(NAVY, 4))], { p: [[8, [60, 62]], [38, [43, 62]]], s: [[8, [100, 100]], [38, [20, 100]]] }), L([g(box(42, 72), fl(LIT))], { p: [60, 62] }), L([g(box(56, 84), fl(NAVY))], { p: [60, 60] }), L([g(line([[-46, 0], [46, 0]]), st(NAVY, 5))], { p: [60, 103] }), L(rays(LIT, 36, 48, 58, [200, 225, 255, 285, 315, 340]), { p: [60, 58] }),
  ]),
}
