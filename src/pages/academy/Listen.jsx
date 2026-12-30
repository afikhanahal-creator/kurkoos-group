import { useEffect, useRef, useState } from 'react'
import { goesOn } from '../../lib/academy/voice.js'
import { Icon } from '../library/ui.jsx'
import './listen.css'

/* Listening to a card. It starts only when it is pressed and stops when the card changes. The text is always there: the voice is one more way in, never the only one.
   "ברצף" (listening on) is turned on by a press too: then the lesson moves by itself from a card that is only read to the next one, and reads it. A question, a game or a story waits for the student,
   and the voice goes on after they move. עצירה turns it off, and so does leaving the part.
   The file is fetched once for a part and stays in memory, so the next cards start at once and no second address is asked for */
const kept = { id: null, url: '' }, SPEEDS = [1, 1.25, 0.85], flow = { on: false, speed: 0 }
/* one player for all the cards: a phone that let it speak once, in a press, lets the same player go on */
let player = null; const audio = () => (player ||= new Audio())
/* a short silence, made here: a phone lets a sound start only inside the press, and the address of the file comes a moment later */
let hush = ''; const silence = () => { if (hush) return hush; const n = 800, b = new DataView(new ArrayBuffer(44 + n)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); hush = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); return hush }
/** the student left the part: listening on is off, so another lesson never begins to speak by itself */
export const quiet = () => { flow.on = false; player?.pause() }
/** onEnd: moves the lesson to the next card. It is left out on the last card and where there is nothing to move */
export default function Listen({ v, card, cx, onEnd }) {
  const cue = v?.cues[card], alive = useRef(true), wait = useRef(0), turn = useRef(0), end = useRef(onEnd), [st, setSt] = useState('idle'), [at, setAt] = useState(0), [speed, setSpeed] = useState(flow.speed), [on2, setOn2] = useState(flow.on), [err, setErr] = useState('')
  end.current = onEnd
  const [a, b] = cue || [0, 1], len = Math.round(b - a), run = (on) => { flow.on = on; setOn2(on) }
  const over = () => { const x = audio(); x.pause(); x.currentTime = a; setAt(0); setSt('idle'); if (flow.on && end.current && goesOn(card)) wait.current = setTimeout(() => { if (alive.current && flow.on) end.current?.() }, 700) }
  const start = async () => {
    /* a start that a newer press or a newer card replaced says nothing and turns nothing off */
    const me = ++turn.current, mine = () => alive.current && me === turn.current
    setErr(''); clearTimeout(wait.current); const x = audio()
    x.ontimeupdate = () => { if (!alive.current || x.src !== kept.url) return; setAt(Math.min(1, Math.max(0, (x.currentTime - a) / (b - a)))); if (x.currentTime >= b && !x.paused) over() }
    x.onended = () => { if (alive.current && x.src === kept.url) over() }
    try {
      if (kept.id !== v.id) { setSt('wait'); x.src = silence(); x.play().catch(() => {}); const r = await fetch(await cx.voice(v.id)); if (!r.ok) throw new Error(); const u = URL.createObjectURL(await r.blob()); if (kept.url) URL.revokeObjectURL(kept.url); Object.assign(kept, { id: v.id, url: u }) }
      if (!mine()) return
      if (x.src !== kept.url) { x.src = kept.url; await new Promise((ok, no) => { x.onloadedmetadata = ok; x.onerror = no; x.load() }); x.currentTime = a }
      if (x.currentTime < a || x.currentTime >= b) x.currentTime = a
      x.playbackRate = SPEEDS[flow.speed]; await x.play(); if (mine()) setSt('play')
    } catch (e) { if (mine() && e?.name !== 'AbortError') { setSt('idle'); run(false); if (e?.name !== 'NotAllowedError') setErr(cx.off ? 'להאזנה צריך חיבור לאינטרנט.' : 'ההקלטה לא נטענה. מנסים שוב.') } }
  }
  /* a new card: the player belongs to it from the start. It speaks by itself only when the student turned listening on */
  useEffect(() => { alive.current = true; if (cue) { audio().currentTime = a; if (flow.on) start() } return () => { alive.current = false; turn.current += 1; clearTimeout(wait.current); player?.pause() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const on = st === 'play', stop = () => { run(false); turn.current += 1; clearTimeout(wait.current); player?.pause(); setSt('pause') }, pace = () => { const n = (speed + 1) % SPEEDS.length; flow.speed = n; setSpeed(n); audio().playbackRate = SPEEDS[n] }
  if (!cue) return on2 ? <div className="vce is-wait"><p role="status">ברצף: ההאזנה תמשיך בכרטיס הבא.</p><button type="button" className="vce-s" onClick={() => run(false)}>כיבוי</button></div> : null
  return <div className={`vce${st === 'idle' ? '' : ' is-on'}`}><button type="button" className="vce-b" disabled={st === 'wait'} onClick={on ? stop : start}><Icon n={on ? 'pause' : 'play'} size={20} /><span>{st === 'wait' ? 'טוענים…' : on ? 'עצירה' : st === 'pause' ? 'ממשיכים' : 'להאזין'}</span>{st === 'idle' && <small>{len < 60 ? `${len} שניות` : `${Math.floor(len / 60)}:${String(len % 60).padStart(2, '0')} דקות`}</small>}</button>
    <button type="button" className="vce-f" aria-pressed={on2} disabled={st === 'wait'} title="השיעור מתקדם לבד מכרטיס לכרטיס, ועוצר בשאלות ובמשחקים" onClick={() => { const n = !on2; run(n); if (n && !on) start() }}><i aria-hidden="true" />ברצף</button>
    {(on || st === 'pause') && <><i className="vce-p" aria-hidden="true"><b style={{ transform: `scaleX(${at})` }} /></i><button type="button" className="vce-s" aria-label={`מהירות ${SPEEDS[speed]}. לשינוי`} onClick={pace}><bdi dir="ltr">×{SPEEDS[speed]}</bdi></button></>}{err && <p role="alert">{err}</p>}</div>
}
