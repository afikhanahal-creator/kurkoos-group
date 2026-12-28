import { Box, Cyl, Fig, House, M, On, q, Tower, Tree } from './iso.jsx'
import Spot from './Spot.jsx'
import './film.css'
/* The student's own building, as a model on the drawing board. A chapter is a floor: finished floors stand, the ones in work are open concrete, the rest is still lines.
   `land` is the floor that has just been finished: the crane brings it down */
const W = 82, D = 74, CX = 232, CY = 258, P = (...a) => `M${a.map((p) => q(...p).join(' ')).join('L')}`, put = (x, y, z = 0) => `translate(${q(x, y, z).join(' ')})`
const lines = (() => { const o = []; for (let i = -90; i <= 90; i += 18) o.push(P([-96, i], [96, i]), P([i, -96], [i, 96])); return o.join('') })()
export const Floor = ({ z, h, c, w: W = 82, d: D = 74 }) => <g><Box z={z} w={W} d={D} h={h - 2.4} c={c} /><On f="l" at={[-W / 2 + 5, D / 2, z + h - 4.6]}><path d={`M0 0h${W - 10}v${h - 7}h-${W - 10}z`} fill="#5d9db8" /><path d={`M18 0v${h - 7}M36 0v${h - 7}M54 0v${h - 7}`} stroke="#fff" strokeWidth="1.300" /></On><On f="r" at={[W / 2, D / 2 - 5, z + h - 4.6]}><path d={`M0 0h${D - 10}v${h - 7}h-${D - 10}z`} fill="#3f7f9b" /><path d={`M21 0v${h - 7}M43 0v${h - 7}`} stroke="#b9cad3" strokeWidth="1.300" /></On><Box z={z + h - 2.4} w={W + 6} d={D + 6} h={2.4} /></g>
export const Raw = ({ z, h, pct, w: W = 82, d: D = 74 }) => <g>{[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => (i * 25 < pct ? <Box key={i} x={a * (W / 2 - 5)} y={b * (D / 2 - 5)} z={z} w={6} d={6} h={h - 3} c="mist" /> : null))}{pct >= 75 && <Box z={z + h - 3} w={W} d={D} h={3} c="mist" />}</g>
export function Site({ chapters, total, label, land = -1, bare }) {
  const N = Math.max(total, 1), h = Math.min(17, 172 / N), done = chapters.filter((c) => c?.complete).length, next = chapters.findIndex((c) => !c?.complete), all = done === N, top = N * h, H = top + 38, a = W / 2, b = D / 2, up = land >= 0 || next < 0 ? 24 : Math.max(16, H - (next + 1) * h - 20)
  return <svg className="film ac-site" viewBox="0 0 480 372" preserveAspectRatio="xMidYMid meet" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><defs><linearGradient id="ac-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfe3ec" /><stop offset="1" stopColor="#f3f8fa" /></linearGradient></defs><rect x="-400" y="-400" width="1280" height="1130" fill="url(#ac-sky)" />
    <g transform={`translate(${CX} ${CY})`}><ellipse cy="14" rx="205" ry="104" fill="#07293a" opacity="0.12" /><Box w={196} d={196} z={-10} h={10} c="navy" /><path d={lines} stroke="#8fb6c8" strokeOpacity="0.32" strokeWidth="0.8" fill="none" />
      <g transform={put(-72, -58)}><Tower n={2} w={26} /></g><g transform={put(-30, -80)}><Tree s={0.9} /></g><g transform={put(-78, -12)}><Tree s={0.8} /></g>
      {!bare && <g><Box x={8} y={-74} w={18} d={18} h={5} c="dark" /><Box x={8} y={-74} z={5} w={6} d={6} h={H} c="red" />{Array.from({ length: Math.floor(H / 14) }, (_, i) => <path key={i} d={P([5, -71, 8 + i * 14], [11, -71, 15 + i * 14])} stroke={M.red[2]} strokeWidth="1.400" />)}</g>}
      <Box w={104} d={96} h={3} c="soil" /><g transform="translate(0 -3)">
        <path className="dash" d={`${P([-a, b, done * h], [-a, b, top], [a, b, top], [a, b, done * h])}${P([a, b, top], [a, -b, top], [a, -b, done * h])}${P([a, -b, top], [-a, -b, top], [-a, b, top])}`} fill="none" stroke="#105572" strokeWidth="1.800" strokeDasharray="6 5" />
        {Array.from({ length: N }, (_, i) => { const c = chapters[i], z = i * h; return c?.complete ? <g key={i} className={i === land ? 'floor land' : 'floor'} style={{ '--d': i }}><Floor z={z} h={h} c={i % 4 === 3 ? 'red' : 'white'} /></g> : c?.pct > 0 ? <g key={i} className="floor" style={{ '--d': i }}><Raw z={z} h={h} pct={c.pct} /></g> : null })}
        {all && <g><Box z={top} x={-14} w={34} d={40} h={9} c="red" /><Box z={top + 9} x={-14} w={39} d={45} h={2.400} /></g>}
        {land >= 0 && <g className="hoist" style={{ '--to': `${-(land + 1) * h}px` }}><path d="M0 -34V-420M0 -34L-66 0M0 -34L66 0M0 -34L0 34" stroke="#07293a" /></g>}
      </g>
      {!bare && <g><Box x={8} y={-42} z={H} w={5} d={118} h={5} c="red" /><Box x={8} y={-96} z={H - 9} w={13} d={14} h={13} c="dark" /><g transform={put(8, 4, H)}><g className="swing"><path d={`M0 0v${up}`} stroke="#07293a" strokeWidth="1.700" />{land < 0 && next >= 0 && <g transform={`translate(0 ${up})`}><path d="M0 0L-26 15M0 0L26 15M0 0V27" stroke="#07293a" strokeWidth="1.300" /><g transform="translate(0 18)"><Box w={34} d={30} h={5} c="red" /></g></g>}</g></g></g>}
      <g transform={put(74, 26)}><House s={0.5} /></g><g transform={put(24, 78)}><Fig c="gold" hat="gold" s={0.85} /></g><g transform={put(44, 72)}><Fig c="red" s={0.85} /></g><g transform={put(82, 72)}><Tree s={0.85} /></g>
      {done > 0 && <g transform={put(-24, 80)}>{Array.from({ length: Math.min(9, done + 1) }, (_, i) => <Cyl key={i} z={i * 4.200} R={8} h={3.400} />)}</g>}</g></svg>
}
/* the still picture of a chapter: its scale model */
const MODEL = { glance: 'team', twoplots: 'plot', zero: 'profit', table: 'shake', brother: 'owner', partners: 'bank', permit: 'rules', wedding: 'calendar', wall: 'eyes', honest: 'price', tworoads: 'roads', answer: 'scale' }
export const Thumb = ({ film }) => <Spot k={MODEL[film] || 'plot'} still />
