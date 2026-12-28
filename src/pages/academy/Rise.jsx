import { useState } from 'react'
import { chapterName } from '../../lib/academy/core.js'
import { Floor, Raw } from './film/Site.jsx'
import { Box, Fig, House, Land, q, Tree } from './film/iso.jsx'
import './rise.css'

/* The home of the course is one picture: a building of twelve floors, and every floor is a chapter. What was learned stands, what comes is still a line of the drawing, and the red floor is where they are.
   With a mouse or the keyboard every floor opens its chapter; on a phone a floor is too thin for a finger, so the building opens the list of chapters */
const W = 88, D = 80, H = 19, CX = 276, CY = 326, a = W / 2, b = D / 2, P = (...p) => `M${p.map((x) => q(...x).join(' ')).join('L')}`, put = (x, y, z = 0) => `translate(${q(x, y, z).join(' ')})`
const grid = [-80, -60, -40, -20, 0, 20, 40, 60, 80].map((i) => P([-96, i], [96, i]) + P([i, -96], [i, 96])).join('')
const skin = (z) => `${P([-a, b, z], [a, b, z], [a, -b, z], [a, -b, z + H], [a, b, z + H], [-a, b, z + H])}Z`, line = (z) => P([-a, b, z], [a, b, z], [a, -b, z])
export default function Rise({ floors, phone, label }) {
  const N = floors.length, top = N * H, now = floors.findIndex((f) => f.now), [hot, setHot] = useState(null), at = hot ?? now, f = floors[at], y = CY - 5 - (at + 0.5) * H, reach = top + 34
  const scene = <svg className="film rs-v" viewBox="0 0 480 436" role={phone ? 'img' : 'group'} aria-label={label}><g transform={`translate(${CX} ${CY})`}>
    <ellipse cy="13" rx="196" ry="100" fill="#07293a" opacity="0.1" /><Box w={192} d={192} z={-10} h={10} c="navy" /><path d={grid} stroke="#8fb6c8" strokeOpacity="0.3" strokeWidth="0.8" fill="none" />
    <g transform={put(-34, -80)}><Tree s={0.95} /></g><g transform={put(-80, -20)}><Tree s={0.85} /></g><Box x={8} y={-76} w={18} d={18} h={5} c="dark" /><Box x={8} y={-76} z={5} w={6} d={6} h={reach} c="red" />
    <Land w={112} d={102} /><g transform="translate(0 -3)">
      <path className="rs-g" d={P([-a, b, 0], [-a, b, top]) + P([a, b, 0], [a, b, top]) + P([a, -b, 0], [a, -b, top]) + P([-a, b, top], [-a, -b, top], [a, -b, top])} />
      {floors.map((x, i) => { const z = i * H, body = <><g className="rs-f" style={{ '--i': i }}>{x.done ? <Floor z={z} h={H} w={W} d={D} c={i % 4 === 3 ? 'red' : 'white'} /> : <>{x.pct > 0 && <Raw z={z} h={H} w={W} d={D} pct={x.pct} />}<path className="rs-g" d={line(z + H)} /></>}</g><path className="rs-s" d={skin(z)} /></>, c = `rs-r${x.done ? ' is-ok' : ''}${x.now ? ' is-now' : ''}${hot === i ? ' is-hot' : ''}`
        return phone || !x.href ? <g key={x.n} className={c}>{body}</g> : <a key={x.n} href={x.href} className={c} aria-label={`${chapterName(x.n)}: ${x.title}. ${x.state}`} onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}>{body}</a> })}
    </g>
    <Box x={8} y={-42} z={reach} w={5} d={118} h={5} c="red" /><Box x={8} y={-97} z={reach - 9} w={13} d={14} h={13} c="dark" /><g transform={put(8, 6, reach)}><g className="swing"><path d="M0 0v22M0 22L-24 35M0 22L24 35" stroke="#07293a" strokeWidth="1.5" fill="none" /><g transform="translate(0 38)"><Box w={34} d={30} h={5} c="red" /></g></g></g>
    <g transform={put(78, 24)}><House s={0.52} /></g><g transform={put(24, 80)}><Fig c="gold" hat="gold" s={0.9} /></g><g transform={put(44, 74)}><Fig c="red" s={0.9} /></g><g transform={put(84, 74)}><Tree s={0.85} /></g></g>
    {f && <g className="rs-l"><path d={`M${CX - 76} ${y}H176`} /><circle cx={CX - 76} cy={y} r="3.200" /></g>}</svg>
  return <div className="rs">{phone ? <a href="#/map" aria-label={`${label}. לכל הפרקים`}>{scene}</a> : scene}
    {f && <p className={`rs-t${hot === null ? ' is-here' : ''}`} style={{ top: `${(y / 436) * 100}%` }} aria-hidden="true">{hot === null ? 'אתם כאן' : <><small>{chapterName(f.n)} · {f.state}</small>{f.title}</>}</p>}</div>
}
