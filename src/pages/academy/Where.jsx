import { chapterName, UNITS } from '../../lib/academy/core.js'
import { stateOf } from '../../lib/academy/way.js'
import { toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import { sceneOf } from './Shot.jsx'
import Tile from './Tile.jsx'
import Measure, { stagesOf } from './Measure.jsx'

/* "Where am I?": where it began, what is behind, where they stand, what is left and what is next. Only what really happened, with its date */
const D = (t) => (typeof t === 'string' ? new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long' }).format(new Date(t)) : 'היום')
const Pct = ({ v }) => <b className="wh-pct" role="img" aria-label={`${v} אחוז`}><bdi>{v}%</bdi></b>
export default function Where({ cx }) {
  const { data, sum, order } = cx, p = data.progress, c = data.course, L = Object.fromEntries(c.lessons.map((l) => [l.n, l])), next = cx.next && cx.next.split('-').map(Number), full = sum.chapters.filter((x) => x.complete).length, starts = Object.values(p.units || {}).map((u) => u.o).filter((x) => typeof x === 'string').sort()[0]
  const left = c.lessons.length - full, parts = order.length * UNITS.length, done = sum.chapters.reduce((a, x) => a + x.done, 0)
  return <section className="wh"><header><Pct v={sum.learned} /><div><h2>כמה מהקורס סיימתם</h2><p><b>{done} מתוך {parts} חלקים.</b> {starts ? `התחלתם ב-${D(starts)}. ` : done ? '' : 'עוד לא התחלתם. '}{full === 0 ? 'עוד לא הושלם פרק.' : full === 1 ? 'פרק אחד הושלם' : `${full} פרקים הושלמו`}{full > 0 && (left ? `, ונשארו ${left === 1 ? 'פרק אחד' : `${left} פרקים`}.` : '. סיימתם את הכול.')}</p>{next && <a className="ac-btn is-main" href={`#/c/${next[0]}/${next[1]}`}><Icon n="play" size={20} /> {L[next[0]].title}: {UNITS[next[1]][0]}</a>}</div></header>
    <Measure v={sum.learned / 100} n={order.length} labels={stagesOf(c, order)} name="ההתקדמות בתוכנית" text={`${full} מתוך ${order.length} פרקים הושלמו`} />
    <details className="wh-d" open={!cx.phone}><summary>פרק אחרי פרק, עם תאריכים וציונים</summary><ol className="wh-l">{order.map((n) => { const s = sum.chapters.find((x) => x.n === n), at = next?.[0] === n, dates = UNITS.map((_, u) => p.units?.[`${n}-${u}`]?.d).filter(Boolean), end = s.complete ? dates.filter((x) => typeof x === 'string').sort().at(-1) || 1 : null, weak = s.score !== null && s.score < 60
      const st = stateOf(s, at ? next[1] : null), say = s.complete ? `הושלם, ${D(end)}` : st.why ? `${st.t}: ${st.why}` : st.t
      return <li key={n} data-tone={toneOf(n)} className={`${s.complete ? 'is-ok' : at ? 'is-at' : s.done ? 'is-mid' : ''}`}><a href={`#/c/${n}/${at ? next[1] : 0}`}><Tile scene={sceneOf(n)} ok={s.complete} now={at} size={56} /><span><small>{chapterName(n)}</small><b>{L[n].title}</b><em>{say}{s.score !== null && `, מבחן ${s.score}%`}{weak && ', כדאי לחזור'}</em></span></a></li> })}</ol></details>
    <p className="ac-dim">כניסה לשיעור לא נחשבת, רק חלק שסיימתם.</p></section>
}
