import { useEffect, useMemo, useRef, useState } from 'react'
import { chapterName } from '../../lib/academy/core.js'
import { LEVELS } from '../../lib/academy/bank.js'
import { toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import { mix } from './Game.jsx'
import Lot, { warmLot } from './Lot.jsx'
import { calm } from './motion.js'
import { plural } from './say.js'
import { feel, play } from './sound.js'

const INKS = { people: '#2c4260', land: '#7a5120', money: '#8f5a0c', plan: '#105572', build: '#b0440f' }
/** The wheel: chance picks a chapter that was learned, and the round is a real one from it. Nothing is won by the wheel itself */
export function Wheel({ chapters, levelFor, onGo }) {
  const [turn, setTurn] = useState(0), [hit, setHit] = useState(null), [busy, setBusy] = useState(false), n = chapters.length, a = 360 / n, box = useRef(null), at = (deg, r) => [100 + r * Math.sin((deg * Math.PI) / 180), 100 - r * Math.cos((deg * Math.PI) / 180)].map((x) => x.toFixed(2)).join(' ')
  const stop = (k) => { setBusy(false); setHit(k); play('open') }, spin = () => { const k = Math.floor(Math.random() * n); setHit(null); setBusy(true); play('tap'); const to = (Math.floor(turn / 360) + 5) * 360 - k * a - a / 2; setTurn(to); if (calm(box.current)) stop(k); else setTimeout(() => stop(k), 2700) }, c = hit === null ? null : chapters[hit], lv = c && levelFor(c.n)
  return <div className="wh" ref={box}><div className="wh-w"><svg viewBox="0 0 200 200" role="img" aria-label={`גלגל עם ${n} פרקים`}><g className="wh-g" style={{ transform: `rotate(${turn}deg)` }}>{chapters.map((x, i) => <g key={x.n}><path d={`M100 100L${at(i * a, 94)}A94 94 0 ${a > 180 ? 1 : 0} 1 ${at((i + 1) * a, 94)}Z`} fill={INKS[toneOf(x.n)]} stroke="#fff" strokeWidth="1.5" /><text x="100" y="26" transform={`rotate(${i * a + a / 2} 100 100)`} textAnchor="middle">{x.n === 0 ? 'א' : x.n === 11 ? 'ס' : x.n}</text></g>)}<circle cx="100" cy="100" r="95.5" fill="none" stroke="#07293a" strokeWidth="5" /></g><circle cx="100" cy="100" r="17" fill="#fff" stroke="#07293a" strokeWidth="4" /><path d="M91 103l9-9 9 9v8H91Z" fill="#a90b0c" /></svg><i className="wh-pin" aria-hidden="true" /></div>
    <div className="wh-t" aria-live="polite">{c ? <><Lot key={hit} name="door" size={96} /><p className="ac-kick">יצא לכם {chapterName(c.n)}</p><h2>{c.title}</h2><p>שאלות מהפרק הזה, ברמת {LEVELS[lv - 1].name}.</p><button type="button" className="ac-btn is-main is-big" onClick={() => onGo(lv, c.n)}>מתחילים</button><button type="button" className="ac-text" onClick={spin}>לסובב שוב</button></> : <><h2>{busy ? 'מסתובב…' : 'על מה נתרגל עכשיו?'}</h2><p>הגלגל בוחר פרק אחד ממה שכבר למדתם.</p><button type="button" className="ac-btn is-main is-big" disabled={busy} onClick={spin}>מסובבים</button></>}</div></div>
}

const LONG = 60, KEY = 'acad-rush', best = () => { try { return +localStorage.getItem(KEY) || 0 } catch { return 0 } }
/** Sixty seconds of words. The clock is the game here and only here: every other practice waits for the student */
export function Rush({ words, quiet }) {
  const [st, setSt] = useState('ready'), [seed, setSeed] = useState(() => Date.now() % 9973), [at, setAt] = useState(0), [score, setScore] = useState(0), [row, setRow] = useState(0), [miss, setMiss] = useState([]), [pick, setPick] = useState(null), [left, setLeft] = useState(LONG), [top, setTop] = useState(best), until = useRef(0), end = useRef(0)
  const deck = useMemo(() => mix(words, seed), [words, seed]), x = deck[at % deck.length], opts = useMemo(() => mix([x.term, ...mix(words.filter((y) => y.term !== x.term), seed + at).slice(0, 3).map((y) => y.term)], seed + at * 7), [x, at, seed, words])
  useEffect(() => { warmLot() }, [])
  useEffect(() => { if (st !== 'on') return undefined; const t = setInterval(() => { const l = Math.max(0, Math.ceil((until.current - Date.now()) / 1000)); setLeft(l); if (l === 0) setSt('over') }, 200); return () => clearInterval(t) }, [st])
  useEffect(() => { if (st !== 'over') return; play(score > top ? 'perfect' : 'win'); if (score > top) { setTop(score); end.current = 1; try { localStorage.setItem(KEY, String(score)) } catch { /* a private window */ } } else end.current = 0 }, [st]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => { setSeed((s) => s + 1); setAt(0); setScore(0); setRow(0); setMiss([]); setPick(null); setLeft(LONG); until.current = Date.now() + LONG * 1000; setSt('on') }
  const answer = (w) => { if (pick || st !== 'on') return; const ok = w === x.term; feel(ok, row); setPick(w); if (ok) { setScore(score + 1); setRow(row + 1) } else { setRow(0); setMiss((m) => (m.some((y) => y.k === x.k) ? m : [...m, x])) } setTimeout(() => { setPick(null); setAt((k) => k + 1) }, ok ? 260 : 900) }
  if (st === 'ready') return <div className="ru-0"><b className="ru-big">60</b><h2>כמה מושגים תזהו בשישים שניות?</h2><p>קוראים את הפירוש ולוחצים על המילה. טעות לא מורידה, רק לוקחת רגע.</p>{top > 0 && <p><b>השיא במכשיר הזה: {top}</b></p>}<button type="button" className="ac-btn is-main is-big" onClick={go}>מתחילים</button><a className="ac-text" href={quiet}>אותן מילים, בלי שעון</a></div>
  if (st === 'over') return <div className="ru-0" role="status"><Lot name={score > 0 && end.current ? 'key' : 'clock'} size={150} /><h2>{plural(score, 'מושג אחד', 'מושגים')} בשישים שניות</h2><p>{end.current ? 'זה השיא החדש שלכם במכשיר הזה.' : `השיא במכשיר הזה: ${top}.`}</p>{miss.length > 0 && <div className="gm-sum"><h3>כדאי לזכור</h3><ul>{miss.slice(0, 5).map((y) => <li key={y.k} className="is-miss"><Icon n="mark" size={22} /><span><b>{y.term}</b>{y.means}</span></li>)}</ul></div>}<div className="ac-row"><button type="button" className="ac-btn is-main is-big" onClick={go}>עוד 60 שניות</button><a className="ac-btn is-big" href="#/train">לכל התרגולים</a></div></div>
  return <div className="ru"><div className="ru-h"><b className={left <= 10 ? 'is-low' : ''} aria-label={`נשארו ${left} שניות`}>{left}</b><span className="ru-bar" aria-hidden="true"><i style={{ transform: `scaleX(${left / LONG})` }} /></span><b>{score}<small> נכונות</small></b></div>{row >= 3 && <p className="sk" key={row}>{row} ברצף</p>}
    <div className="gm-card is-sign" key={at} aria-live="polite"><p>{x.means}</p></div><div className="gm-two is-words">{opts.map((w) => <button type="button" key={w} className={`gm-btn${pick ? (w === x.term ? ' is-ok' : w === pick ? ' is-bad' : ' is-off') : ''}`} disabled={!!pick} onClick={() => answer(w)}>{w}</button>)}</div></div>
}
