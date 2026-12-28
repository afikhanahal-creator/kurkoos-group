import { levelOf, LEVELS, questsOf, taught } from '../../lib/academy/bank.js'
import Measure from './Measure.jsx'
import { LevelMark } from './Floors.jsx'
import './train.css'

/* the levels and the journeys, inside the chapters themselves and not only on the page of the practice */
const on = (cx) => (cx.data.course.bank || []).length > 0
/** The levels of one chapter. Closed until its first part was learned, and it says so */
export function ChapterLevels({ cx, n }) {
  const c = cx.data.course, p = cx.data.progress; if (!on(cx)) return null
  const open = taught(c, p, cx.order).includes(n), rows = LEVELS.map((l) => ({ ...l, ...levelOf(c, p, cx.order, l.lv, [n]) })).filter((x) => x.all); if (!rows.length) return null
  return <div className="cl"><p className="cl-h"><b>תרגול לפי רמה</b><span>{open ? 'שאלות מהפרק הזה בלבד' : 'נפתח אחרי החלק הראשון'}</span></p><ul>{rows.map((x) => { const got = x.right + x.self, full = got >= x.all, body = <><b><LevelMark lv={x.lv} /> {x.name}</b><Measure small v={got / x.all} n={x.all} name={`רמת ${x.name}`} text={`${got} מתוך ${x.all}`} /><em>{full ? 'הושלם' : `${got} מתוך ${x.all}`}</em></>; return <li key={x.lv} className={`is-${x.key}${full ? ' is-full' : ''}`}>{open ? <a href={`#/train/${x.lv}-${n}`}>{body}</a> : <span>{body}</span>}</li> })}</ul></div>
}
/** The levels as marks on the card of a chapter: how much of each was answered right */
export function LevelMarks({ cx, n }) {
  if (!on(cx)) return null; const l = LEVELS.map((x) => ({ ...levelOf(cx.data.course, cx.data.progress, cx.order, x.lv, [n]), name: x.name })).filter((x) => x.all); if (!l.some((x) => x.asked || x.self)) return null
  return <span className="lm" role="img" aria-label={`תרגול: ${l.map((x) => `${x.name} ${x.right + x.self} מתוך ${x.all}`).join(', ')}`}>{l.map((x) => <i key={x.lv} style={{ '--v': x.all ? (x.right + x.self) / x.all : 0 }} />)}</span>
}
/** At the end of a part: where it brought the journey of this stage, and the one next thing in it */
export function QuestLine({ cx, n }) {
  if (!on(cx)) return null; const q = questsOf(cx.data.course, cx.data.progress, cx.order).find((x) => x.ch.includes(n)); if (!q) return null
  return <div className="ql"><p><b>המשימה: {q.title}</b><span>{q.done ? 'הושלמה' : `${q.have} מתוך ${q.tasks.length}`}</span></p><Measure small v={q.have / q.tasks.length} n={q.tasks.length} name={`המשימה ${q.title}`} text={`${q.have} מתוך ${q.tasks.length}`} />{q.next && <p className="ql-n">הבא בה: <a href={q.next.href}>{q.next.title}</a>, {q.next.have} מתוך {q.next.need}</p>}</div>
}
