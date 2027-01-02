import { useState } from 'react'
import { chapterName, UNITS } from '../../lib/academy/core.js'
import { stateOf } from '../../lib/academy/way.js'

/* The whole way as one building: a floor for each chapter, from the ground up, and a window for each of its four parts. A window is lit only when the part was finished.
   On a phone the floors nobody reached yet stand as one frame, and a press shows them (S114).
   Every floor leads to its chapter, and says in words what the picture shows: the state, the date and the mark. Only what really happened */
export const D = (t) => (typeof t === 'string' ? new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long' }).format(new Date(t)) : 'היום')
export default function Where({ cx }) {
  const { data, sum, order } = cx, p = data.progress, L = Object.fromEntries(data.course.lessons.map((l) => [l.n, l])), next = cx.next && cx.next.split('-').map(Number), all = order.length > 0 && sum.chapters.every((x) => x.complete), [whole, setWhole] = useState(false)
  /* the next floor after the last one that was touched is still shown by name */
  const reached = order.reduce((a, n, i) => (sum.chapters.find((x) => x.n === n)?.done || next?.[0] === n ? i : a), 0), far = cx.phone && !whole ? order.slice(reached + 2) : [], shown = far.length > 1 ? order.slice(0, reached + 2) : order
  return <section className={`bd${all ? ' is-all' : ''}`} aria-labelledby="bd"><header><h2 id="bd">הבניין שלכם</h2><p>כל פרק הוא קומה, וכל חלק שסיימתם מדליק בה חלון.</p></header>
    <div className="bd-top" aria-hidden="true"><i /></div>
    <ol>{shown.map((n) => { const s = sum.chapters.find((x) => x.n === n), at = next?.[0] === n, dates = UNITS.map((_, u) => p.units?.[`${n}-${u}`]?.d).filter(Boolean), end = s.complete ? dates.filter((x) => typeof x === 'string').sort().at(-1) || 1 : null, st = stateOf(s, at ? next[1] : null)
      const say = s.complete ? `הושלם, ${D(end)}` : st.k === 'mid' ? `${s.done} מתוך ${UNITS.length} חלקים` : st.t, k = s.complete ? 'is-ok' : at ? 'is-at' : s.done ? 'is-mid' : 'is-new'
      return <li key={n} className={k}><a href={`#/c/${n}/${at ? next[1] : 0}`}><span className="bd-t"><b><small>{chapterName(n)}</small> {L[n].title}</b><em>{say}{s.score !== null && `, מבחן ${s.score}%`}{s.score !== null && s.score < 60 && ', כדאי לחזור'}</em></span><span className="bd-f" aria-hidden="true">{UNITS.map((u, i) => <i key={u[0]} className={p.units?.[`${n}-${i}`]?.d ? 'is-lit' : at && next[1] === i ? 'is-next' : ''} />)}</span></a></li> })}{shown.length < order.length && <li className="is-new is-far"><button type="button" onClick={() => setWhole(true)}><span className="bd-t"><b>עוד {far.length} קומות בדרך</b><em>לראות את כולן</em></span><span className="bd-f" aria-hidden="true" /></button></li>}</ol>
    <div className="bd-land" aria-hidden="true" /></section>
}
