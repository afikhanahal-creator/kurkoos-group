import { useEffect, useRef, useState } from 'react'
import { Icon } from '../library/ui.jsx'
import './listen.css'

/* Listening to a card. It starts only when it is pressed and stops when the card changes. The text is always there: the voice is one more way in, never the only one.
   The file is fetched once for a part and stays in memory, so the next cards start at once and no second address is asked for */
const kept = { id: null, url: '' }, SPEEDS = [1, 1.25, 0.85]
/* a short silence, made here: a phone lets a sound start only inside the press, and the address of the file comes a moment later */
let hush = ''; const silence = () => { if (hush) return hush; const n = 800, b = new DataView(new ArrayBuffer(44 + n)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); hush = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); return hush }
export default function Listen({ v, card, cx }) {
  const cue = v?.cues[card], el = useRef(null), alive = useRef(true), [st, setSt] = useState('idle'), [at, setAt] = useState(0), [speed, setSpeed] = useState(0), [err, setErr] = useState('')
  useEffect(() => { alive.current = true; return () => { alive.current = false; el.current?.pause() } }, [])
  if (!cue) return null
  const [a, b] = cue, len = Math.round(b - a), stop = () => { el.current?.pause(); setSt('pause') }
  const start = async () => {
    setErr(''); const x = el.current ||= new Audio()
    x.ontimeupdate = () => { if (x.src !== kept.url) return; setAt(Math.min(1, Math.max(0, (x.currentTime - a) / (b - a)))); if (x.currentTime >= b) { x.pause(); x.currentTime = a; setAt(0); setSt('idle') } }
    x.onended = () => { if (x.src === kept.url) { x.currentTime = a; setAt(0); setSt('idle') } }
    try {
      if (kept.id !== v.id) { setSt('wait'); x.src = silence(); x.play().catch(() => {}); const r = await fetch(await cx.voice(v.id)); if (!r.ok) throw new Error(); const u = URL.createObjectURL(await r.blob()); if (kept.url) URL.revokeObjectURL(kept.url); Object.assign(kept, { id: v.id, url: u }) }
      if (!alive.current) return
      if (x.src !== kept.url) { x.src = kept.url; await new Promise((ok, no) => { x.onloadedmetadata = ok; x.onerror = no; x.load() }); x.currentTime = a }
      if (x.currentTime < a || x.currentTime >= b) x.currentTime = a
      x.playbackRate = SPEEDS[speed]; await x.play(); if (alive.current) setSt('play'); else x.pause()
    } catch { if (alive.current) { setSt('idle'); setErr(cx.off ? 'להאזנה צריך חיבור לאינטרנט.' : 'ההקלטה לא נטענה. מנסים שוב.') } }
  }
  const on = st === 'play', pace = () => { const n = (speed + 1) % SPEEDS.length; setSpeed(n); if (el.current) el.current.playbackRate = SPEEDS[n] }
  return <div className={`vce${st === 'idle' ? '' : ' is-on'}`}><button type="button" className="vce-b" disabled={st === 'wait'} onClick={on ? stop : start}><Icon n={on ? 'pause' : 'play'} size={20} /><span>{st === 'wait' ? 'טוענים…' : on ? 'עצירה' : st === 'pause' ? 'ממשיכים' : 'להאזין'}</span>{st === 'idle' && <small>{len < 60 ? `${len} שניות` : `${Math.floor(len / 60)}:${String(len % 60).padStart(2, '0')} דקות`}</small>}</button>
    {(on || st === 'pause') && <><i className="vce-p" aria-hidden="true"><b style={{ transform: `scaleX(${at})` }} /></i><button type="button" className="vce-s" aria-label={`מהירות ${SPEEDS[speed]}. לשינוי`} onClick={pace}><bdi dir="ltr">×{SPEEDS[speed]}</bdi></button></>}{err && <p role="alert">{err}</p>}</div>
}
