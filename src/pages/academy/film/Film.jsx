import { mixIn } from '../../../lib/academy/bank.js'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../library/ui.jsx'
import { FILMS } from './films.jsx'
import { feel } from '../sound.js'
import Reel from './Reel.jsx'
import './film.css'
/* The player. It plays once by itself when it is on the screen, stops at the end, and can be stopped, turned back or moved with a tap.
   With "less motion" (the phone's setting or the student's own) nothing moves by itself: every beat is a still picture, and the student moves on */
const still = (el) => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!el?.closest('[data-calm="1"]')
export default function Film({ film, lines, nums = [], label, ask, answered, onAnswer, outside, video }) {
  const F = FILMS[film], [real, setReal] = useState(!!video), N = lines.length, [b, setB] = useState(0), [on, setOn] = useState(false), root = useRef(null), begun = useRef(false), end = b === N - 1, [pick, setPick] = useState(answered ?? null), [seen, setSeen] = useState(false), here = !!ask && pick === null && b === ask.at, wait = here && seen, [just, setJust] = useState(false)
  useEffect(() => { const el = root.current; if (still(el)) return undefined; const o = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun.current) { begun.current = true; setOn(true) } else if (!e.isIntersecting) setOn(false) }, { threshold: 0.55 }); o.observe(el); return () => o.disconnect() }, [])
  /* long enough to see the action and then to read the line. The beat of the question is seen and read like every other one, and only then it is asked */
  useEffect(() => { if (wait || just) return undefined; if (!on || end) { if (on && end) setOn(false); return undefined } const t = setTimeout(() => (here ? setSeen(true) : setB((x) => Math.min(N - 1, x + 1))), 2700 + lines[b].length * 48); return () => clearTimeout(t) }, [on, b, end, N, lines, wait, just, here])
  const go = (i) => { begun.current = true; setOn(false); setJust(false); if (here && i > b) { setSeen(true); return } setSeen(false); setB(Math.max(0, Math.min(ask && pick === null ? ask.at : N - 1, i))) }, answer = (i) => { const ok = i === ask.ok; feel(ok); setPick(i); setJust(true); onAnswer?.(ok, () => on2.current()) }, on2 = useRef(null), keep = () => { setJust(false); setB(b + 1); setOn(!still(root.current)) }, again = () => { setB(0); setOn(!still(root.current)) }
  on2.current = keep
  return <figure className={`ac-film${real ? ' is-reel' : ''}`} ref={root} style={{ '--beat': `${2700 + lines[b].length * 48}ms` }}>
    <div className="ac-film__stage"><button type="button" onClick={() => (end ? again() : go(b + 1))} aria-label={end ? 'צפייה מההתחלה' : 'לתמונה הבאה'}>{real ? <Reel v={video} b={b} label={`${label}. ${lines[b]}`} still={still(root.current)} onFail={() => setReal(false)} /> : <svg className="film" viewBox="0 0 480 400" role="img" aria-label={`${label}. ${lines[b]}`}>{F(b, nums)}</svg>}</button></div>
    {(wait || just) ? <div className="ac-film__ask"><p>{ask.q}</p><div>{mixIn(ask.a, ask.q).map(([t, i]) => <button type="button" key={t} className={`gm-btn${just ? (i === ask.ok ? ' is-ok' : i === pick ? ' is-bad' : ' is-off') : ''}`} disabled={just} onClick={() => answer(i)}>{t}</button>)}</div>{just && !outside && <div className="ac-film__why" role="status"><p>{ask.why}</p><button type="button" className="ac-btn is-main" onClick={() => on2.current()}>רואים מה קרה</button></div>}</div> : <><figcaption><p key={b} role={on ? undefined : 'status'}>{lines[b]}</p></figcaption>
    <div className="ac-film__bar"><button type="button" className="ac-ic" onClick={() => (end ? again() : (begun.current = true, setOn(!on)))} aria-label={end ? 'מההתחלה' : on ? 'עצירה' : 'הפעלה'}><Icon n={end ? 'reset' : on ? 'pause' : 'play'} size={22} /></button><div role="group" aria-label="תמונות הסיפור">{lines.map((_, i) => <button type="button" key={i} className={i < b || (i === b && !on) ? 'is-past' : i === b ? 'is-now' : ''} aria-label={`תמונה ${i + 1} מתוך ${N}`} aria-current={i === b ? 'step' : undefined} onClick={() => go(i)}><i><b /></i></button>)}</div></div></>}
  </figure>
}
