import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { plainError, toast } from '../../lib/toast.js'
import { COUNT, MEETINGS_PAGE, MENTOR, MENTOR_NAME, OFFICE_CALENDAR, SENDER, calendarLink, clashes, cleanStudent, daysOf, icsOf, inviteOf, isMail, israelOf, israelToUtc, lessonFor, lessonOrder, planDays } from '../../lib/academy/meetInvite.js'
import CourseCalendar from './CourseCalendar.jsx'
import { Field, Ic, Modal } from './offsiteUi.jsx'
import { Choice, DayPick, Segment, TimePick } from './Pickers.jsx'
import './OffsiteTab.css'
import './LibraryTab.css'
import './AcademyTab.css'
import './CourseInvitesTab.css'

/* ============================================================
   זימונים לקורס: סטודנט נרשם פעם אחת. בוחרים אותו, בוחרים מפגש, ולוחצים על יום בלוח: הזימון יוצא מהיומן של אפיק הנחל
   לסטודנט ולשלומי (server/course-invites.js, Google Calendar API). בין הלחיצה לשליחה יש כמה שניות לביטול, כי ההזמנה מגיעה לאנשים.
   מה נשלח ומה תפוס נקרא מהיומן עצמו, כשפותחים, כשמחליפים חודש ואחרי שליחה. אין טיימר שקורא.
   ============================================================ */
const api = (type, b) => adminPost('course-invites', { ...b, type }), WAIT = 6
const dayLong = (d) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${d}T12:00:00Z`))
const dayShort = (d) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(`${d}T12:00:00Z`))
const ANSWER = { accepted: 'הסטודנט אישר', declined: 'הסטודנט סירב', tentative: 'אולי יגיע', needsAction: 'ממתין לתשובה' }
const BACK = { ok: 'היומן של אפיק הנחל מחובר', declined: 'החיבור בוטל בחלון של גוגל', scope: 'צריך לסמן בחלון של גוגל את ההרשאה ליומן', staff: 'רק צוות האתר יכול לחבר', state: 'החיבור פג. מנסים שוב', failed: 'החיבור לא הצליח. מנסים שוב' }
const DONE = { sent: 'הזימון נשלח', moved: 'המועד החדש נשלח', changed: 'הזימון עודכן ונשלח', already: 'הזימון כבר ביומן, בלי שינוי' }
const none = { state: 'none' }, LAST = 'kc_cache_course_invites'
const lastOne = () => { try { return JSON.parse(localStorage.getItem(LAST))?.email || '' } catch { return '' } }

function StudentForm({ first, courses, onSave, onClose }) {
  const [s, setS] = useState(() => ({ time: '18:00', minutes: 90, course: courses[0]?.id || '', name: '', email: '', ...first })), [busy, setBusy] = useState(false), put = (k) => (e) => setS({ ...s, [k]: e.target.value }), to = (k) => (v) => setS({ ...s, [k]: v })
  const bad = s.email && !isMail(s.email), go = async (e) => { e.preventDefault(); setBusy(true); try { await onSave(s) } catch (x) { toast.error(plainError(x)); setBusy(false) } }
  return <Modal title={first?.email ? 'פרטי הסטודנט' : 'סטודנט חדש'} sub="ממלאים פעם אחת. אחר כך רק בוחרים תאריך." onClose={onClose}><form className="rk-stack" onSubmit={go}>
    <div className="acd-two"><Field label="שם מלא"><input required minLength={2} value={s.name} onChange={put('name')} autoComplete="off" /></Field><Field label="מייל" hint={bad ? 'המייל לא נראה תקין' : first?.email ? 'מתקנים מייל באקדמיה: סיכומי שיעור, עריכת הרשימה' : 'לכאן יגיעו הזימונים'}><input type="email" dir="ltr" required readOnly={!!first?.email} value={s.email} onChange={put('email')} autoComplete="off" /></Field></div>
    <div className="acd-two"><div className="rk-field"><span>השעה הקבועה</span><TimePick label="השעה הקבועה" value={s.time} minutes={+s.minutes} onChange={to('time')} /></div><div className="rk-field"><span>אורך המפגש, בדקות</span><Segment label="אורך המפגש, בדקות" value={+s.minutes} options={[...new Set([45, 60, 90, 120, +s.minutes])].sort((a, b) => a - b).map((m) => [m, String(m)])} onChange={to('minutes')} /></div></div>
    {courses.length > 1 && <div className="rk-field"><span>קורס</span><Choice label="קורס" value={s.course} options={courses.map((c) => [c.id, c.title])} onChange={to('course')} /></div>}
    <p className="ly-dim">{MENTOR_NAME} ({MENTOR}) מוזמן לכל מפגש לבד. אין צורך להוסיף אותו.</p>
    <div className="rk-acts"><button type="submit" className="rk-btn is-main" disabled={busy || bad}>{busy ? 'שומר…' : 'שמירה'}</button><button type="button" className="rk-btn" onClick={onClose}>ביטול</button></div></form></Modal>
}

export default function CourseInvitesTab() {
  const today = israelOf(Date.now()).day
  const [data, setData] = useState(null), [mine, setMine] = useState(null), [link, setLink] = useState(null), [who, setWho] = useState(lastOne), [form, setForm] = useState(null)
  const [month, setMonth] = useState(today.slice(0, 7)), [cal, setCal] = useState({ ours: [], busy: [] }), [reading, setReading] = useState(false), [got, setGot] = useState({})
  const [at, setAt] = useState(null), [ask, setAsk] = useState(null), [left, setLeft] = useState(null), [busy, setBusy] = useState(false), [plans, setPlans] = useState({}), [bulk, setBulk] = useState({ first: '', every: 7 }), bar = useRef(null), ten = useRef(null), [apiOff, setOff] = useState('')
  useEffect(() => { adminPost('academy', { type: 's-list' }).then(setData).catch(() => setData({ students: [], courses: [] })); api('students').then((r) => setMine(r.students)).catch((e) => { setMine([]); toast.error(plainError(e)) }) }, [])
  const status = useCallback(() => api('status').then(setLink).catch(() => setLink({ connected: false, can: false })), [])
  useEffect(() => {
    const u = new URL(window.location.href), r = u.searchParams.get('cal')
    if (r) { (r === 'ok' ? toast.success : toast.error)(BACK[r] || BACK.failed); u.searchParams.delete('cal'); window.history.replaceState(null, '', u.pathname + u.search + u.hash) }
    status()
  }, [status])
  const on = !!link?.connected && !apiOff, courses = data?.courses || []
  /* the students of the academy are here by themselves; what the office wrote about them wins */
  const people = useMemo(() => { const m = new Map(); for (const s of data?.students || []) if (isMail(s.email) && s.email.toLowerCase() !== MENTOR) m.set(s.email.toLowerCase(), cleanStudent({ name: s.name, email: s.email, course: s.course_id })); for (const s of mine || []) m.set(s.email, { ...s, own: true }); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'he')) }, [data, mine])
  const st = people.find((p) => p.email === who) || null, email = st?.email || ''
  const choose = (e) => { setWho(e); setAsk(null); setAt(null); setPlans({}); try { localStorage.setItem(LAST, JSON.stringify({ email: e })) } catch { /* a convenience only */ } }
  const course = courses.find((c) => c.id === st?.course) || courses[0], order = useMemo(() => lessonOrder(course), [course]), courseName = course?.title || 'ליווי יזמי נדל"ן'
  const fail = useCallback((e) => { if (e.code === 'api-off') { setOff(e.fix); return } toast.error(plainError(e)); if (/פג|מחובר/.test(e.message)) status() }, [status])
  const readMonth = useCallback(async () => { if (!on) return; const g = daysOf(month, today); setReading(true); try { setCal(await api('month', { from: g[0], to: g.at(-1) })); setOff('') } catch (e) { fail(e) } finally { setReading(false) } }, [on, month, today, fail])
  useEffect(() => { readMonth() }, [readMonth])
  useEffect(() => { if (!on || !email) return undefined; let off = false; api('list', { email }).then((r) => !off && setGot((g) => ({ ...g, [email]: r.meetings }))).catch((e) => !off && fail(e)); return () => { off = true } }, [on, email, fail])
  const meets = got[email], known = !on || !!meets, meet = (i) => meets?.[i - 1] || none, sent = Array.from({ length: COUNT }, (_, k) => meet(k + 1)).filter((m) => m.state === 'sent')
  const next = Array.from({ length: COUNT }, (_, k) => k + 1).find((i) => meet(i).state !== 'sent' && !plans[i]) || null, i = at || next || 1, m = meet(i)
  const lesson = (k) => lessonFor(order, k, st?.picks?.[k])
  const invite = (k, day, time = st?.time) => inviteOf({ i: k, lesson: lesson(k), course: courseName, student: st, day, time, minutes: st?.minutes || 90, note: st?.notes?.[k] || '' })
  /* everything that already stands at that hour, without the meeting itself */
  const taken = (k, day, time) => [...clashes(cal.busy, day, time, st?.minutes || 90), ...clashes(cal.ours.filter((e) => !(e.email === email && e.i === k)), day, time, st?.minutes || 90)]
  const crash = ask ? taken(ask.i, ask.day, ask.time) : []

  const pick = (day) => { if (!st || !known || busy) return; const time = m.state === 'sent' ? israelOf(m.start).time : st.time, hot = taken(i, day, time).length > 0, past = israelToUtc(day, time) < new Date(); if (m.state === 'sent' && israelOf(m.start).day === day) { toast.info?.('המפגש כבר נמצא ביום הזה'); return } setAsk({ i, day, time, move: m.state === 'sent' }); setLeft(on && !hot && !past ? WAIT : null) }
  const send = async (a) => {
    setLeft(null); setBusy(true)
    try { const r = await api('send', { invite: invite(a.i, a.day, a.time) }); setGot((g) => ({ ...g, [email]: Array.from({ length: COUNT }, (_, k) => (k === a.i - 1 ? r.meeting : g[email]?.[k] || none)) })); setPlans((p) => { const { [a.i]: _, ...x } = p; return x }); return r.how } catch (e) { fail(e); return null } finally { setBusy(false) }
  }
  const go = async () => { const a = ask; if (!a || busy) return; const how = await send(a); if (how) { toast.success(`${DONE[how]}: מפגש ${a.i}, ${dayLong(a.day)} ב-${a.time}. ל${st.name} ולשלומי`); setAsk(null); setAt(null); readMonth() } }
  const later = useRef(go); later.current = go
  useEffect(() => { if (left === null) return undefined; if (left <= 0) { later.current(); return undefined } const t = setTimeout(() => setLeft((n) => (n === null ? null : n - 1)), 1000); return () => clearTimeout(t) }, [left])
  useEffect(() => { if (ask) bar.current?.scrollIntoView({ block: 'nearest' }) }, [ask])
  useEffect(() => { const el = ten.current?.children[i - 1], box = ten.current; if (el && box && box.scrollWidth > box.clientWidth) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' }) }, [i, email])
  const cancel = async () => { if (!window.confirm(`לבטל את מפגש ${i}? ${st.name} ושלומי יקבלו הודעת ביטול.`)) return; try { const r = await api('cancel', { email, i }); setGot((g) => ({ ...g, [email]: g[email].map((x, k) => (k === i - 1 ? r.meeting : x)) })); toast.success(`מפגש ${i} בוטל, וההודעה נשלחה`); readMonth() } catch (e) { fail(e) } }
  const again = async () => { const x = israelOf(m.start), how = await send({ i, day: x.day, time: x.time }); if (how) { toast.success(`${DONE[how]}: מפגש ${i}`); readMonth() } }
  const save = async (s) => { const r = await api('student', { student: s }); setMine((l) => [...(l || []).filter((x) => x.email !== r.student.email), r.student]); return r.student }
  const keep = (p) => save({ ...st, ...p }).catch(fail)
  const forget = async () => { if (!window.confirm(`להסיר את ${st.name} מהרשימה? זימונים שנשלחו נשארים ביומן.`)) return; try { await api('forget', { email }); setMine((l) => l.filter((x) => x.email !== email)); choose('') } catch (e) { fail(e) } }
  const connect = () => api('connect').then((r) => window.location.assign(r.url)).catch(fail)
  const fill = () => { const free = Array.from({ length: COUNT }, (_, k) => k + 1).filter((k) => meet(k).state !== 'sent'), d = planDays(bulk.first, bulk.every, free.length); setPlans(Object.fromEntries(free.map((k, n) => [k, d[n]]))); setMonth(bulk.first.slice(0, 7)) }
  const planned = Object.entries(plans).map(([k, day]) => ({ i: +k, day })), hits = planned.filter((p) => taken(p.i, p.day, st?.time).length)
  const sendAll = async () => { if (!window.confirm(`לשלוח ${planned.length} זימונים ל${st.name} ולשלומי?${hits.length ? ` שימו לב: ב-${hits.length} מהם השעה תפוסה ביומן.` : ''}`)) return; let n = 0; for (const p of planned) { if (await send({ i: p.i, day: p.day, time: st.time })) n++; else break } toast.success(`נשלחו ${n} זימונים`); readMonth() }
  const ics = () => { const all = Array.from({ length: COUNT }, (_, k) => k + 1).map((k) => { const x = meet(k); if (x.state === 'sent') { const w = israelOf(x.start); return invite(k, w.day, w.time) } return invite(k, plans[k] || '') }), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsOf(all)], { type: 'text/calendar;charset=utf-8' })); a.download = `מפגשי הקורס - ${st.name}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const names = Object.fromEntries(people.map((p) => [p.email, p.name])), events = [...cal.ours.map((e) => ({ ...e, kind: e.email === email ? 'mine' : 'other', name: e.email === email ? '' : names[e.email] || 'סטודנט' })), ...cal.busy.map((e) => ({ ...e, kind: 'busy' }))]
  const drafts = [...planned.map((p) => ({ ...p, time: st?.time, kind: 'plan' })), ...(ask ? [{ i: ask.i, day: ask.day, time: ask.time, kind: 'plan' }] : [])]
  const show = ask ? invite(ask.i, ask.day, ask.time) : m.state === 'sent' ? invite(i, israelOf(m.start).day, israelOf(m.start).time) : invite(i, '')

  return <div className="rk acd cin">
    <div className={`cin-link ${on ? 'is-on' : ''}`} role="status">{!link ? <span>בודק את החיבור ליומן…</span> : apiOff ? <><div><b>החשבון מחובר. נשאר להפעיל את היומן ב-Google</b><p>הכפתור פותח את הפרויקט הנכון. לוחצים שם על Enable, מחכים כמה דקות וחוזרים לכאן.</p></div><a className="rk-btn is-main" href={apiOff} target="_blank" rel="noopener noreferrer">הפעלה ב-Google</a><button type="button" className="rk-btn" onClick={() => { setOff(''); setGot({}); }}>הפעלתי, לבדוק שוב</button></> : on ? <><b><Ic n="check" size={18} /> מחובר ליומן ולמייל של {link.account}</b>{link.account && link.account.toLowerCase() !== SENDER && <span className="is-bad">שימו לב: זה לא {SENDER}</span>}<a className="rk-link" href={OFFICE_CALENDAR} target="_blank" rel="noopener noreferrer">פתיחת היומן</a><a className="rk-link" href={MEETINGS_PAGE} target="_blank" rel="noopener noreferrer">כל הפגישות עם שלומי</a><button type="button" className="rk-link" onClick={() => window.confirm('לנתק את היומן מהאתר? הזימונים שכבר נשלחו נשארים.') && api('disconnect').then(status)}>ניתוק</button></>
      : <><div><b>{link.expired ? 'החיבור ליומן פג' : 'נשאר לחבר את היומן של אפיק הנחל'}</b><p>מתחברים פעם אחת עם {SENDER}. מאז, בחירת יום בלוח שולחת את הזימון.</p></div><button type="button" className="rk-btn is-main" disabled={!link.can} onClick={connect}>חיבור היומן</button>{!link.can && <small>חסר חיבור Google בשרת (GOOGLE_CLIENT_ID).</small>}</>}</div>

    <div className="cin-top"><div className="cin-people" role="group" aria-label="בחירת סטודנט">{people.map((p) => <button key={p.email} type="button" aria-pressed={p.email === email} className={p.email === email ? 'is-on' : ''} onClick={() => choose(p.email)}>{p.name}</button>)}<button type="button" className="is-new" onClick={() => setForm({})}><Ic n="plus" size={18} /> סטודנט חדש</button></div></div>

    {!st ? <div className="cin-none"><h3>{mine === null || !data ? 'טוען את הסטודנטים…' : people.length ? 'למי שולחים זימון?' : 'מוסיפים את הסטודנט הראשון'}</h3><p>{people.length ? 'בוחרים סטודנט מהרשימה למעלה.' : 'שם ומייל, פעם אחת. אחר כך רק בוחרים יום בלוח השנה.'}</p>{mine && data && !people.length && <button type="button" className="rk-btn is-main" onClick={() => setForm({})}>סטודנט חדש</button>}</div> : <div className="cin-desk">
      <aside className="cin-side"><header><div><h3>{st.name}</h3><p><bdi dir="ltr">{st.email}</bdi></p><p>{st.time}, {st.minutes} דקות. {sent.length} מתוך {COUNT} נשלחו</p></div><button type="button" className="rk-link" onClick={() => setForm(st)}>עריכה</button></header>
        <ol className="cin-ten" ref={ten}>{Array.from({ length: COUNT }, (_, k) => k + 1).map((k) => { const x = meet(k), w = x.state === 'sent' ? israelOf(x.start) : null, d = plans[k]; return <li key={k}><button type="button" aria-pressed={k === i} className={`${k === i ? 'is-on ' : ''}${w ? 'is-sent' : ''}`} onClick={() => { setAt(k); setAsk(null); setLeft(null); if (w) setMonth(w.day.slice(0, 7)) }}><b>{k}</b><span>{lesson(k)?.title || 'מפגש ליווי'}<small className={x.answers?.[0] === 'declined' ? 'is-bad' : ''}>{w ? `${dayShort(w.day)}, ${w.time} · ${ANSWER[x.answers?.[0]] || 'נשלח'}` : d ? `${dayShort(d)}, עוד לא נשלח` : x.state === 'cancelled' ? 'בוטל' : known ? 'עוד לא נקבע' : 'בודק…'}</small></span></button></li> })}</ol></aside>

      <div className="cin-main">
        <div className="cin-say"><h3>{m.state === 'sent' ? `להעביר את מפגש ${i}? לוחצים על יום אחר` : `באיזה יום מפגש ${i}?`}</h3><p>{lesson(i)?.title || 'מפגש ליווי'}{m.state === 'sent' && `. עכשיו: ${dayLong(israelOf(m.start).day)} ב-${israelOf(m.start).time}`}</p></div>
        <CourseCalendar month={month} onMonth={setMonth} today={today} events={events} plans={drafts} chosen={ask?.day} onPick={pick} off={!known || busy} loading={reading} label={`לקביעת מפגש ${i}`} />
        {ask && <div className={`cin-go${crash.length ? ' is-hot' : ''}`} ref={bar} role="status"><div><b>{ask.move ? 'העברת' : ''} מפגש {ask.i}, {dayLong(ask.day)}</b><p>{crash.length ? `השעה תפוסה ביומן (${crash.map((c) => `${israelOf(c.start).time} עד ${israelOf(c.end).time}`).join(', ')}). אפשר לשנות שעה או לשלוח בכל זאת.` : left !== null ? `נשלח לבד בעוד ${left} שניות, ל${st.name} ולשלומי.` : `ל${st.name} ולשלומי, מהיומן של אפיק הנחל.`}</p></div>
          <div className="cin-hour"><TimePick label={`שעת מפגש ${ask.i}`} value={ask.time} minutes={st.minutes} onOpen={() => setLeft(null)} onChange={(time) => setAsk({ ...ask, time })} state={(t) => (israelToUtc(ask.day, t) < new Date() ? 'past' : taken(ask.i, ask.day, t).length ? 'busy' : '')} /></div>
          {on ? <button type="button" className="rk-btn is-main" disabled={busy || !show.ready} onClick={go}>{busy ? 'שולח…' : left !== null ? `לשלוח עכשיו (${left})` : crash.length ? 'לשלוח בכל זאת' : 'שליחת הזימון'}</button> : <a className="rk-btn is-main" href={calendarLink(show)} target="_blank" rel="noopener noreferrer">פתיחה ביומן ושליחה משם</a>}
          <button type="button" className="rk-btn" disabled={busy} onClick={() => { setLeft(null); setAsk(null) }}>ביטול</button>{left !== null && <i className="cin-time" style={{ '--s': `${WAIT}s` }} aria-hidden="true" />}</div>}

        <div className="cin-more">
          {m.state === 'sent' && !ask && <div className="rk-acts">{m.link && <a className="rk-btn is-small" href={m.link} target="_blank" rel="noopener noreferrer">פתיחת הזימון ביומן</a>}<button type="button" className="rk-btn is-small" disabled={busy} onClick={again}>שליחת הטקסט המעודכן</button><button type="button" className="rk-link is-bad" onClick={cancel}>ביטול מפגש {i}</button></div>}
          <details key={`${email}-${i}`}><summary>נושא, הערה ומה ייכתב במפגש {i}</summary><div className="rk-stack">
            {order.length > 0 && <div className="rk-field"><span>נושא המפגש</span><Choice label="נושא המפגש" value={lesson(i)?.n} options={order.map((l) => [l.n, l.title])} onOpen={() => setLeft(null)} onChange={(n) => keep({ picks: { ...st.picks, [i]: n } })} /></div>}
            <Field label="הערה לסטודנט" hint="לא חובה: מה להביא, מה להכין"><textarea rows={2} maxLength={600} defaultValue={st.notes?.[i] || ''} onFocus={() => setLeft(null)} onBlur={(e) => e.target.value.trim() !== (st.notes?.[i] || '') && keep({ notes: { ...st.notes, [i]: e.target.value } })} /></Field>
            <div className="cin-text"><b>{show.title}</b><pre>{show.details}</pre><p>מוזמנים: {show.guests.join(', ')}</p></div></div></details>
          <details><summary>לקבוע כמה מפגשים יחד</summary><div className="rk-stack"><p className="ly-dim">ממלא תאריכים לכל המפגשים שעוד לא נשלחו. שום דבר לא נשלח עד שלוחצים.</p><div className="cin-when"><div className="rk-field"><span>מתחילים ב</span><DayPick label="המפגש הראשון" value={bulk.first} min={today} onChange={(first) => setBulk({ ...bulk, first })} /></div><div className="rk-field"><span>כל כמה זמן</span><Segment label="כל כמה זמן" value={bulk.every} options={[[7, 'שבוע'], [14, 'שבועיים'], [3, '3 ימים'], [1, 'יום']]} onChange={(every) => setBulk({ ...bulk, every })} /></div></div>
            <div className="rk-acts"><button type="button" className="rk-btn" disabled={!bulk.first || !known} onClick={fill}>סימון בלוח</button>{planned.length > 0 && <><button type="button" className="rk-btn is-main" disabled={!on || busy} onClick={sendAll}>{busy ? 'שולח…' : `שליחת ${planned.length} הזימונים`}</button><button type="button" className="rk-link" onClick={() => setPlans({})}>ניקוי הסימון</button></>}</div>{hits.length > 0 && <p className="is-bad">השעה תפוסה ביומן ב: {hits.map((h) => dayShort(h.day)).join(', ')}</p>}</div></details>
          <div className="rk-acts"><button type="button" className="rk-link" disabled={!sent.length && !planned.length} onClick={ics}>הורדת המפגשים כקובץ יומן</button>{st.own && <button type="button" className="rk-link is-bad" onClick={forget}>הסרת {st.name} מהרשימה</button>}</div>
        </div>
      </div></div>}
    {form && <StudentForm first={form.email ? form : null} courses={courses} onClose={() => setForm(null)} onSave={async (s) => { const r = await save(s.email && form.email ? { ...form, ...s } : s); setForm(null); choose(r.email); toast.success('נשמר') }} />}
  </div>
}
