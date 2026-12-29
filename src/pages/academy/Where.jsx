import { chapterName, UNITS } from '../../lib/academy/core.js'
import { stateOf } from '../../lib/academy/way.js'

/* The whole way as one building: a floor for each chapter, from the ground up, and a window for each of its four parts. A window is lit only when the part was finished.
   Every floor leads to its chapter, and says in words what the picture shows: the state, the date and the mark. Only what really happened */
export const D = (t) => (typeof t === 'string' ? new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long' }).format(new Date(t)) : 'היום')
export default function Where({ cx }) {
  const { data, sum, order } = cx, p = data.progress, L = Object.fromEntries(data.course.lessons.map((l) => [l.n, l])), next = cx.next && cx.next.split('-').map(Number), all = order.length > 0 && sum.chapters.every((x) => x.complete)
  return <section className={`bd${all ? ' is-all' : ''}`} aria-labelledby="bd"><header><h2 id="bd">הבניין שלכם</h2><p>כל פרק הוא קומה, וכל חלק שסיימתם מדליק בה חלון.</p></header>
    <div className="bd-top" aria-hidden="true"><i /></div>
    <ol>{order.map((n) => { const s = sum.chapters.find((x) => x.n === n), at = next?.[0] === n, dates = UNITS.map((_, u) => p.units?.[`${n}-${u}`]?.d).filter(Boolean), end = s.complete ? dates.filter((x) => typeof x === 'string').sort().at(-1) || 1 : null, st = stateOf(s, at ? next[1] : null)
      const say = s.complete ? `הושלם, ${D(end)}` : st.k === 'mid' ? `${s.done} מתוך ${UNITS.length} חלקים` : st.t, k = s.complete ? 'is-ok' : at ? 'is-at' : s.done ? 'is-mid' : 'is-new'
      return <li key={n} className={k}><a href={`#/c/${n}/${at ? next[1] : 0}`}><span className="bd-t"><b><small>{chapterName(n)}</small> {L[n].title}</b><em>{say}{s.score !== null && `, מבחן ${s.score}%`}{s.score !== null && s.score < 60 && ', כדאי לחזור'}</em></span><span className="bd-f" aria-hidden="true">{UNITS.map((u, i) => <i key={u[0]} className={p.units?.[`${n}-${i}`]?.d ? 'is-lit' : at && next[1] === i ? 'is-next' : ''} />)}</span></a></li> })}</ol>
    <div className="bd-land" aria-hidden="true" /></section>
}
