import { useEffect, useMemo, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { toast } from '../../lib/toast.js'
import { COUNT, MEETINGS_PAGE, MENTOR, MENTOR_NAME, OFFICE_CALENDAR, PLACE, SENDER, calendarLink, icsOf, inviteOf, isMail, lessonOrder, planDays } from '../../lib/academy/meetInvite.js'
import { Field } from './offsiteUi.jsx'
import './OffsiteTab.css'
import './LibraryTab.css'
import './AcademyTab.css'
import './CourseInvitesTab.css'

/* ============================================================
   זימונים לקורס: עשרה מפגשים עם שלומי, מוכנים לשליחה מהיומן של אפיק הנחל.
   מקלידים את הסטודנט פעם אחת. כל זימון כבר כולל את שם הקורס, הפרק, הכתובת של המשרד ואת שלומי כאורח.
   השמירה היא במחשב הזה בלבד (kc_cache_, נמחק ביציאה מהניהול). שום דבר לא נשלח מכאן בלי לחיצה ביומן.
   ============================================================ */
const KEY = 'kc_cache_course_invites'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const BLANK = { name: '', email: '', first: '', time: '18:00', minutes: 90, every: 7, days: Array(COUNT).fill(''), picks: Array(COUNT).fill(null), notes: Array(COUNT).fill(''), sent: {} }
const dayName = (d) => (d ? new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(`${d}T12:00:00Z`)) : '')

export default function CourseInvitesTab() {
  const [f, setF] = useState(() => ({ ...BLANK, ...read() })), [data, setData] = useState(null), [err, setErr] = useState('')
  useEffect(() => { adminPost('academy', { type: 's-list' }).then(setData).catch((e) => setErr(e.message)) }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(f)) }, [f])
  const course = data?.courses?.find((c) => c.id === f.course) || data?.courses?.[0], order = useMemo(() => lessonOrder(course), [course])
  const courseName = course?.title || 'ליווי יזמי נדל"ן'
  const put = (p) => setF((x) => ({ ...x, ...p })), at = (k, i, v) => setF((x) => ({ ...x, [k]: x[k].map((y, j) => (j === i ? v : y)) }))
  const lessonAt = (i) => { const n = f.picks[i]; return n === null || n === undefined ? order[i] : order.find((l) => l.n === n) }
  const student = { name: f.name, email: f.email }, sent = f.sent[f.email.trim().toLowerCase()] || {}
  const invites = Array.from({ length: COUNT }, (_, i) => inviteOf({ i: i + 1, lesson: lessonAt(i), course: courseName, student, day: f.days[i], time: f.time, minutes: +f.minutes || 90, note: f.notes[i] }))
  const plan = () => { if (!f.first) { toast.error('בוחרים את תאריך המפגש הראשון'); return } put({ days: planDays(f.first, +f.every) }) }
  const pick = (id) => { const s = data.students.find((x) => x.id === id); if (s) put({ name: s.name, email: s.email, course: s.course_id || f.course }) }
  const mark = (i) => setF((x) => { const k = x.email.trim().toLowerCase(), m = { ...(x.sent[k] || {}) }; if (m[i]) delete m[i]; else m[i] = new Date().toISOString(); return { ...x, sent: { ...x.sent, [k]: m } } })
  const ics = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsOf(invites)], { type: 'text/calendar;charset=utf-8' })); a.download = `מפגשי הקורס - ${f.name || 'סטודנט'}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const ok = f.name.trim() && isMail(f.email), ready = invites.filter((x) => x.ready).length, done = Object.keys(sent).length

  return <div className="rk acd cin">
    <section className="ly-hero"><div><p>Kurkoos Academy · זימונים</p><h3>עשרה מפגשים עם {MENTOR_NAME}</h3><span>{courseName} · {PLACE}</span><div className="rk-acts"><a className="rk-btn ly-white" href={MEETINGS_PAGE} target="_blank" rel="noopener noreferrer">יומן הפגישות עם שלומי</a><a className="rk-btn ly-line" href={OFFICE_CALENDAR} target="_blank" rel="noopener noreferrer">היומן של אפיק הנחל</a></div></div></section>

    <div className="rk-card acd-pad rk-stack"><h4>1. הסטודנט</h4>
      {data?.students?.length > 0 && <Field label="סטודנט מהאקדמיה (או מקלידים למטה)"><select value="" onChange={(e) => pick(e.target.value)}><option value="">בחירה מהרשימה…</option>{data.students.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.email}</option>)}</select></Field>}
      <div className="acd-two"><Field label="שם מלא"><input value={f.name} onChange={(e) => put({ name: e.target.value })} autoComplete="off" /></Field><Field label="מייל הסטודנט" hint={f.email && !isMail(f.email) ? 'המייל לא נראה תקין' : ''}><input type="email" dir="ltr" value={f.email} onChange={(e) => put({ email: e.target.value })} autoComplete="off" /></Field></div>
      <p className="ly-dim">בכל זימון כבר נמצאים: {MENTOR_NAME} ({MENTOR}) כאורח, שם הקורס, נושא הפרק והכתובת. הזימון יוצא מ-{SENDER}.</p>
      {data?.courses?.length > 1 && <Field label="קורס"><select value={course?.id} onChange={(e) => put({ course: e.target.value, picks: Array(COUNT).fill(null) })}>{data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>}
      {err && !data && <p className="ly-dim">פרקי הקורס לא נטענו כרגע. אפשר לשלוח, ונושא כל מפגש יהיה "מפגש ליווי".</p>}
    </div>

    <div className="rk-card acd-pad rk-stack"><h4>2. מתי</h4>
      <div className="cin-when"><Field label="המפגש הראשון"><input type="date" value={f.first} onChange={(e) => put({ first: e.target.value })} /></Field><Field label="שעה"><input type="time" value={f.time} onChange={(e) => put({ time: e.target.value })} /></Field><Field label="אורך, בדקות"><input type="number" min="15" max="480" step="15" value={f.minutes} onChange={(e) => put({ minutes: e.target.value })} /></Field><Field label="כל כמה ימים"><select value={f.every} onChange={(e) => put({ every: +e.target.value })}><option value={7}>כל שבוע</option><option value={14}>כל שבועיים</option><option value={3}>כל 3 ימים</option><option value={1}>כל יום</option></select></Field></div>
      <div className="rk-acts"><button type="button" className="rk-btn is-main" onClick={plan}>מילוי עשרת התאריכים</button><span className="ly-dim">אחר כך אפשר לשנות כל תאריך לבד.</span></div>
    </div>

    <div className="rk-card acd-pad rk-stack"><div className="cin-head"><h4>3. עשרת הזימונים</h4><span className="ly-dim">{ok ? `${ready} מוכנים · ${done} סומנו כנשלחו` : 'קודם שם ומייל של הסטודנט'}</span></div>
      <ol className="cin-list">{invites.map((x, i) => { const link = calendarLink(x), on = !!sent[x.i]; return <li key={x.i} className={on ? 'is-sent' : ''}>
        <b className="cin-n">{x.i}</b>
        <div className="cin-body"><select aria-label={`נושא מפגש ${x.i}`} value={lessonAt(i)?.n ?? ''} onChange={(e) => at('picks', i, e.target.value === '' ? null : +e.target.value)}>{!order.length && <option value="">מפגש ליווי</option>}{order.map((l) => <option key={l.n} value={l.n}>{l.title}</option>)}</select>
          <div className="cin-row"><input type="date" aria-label={`תאריך מפגש ${x.i}`} value={f.days[i]} onChange={(e) => at('days', i, e.target.value)} /><small>{dayName(f.days[i])}{f.days[i] && `, ${f.time}`}</small></div>
          <input aria-label={`הערה למפגש ${x.i}`} placeholder="הערה לסטודנט (לא חובה): מה להביא, מה להכין" value={f.notes[i]} onChange={(e) => at('notes', i, e.target.value)} />
          <details><summary>מה ייכתב בזימון</summary><p><b>{x.title}</b></p><pre>{x.details}</pre><p className="ly-dim">אורחים: {x.guests.join(', ') || 'עוד אין'}</p></details></div>
        <div className="cin-act">{x.ready ? <a className="rk-btn is-main is-small" href={link} target="_blank" rel="noopener noreferrer">פתיחה ושליחה</a> : <span className="rk-btn is-small" aria-disabled="true">{!ok ? 'חסר סטודנט' : !f.days[i] ? 'חסר תאריך' : 'חסר שעה'}</span>}<label className="rk-check"><input type="checkbox" checked={on} disabled={!ok} onChange={() => mark(x.i)} /> נשלח</label></div>
      </li> })}</ol>
      <div className="rk-acts"><button type="button" className="rk-btn" disabled={!ready} onClick={ics}>הורדת כל המפגשים כקובץ יומן (.ics)</button><button type="button" className="rk-link" onClick={() => window.confirm('לנקות את הסטודנט והתאריכים, ולהתחיל זימון חדש?') && setF({ ...BLANK, sent: f.sent, time: f.time, minutes: f.minutes, every: f.every })}>סטודנט חדש</button></div>
      <p className="ly-dim">"פתיחה ושליחה" פותח את Google Calendar בחשבון {SENDER} עם הזימון מלא. לוחצים "שמירה" ואז "שליחה", והזימון יוצא לסטודנט ולשלומי. אם נפתח חשבון אחר, מחליפים לאפיק הנחל בפינה העליונה. הקובץ (.ics) מיועד ליומן אחר, כמו Outlook, ולא שולח הזמנות בעצמו.</p>
    </div>
  </div>
}
