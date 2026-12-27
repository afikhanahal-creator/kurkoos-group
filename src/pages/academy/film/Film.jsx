import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../library/ui.jsx'
import { FILMS } from './films.jsx'
import './film.css'
/* The player. It plays once by itself when it is on the screen, stops at the end, and can be stopped, turned back or moved with a tap.
   With "less motion" (the phone's setting or the student's own) nothing moves by itself: every beat is a still picture, and the student moves on */
const still = (el) => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!el?.closest('[data-calm="1"]')
export default function Film({ film, lines, nums = [], label }) {
  const F = FILMS[film], N = lines.length, [b, setB] = useState(0), [on, setOn] = useState(false), root = useRef(null), begun = useRef(false), end = b === N - 1
  useEffect(() => { const el = root.current; if (still(el)) return undefined; const o = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun.current) { begun.current = true; setOn(true) } else if (!e.isIntersecting) setOn(false) }, { threshold: 0.55 }); o.observe(el); return () => o.disconnect() }, [])
  /* long enough to see the action and then to read the line */
  useEffect(() => { if (!on || end) { if (on && end) setOn(false); return undefined } const t = setTimeout(() => setB((x) => Math.min(N - 1, x + 1)), 2700 + lines[b].length * 48); return () => clearTimeout(t) }, [on, b, end, N, lines])
  const go = (i) => { begun.current = true; setOn(false); setB(Math.max(0, Math.min(N - 1, i))) }, again = () => { setB(0); setOn(!still(root.current)) }
  return <figure className="ac-film" ref={root} style={{ '--beat': `${2700 + lines[b].length * 48}ms` }}>
    <div className="ac-film__stage"><button type="button" onClick={() => (end ? again() : go(b + 1))} aria-label={end ? 'צפייה מההתחלה' : 'לתמונה הבאה'}><svg className="film" viewBox="0 0 480 400" role="img" aria-label={`${label}. ${lines[b]}`}>{F(b, nums)}</svg></button></div>
    <figcaption><p key={b} role={on ? undefined : 'status'}>{lines[b]}</p></figcaption>
    <div className="ac-film__bar"><button type="button" className="ac-ic" onClick={() => (end ? again() : (begun.current = true, setOn(!on)))} aria-label={end ? 'מההתחלה' : on ? 'עצירה' : 'הפעלה'}><Icon n={end ? 'reset' : on ? 'pause' : 'play'} size={22} /></button><div role="group" aria-label="תמונות הסיפור">{lines.map((_, i) => <button type="button" key={i} className={i < b || (i === b && !on) ? 'is-past' : i === b ? 'is-now' : ''} aria-label={`תמונה ${i + 1} מתוך ${N}`} aria-current={i === b ? 'step' : undefined} onClick={() => go(i)}><i><b /></i></button>)}</div></div>
  </figure>
}
