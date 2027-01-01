import { useEffect, useMemo, useRef, useState } from 'react'
import { chapterName } from '../../lib/academy/core.js'
import { hearNext, hearOf, hearTitle } from '../../lib/academy/voice.js'
import { Icon } from '../library/ui.jsx'
import Shot, { sceneOf, sceneUrl } from './Shot.jsx'
import './hear.css'

/* A whole chapter by ear, like a podcast: every recording of the chapter one after the other, for the road and for whoever reads slowly on a small screen.
   It starts only when it is pressed. The phone's lock screen gets the name of the piece and the buttons (Media Session), never a person's name.
   Listening marks nothing as learned: the questions and the practice are in the lesson itself, and the page says so.
   The place is remembered on this device only. Files are fetched one part at a time, each once */
const SPEEDS = [1, 1.25, 1.5, 0.85], clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const mins = (s) => (s < 90 ? 'דקה' : `${Math.round(s / 60)} דקות`)
/** One line under the button of the home page: to hear the chapter, or to go on hearing from where it was stopped. Nothing when there is nothing to hear */
export function HearLink({ cx, now }) {
  let kept = null; try { const n = +localStorage.getItem('acad-hear'), k = JSON.parse(localStorage.getItem(`acad-hear-${n}`) || 'null'); if (k) kept = { n, pi: +k.pi, t: +k.t } } catch { /* a private window */ }
  const x = hearNext(cx.data.voice, cx.order, now, kept); if (!x) return null
  return <a className="hm-hear" href={`#/hear/${x.n}`}><i aria-hidden="true"><Icon n="play" size={18} /></i><span><b>{x.at ? 'ממשיכים להאזין' : 'להאזין לפרק במקום לקרוא'}</b><small>{x.n !== now && `${chapterName(x.n)}, `}{x.at ? `נשארו ${mins(x.left)}` : mins(x.left)}</small></span></a>
}
export default function Hear({ cx, n, l }) {
  const list = useMemo(() => hearOf(cx.data.voice, n), [cx.data.voice, n]), total = list.reduce((a, p) => a + p.len, 0), key = `acad-hear-${n}`
  const el = useRef(null), urls = useRef({}), alive = useRef(true), want = useRef(null), [pi, setPi] = useState(0), [t, setT] = useState(0), [st, setSt] = useState('idle'), [speed, setSpeed] = useState(0), [err, setErr] = useState(''), [done, setDone] = useState(false)
  const part = list[pi], before = list.slice(0, pi).reduce((a, p) => a + p.len, 0), at = part ? part.items.findLast((x) => t >= x.a - 0.3) || part.items[0] : null, order = cx.order, nextCh = order.slice(order.indexOf(n) + 1).find((k) => hearOf(cx.data.voice, k).length)
  const audio = () => (el.current ||= new Audio())
  const load = async (i) => { const p = list[i]; if (urls.current[p.id]) return urls.current[p.id]; const r = await fetch(await cx.voice(p.id)); if (!r.ok) throw new Error(); return (urls.current[p.id] = URL.createObjectURL(await r.blob())) }
  /* plays part i from second s. A newer press replaces an older one that is still loading */
  const play = async (i, s = 0) => {
    const me = (want.current = {}), x = audio(); setErr(''); setDone(false); setSt('wait')
    try {
      const u = await load(i); if (!alive.current || want.current !== me) return
      if (x.src !== u) { x.src = u; await new Promise((ok, no) => { x.onloadedmetadata = ok; x.onerror = no; x.load() }) }
      x.currentTime = s; x.playbackRate = SPEEDS[speed]; setPi(i); setT(s); await x.play(); if (alive.current && want.current === me) { setSt('play'); if (list[i + 1]) load(i + 1).catch(() => {}) }
    } catch (e) { if (alive.current && want.current === me && e?.name !== 'AbortError') { setSt('idle'); setErr(cx.off ? 'להאזנה צריך חיבור לאינטרנט.' : 'ההקלטה לא נטענה. לוחצים שוב.') } }
  }
  const pause = () => { want.current = null; el.current?.pause(); setSt('pause') }, toggle = () => (st === 'play' ? pause() : st === 'pause' && el.current?.src ? (el.current.play(), setSt('play')) : play(pi, t))
  /* a place in the whole chapter, in seconds: finds its part and goes there */
  const seek = (g) => { let s = Math.max(0, Math.min(total - 0.5, g)), i = 0; while (i < list.length - 1 && s >= list[i].len) { s -= list[i].len; i++ } if (i === pi && el.current?.src && st !== 'idle') { el.current.currentTime = s; setT(s) } else if (st === 'play') play(i, s); else { setPi(i); setT(s); if (el.current) { el.current.pause(); el.current.removeAttribute('src') } setSt('idle') } }
  const step = (d) => { const all = list.flatMap((p, i) => p.items.map((x) => [i, x])), k = all.findIndex(([i, x]) => i === pi && x === at), to = all[Math.max(0, Math.min(all.length - 1, k + d))]; if (to) (st === 'play' ? play(to[0], to[1].a) : seek(list.slice(0, to[0]).reduce((a, p) => a + p.len, 0) + to[1].a)) }
  useEffect(() => { alive.current = true; try { const k = JSON.parse(localStorage.getItem(key) || 'null'); if (k && list[k.pi] && k.t < list[k.pi].len - 2) { setPi(k.pi); setT(k.t) } } catch { /* a private window */ }
    return () => { alive.current = false; el.current?.pause(); Object.values(urls.current).forEach((u) => URL.revokeObjectURL(u)); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none' } } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const x = audio(); x.ontimeupdate = () => { if (alive.current) setT(x.currentTime) }; x.onended = () => { if (!alive.current) return; if (list[pi + 1]) play(pi + 1, 0); else { setSt('idle'); setPi(0); setT(0); setDone(true); x.removeAttribute('src'); if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none' } try { localStorage.removeItem(key) } catch { /* a private window */ } } } }) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st === 'idle' && !t) return; try { localStorage.setItem(key, JSON.stringify({ pi, t: Math.floor(t / 5) * 5 })); localStorage.setItem('acad-hear', String(n)) } catch { /* a private window */ } }, [pi, Math.floor(t / 5), st]) // eslint-disable-line react-hooks/exhaustive-deps
  /* the lock screen: what is read now, and the same buttons */
  useEffect(() => { if (!('mediaSession' in navigator) || !at || st === 'idle') return; const m = navigator.mediaSession
    try { m.metadata = new window.MediaMetadata({ title: hearTitle(l, at.k), artist: 'Kurkoos Academy', album: l?.title || chapterName(n), artwork: [{ src: sceneUrl(sceneOf(n)), sizes: '1000x563', type: 'image/webp' }] }); m.playbackState = st === 'play' ? 'playing' : 'paused'
      for (const [k, f] of [['play', toggle], ['pause', pause], ['seekbackward', () => seek(before + t - 15)], ['seekforward', () => seek(before + t + 15)], ['previoustrack', () => step(-1)], ['nexttrack', () => step(1)]]) m.setActionHandler(k, f) } catch { /* an old browser */ } })
  if (!list.length) return <div className="ac-card"><h1>עוד אין הקלטה לפרק הזה</h1><p>אפשר לקרוא אותו בשיעור עצמו.</p><a className="ac-btn is-main" href={`#/c/${n}/0`}>לשיעור</a></div>
  const on = st === 'play', g = before + t, pace = () => { const k = (speed + 1) % SPEEDS.length; setSpeed(k); if (el.current) el.current.playbackRate = SPEEDS[k] }
  return <article className="hr8">
    <a className="ac-back" href="#/map"><Icon n="prev" size={18} /> לכל הפרקים</a>
    <header className="hr8-h"><Shot k={sceneOf(n)} first /><div><small>{chapterName(n)}, האזנה</small><h1>{l?.title || chapterName(n)}</h1><p>{mins(total)} של הקראה, ברצף. אפשר לנעול את המסך ולהמשיך להקשיב.</p></div></header>
    <section className={`hr8-p${on ? ' is-on' : ''}`} aria-label="נגן">
      <p className="hr8-now" aria-live="polite"><small>{done ? 'הפרק הסתיים' : st === 'idle' && !g ? 'מתחילים מכאן' : 'עכשיו'}</small><b>{done ? 'הקשבתם לכל הפרק' : hearTitle(l, at.k)}</b></p>
      <input className="hr8-s" type="range" min="0" max={Math.floor(total)} step="1" value={Math.floor(g)} style={{ '--v': total ? g / total : 0 }} aria-label="המקום בפרק" aria-valuetext={`${clock(g)} מתוך ${clock(total)}`} onChange={(e) => seek(+e.target.value)} />
      <p className="hr8-t" dir="ltr"><span>{clock(g)}</span><span>{clock(total)}</span></p>
      <div className="hr8-c"><button type="button" className="hr8-x" aria-label={`מהירות ${SPEEDS[speed]}. לשינוי`} onClick={pace}><bdi dir="ltr">×{SPEEDS[speed]}</bdi></button><button type="button" className="hr8-x" aria-label="15 שניות אחורה" onClick={() => seek(g - 15)}><bdi dir="ltr">−15</bdi></button>
        <button type="button" className="hr8-go" disabled={st === 'wait'} aria-label={on ? 'עצירה' : 'להאזין'} onClick={toggle}><Icon n={on ? 'pause' : 'play'} size={30} /></button>
        <button type="button" className="hr8-x" aria-label="15 שניות קדימה" onClick={() => seek(g + 15)}><bdi dir="ltr">+15</bdi></button><button type="button" className="hr8-x" aria-label="לקטע הבא" onClick={() => step(1)}><Icon n="next" size={20} /></button></div>
      {err && <p className="hr8-e" role="alert">{err}</p>}</section>
    {done && <div className="hr8-end"><a className="ac-btn is-main is-big" href={`#/c/${n}/0`}>לשיעור עצמו: שאלות ותרגול</a>{nextCh !== undefined && <a className="ac-btn is-big" href={`#/hear/${nextCh}`}>להאזין ל{chapterName(nextCh)}</a>}</div>}
    <ol className="hr8-l">{list.map((p, i) => <li key={p.id}><h2>{p.name}<small>{clock(p.len)}</small></h2><ul>{p.items.map((x) => { const me = i === pi && x === at && (st !== 'idle' || g > 0) && !done, go = list.slice(0, i).reduce((a, q) => a + q.len, 0) + x.a; return <li key={x.k} className={me ? 'is-now' : ''}><button type="button" aria-current={me ? 'true' : undefined} onClick={() => (st === 'play' ? play(i, x.a) : seek(go))}><span>{hearTitle(l, x.k)}</span><small>{clock(x.b - x.a)}</small></button></li> })}</ul></li>)}</ol>
    <p className="ac-dim hr8-n">האזנה לא מסמנת את הפרק כנלמד. השאלות, המשחקים והתרגול מחכים לכם <a href={`#/c/${n}/0`}>בשיעור עצמו</a>.</p>
  </article>
}
