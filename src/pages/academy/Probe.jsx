import { useEffect, useRef, useState } from 'react'
import { FOUR, probeOf, STATE } from '../../lib/academy/probe.js'
import { Icon } from '../library/ui.jsx'
import { feel, play } from './sound.js'
import Lot from './Lot.jsx'
import './probe.css'

/* Checking a plot. The student chooses what to check and when to stop, and the drawing of the plot fills with what was really found: nothing is on it before it was checked.
   The words are in the course file, the counting in src/lib/academy/probe.js */
const T = ({ x, y, c = '', children }) => <text x={x} y={y} className={c} textAnchor="middle" direction="rtl">{children}</text>
const Unit = ({ x, y, w = 40, h = 54 }) => <g className="svy-u"><rect x={x} y={y} width={w} height={h} rx="1" /><path d={`M${x} ${y}l${w / 2} ${h / 2}l${w / 2} ${-h / 2}M${x} ${y + h}l${w / 2} ${-h / 2}l${w / 2} ${h / 2}`} /></g>
const Tree = ({ x, y, r }) => <g className="svy-t"><circle cx={x} cy={y} r={r} /><circle cx={x - r * 0.25} cy={y - r * 0.2} r={r * 0.55} /><circle cx={x} cy={y} r="3" className="n" /></g>
/** The sheet: a plot from above, in the hand of a surveyor */
export function Sheet({ x, done = [], label, cut }) {
  const on = (k) => done.includes(k), split = x.pic === 'tree' && on('office'), units = x.units === 3 ? [118, 180, 242] : split ? [116, 244] : [132, 228]
  return <svg className="svy-sheet" viewBox="0 0 400 268" preserveAspectRatio={cut ? 'xMidYMid slice' : undefined} role="img" aria-label={label || `המגרש: ${x.t}`}>
    <rect width="400" height="268" className="p" /><path className="g" d="M0 40H400M0 80H400M0 120H400M0 160H400M40 0V268M80 0V268M120 0V268M160 0V268M200 0V268M240 0V268M280 0V268M320 0V268M360 0V268" />
    <rect x="0" y="206" width="400" height="34" className="road" /><path d="M8 223H392" className="lane" />
    <rect x="96" y="34" width="208" height="164" className={`land is-${x.pic}`} />
    {x.pic === 'field' && <path className="rows" d={Array.from({ length: 9 }, (_, i) => `M104 ${50 + i * 17}q48 -7 96 0t96 0`).join('')} />}
    {x.pic === 'house' && !on('plan') && <g className="old"><rect x="150" y="76" width="96" height="70" /><path d="M150 76l48 35l48 -35M150 146l48 -35l48 35" /></g>}
    <path className={`edge${on('parcel') ? ' is-on' : ''}`} d="M96 34H304V198H96Z" />
    {on('parcel') && <g className="svy-in">{[[96, 34], [304, 34], [304, 198], [96, 198]].map(([a, b]) => <path key={`${a}${b}`} className="mk" d={`M${a - 7} ${b}h14M${a} ${b - 7}v14`} />)}<rect x="300" y="10" width="92" height="20" className="tag" /><T x={346} y={24} c="s">גוש וחלקה</T></g>}
    {on('plan') && (x.units ? <g className="svy-in"><rect x="112" y="56" width="176" height="118" className="lines" />{units.map((u) => <Unit key={u} x={u} y={86} w={split ? 40 : 42} />)}</g> : <g className="svy-in no"><path d="M112 50L288 182M288 50L112 182" /><rect x="138" y="100" width="124" height="32" /><T x={200} y={122} c="w">חקלאי, אסור לבנות</T></g>)}
    {on('street') && x.pic === 'tree' && <g className="svy-in"><Tree x={200} y={112} r={split ? 27 : 34} /></g>}{on('street') && x.pic === 'house' && <path className="svy-in slope" d="M104 188h192M284 182l12 6l-12 6" />}
    {on('sales') && <g className="svy-in">{x.sold.map((v, i) => <g key={v + i} className="sold"><path d={`M${64 + i * 116} 268v-14l20 -12l20 12v14z`} /><T x={84 + i * 116} y={264} c="w">{v}</T></g>)}</g>}
    {on('deed') && <g className="svy-in deed"><path d="M14 96h54v72h-54z" /><path d="M22 112h38M22 122h38M22 132h24" /><circle cx="54" cy="154" r="9" className={x.found.deed.on === 'ok' ? 'ok' : on('law') ? 'mid' : 'bad'} /><T x={41} y={88} c="s">נסח</T></g>}
    {on('zero') && <g className="svy-in lim"><path d="M340 60V176" />{x.max !== null && <><path d={`M326 ${x.ask > x.max ? 128 : 92}h28`} className="m" /><T x={372} y={x.ask > x.max ? 148 : 84} c="s">עד {x.max}</T></>}<circle cx="340" cy={x.max === null || x.ask > x.max ? 92 : 128} r="5" /><T x={372} y={x.max === null || x.ask > x.max ? 78 : 148} c="s">רוצים {x.ask}</T></g>}
  </svg>
}
const Four = ({ s }) => <ul className="svy-4" aria-label="ארבעת התנאים לעסקה">{FOUR.map(([k, t]) => { const v = s.state[k]; return <li key={k} className={v ? `is-${v}` : ''}><i aria-hidden="true">{v === 'yes' ? <Icon n="check" size={16} /> : v === 'no' ? <Icon n="close" size={16} /> : v === 'open' ? <Icon n="clock" size={16} /> : null}</i><b>{t}</b><small>{v ? STATE[v] : 'עוד לא בדקתם'}</small></li> })}</ul>
const daysWord = (n) => (n === 0 ? 'כמה דקות' : n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`), kept = (cx, id) => cx.data.progress.probe?.[id] || {}

export default function Probe({ cx, id }) {
  const p = cx.data.course.probe, x = p.cases.find((c) => c.id === id)
  return x ? <Work cx={cx} p={p} x={x} /> : <article className="svy is-door"><header className="ac-top"><b className="tr-n">בדיקת מגרש</b><span className="tr-gap" /><a href="#/train" className="ac-ic" aria-label="יציאה"><Icon n="close" /></a></header><h1>{p.title}</h1><p className="svy-lead">{p.intro}</p>
    <ol className="svy-c">{p.cases.map((c) => { const k = kept(cx, c.id), b = k.best && probeOf(p, c.id, k.best), mid = k.now && !probeOf(p, c.id, k.now).over; return <li key={c.id}><a href={`#/probe/${c.id}`}><Sheet cut x={c} done={b ? b.done : []} /><span><b>{c.t}</b><q>{c.say.replace(/^"|"$/g, '')}</q><small>{c.who}</small><em>{mid ? 'ממשיכים מאיפה שעצרתם' : b ? `התוצאה שלכם: ${b.score} מתוך 100` : 'מתחילים לבדוק'}</em></span></a></li> })}</ol><p className="ac-dim">{p.note}</p></article>
}
function Work({ cx, p, x }) {
  const k = kept(cx, x.id), [picks, setPicks] = useState(() => (k.now && !probeOf(p, x.id, k.now).over ? k.now : '')), [seen, setSeen] = useState(null), [mode, setMode] = useState(''), top = useRef(null), right = useRef(null), first = useRef(true)
  const s = probeOf(p, x.id, picks), best = k.best ? probeOf(p, x.id, k.best) : null, free = p.checks.some((_, i) => s.can(i) === 'free'), last = seen !== null ? s.log.find((l) => l.i === seen) : null
  useEffect(() => { if (first.current) { first.current = false; return } right.current?.focus({ preventScroll: true }); if (window.matchMedia('(max-width: 900px)').matches && !s.over) right.current?.scrollIntoView({ block: 'nearest' }); if (s.over) window.scrollTo(0, 0) }, [picks, seen, mode]) // eslint-disable-line react-hooks/exhaustive-deps
  const put = (v) => { const r = probeOf(p, x.id, v); setPicks(v); cx.save({ probe: { [x.id]: { now: r.over ? '' : v, ...(r.over && (!best || r.score > best.score) ? { best: v } : {}) } } }); return r }
  const check = (i) => { put(picks + i); setSeen(i); play('tap') }, decide = (i) => { const r = put(`${picks}d${i}`); feel(r.kind === 'right'); if (r.kind === 'right') setTimeout(() => play(r.score >= 90 ? 'perfect' : 'win'), 380) }, again = () => { put(''); setSeen(null); setMode('') }
  const head = <header className="ac-top"><span className="svy-d" role="img" aria-label={`נשארו ${s.left} ימים מתוך ${x.days}`}>{Array.from({ length: x.days }, (_, i) => <i key={i} className={i < s.left ? '' : 'is-off'} />)}</span><b className="svy-n">{s.left === 0 ? 'נגמרו הימים' : s.left === 1 ? 'נשאר יום אחד' : `נשארו ${s.left} ימים`}</b><a href="#/probe" className="ac-ic" aria-label="יציאה לשלושת המגרשים. מה שבדקתם נשמר"><Icon n="close" /></a></header>
  if (s.over) return <article className="svy" ref={top}>{head}<End p={p} x={x} s={s} best={best} again={again} cx={cx} /></article>
  return <article className="svy" ref={top}>{head}<div className="svy-g"><section className="svy-l"><h1>{x.t}</h1><p className="svy-say"><small>{x.who}:</small> {x.say}</p><Sheet x={x} done={s.done} label={`השרטוט של ${x.t}. ${s.done.length ? `בדקתם: ${s.log.map((l) => l.q.t).join(', ')}` : 'עוד לא בדקתם דבר'}`} /><Four s={s} /></section>
    <section className="svy-r" ref={right} tabIndex={-1} aria-live="polite">
      {last ? <div className={`svy-f is-${last.f.on}`} key={seen}><small>{last.q.who}</small><h2>{last.q.t}</h2><p>{last.f.t}</p><button type="button" className="ac-btn is-main is-big" onClick={() => { setSeen(null); if (!p.checks.some((_, i) => s.can(i) === 'free')) setMode('end') }}>{free ? 'רשמתי. מה עכשיו?' : 'רשמתי. מחליטים'}</button></div>
        : mode === 'end' ? <div className="svy-e"><h2>מה מחליטים?</h2><div>{x.ends.map((e, i) => (e.need.some((q) => !s.done.includes(q)) ? <p key={e.t} className="svy-shut"><Icon n="lock" size={18} /> עוד החלטה, {e.lock}</p> : <button type="button" key={e.t} onClick={() => decide(i)}>{e.t}</button>))}</div>{free && <button type="button" className="ac-text" onClick={() => setMode('')}>עוד לא. חוזרים לבדוק</button>}</div>
          : <div className="svy-q"><h2>{s.log.length ? 'מה בודקים עכשיו?' : 'מה בודקים קודם?'}</h2><ul>{p.checks.map((q, i) => { const c = s.can(i), shut = c === 'need'; return <li key={q.k} className={`is-${c}`}>{c === 'free' ? <button type="button" onClick={() => check(i)}><span><b>{q.t}</b><small>{q.why}</small></span><em>{daysWord(q.days)}</em></button> : c === 'done' ? <button type="button" onClick={() => setSeen(i)}><span><b><Icon n="check" size={16} /> {q.t}</b></span><em>קוראים שוב</em></button> : <div><span><b><Icon n={shut ? 'lock' : 'clock'} size={16} /> {q.t}</b><small>{shut ? `קודם: ${q.need.filter((n) => !s.done.includes(n)).map((n) => p.checks.find((y) => y.k === n).t).join(', ')}` : `צריך ${daysWord(q.days)}, ואין מספיק זמן`}</small></span></div>}</li> })}</ul><button type="button" className="ac-btn is-main is-big" onClick={() => setMode('end')}>יש לי מספיק. מחליטים</button></div>}
    </section></div><p className="ac-dim svy-note">{p.note}</p></article>
}
const HEAD = { right: 'החלטה נכונה, ועם בסיס', guess: 'צדקתם, אבל זה היה ניחוש', near: 'קרוב, וחסר דבר אחד', wrong: 'ההחלטה הזאת הייתה עולה לכם' }
function End({ p, x, s, best, again, cx }) {
  const miss = x.core.filter((k) => !s.done.includes(k)).map((k) => p.checks.find((q) => q.k === k)), at = p.cases.indexOf(x), next = p.cases.find((c, i) => i !== at && !kept(cx, c.id).best) || null, l = cx.data.course.lessons.find((y) => y.n === p.ch)
  return <section className="svy-end"><div className="svy-g"><div className="svy-l"><Sheet x={x} done={s.done} /><Four s={s} /></div><div className="svy-r"><p className="svy-was">החלטתם: {s.end.t}</p>{['right', 'guess'].includes(s.kind) && <Lot name={s.kind === 'right' ? 'flag' : 'level'} size={120} />}<h1>{HEAD[s.kind]}</h1><p className="svy-why">{s.end.why}</p>
    <ul className="svy-s"><li><b>{s.score}</b><small>נקודות מתוך 100</small></li><li><b>{s.core.length} מתוך {x.core.length}</b><small>בדיקות שההחלטה נשענת עליהן</small></li><li><b>{s.left}</b><small>{s.left === 1 ? 'יום שנשאר' : 'ימים שנשארו'}</small></li></ul>{best && s.score >= best.score && s.score > 0 && s.kind !== 'wrong' && <p className="ac-good">זו התוצאה הטובה שלכם במגרש הזה.</p>}
    {miss.length > 0 && <div className="svy-m"><h2>מה לא בדקתם, ומה הייתם מגלים</h2><ul>{miss.map((q) => <li key={q.k}><b>{q.t}.</b> {x.found[q.k].t}</li>)}</ul></div>}{!miss.length && s.extra.length > 0 && <p className="svy-x">{s.extra.map((l2) => l2.q.t).join(', ')}: {s.extra.length === 1 ? 'בדיקה טובה, אבל במגרש הזה היא לא שינתה את ההחלטה.' : 'בדיקות טובות, אבל במגרש הזה הן לא שינו את ההחלטה.'}</p>}
    <div className="ac-row">{next && <a className="ac-btn is-main is-big" href={`#/probe/${next.id}`}>למגרש הבא: {next.t}</a>}<button type="button" className={`ac-btn is-big${next ? '' : ' is-main'}`} onClick={again}>בודקים שוב, אחרת</button><a className="ac-btn is-big" href="#/probe">לשלושת המגרשים</a></div>{l && <a className="svy-back" href={`#/c/${l.n}/0`}>ללמוד את זה שוב: {l.title}</a>}</div></div></section>
}
/** The way in, from the toolbox and from the chapter */
export function ProbeCard({ cx }) { const p = cx.data.course.probe; if (!p) return null; const b = p.cases.map((c) => kept(cx, c.id).best && probeOf(p, c.id, kept(cx, c.id).best)).filter(Boolean); return <a className="tl-card svy-card" href="#/probe"><span><Sheet cut x={p.cases[p.cases.length > 1 ? 1 : 0]} done={['parcel', 'plan', 'sales']} /></span><span><small>בדיקת מגרש</small><b>{p.title}</b><em>{b.length ? `${b.length} מתוך ${p.cases.length} מגרשים, הכי טוב: ${Math.max(...b.map((r) => r.score))} מתוך 100` : `${p.cases.length} מגרשים. לכל אחד תשובה אחרת`}</em></span><Icon n="next" size={24} /></a> }
