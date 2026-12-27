import { C, Coins, Crane, Ground, Hero, Man, Sky, Tree } from './kit.jsx'
import { FILMS } from './films.jsx'
import './film.css'
/* The student's own building site. A chapter is a floor: finished floors stand, the ones in work are open concrete, the rest is still a drawing.
   `land` is the floor that has just been finished: the crane brings it down */
export function Site({ chapters, total, label, land = -1, calm, bare }) {
  const N = Math.max(total, 1), h = Math.min(20, 214 / N), base = 292, X = 172, W = 136, top = (i) => base - (i + 1) * h, done = chapters.filter((c) => c?.complete).length, next = chapters.findIndex((c) => !c?.complete), all = done === N
  return <svg className="film ac-site" viewBox="0 0 480 330" preserveAspectRatio="xMidYMax slice" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}><g transform="translate(0 -38)"><Sky sun={[62, 96]} /><Ground /></g><rect y="292" width="480" height="60" fill={C.grass} />
    <Tree x={446} y={296} s={0.9} /><Tree x={28} y={296} s={0.8} /><path d={`M${X - 16} 292h${W + 32}l10 16h${-W - 52}z`} fill={C.soil} />
    <path className="dash" d={`M${X} ${base}V${top(N - 1)}h${W}V${base}`} fill="rgba(255,255,255,0.32)" stroke={C.teal} strokeWidth="1.8" strokeDasharray="6 5" />
    {Array.from({ length: N }, (_, i) => { const c = chapters[i], y = top(i); if (c?.complete) return <g key={i} className={i === land ? 'floor land' : 'floor'} style={{ '--d': i }}><path d={`M${X} ${y}h${W}v${h}h${-W}z`} fill={i % 2 ? '#fff' : C.wall} /><path d={`M${X + W * 0.68} ${y}h${W * 0.32}v${h}h${-W * 0.32}z`} fill={i % 2 ? C.wood : '#c98f55'} /><path d={`M${X} ${y + h - 2.4}h${W}v2.4h${-W}z`} fill={C.navy} opacity="0.75" />{[0.06, 0.27, 0.48, 0.77].map((q) => <path key={q} d={`M${X + W * q} ${y + h * 0.2}h${W * 0.14}v${h * 0.46}h${-W * 0.14}z`} fill={(i * 3 + Math.round(q * 10)) % 4 ? '#6fa4bd' : '#f3cf7d'} />)}</g>
      if (c?.pct > 0) return <g key={i} className="floor" style={{ '--d': i }}><path d={`M${X} ${y + h - 4}h${W}v4h${-W}z`} fill="#8b9aa3" />{[0, 1, 2, 3, 4].map((q) => (q * 25 <= c.pct ? <path key={q} d={`M${X + 3 + q * ((W - 11) / 4)} ${y}h5v${h}h-5z`} fill="#8b9aa3" /> : null))}</g>; return null })}
    {all && <path d={`M${X - 8} ${top(N - 1) - 8}h${W + 16}v8h${-W - 16}z`} fill={C.navy} />}
    {!bare && <Crane x={392} y={292} h={262} reach={152} drop={land >= 0 || next < 0 ? 26 : Math.max(20, 262 - 292 + top(next) - 40)} swing load={land < 0 && next >= 0 && <g><path d="M0 6L-40 24M0 6L40 24" stroke={C.navy} strokeWidth="1.6" /><path d="M-52 24h104v10h-104z" fill={C.red} /></g>} />}
    {land >= 0 && <g className="hoist" style={{ '--to': `${top(land)}px` }}><path d="M240 -26V-400M240 -26L182 0M240 -26L298 0" /></g>}
    <Hero x={96} y={298} s={0.94} mood="happy" jump={land >= 0 && !calm} R={[128, 22]} /><Man x={352} y={302} s={0.8} face={-1} hat="#f0b429" top="#d9822b" R={[60, 60]} />{done > 0 && <g transform="translate(134 300) scale(.8)"><Coins n={Math.min(9, done + 1)} /></g>}</svg>
}
/* one still picture from the film of a chapter: it does not move, so a page of twelve stays light */
const FACE = { glance: 3, twoplots: 2, zero: 3, table: 2, brother: 2, partners: 2, permit: 2, wedding: 1, wall: 2, honest: 1, tworoads: 2, answer: 2 }
export const Thumb = ({ film, nums = [] }) => (FILMS[film] ? <svg className="film is-still" viewBox="0 104 480 234" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{FILMS[film](FACE[film], nums)}</svg> : null)
