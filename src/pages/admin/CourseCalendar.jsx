import { daysOf, israelOf, shiftMonth } from '../../lib/academy/meetInvite.js'
import { Ic } from './offsiteUi.jsx'

/* The month of the course invites. A day is one button: pressing it chooses the date of the meeting. What stands in the calendar of
   Afik Hanahal is inside the day: this student's meetings, the other students', and the hours that are taken by anything else. */
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const monthName = (m) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00Z`))
const long = (d) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${d}T12:00:00Z`))

const KEY = [['is-mine', 'הסטודנט הזה'], ['is-other', 'סטודנט אחר'], ['is-busy', 'תפוס ביומן']]
export default function CourseCalendar({ month, onMonth, today, events, plans, chosen, onPick, off, loading, label, legend = KEY }) {
  const weeks = daysOf(month, today), here = month === today.slice(0, 7), last = weeks.at(-1).slice(0, 7), by = {}
  for (const e of events) (by[israelOf(e.start).day] ||= []).push(e)
  for (const p of plans) (by[p.day] ||= []).push(p)
  return <section className="cc" aria-label="לוח השנה" aria-busy={loading}>
    <header className="cc-h"><h4 aria-live="polite">{here && last !== month ? `${monthName(month)} עד ${monthName(last)}` : monthName(month)}</h4>{loading && <span className="ly-dim" role="status">קורא מהיומן…</span>}
      <div><button type="button" className="rk-btn is-small" disabled={month === today.slice(0, 7)} onClick={() => onMonth(today.slice(0, 7))}>החודש</button><button type="button" className="rk-icon" aria-label="החודש הקודם" disabled={month <= today.slice(0, 7)} onClick={() => onMonth(shiftMonth(month, -1))}><Ic n="prev" /></button><button type="button" className="rk-icon" aria-label="החודש הבא" onClick={() => onMonth(shiftMonth(month, 1))}><Ic n="next" /></button></div></header>
    <div className="cc-w" aria-hidden="true">{DAYS.map((d) => <span key={d}><b>{d}</b><i>{d === 'שבת' ? 'ש' : { ראשון: 'א', שני: 'ב', שלישי: 'ג', רביעי: 'ד', חמישי: 'ה', שישי: 'ו' }[d]}</i></span>)}</div>
    <div className="cc-g">{weeks.map((d) => {
      const list = (by[d] || []).sort((a, b) => (a.time || israelOf(a.start).time).localeCompare(b.time || israelOf(b.start).time)), past = d < today, out = !here && d.slice(0, 7) !== month
      const says = list.map((e) => (e.kind === 'busy' ? `תפוס ב-${israelOf(e.start).time}` : e.say ? `${e.say} ב-${e.time || israelOf(e.start).time}` : `${e.name ? `${e.name}, ` : ''}מפגש ${e.i} ב-${e.time || israelOf(e.start).time}${e.kind === 'plan' ? ', עוד לא נשלח' : ''}`)).join('. ')
      return <button type="button" key={d} disabled={past || off} aria-pressed={chosen === d} aria-current={d === today ? 'date' : undefined} aria-label={`${long(d)}. ${label ? `${label}. ` : ''}${says}`}
        className={`cc-d${out ? ' is-out' : ''}${past ? ' is-past' : ''}${d === today ? ' is-today' : ''}${chosen === d ? ' is-chosen' : ''}`} onClick={() => onPick(d)}>
        <span className="cc-n">{+d.slice(8)}</span>{here && d.slice(8) === '01' && <small className="cc-m">{new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', month: 'long' }).format(new Date(`${d}T12:00:00Z`))}</small>}
        {list.slice(0, 3).map((e, k) => <span key={k} className={`cc-e is-${e.kind}`}><b>{e.kind === 'busy' ? '' : e.i ?? ''}</b><span>{e.kind === 'busy' ? `תפוס ${israelOf(e.start).time}` : e.kind === 'other' ? e.name : e.time || israelOf(e.start).time}</span></span>)}
        {list.length > 3 && <span className="cc-more">ועוד {list.length - 3}</span>}
      </button>
    })}</div>
    <ul className="cc-key">{legend.map(([c, t]) => <li key={c}><i className={c} />{t}</li>)}</ul>
  </section>
}
