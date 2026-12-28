import { useEffect, useRef, useState } from 'react'
import { RANKS, runOf } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import { Buddy, Verdict } from './Game.jsx'
import Spot from './film/Spot.jsx'
import { Site } from './film/Site.jsx'
import { play } from './sound.js'
import Mark from './Mark.jsx'
import './sim.css'

/* "My first project": one deal from the first call to the key, played by decisions. The words and the numbers are in the course file (run), the counting in core.js */
const num = (x) => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 }).format(x)
const G = [['cash', 'קופה', 'מיליון', 1], ['profit', 'רווח צפוי', 'מיליון', 1], ['months', 'זמן', 'חודשים', -1], ['risk', 'סיכון', 'מתוך 100', -1]]
/* a number that walks to its new value, so the eye sees what the decision did */
function Walk({ to }) {
  const [n, setN] = useState(to), was = useRef(to)
  useEffect(() => { const from = was.current; was.current = to; if (from === to) return undefined; if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('.ac[data-calm="1"]')) { setN(to); return undefined } let f = 0; const t0 = performance.now(), go = (t) => { const p = Math.min(1, (t - t0) / 650); setN(from + (to - from) * (1 - (1 - p) ** 3)); if (p < 1) f = requestAnimationFrame(go) }; f = requestAnimationFrame(go); return () => cancelAnimationFrame(f) }, [to])
  return <bdi>{num(Math.round(n * 100) / 100)}</bdi>
}
const Gauges = ({ s, was }) => <dl className="sm-g" aria-live="polite">{G.map(([k, l, u, good]) => { const d = was ? Math.round((s[k] - was[k]) * 100) / 100 : 0; return <div key={k} className={`is-${k}${s[k] < 0 || (k === 'risk' && s[k] >= 70) ? ' is-bad' : ''}`}><dt>{l}</dt><dd><Walk to={s[k]} />{d !== 0 && <i key={`${s.log.length}${k}`} className={d * good > 0 ? 'is-up' : 'is-down'}><bdi dir="ltr">{d > 0 ? '+' : '−'}{num(Math.abs(d))}</bdi></i>}</dd><small>{u}</small>{k === 'risk' && <span aria-hidden="true"><b style={{ transform: `scaleX(${s.risk / 100})` }} /></span>}</div> })}</dl>

export default function Sim({ cx }) {
  const sim = cx.data.course.run, kept = cx.data.progress.run || {}, [picks, setPicks] = useState(() => (kept.now && !runOf(sim, kept.now).over ? kept.now : '')), [on, setOn] = useState(!!picks), [say, setSay] = useState(null), N = sim.steps.length, top = useRef(null)
  const s = runOf(sim, picks), before = picks ? runOf(sim, picks.slice(0, -1)) : null, last = s.log.at(-1), step = sim.steps[picks.length], best = kept.best ? runOf(sim, kept.best) : null
  useEffect(() => { (top.current?.closest('dialog') || window).scrollTo(0, 0); top.current?.focus({ preventScroll: true }) }, [picks, on])
  const put = (p) => { const r = runOf(sim, p); cx.save({ run: { now: r.over ? '' : p, ...(r.over && (!best || r.score > best.score) ? { best: p } : {}) } }) }
  const choose = (i) => { const p = picks + i, r = runOf(sim, p), x = r.log.at(-1); setPicks(p); put(p); play(x.good ? 'ok' : 'no'); setSay({ ok: x.good, title: x.good ? undefined : 'יש לזה מחיר', text: x.o.say, seed: p.length, event: x.event }) }
  const next = () => { if (say?.event) { const e = say.event; setSay(null); setTimeout(() => setSay({ ev: e }), 220); if (e.hit) play('no'); return } setSay(null); if (s.over) play('win') }
  const again = () => { setPicks(''); setSay(null); setOn(true); cx.save({ run: { now: '' } }) }
  const site = <Site chapters={sim.steps.map((_, i) => ({ complete: i < s.log.length && !(s.broke && i === s.log.length - 1) }))} total={N} land={s.log.length ? s.log.length - 1 : -1} label={`הבניין: ${s.log.length} מתוך ${N}`} />
  if (!on) return <article className="sm" ref={top} tabIndex={-1}><section className="sm-open"><div className="sm-site"><Site chapters={sim.steps.map(() => ({ complete: false }))} total={N} /></div><div><p className="ac-kick">סימולטור יזמות</p><h1>{sim.title}</h1><p>{sim.intro}</p>{best && <p className="sm-best">התוצאה הטובה שלכם: <b>{best.score}</b> מתוך 100, {best.good} החלטות טובות מתוך {N}</p>}<button type="button" className="ac-btn is-go is-big" onClick={() => { play('tap'); setOn(true) }}><Icon n="play" /> {best ? 'מתחילים פרויקט חדש' : 'מתחילים'}</button><a className="ac-text" href="#/">חזרה הביתה</a><small>{sim.note}</small></div></section></article>
  const over = s.over && !say
  return <article className="sm" ref={top} tabIndex={-1}>
    <header className="ac-top"><a href="#/tools" className="ac-ic" aria-label="יציאה. ההתקדמות נשמרת"><Icon n="close" /></a><div className="ac-steps" role="progressbar" aria-label="הפרויקט" aria-valuemin="0" aria-valuemax={N} aria-valuenow={s.log.length}><b style={{ transform: `scaleX(${s.log.length / N})` }} /></div><span className="sm-of">{Math.min(N, picks.length + (say ? 0 : over ? 0 : 1))}/{N}</span></header>
    <Gauges s={s} was={say ? before : null} />
    {over ? <End s={s} sim={sim} best={best} cx={cx} site={site} again={again} /> : say ? <section className="sm-card" key={`r${picks.length}${say.ev ? 'e' : ''}`}><div className="sm-pic">{say.ev ? <Spot k={say.ev.art || 'storm'} /> : site}</div>{say.ev ? <><p className="ac-kick">{say.ev.hit ? 'מה שדילגתם עליו חזר' : 'ההכנה השתלמה'}</p><h2>{say.ev.title}</h2><p>{say.ev.text}</p></> : <><p className="ac-kick">בחרתם</p><h2>{last.o.t}</h2></>}</section>
      : <section className="sm-card" key={picks.length}><div className="sm-pic"><Spot k={step.art} /></div><h2>{step.title}</h2><p>{step.text}</p><div className="sm-opts">{step.opts.map((o, i) => <button type="button" key={o.t} className="gm-btn" onClick={() => choose(i)}>{o.t}</button>)}</div></section>}
    {say && <Verdict key={say.ev ? 'e' : 'r'} v={say.ev ? { ok: !say.ev.hit, title: say.ev.hit ? 'עכשיו רואים כמה זה עולה' : 'בדיוק בשביל זה', label: 'ממשיכים' } : { ...say, label: say.event ? 'ומה קרה אחר כך?' : s.over ? 'לתוצאה' : 'להחלטה הבאה' }} onNext={next} />}
    {!say && !over && <p className="ac-dim sm-note">{sim.note}</p>}
  </article>
}
function End({ s, sim, best, cx, site, again }) {
  const miss = s.log.filter((x) => !x.good), titles = Object.fromEntries(cx.data.course.lessons.map((l) => [l.n, l.title])), rec = !best || s.score >= best.score
  return <section className="sm-end"><div className="sm-site">{site}</div><h1>{s.broke ? 'הקופה התרוקנה' : s.good === sim.steps.length ? 'פרויקט מושלם' : s.score >= 70 ? 'הפרויקט עומד' : 'הפרויקט הסתיים, בקושי'}</h1><p className="sm-score"><b>{s.score}</b> מתוך 100{rec && !s.broke && best && s.score > 0 ? ' · התוצאה הטובה שלכם' : ''}</p><p>{s.broke ? 'בלי כסף זמין עוצרים באמצע. עדיף לגלות את זה כאן, ולא באתר.' : `${s.good} החלטות טובות מתוך ${sim.steps.length}.`}</p>
    <div className="sm-acts"><button type="button" className="ac-btn is-main is-big" onClick={again}>{miss.length ? 'מנסים שוב, אחרת' : 'פרויקט חדש'}</button><a className="ac-btn is-big" href="#/">סיום</a></div>
    {miss.length > 0 && <><h2>מה היה קורה אחרת</h2><ul className="sm-miss">{miss.map((x) => { const st = sim.steps[x.i], g = st.opts.find((o) => o.good); return <li key={x.i}><Spot k={st.art} still /><div><b>{st.title}</b><p><s>{x.o.t}</s></p><p className="is-good"><Icon n="check" size={18} /> {g?.t}</p>{titles[st.ch] && <a href={`#/c/${st.ch}/0`}>ללמוד את זה: {titles[st.ch]}</a>}</div></li> })}</ul></>}
    <p className="ac-dim">{sim.note}</p></section>
}
/** The way in, on the home page and in the toolbox */
export function SimCard({ cx }) { const sim = cx.data.course.run; if (!sim) return null; const r = cx.data.progress.run || {}, best = r.best && runOf(sim, r.best), mid = r.now && !runOf(sim, r.now).over; return <a className="sm-in" href="#/sim"><span className="sm-in__p" aria-hidden="true"><Spot k="crane" still /></span><span><small className="sm-tag"><Mark k={'sim'} size={20} />סימולטור יזמות</small><b>{sim.title}</b><em>{mid ? `באמצע: החלטה ${r.now.length + 1} מתוך ${sim.steps.length}` : best ? `התוצאה שלכם: ${best.score} מתוך 100` : `${sim.steps.length} החלטות, מהטלפון הראשון ועד המפתח`}</em></span><Icon n="next" size={24} /></a> }
/** The level in the programme, and what is still missing for the next one */
export const Rank = ({ r }) => <section className="sm-rank"><Buddy pose="hi" /><div><small>הדרגה שלכם בתוכנית</small><h2>{r.name}</h2><ol aria-hidden="true">{RANKS.map((x, i) => <li key={x} className={i <= r.k ? 'is-on' : ''} />)}</ol>{r.next ? <p>לדרגה הבאה, <b>{r.next}</b>: {r.missing.map((m) => `${m.t} (${m.have} מתוך ${m.need})`).join(', ')}</p> : <p>הגעתם לדרגה הגבוהה בתוכנית.</p>}<small>דרגת לימוד בלבד. היא לא תעודה ולא רישיון.</small></div></section>
