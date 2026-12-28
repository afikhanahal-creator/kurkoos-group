import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { plainError, toast } from '../../lib/toast.js'
import { COUNT, MEETINGS_PAGE, MENTOR, MENTOR_NAME, OFFICE_CALENDAR, PLACE, SENDER, calendarLink, icsOf, inviteOf, isMail, israelToUtc, lessonOrder, planDays } from '../../lib/academy/meetInvite.js'
import { Field } from './offsiteUi.jsx'
import './OffsiteTab.css'
import './LibraryTab.css'
import './AcademyTab.css'
import './CourseInvitesTab.css'

/* ============================================================
   זימונים לקורס: עשרה מפגשים עם שלומי, נשלחים מהיומן של אפיק הנחל (server/course-invites.js, Google Calendar API).
   מחברים את היומן פעם אחת. מקלידים את הסטודנט, בוחרים יום ושעה, ולוחצים "שליחה": גוגל שולח את ההזמנה לסטודנט ולשלומי.
   מה נשלח נקרא מהיומן עצמו. הטיוטה (סטודנט ותאריכים) נשמרת במחשב הזה בלבד (kc_cache_, נמחקת ביציאה מהניהול).
   ============================================================ */
const KEY = 'kc_cache_course_invites', api = (type, b) => adminPost('course-invites', { ...b, type })
const read = () => { try { const { sent, ...x } = JSON.parse(localStorage.getItem(KEY)) || {}; return x } catch { return {} } }
const BLANK = { name: '', email: '', first: '', time: '18:00', minutes: 90, every: 7, days: Array(COUNT).fill(''), picks: Array(COUNT).fill(null), notes: Array(COUNT).fill('') }
const dayName = (d) => (d ? new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(`${d}T12:00:00Z`)) : '')
const when = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t))
const ANSWER = { accepted: 'הסטודנט אישר', declined: 'הסטודנט סירב', tentative: 'הסטודנט אולי יגיע', needsAction: 'ממתין לתשובת הסטודנט' }
const BACK = { ok: 'היומן של אפיק הנחל מחובר', declined: 'החיבור בוטל בחלון של גוגל', scope: 'צריך לסמן בחלון של גוגל את ההרשאה ליומן', staff: 'רק צוות האתר יכול לחבר', state: 'החיבור פג. מנסים שוב', failed: 'החיבור לא הצליח. מנסים שוב' }

export default function CourseInvitesTab() {
  const [f, setF] = useState(() => ({ ...BLANK, ...read() })), [data, setData] = useState(null), [err, setErr] = useState('')
  const [link, setLink] = useState(null), [got, setGot] = useState({}), [busy, setBusy] = useState({})
  useEffect(() => { adminPost('academy', { type: 's-list' }).then(setData).catch((e) => setErr(plainError(e))) }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(f)) }, [f])
  const status = useCallback(() => api('status').then(setLink).catch(() => setLink({ connected: false, can: false })), [])
  useEffect(() => {
    const u = new URL(window.location.href), r = u.searchParams.get('cal')
    if (r) { (r === 'ok' ? toast.success : toast.error)(BACK[r] || BACK.failed); u.searchParams.delete('cal'); window.history.replaceState(null, '', u.pathname + u.search + u.hash) }
    status()
  }, [status])
  const who = f.email.trim().toLowerCase(), on = !!link?.connected
  /* what is already in the calendar for this student, read again when the mail changes */
  useEffect(() => {
    setGot({}); if (!on || !isMail(who)) return undefined
    const t = setTimeout(() => api('list', { email: who }).then((r) => setGot({ [who]: r.meetings })).catch((e) => toast.error(e.message)), 600)
    return () => clearTimeout(t)
  }, [on, who])
  const course = data?.courses?.find((c) => c.id === f.course) || data?.courses?.[0], order = useMemo(() => lessonOrder(course), [course])
  const courseName = course?.title || 'ליווי יזמי נדל"ן'
  const put = (p) => setF((x) => ({ ...x, ...p })), at = (k, i, v) => setF((x) => ({ ...x, [k]: x[k].map((y, j) => (j === i ? v : y)) }))
  const lessonAt = (i) => { const n = f.picks[i]; return n === null || n === undefined ? order[i] : order.find((l) => l.n === n) }
  const invites = Array.from({ length: COUNT }, (_, i) => inviteOf({ i: i + 1, lesson: lessonAt(i), course: courseName, student: { name: f.name, email: f.email }, day: f.days[i], time: f.time, minutes: +f.minutes || 90, note: f.notes[i] }))
  const meet = (i) => got[who]?.[i] || { state: 'none' }
  const moved = (x, m) => m.state === 'sent' && x.ready && israelToUtc(x.day, x.time).getTime() !== Date.parse(m.start)
  const todo = invites.filter((x, i) => x.ready && (meet(i).state !== 'sent' || moved(x, meet(i))))
  const keep = (i, m) => setGot((g) => ({ ...g, [who]: Array.from({ length: COUNT }, (_, k) => (k === i ? m : g[who]?.[k] || { state: 'none' })) }))

  const send = async (x) => {
    setBusy((b) => ({ ...b, [x.i]: true }))
    try { const r = await api('send', { invite: x }); keep(x.i - 1, r.meeting); return r.how } catch (e) { toast.error(`מפגש ${x.i}: ${e.message}`); if (/פג|מחובר/.test(e.message)) status(); return null } finally { setBusy((b) => ({ ...b, [x.i]: false })) }
  }
  const one = async (x) => { const how = await send(x); if (how) toast.success({ sent: `מפגש ${x.i} נשלח לסטודנט ולשלומי`, moved: `מפגש ${x.i} עודכן, והמועד החדש נשלח`, already: `מפגש ${x.i} כבר ביומן, באותו מועד` }[how]) }
  const all = async () => { if (!window.confirm(`לשלוח ${todo.length} זימונים ל-${f.name} ולשלומי, מהיומן של אפיק הנחל?`)) return; let n = 0; for (const x of todo) { if (await send(x)) n++ } toast.success(`נשלחו ${n} זימונים`) }
  const cancel = async (x) => { if (!window.confirm(`לבטל את מפגש ${x.i}? הסטודנט ושלומי יקבלו הודעת ביטול.`)) return; try { const r = await api('cancel', { email: who, i: x.i }); keep(x.i - 1, r.meeting); toast.success(`מפגש ${x.i} בוטל`) } catch (e) { toast.error(e.message) } }
  const connect = () => api('connect').then((r) => window.location.assign(r.url)).catch((e) => toast.error(e.message))
  const plan = () => { if (!f.first) { toast.error('בוחרים את תאריך המפגש הראשון'); return } put({ days: planDays(f.first, +f.every) }) }
  const pick = (id) => { const s = data.students.find((x) => x.id === id); if (s) put({ name: s.name, email: s.email, course: s.course_id || f.course }) }
  const ics = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsOf(invites)], { type: 'text/calendar;charset=utf-8' })); a.download = `מפגשי הקורס - ${f.name || 'סטודנט'}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const ok = f.name.trim() && isMail(f.email), ready = invites.filter((x) => x.ready).length, sentN = (got[who] || []).filter((m) => m.state === 'sent').length

  return <div className="rk acd cin">
    <section className="ly-hero"><div><p>Kurkoos Academy · זימונים</p><h3>עשרה מפגשים עם {MENTOR_NAME}</h3><span>{courseName} · {PLACE}</span><div className="rk-acts"><a className="rk-btn ly-white" href={MEETINGS_PAGE} target="_blank" rel="noopener noreferrer">יומן הפגישות עם שלומי</a><a className="rk-btn ly-line" href={OFFICE_CALENDAR} target="_blank" rel="noopener noreferrer">היומן של אפיק הנחל</a></div></div></section>

    <div className={`rk-card acd-pad cin-link ${on ? 'is-on' : ''}`} role="status">{!link ? <span>בודק את החיבור ליומן…</span> : on ? <><b>היומן מחובר: {link.account}</b><span className="ly-dim">{link.account && link.account.toLowerCase() !== SENDER ? `שימו לב: הזימונים יוצאים מ-${link.account} ולא מ-${SENDER}. ` : ''}לוחצים "שליחה", וגוגל שולח את ההזמנה לסטודנט ולשלומי.</span><button type="button" className="rk-link" onClick={() => window.confirm('לנתק את היומן מהאתר? הזימונים שכבר נשלחו נשארים.') && api('disconnect').then(status)}>ניתוק</button></> : <><b>{link.expired ? 'החיבור ליומן פג' : 'היומן של אפיק הנחל עוד לא מחובר'}</b><span className="ly-dim">מתחברים פעם אחת עם {SENDER}, ומאז כל זימון נשלח בלחיצה אחת מכאן.</span><button type="button" className="rk-btn is-main" disabled={!link.can} onClick={connect}>חיבור היומן של אפיק הנחל</button>{!link.can && <small className="ly-dim">חסר חיבור Google בשרת (GOOGLE_CLIENT_ID).</small>}</>}</div>

    <div className="rk-card acd-pad rk-stack"><h4>1. הסטודנט</h4>
      {data?.students?.length > 0 && <Field label="סטודנט מהאקדמיה (או מקלידים למטה)"><select value="" onChange={(e) => pick(e.target.value)}><option value="">בחירה מהרשימה…</option>{data.students.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.email}</option>)}</select></Field>}
      <div className="acd-two"><Field label="שם מלא"><input value={f.name} onChange={(e) => put({ name: e.target.value })} autoComplete="off" /></Field><Field label="מייל הסטודנט" hint={f.email && !isMail(f.email) ? 'המייל לא נראה תקין' : ''}><input type="email" dir="ltr" value={f.email} onChange={(e) => put({ email: e.target.value })} autoComplete="off" /></Field></div>
      <p className="ly-dim">בכל זימון כבר נמצאים: {MENTOR_NAME} ({MENTOR}) כאורח, שם הקורס, נושא הפרק והכתובת.</p>
      {data?.courses?.length > 1 && <Field label="קורס"><select value={course?.id} onChange={(e) => put({ course: e.target.value, picks: Array(COUNT).fill(null) })}>{data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></Field>}
      {err && !data && <p className="ly-dim">פרקי הקורס לא נטענו כרגע. אפשר לשלוח, ונושא כל מפגש יהיה "מפגש ליווי".</p>}
    </div>

    <div className="rk-card acd-pad rk-stack"><h4>2. מתי</h4>
      <div className="cin-when"><Field label="המפגש הראשון"><input type="date" value={f.first} onChange={(e) => put({ first: e.target.value })} /></Field><Field label="שעה"><input type="time" value={f.time} onChange={(e) => put({ time: e.target.value })} /></Field><Field label="אורך, בדקות"><input type="number" min="15" max="480" step="15" value={f.minutes} onChange={(e) => put({ minutes: e.target.value })} /></Field><Field label="כל כמה ימים"><select value={f.every} onChange={(e) => put({ every: +e.target.value })}><option value={7}>כל שבוע</option><option value={14}>כל שבועיים</option><option value={3}>כל 3 ימים</option><option value={1}>כל יום</option></select></Field></div>
      <div className="rk-acts"><button type="button" className="rk-btn is-main" onClick={plan}>מילוי עשרת התאריכים</button><span className="ly-dim">אחר כך אפשר לשנות כל תאריך לבד.</span></div>
    </div>

    <div className="rk-card acd-pad rk-stack"><div className="cin-head"><h4>3. עשרת הזימונים</h4><span className="ly-dim">{ok ? `${ready} מוכנים · ${sentN} נשלחו` : 'קודם שם ומייל של הסטודנט'}</span>{on && <button type="button" className="rk-btn is-main" disabled={!ok || !todo.length || Object.values(busy).some(Boolean)} onClick={all}>{todo.length ? `שליחת ${todo.length} הזימונים המוכנים` : 'אין מה לשלוח'}</button>}</div>
      <ol className="cin-list">{invites.map((x, i) => { const m = meet(i), sent = m.state === 'sent', move = moved(x, m), wait = busy[x.i]; return <li key={x.i} className={sent && !move ? 'is-sent' : ''}>
        <b className="cin-n">{x.i}</b>
        <div className="cin-body"><select aria-label={`נושא מפגש ${x.i}`} value={lessonAt(i)?.n ?? ''} onChange={(e) => at('picks', i, e.target.value === '' ? null : +e.target.value)}>{!order.length && <option value="">מפגש ליווי</option>}{order.map((l) => <option key={l.n} value={l.n}>{l.title}</option>)}</select>
          <div className="cin-row"><input type="date" aria-label={`תאריך מפגש ${x.i}`} value={f.days[i]} onChange={(e) => at('days', i, e.target.value)} /><small>{dayName(f.days[i])}{f.days[i] && `, ${f.time}`}</small></div>
          <input aria-label={`הערה למפגש ${x.i}`} placeholder="הערה לסטודנט (לא חובה): מה להביא, מה להכין" value={f.notes[i]} onChange={(e) => at('notes', i, e.target.value)} />
          {sent && <p className="cin-state">נשלח · {when(m.start)}{m.answers?.[0] && ` · ${ANSWER[m.answers[0]] || ''}`}{move && ' · המועד כאן שונה מהיומן'}{m.link && <> · <a href={m.link} target="_blank" rel="noopener noreferrer">ביומן</a></>}</p>}
          {m.state === 'cancelled' && <p className="cin-state is-off">הזימון בוטל. שליחה חוזרת מחזירה אותו.</p>}
          <details><summary>מה ייכתב בזימון</summary><p><b>{x.title}</b></p><pre>{x.details}</pre><p className="ly-dim">אורחים: {x.guests.join(', ') || 'עוד אין'}</p></details></div>
        <div className="cin-act">{!x.ready ? <span className="rk-btn is-small" aria-disabled="true">{!ok ? 'חסר סטודנט' : !f.days[i] ? 'חסר תאריך' : 'חסרה שעה'}</span>
          : on ? <button type="button" className={`rk-btn is-small ${sent && !move ? '' : 'is-main'}`} disabled={wait || (sent && !move)} onClick={() => one(x)}>{wait ? 'שולח…' : move ? 'עדכון המועד' : sent ? 'נשלח' : 'שליחה'}</button>
          : <a className="rk-btn is-small" href={calendarLink(x)} target="_blank" rel="noopener noreferrer">פתיחה ביומן</a>}
          {on && sent && <button type="button" className="rk-link is-bad" onClick={() => cancel(x)}>ביטול הזימון</button>}</div>
      </li> })}</ol>
      <div className="rk-acts"><button type="button" className="rk-btn" disabled={!ready} onClick={ics}>הורדת כל המפגשים כקובץ יומן (.ics)</button><button type="button" className="rk-link" onClick={() => window.confirm('לנקות את הסטודנט והתאריכים, ולהתחיל זימון חדש?') && setF({ ...BLANK, time: f.time, minutes: f.minutes, every: f.every })}>סטודנט חדש</button></div>
      <p className="ly-dim">{on ? 'שינוי תאריך אחרי ששלחתם: לוחצים "עדכון המועד", והסטודנט ושלומי מקבלים את המועד החדש באותו זימון.' : `עד שהיומן מחובר, "פתיחה ביומן" פותח את הזימון מלא ב-Google Calendar של ${SENDER}, ושולחים משם.`} הקובץ (.ics) מיועד ליומן אחר, כמו Outlook, ולא שולח הזמנות בעצמו.</p>
    </div>
  </div>
}
