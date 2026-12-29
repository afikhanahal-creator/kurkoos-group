/* The Lottie animations of the practice, written here as data: no downloaded files, so no licence to follow. One for each thing that really happened:
   a floor came down (a right answer), the barrier closed (a mistake), a helmet (a row of right answers), a stamp (a card was solved), the key (a whole round without a mistake), the clock (time is up).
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
}
