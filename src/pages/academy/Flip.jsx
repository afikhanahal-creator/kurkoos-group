import { useEffect, useRef, useState } from 'react'
import { calm, EASE } from './motion.js'
import Shot, { sceneOf } from './Shot.jsx'
import { play } from './sound.js'

const FAR = 96 // how far a card is dragged before it counts as thrown
const Tray = ({ knew, n, t, near, off, onClick }) => <button type="button" className={`wc-t ${knew ? 'is-yes' : 'is-no'}${near ? ' is-near' : ''}`} disabled={off} onClick={onClick}><span className="wc-n" aria-hidden="true">{n}</span><b>{t}</b><small>{n === 0 ? 'עוד ריק' : n === 1 ? 'כרטיס אחד' : `${n} כרטיסים`}</small></button>
/** One word on a card with two sides, and a tray on each side of it. The student looks, turns it over, and throws it: to the left what they knew, to the right what they did not.
    By finger, by the two buttons, or by the arrows. Nothing can be thrown before the other side was seen. `onPick(knew)` answers when it was kept */
export default function Flip({ x, yes, no, left, busy, onPick }) {
  const [back, setBack] = useState(false), [pull, setPull] = useState(0), [gone, setGone] = useState(false), card = useRef(null), from = useRef(null), moved = useRef(false), shut = !back || busy || gone
  useEffect(() => { setBack(false); setPull(0); setGone(false) }, [x.k])
  const turn = () => { if (moved.current) { moved.current = false; return } if (!gone) { play('tap'); setBack(!back) } }
  const toss = async (knew) => {
    if (shut) return; setGone(true); const el = card.current, way = knew ? -1 : 1
    const fly = calm(el) ? null : el.animate([{ transform: `translateX(${pull}px) rotate(${pull / 28}deg)` }, { transform: `translateX(${way * 420}px) rotate(${way * 16}deg)`, opacity: 0 }], { duration: 240, easing: EASE.out, fill: 'forwards' })
    const [ok] = await Promise.all([onPick(knew), fly?.finished.catch(() => {})]); fly?.cancel(); if (!ok) { setGone(false); setPull(0) }
  }
  const down = (e) => { moved.current = false; if (shut || (e.pointerType === 'mouse' && e.button)) return; from.current = { x: e.clientX, y: e.clientY, on: false } }
  const move = (e) => { const f = from.current; if (!f) return; const dx = e.clientX - f.x; if (!f.on) { if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - f.y)) return; f.on = true; moved.current = true; card.current.setPointerCapture?.(e.pointerId) } setPull(dx) }
  const up = () => { const f = from.current; from.current = null; if (!f?.on) return; if (Math.abs(pull) >= FAR) toss(pull < 0); else setPull(0) }
  const key = (e) => { const k = { ArrowLeft: true, ArrowRight: false }[e.key]; if (k === undefined || shut) return; e.preventDefault(); toss(k) }
  return <div className={`wc${left > 1 ? ' is-pile' : ''}${left > 2 ? ' is-deep' : ''}`} onKeyDown={key}>
    <Tray knew={false} n={no} t="עוד לא" near={pull > 0} off={shut} onClick={() => toss(false)} />
    <div className="wc-w"><button ref={card} type="button" className={`wc-c${back ? ' is-back' : ''}${from.current?.on ? ' is-held' : ''}`} key={x.k} aria-expanded={back} style={pull ? { transform: `translateX(${pull}px) rotate(${pull / 28}deg)` } : undefined} onClick={turn} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { from.current = null; setPull(0) }}>
      <span className="wc-i"><span className="wc-a" aria-hidden={back}><Shot k={sceneOf(x.n)} className="wc-p" /><b>{x.term}</b><small>מה זה אומר? חושבים, ואז הופכים</small></span><span className="wc-b" aria-hidden={!back}><small>{x.term}</small><b>{x.means}</b></span></span></button></div>
    <Tray knew n={yes} t="ידעתי" near={pull < 0} off={shut} onClick={() => toss(true)} />
    <p className="wc-h">{back ? 'זורקים לצד, או לוחצים על אחת הערימות' : 'לוחצים על הכרטיס כדי להפוך אותו'}</p></div>
}
