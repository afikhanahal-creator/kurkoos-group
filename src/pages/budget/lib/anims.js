/* The animations of the budget system, drawn here as Lottie data in the brand's colours (no downloaded files).
   What the finance system already has is used as it is; the ones about money and building are added. 120x120, 60 frames a second. */
import { ANIMS as SHARED } from '../../finance/lottie/anims.js'

const INK = [0.027, 0.161, 0.227, 1],
  OCEAN = [0.086, 0.408, 0.549, 1],
  SKY = [0.8, 0.89, 0.93, 1],
  GREEN = [0.122, 0.498, 0.341, 1],
  WHITE = [1, 1, 1, 1]
const EASE = { i: { x: [0.2], y: [1] }, o: { x: [0.3], y: [0] } }
const still = (k) => ({ a: 0, k })
const keys = (list) => ({ a: 1, k: list.map(([t, v], i) => ({ t, s: [].concat(v), ...(i < list.length - 1 ? EASE : {}) })) })
const val = (v) => (Array.isArray(v) && Array.isArray(v[0]) ? keys(v) : still(v))
const three = (v, z) => (Array.isArray(v[0]) ? keys(v.map(([t, x]) => [t, [...x, z]])) : still([...v, z]))
/* a new one each time: the player writes into what it is given */
const tr = () => ({ ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) })
const group = (...it) => ({ ty: 'gr', it: [...it, tr()] })
const path = (pts, c = false) => ({ ty: 'sh', ks: still({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts, c }) })
const circle = (d, p = [0, 0]) => ({ ty: 'el', p: still(p), s: still([d, d]) })
const rect = (w, h, r = 4, p = [0, 0]) => ({ ty: 'rc', p: still(p), s: still([w, h]), r: still(r) })
const stroke = (c, w = 6) => ({ ty: 'st', c: still(c), o: still(100), w: still(w), lc: 2, lj: 2 })
const fill = (c) => ({ ty: 'fl', c: still(c), o: still(100), r: 1 })
const drawn = (from, to) => ({ ty: 'tm', s: still(0), e: keys([[from, 0], [to, 100]]), o: still(0), m: 1 })
const layer = (shapes, { p = [60, 60], s = [100, 100], r = 0, o = 100 } = {}) => ({
  ddd: 0, ty: 4, sr: 1, ao: 0, bm: 0, ip: 0, op: 999, st: 0, shapes,
  ks: { o: val(o), r: val(r), p: three(p, 0), a: still([0, 0, 0]), s: three(s, 100) },
})
const file = (op, layers) => ({ v: '5.7.4', fr: 60, ip: 0, op, w: 120, h: 120, nm: 'budget', ddd: 0, assets: [], layers: layers.map((l, i) => ({ ...l, ind: i + 1, nm: `b${i}` })) })
/* grows in with a small bounce */
const pop = (t) => [[t, [0, 0]], [t + 14, [114, 114]], [t + 24, [100, 100]]]
/* confetti of the brand: dots that fly out and shrink */
const flecks = (t, at = [60, 60]) =>
  [[-46, -30, OCEAN], [44, -36, SKY], [-50, 14, SKY], [50, 10, GREEN], [-24, -50, GREEN], [26, -52, OCEAN], [0, 52, SKY], [34, 44, OCEAN], [-34, 44, GREEN]].map(([x, y, c], i) =>
    layer([group(circle(i % 2 ? 6 : 9), fill(c))], { p: [[t + i, at], [t + 34 + i, [at[0] + x, at[1] + y]]], s: [[t + i, [0, 0]], [t + 10 + i, [100, 100]], [t + 46 + i, [0, 0]]] }),
  )
const badge = (t, at, shapes, c = GREEN) => [layer(shapes, { p: at, s: pop(t) }), layer([group(circle(34), fill(c), stroke(WHITE, 4))], { p: at, s: pop(t) })]
const SHEET = [[-20, -28], [8, -28], [20, -16], [20, 28], [-20, 28]]
const sheet = (c = INK) => [group(path([[-9, -4], [9, -4]]), stroke(SKY, 5)), group(path([[-9, 8], [9, 8]]), stroke(SKY, 5)), group(path(SHEET, true), fill(WHITE), stroke(c, 5))]
const TICK = [[-8, 1], [-2, 7], [9, -6]]

export const ANIMS = {
  approve: SHARED.approve, remove: SHARED.remove, merge: SHARED.merge, received: SHARED.received, send: SHARED.send, download: SHARED.download, fail: SHARED.fail,
  // paid: a shekel coin lands, turns once, and is ticked
  paid: () =>
    file(110, [
      ...badge(52, [84, 84], [group(path(TICK), stroke(WHITE, 5), drawn(62, 76))]),
      layer(
        [
          group(path([[-13, 13], [-13, -13], [1, -13], [5, -9], [5, 4]]), stroke(WHITE, 5)),
          group(path([[13, -13], [13, 13], [-1, 13], [-5, 9], [-5, -4]]), stroke(WHITE, 5)),
          group(circle(54), stroke(SKY, 2)),
          group(circle(66), fill(OCEAN)),
        ],
        { p: [[0, [60, -36]], [22, [60, 62]], [30, [60, 50]], [40, [60, 58]]], s: [[22, [100, 100]], [32, [8, 100]], [44, [100, 100]]], o: [[0, 0], [6, 100]] },
      ),
      ...flecks(54),
    ]),
  // a project was created, or a stage was finished: a house is built from the ground up
  house: () =>
    file(130, [
      layer([group(rect(14, 22, 2, [0, -11]), fill(OCEAN))], { p: [60, 90], s: [[44, [100, 0]], [60, [100, 100]]] }),
      layer([group(rect(11, 11, 2, [-17, 0]), rect(11, 11, 2, [17, 0]), fill(SKY))], { p: [60, 66], s: pop(56) }),
      layer([group(path([[-36, 0], [0, -30], [36, 0]]), stroke(OCEAN, 8), drawn(32, 56))], { p: [60, 52] }),
      layer([group(rect(56, 42, 2, [0, -21]), fill(WHITE), stroke(INK, 5))], { p: [60, 90], s: [[12, [100, 0]], [32, [100, 106]], [40, [100, 100]]], o: [[10, 0], [13, 100]] }),
      layer([group(path([[-46, 0], [46, 0]]), stroke(INK, 6), drawn(0, 16))], { p: [60, 91] }),
      ...flecks(64, [60, 50]),
    ]),
  // a row was added: a sheet lands and gets a plus
  add: () =>
    file(90, [
      ...badge(30, [80, 82], [group(path([[-8, 0], [8, 0]]), stroke(WHITE, 5)), group(path([[0, -8], [0, 8]]), stroke(WHITE, 5))], OCEAN),
      layer(sheet(), { p: [[0, [60, -24]], [24, [58, 62]], [32, [58, 53]], [40, [58, 57]]], r: [[0, -14], [24, 0]], o: [[0, 0], [6, 100]] }),
      ...flecks(34),
    ]),
  // a value was changed: the pencil writes a line
  save: () =>
    file(70, [
      layer([group(path([[-5, 5], [16, -16]]), stroke(OCEAN, 11)), group(path([[-12, 12], [-6, 6]]), stroke(INK, 5))], { p: [[0, [38, 68]], [12, [44, 72]], [36, [84, 72]], [48, [80, 62]]], o: [[0, 0], [6, 100]] }),
      layer([group(path([[-30, 0], [28, 0]]), stroke(INK, 6), drawn(12, 38))], { p: [62, 90] }),
    ]),
  // one became several
  divide: () =>
    file(80, [
      layer(sheet(OCEAN), { p: [[14, [60, 60]], [42, [36, 60]]], r: [[14, 0], [42, -8]], s: [[14, [100, 100]], [42, [84, 84]]] }),
      layer(sheet(), { p: [[14, [60, 60]], [42, [84, 60]]], r: [[14, 0], [42, 8]], s: [[14, [100, 100]], [42, [84, 84]]] }),
    ]),
  // the base budget was locked
  lock: () =>
    file(90, [
      layer([group(circle(10), fill(WHITE)), group(path([[0, 3], [0, 12]]), stroke(WHITE, 5))], { p: [60, 72] }),
      layer([group(rect(56, 44, 8), fill(OCEAN))], { p: [60, 76], s: [[0, [80, 80]], [14, [100, 100]], [36, [100, 100]], [42, [106, 94]], [52, [100, 100]]] }),
      layer([group(path([[-16, 12], [-16, -6], [-10, -16], [10, -16], [16, -6], [16, 12]]), stroke(INK, 7))], { p: [[0, [60, 32]], [24, [60, 30]], [38, [60, 48]]], o: [[0, 0], [8, 100]] }),
      ...flecks(40),
    ]),
  // taken back: the arrow goes round, against the clock
  undo: () =>
    file(60, [
      layer([group(path([[-26, -20], [-26, -4], [-10, -4]]), stroke(OCEAN, 7)), group(path([[-26, -4], [-14, -18], [4, -23], [20, -14], [26, 2], [20, 18], [4, 26], [-14, 21]]), stroke(OCEAN, 7), drawn(0, 30))], { r: [[0, 120], [34, -10], [44, 0]] }),
    ]),
}
