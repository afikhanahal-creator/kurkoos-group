import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../library/ui.jsx'
import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import Face from './Face.jsx'
import Lot, { warmLot } from './Lot.jsx'
import { Art } from './Plate.jsx'
import { C } from './film/kit.jsx'
import { feel, play } from './sound.js'
import { JOY, pickOf } from './joy.js'
import './game.css'
/* The games. They are made from the material of the chapter itself: its words, the steps of the work and the common mistakes. Nothing is invented here.
   onDone(right, total): how many were right at the first try */
const seeded = (n) => { let s = (n + 7) * 9301; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 } }
export const mix = (list, seed) => { const r = seeded(seed), a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const Pips = ({ at, of, bad }) => <div className="gm-pips" role="img" aria-label={`${at} מתוך ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < at ? (bad.includes(i) ? 'is-bad' : 'is-ok') : i === at ? 'is-now' : ''} />)}{at < of && <b>{at + 1} מתוך {of}</b>}</div>
/** A shake that starts again on every mistake */
function useShake() { useEffect(() => { warmLot() }, []); const [bad, setBad] = useState(null), n = useRef(0); return [bad, (k) => { n.current += 1; setBad({ k, n: n.current }) }, () => setBad(null)] }

/* what is left on the board when a game ends: the ones to remember first, then the rest */
const Sum = ({ rows }) => { const miss = rows.filter((r) => r.miss), show = miss.length ? miss : rows.slice(0, 3); return <div className="gm-sum"><h3>{miss.length === 0 ? 'הכול נכון בפעם הראשונה' : miss.length === 1 ? 'אחד שכדאי לזכור' : 'אלה שכדאי לזכור'}</h3><ul>{show.map((r, i) => <li key={i} className={r.miss ? 'is-miss' : ''}><Icon n={r.miss ? 'mark' : 'check'} size={22} /><span>{r.b && <b>{r.b}</b>}{r.t}</span></li>)}</ul></div> }

/* "which word is it?": the meaning is on the card, the words are the answers */
export function WordGame({ list, seed = 1, onDone }) {
  const rounds = useMemo(() => mix(list, seed).slice(0, 5).map(([w, d], i) => ({ w, d, a: mix([w, ...mix(list.filter((x) => x[0] !== w), seed + i).slice(0, 3).map((x) => x[0])], seed * 3 + i) })), [list, seed]), [at, setAt] = useState(0), [miss, setMiss] = useState([]), [hit, setHit] = useState(''), [bad, shake, calm] = useShake(), r = rounds[Math.min(at, rounds.length - 1)], over = at >= rounds.length
  const pick = (w) => { if (hit || over) return; if (w !== r.w) { feel(false); shake(w); if (!miss.includes(at)) setMiss([...miss, at]); return } feel(true); calm(); setHit(w); setTimeout(() => { setHit(''); const n = at + 1; setAt(n); if (n === rounds.length) onDone(n - miss.length, n) }, 620) }
  if (over) return <div className="gm"><Pips at={at} of={rounds.length} bad={miss} /><Sum rows={rounds.map((x, i) => ({ b: x.w, t: x.d, miss: miss.includes(i) }))} /></div>
  return <div className="gm"><Pips at={at} of={rounds.length} bad={miss} /><div className={`gm-card${hit ? ' is-hit' : ''}`} key={Math.min(at, rounds.length - 1)} aria-live="polite"><small>איזו מילה זו?</small><p>{r.d}</p>{hit && <Lot name="stamp" size={92} speed={1.5} className="is-on" />}</div><div className="gm-two is-words">{r.a.map((w) => <button type="button" key={w + (bad?.k === w ? bad.n : '')} className={`gm-btn${hit === w || (over && w === r.w) ? ' is-ok' : bad?.k === w ? ' is-bad' : ''}`} onClick={() => pick(w)}>{w}</button>)}</div></div>
}
/* the idea in its own words, and its name to find */
export function IdeaGame({ list, seed = 1, onDone }) {
  const rounds = useMemo(() => mix(list, seed + 5).slice(0, 5).map(([h, t], i) => ({ h, t, a: mix([h, ...mix(list.filter((x) => x[0] !== h), seed + i).slice(0, 2).map((x) => x[0])], seed * 5 + i) })), [list, seed]), [at, setAt] = useState(0), [miss, setMiss] = useState([]), [hit, setHit] = useState(''), [bad, shake, calm] = useShake(), r = rounds[Math.min(at, rounds.length - 1)], over = at >= rounds.length
  const pick = (h) => { if (hit || over) return; if (h !== r.h) { feel(false); shake(h); if (!miss.includes(at)) setMiss([...miss, at]); return } feel(true); calm(); setHit(h); setTimeout(() => { setHit(''); const n = at + 1; setAt(n); if (n === rounds.length) onDone(n - miss.length, n) }, 620) }
  if (over) return <div className="gm"><Pips at={at} of={rounds.length} bad={miss} /><Sum rows={rounds.map((x, i) => ({ b: x.h, t: x.t, miss: miss.includes(i) }))} /></div>
  return <div className="gm"><Pips at={at} of={rounds.length} bad={miss} /><div className={`gm-card is-text${hit ? ' is-hit' : ''}`} key={Math.min(at, rounds.length - 1)} aria-live="polite"><p>{r.t}</p>{hit && <Lot name="stamp" size={92} speed={1.5} className="is-on" />}</div><div className="gm-list">{r.a.map((h) => <button type="button" key={h + (bad?.k === h ? bad.n : '')} className={`gm-btn is-mid${hit === h || (over && h === r.h) ? ' is-ok' : bad?.k === h ? ' is-bad' : ''}`} onClick={() => pick(h)}>{h}</button>)}</div></div>
}
/* the steps of the work, mixed. Touch them in the order they happen */
export function OrderGame({ list, seed = 1, onDone }) {
  const all = useMemo(() => mix(list.map((t, i) => ({ t, i })), seed + 3), [list, seed]), [got, setGot] = useState(0), [miss, setMiss] = useState([]), [bad, shake, calm] = useShake()
  const pick = (x) => { if (x.i < got) return; if (x.i !== got) { feel(false); shake(x.i); if (!miss.includes(got)) setMiss([...miss, got]); return } play('tap'); calm(); const n = got + 1; setGot(n); if (n === list.length) { setTimeout(() => onDone(n - miss.length, n), 450) } }
  return <div className="gm"><Pips at={got} of={list.length} bad={miss} /><p className="gm-say">לוחצים לפי הסדר. מה קורה קודם?</p><div className="gm-list">{all.map((x) => <button type="button" key={x.i + (bad?.k === x.i ? `-${bad.n}` : '')} className={`gm-btn${x.i < got ? ' is-in' : bad?.k === x.i ? ' is-bad' : ''}`} aria-pressed={x.i < got} onClick={() => pick(x)}><i>{x.i < got ? x.i + 1 : ''}</i>{x.t}</button>)}</div></div>
}
/* a common mistake, or the way it is done? One card at a time, to the right or to the left */
export function SortGame({ traps, seed = 1, art, onDone }) {
  const cards = useMemo(() => mix(traps.flatMap(([a, , c], i) => [{ t: a, ok: false, fix: c, i }, { t: c, ok: true, i }]), seed + 11).slice(0, 6), [traps, seed]), [at, setAt] = useState(0), [miss, setMiss] = useState([]), [out, setOut] = useState(''), x = cards[Math.min(at, cards.length - 1)], over = at >= cards.length
  const pick = (ok) => { if (out || over) return; const right = ok === x.ok; feel(right); const m = right ? miss : [...miss, at]; if (!right) setMiss(m); setOut(right ? (x.ok ? 'yes' : 'no') : 'wrong'); setTimeout(() => { setOut(''); const n = at + 1; setAt(n); if (n === cards.length) onDone(n - m.length, n) }, right ? 520 : 1500) }
  if (over) return <div className="gm"><Pips at={at} of={cards.length} bad={miss} /><Sum rows={cards.map((x, i) => ({ b: x.t, t: x.ok ? <em>זו לא טעות. ככה עושים.</em> : <><em>זו טעות נפוצה.</em> במקום זה: {x.fix}</>, miss: miss.includes(i) }))} /></div>
  return <div className="gm"><Pips at={at} of={cards.length} bad={miss} /><div className="gm-deck">{cards[at + 2] && <div className="gm-card is-under b" aria-hidden="true" />}{cards[at + 1] && <div className="gm-card is-under a" aria-hidden="true" />}<div className={`gm-card is-big${out ? ` is-${out}` : ''}${over ? ' is-over' : ''}`} key={Math.min(at, cards.length - 1)} aria-live="polite">{art && <Art k={art} />}<p>{x.t}</p>{out === 'wrong' && <small>{x.ok ? 'דווקא ככה עושים.' : 'זו טעות נפוצה.'}</small>}</div></div><div className="gm-two is-pair"><button type="button" className="gm-btn is-yes" disabled={over} onClick={() => pick(true)}><Icon n="check" size={22} /> ככה עושים</button><button type="button" className="gm-btn is-no" disabled={over} onClick={() => pick(false)}><Icon n="close" size={22} /> טעות</button></div></div>
}

/** The mentor beside the student: 'hi', 'think', 'ok', and 'no' (which is a kind look, never a sad one) */
export const Buddy = ({ pose = 'hi', size = 84, turns }) => <Face k={pose === 'no' ? 'think' : pose} size={size} turns={turns} />
const GOOD = ['יפה!', 'בדיוק.', 'נכון.', 'ככה חושב יזם.', 'מצוין.'], HMM = ['עוד לא.', 'כמעט.', 'לא הפעם.']
let turn = 0, row = false // the row of days is told once in a visit, at the first part that is finished
/** The answer of the app, from the bottom of the screen: what happened, why, and the next step under the thumb */
export function Verdict({ v, onNext, onAgain }) {
  const ref = useRef(null); useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])
  const [him] = useState(() => { turn += 1; return actFor(v.ok ? 'ok' : 'no', turn) })
  /* the next card comes at once; a picture of the answer slides down over it, so nobody waits for the motion */
  const box = useRef(null), leave = (then) => { const el = box.current; if (el && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !el.closest('[data-calm="1"]')) { const g = el.cloneNode(true); g.removeAttribute('role'); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.style.animation = 'none'; el.parentElement.append(g); g.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = () => g.remove() } then() }
  return <div ref={box} className={`gm-verdict ${v.ok ? 'is-ok' : 'is-hmm'}`} role="status">{v.ok && <Lot name={v.lot || pickOf(JOY.right, turn)} size={84} speed={1.15} className="is-top" />}{him ? <Act id={him[0]} className="is-round" /> : <Buddy pose={v.ok ? 'ok' : 'no'} />}<div><b>{v.title || (v.ok ? GOOD : HMM)[(v.seed || 0) % (v.ok ? 5 : 3)]}{v.points > 0 && <em dir="ltr">+{v.points}</em>}</b>{v.text && <p>{v.text}</p>}<div className="gm-acts">{onAgain && <button type="button" className="ac-btn" onClick={() => leave(onAgain)}>לנסות שוב</button>}<button type="button" ref={ref} className="ac-btn is-main is-big" onClick={() => leave(onNext)}>{v.label || 'הבא'}</button></div></div></div>
}
/* numbers that climb, once */
function Climb({ to, tail = '' }) { const [n, setN] = useState(0); useEffect(() => { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('.ac[data-calm="1"]')) { setN(to); return undefined } let f = 0; const t0 = performance.now(), go = (t) => { const p = Math.min(1, (t - t0) / 800); setN(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) f = requestAnimationFrame(go) }; f = requestAnimationFrame(go); return () => cancelAnimationFrame(f) }, [to]); return <b>{n}{tail}</b> }
/** The end of a part: what was done, and straight on */
export function PartDone({ head = 'סיימתם חלק', title, score, points, minutes, streak, next, onNext, onHome, children }) {
  const [wide] = useState(() => window.matchMedia('(min-width: 1000px)').matches)
  const [him] = useState(() => { const first = streak >= 3 && !row; row = true; return (first && actFor('streak', streak)) || actFor('part', points + minutes) })
  const clean = score.t > 0 && score.r === score.t
  useEffect(() => { play(clean ? 'perfect' : streak >= 3 ? 'sun' : 'win') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="gm-end">{him ? <Act id={him[0]} once /> : wide ? <Face big turns={2} /> : <Buddy pose="ok" size={150} />}{Array.from({ length: 16 }, (_, i) => <span key={i} className="ac-bit" aria-hidden="true" style={{ '--i': i }} />)}<div className="gm-end__t"><Lot name={clean ? 'key' : streak >= 3 ? 'sun' : pickOf(JOY.part, points + minutes)} size={132} className="is-part" /><h2>{score.t && score.r === score.t ? `${head}, בלי אף טעות` : head}</h2><p>{title}</p><ul>{score.t > 0 && <li className="is-a"><Climb to={Math.round((score.r / score.t) * 100)} tail="%" /><small>דיוק</small></li>}<li className="is-b"><Climb to={points} /><small>נקודות</small></li>{streak > 0 && <li className="is-c"><Climb to={streak} /><small>{streak === 1 ? 'יום לימוד' : 'ימים ברצף'}</small></li>}{minutes > 0 && <li className="is-d"><Climb to={minutes} /><small>{minutes === 1 ? 'דקה' : 'דקות'}</small></li>}</ul>{children}<button type="button" className="ac-btn is-main is-big" onClick={onNext}>{next}</button><button type="button" className="ac-text" onClick={onHome}>מספיק להיום</button></div></div>
}
