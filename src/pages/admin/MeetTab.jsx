import { useCallback, useEffect, useMemo, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { listLeads, listProjects } from '../../lib/cms.js'
import { plainError, toast } from '../../lib/toast.js'
import { MEETINGS_PAGE, MENTOR, MENTOR_NAME, OFFICE_CALENDAR, SENDER, clashes, daysOf, isMail, israelOf, israelToUtc } from '../../lib/academy/meetInvite.js'
import { KINDS, OFFICE, cleanPerson, meetOf, newMeetId, projectName, projectPlace } from '../../lib/academy/shlomiMeet.js'
import CourseCalendar from './CourseCalendar.jsx'
import { Field, Ic, Modal } from './offsiteUi.jsx'
import { Choice, Segment, TimePick } from './Pickers.jsx'
import './OffsiteTab.css'
import './LibraryTab.css'
import './AcademyTab.css'
import './CourseInvitesTab.css'

/* ============================================================
   זימון פגישה עם שלומי: בוחרים איש קשר שכבר במערכת (סטודנט, ליד או מי שנרשם כאן), בוחרים סוג פגישה (משרד, סיור בפרויקט, שיחת וידאו),
   ואז רק יום ושעה. הזימון יוצא מהיומן של אפיק הנחל, ושלומי מוזמן תמיד (server/course-invites.js, Google Calendar API).
   הכתובת נקבעת בשרת: המשרד, או הכתובת של הפרויקט מטאב הפרויקטים. בשיחת וידאו גוגל מוסיף קישור Meet לבד.
   ============================================================ */
const api = (type, b) => adminPost('course-invites', { ...b, type })
const dayLong = (d) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${d}T12:00:00Z`))
const ANSWER = { accepted: 'אישר', declined: 'סירב', tentative: 'אולי', needsAction: 'ממתין לתשובה' }
const BACK = { ok: 'היומן של אפיק הנחל מחובר', declined: 'החיבור בוטל בחלון של גוגל', scope: 'צריך לסמן בחלון של גוגל את ההרשאה ליומן', staff: 'רק צוות האתר יכול לחבר', state: 'החיבור פג. מנסים שוב', failed: 'החיבור לא הצליח. מנסים שוב' }
const DONE = { sent: 'הזימון נשלח', moved: 'המועד החדש נשלח', changed: 'הזימון עודכן ונשלח', already: 'הזימון כבר ביומן, בלי שינוי' }
const FROM = { student: 'סטודנט', lead: 'ליד', own: 'איש קשר' }
const LAST = 'kc_cache_shlomi_meet'
const saved = () => { try { return JSON.parse(localStorage.getItem(LAST)) || {} } catch { return {} } }

function PersonForm({ onSave, onClose }) {
  const [p, setP] = useState({ name: '', email: '', phone: '' }), [busy, setBusy] = useState(false), put = (k) => (e) => setP({ ...p, [k]: e.target.value }), bad = p.email && !isMail(p.email)
  const go = async (e) => { e.preventDefault(); setBusy(true); try { await onSave(p) } catch (x) { toast.error(plainError(x)); setBusy(false) } }
  return <Modal title="איש קשר חדש" sub="ממלאים פעם אחת. אחר כך הוא ברשימה." onClose={onClose}><form className="rk-stack" onSubmit={go}>
    <div className="acd-two"><Field label="שם מלא"><input required minLength={2} value={p.name} onChange={put('name')} autoComplete="off" /></Field><Field label="מייל" hint={bad ? 'המייל לא נראה תקין' : 'לכאן יגיע הזימון'}><input type="email" dir="ltr" required value={p.email} onChange={put('email')} autoComplete="off" /></Field></div>
    <Field label="טלפון" hint="לא חובה"><input type="tel" dir="ltr" value={p.phone} onChange={put('phone')} autoComplete="off" /></Field>
    <div className="rk-acts"><button type="submit" className="rk-btn is-main" disabled={busy || bad}>{busy ? 'שומר…' : 'שמירה'}</button><button type="button" className="rk-btn" onClick={onClose}>ביטול</button></div></form></Modal>
}

export default function MeetTab() {
  const today = israelOf(Date.now()).day, first = saved()
  const [link, setLink] = useState(null), [apiOff, setOff] = useState(''), [form, setForm] = useState(false)
  const [lists, setLists] = useState({ students: null, course: null, own: null, leads: null }), [projects, setProjects] = useState(null), [find, setFind] = useState('')
  const [who, setWho] = useState(first.email || ''), [kind, setKind] = useState(KINDS[first.kind] ? first.kind : 'office'), [project, setProject] = useState(first.project || ''), [minutes, setMinutes] = useState(+first.minutes || 60), [note, setNote] = useState('')
  const [month, setMonth] = useState(today.slice(0, 7)), [cal, setCal] = useState({ ours: [], busy: [], meets: [] }), [reading, setReading] = useState(false)
  const [day, setDay] = useState(''), [time, setTime] = useState('10:00'), [id, setId] = useState(newMeetId), [moving, setMoving] = useState(null), [busy, setBusy] = useState(false)

  useEffect(() => {
    const put = (k) => (v) => setLists((l) => ({ ...l, [k]: v }))
    adminPost('academy', { type: 's-list' }).then((r) => put('students')(r.students || [])).catch(() => put('students')([]))
    api('students').then((r) => put('course')(r.students || [])).catch(() => put('course')([]))
    api('people').then((r) => put('own')(r.people || [])).catch(() => put('own')([]))
    listLeads().then(put('leads')).catch(() => put('leads')([]))
    listProjects().then((l) => setProjects(l.filter((p) => projectName(p)))).catch(() => setProjects([]))
  }, [])
  const status = useCallback(() => api('status').then(setLink).catch(() => setLink({ connected: false, can: false })), [])
  useEffect(() => {
    const u = new URL(window.location.href), r = u.searchParams.get('cal')
    if (r) { (r === 'ok' ? toast.success : toast.error)(BACK[r] || BACK.failed); u.searchParams.delete('cal'); window.history.replaceState(null, '', u.pathname + u.search + u.hash) }
    status()
  }, [status])
  const on = !!link?.connected && !apiOff

  /* everyone who is already in the system, once: what the office typed here wins, then a student, then a lead */
  const people = useMemo(() => {
    const m = new Map(), add = (p, from) => { const c = cleanPerson(p); if (c.name && isMail(c.email) && c.email !== MENTOR && !m.has(c.email)) m.set(c.email, { ...c, from }) }
    for (const p of lists.own || []) add(p, 'own')
    for (const p of [...(lists.students || []), ...(lists.course || [])]) add(p, 'student')
    for (const p of (lists.leads || []).filter((l) => !l.is_archived)) add(p, 'lead')
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'he'))
  }, [lists])
  const loaded = Object.values(lists).every((x) => x !== null), person = people.find((p) => p.email === who) || (moving && moving.email === who ? { name: moving.email, email: moving.email, phone: '', from: 'own' } : null)
  const shown = useMemo(() => { const q = find.trim().toLowerCase(); return (q ? people.filter((p) => p.name.toLowerCase().includes(q) || p.email.includes(q) || p.phone.includes(q)) : people).slice(0, q ? 40 : 24) }, [people, find])
  const proj = (projects || []).find((p) => p.slug === project) || null, place = kind === 'office' ? OFFICE : kind === 'tour' ? projectPlace(proj) : ''
  const remember = (x) => { try { localStorage.setItem(LAST, JSON.stringify({ email: who, kind, project, minutes, ...x })) } catch { /* a convenience only */ } }
  const choose = (e) => { setWho(e); remember({ email: e }) }

  const fail = useCallback((e) => { if (e.code === 'api-off') { setOff(e.fix); return } toast.error(plainError(e)); if (/פג|מחובר/.test(e.message)) status() }, [status])
  const readMonth = useCallback(async () => { if (!on) return; const g = daysOf(month, today); setReading(true); try { const r = await api('month', { from: g[0], to: g.at(-1) }); setCal({ ours: r.ours || [], busy: r.busy || [], meets: r.meets || [] }); setOff('') } catch (e) { fail(e) } finally { setReading(false) } }, [on, month, today, fail])
  useEffect(() => { readMonth() }, [readMonth])

  const draft = meetOf({ kind, project: proj, person, day, time, minutes, note })
  /* what stands in the calendar, without the meeting that is being moved */
  const others = (list) => (moving ? list.filter((e) => e.meet !== moving.id && e.id !== moving.id) : list)
  const crash = day ? [...clashes(others(cal.busy), day, time, minutes), ...clashes(cal.ours, day, time, minutes)] : []
  const past = day && israelToUtc(day, time) < new Date()
  const names = Object.fromEntries(people.map((p) => [p.email, p.name]))
  const events = [...cal.meets.map((e) => ({ ...e, kind: e.id === moving?.id ? 'mine' : 'other', say: `${KINDS[e.kind]?.label || 'פגישה'} עם ${names[e.email] || e.email || 'שלומי'}`, name: `${KINDS[e.kind]?.label || 'פגישה'}${names[e.email] ? `, ${names[e.email]}` : ''}`, i: '' })), ...cal.ours.map((e) => ({ ...e, kind: 'busy' })), ...others(cal.busy).filter((e) => !e.meet).map((e) => ({ ...e, kind: 'busy' }))]
  const plans = day ? [{ day, time, kind: 'plan', i: '', say: 'הפגישה החדשה' }] : []
  const pick = (d) => { if (busy) return; setDay(d === day ? '' : d) }

  const send = async () => {
    if (!draft.ready || busy) return
    setBusy(true)
    try {
      const r = await api('meet-send', { meet: { ...draft, id: moving?.id || id } })
      toast.success(`${DONE[r.how] || DONE.sent}: ${person.name} ושלומי, ${dayLong(day)} ב-${time}`)
      remember({}); setDay(''); setNote(''); setMoving(null); setId(newMeetId()); readMonth()
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  const cancel = async (m) => { if (!window.confirm(`לבטל את הפגישה ב-${dayLong(israelOf(m.start).day)}? ${names[m.email] || 'המוזמן'} ושלומי יקבלו הודעת ביטול.`)) return; try { await api('meet-cancel', { id: m.id }); toast.success('הפגישה בוטלה, וההודעה נשלחה'); if (moving?.id === m.id) setMoving(null); readMonth() } catch (e) { fail(e) } }
  const move = (m) => { const w = israelOf(m.start); setMoving(m); setWho(m.email); setKind(m.kind); setProject(m.project); setMinutes(Math.round((Date.parse(m.end) - Date.parse(m.start)) / 60e3) || 60); setTime(w.time); setDay(''); setMonth(w.day.slice(0, 7)); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const savePerson = async (p) => { const r = await api('person', { person: p }); setLists((l) => ({ ...l, own: [...(l.own || []).filter((x) => x.email !== r.person.email), r.person] })); setForm(false); choose(r.person.email); toast.success('נשמר') }
  const connect = () => api('connect', { tab: 'meet' }).then((r) => window.location.assign(r.url)).catch(fail)
  const coming = cal.meets.filter((m) => Date.parse(m.end) > Date.now()).sort((a, b) => a.start.localeCompare(b.start))

  return <div className="rk acd cin">
    <div className={`cin-link ${on ? 'is-on' : ''}`} role="status">{!link ? <span>בודק את החיבור ליומן…</span> : apiOff ? <><div><b>החשבון מחובר. נשאר להפעיל את היומן ב-Google</b><p>הכפתור פותח את הפרויקט הנכון. לוחצים שם על Enable, מחכים כמה דקות וחוזרים לכאן.</p></div><a className="rk-btn is-main" href={apiOff} target="_blank" rel="noopener noreferrer">הפעלה ב-Google</a><button type="button" className="rk-btn" onClick={() => { setOff(''); readMonth() }}>הפעלתי, לבדוק שוב</button></> : on ? <><b><Ic n="check" size={18} /> מחובר ליומן של {link.account}</b>{link.account && link.account.toLowerCase() !== SENDER && <span className="is-bad">שימו לב: זה לא {SENDER}</span>}<a className="rk-link" href={OFFICE_CALENDAR} target="_blank" rel="noopener noreferrer">פתיחת היומן</a><a className="rk-link" href={MEETINGS_PAGE} target="_blank" rel="noopener noreferrer">כל הפגישות עם שלומי</a></>
      : <><div><b>{link.expired ? 'החיבור ליומן פג' : 'נשאר לחבר את היומן של אפיק הנחל'}</b><p>מתחברים פעם אחת עם {SENDER}. זה אותו חיבור של "זימונים לקורס".</p></div><button type="button" className="rk-btn is-main" disabled={!link.can} onClick={connect}>חיבור היומן</button>{!link.can && <small>חסר חיבור Google בשרת (GOOGLE_CLIENT_ID).</small>}</>}</div>

    {moving && <div className="cin-go" role="status"><div><b>מעבירים את הפגישה עם {names[moving.email] || moving.email}</b><p>עכשיו: {dayLong(israelOf(moving.start).day)} ב-{israelOf(moving.start).time}. בוחרים יום ושעה חדשים, והמוזמנים יקבלו את המועד החדש.</p></div><button type="button" className="rk-btn" onClick={() => { setMoving(null); setDay('') }}>לא להעביר</button></div>}

    <section className="cin-step"><h3>1. עם מי?</h3>
      <div className="cin-find"><input type="search" placeholder="חיפוש לפי שם, מייל או טלפון" value={find} onChange={(e) => setFind(e.target.value)} disabled={!!moving} aria-label="חיפוש איש קשר" /><button type="button" className="rk-btn" disabled={!!moving} onClick={() => setForm(true)}><Ic n="plus" size={18} /> איש קשר חדש</button></div>
      {!loaded ? <p className="ly-dim">טוען את אנשי הקשר…</p> : <div className="cin-people" role="group" aria-label="בחירת איש קשר">
        {person && !shown.includes(person) && <button type="button" aria-pressed className="is-on">{person.name}</button>}
        {shown.map((p) => <button key={p.email} type="button" aria-pressed={p.email === who} className={p.email === who ? 'is-on' : ''} disabled={!!moving && p.email !== who} onClick={() => choose(p.email)} title={p.email}>{p.name}<small> · {FROM[p.from]}</small></button>)}
        {!people.length && <span className="ly-dim">אין עדיין אנשי קשר עם מייל. מוסיפים אחד.</span>}
      </div>}
      {person && <p className="ly-dim">{person.name}, <bdi dir="ltr">{person.email}</bdi>{person.phone && <>, <bdi dir="ltr">{person.phone}</bdi></>}. {MENTOR_NAME} מוזמן לבד.</p>}
    </section>

    <section className="cin-step"><h3>2. איזו פגישה?</h3>
      <Segment label="סוג הפגישה" value={kind} options={Object.entries(KINDS).map(([k, v]) => [k, v.label])} onChange={(k) => { setKind(k); setMinutes(KINDS[k].minutes); remember({ kind: k, minutes: KINDS[k].minutes }) }} />
      {kind === 'tour' && <div className="rk-field"><span>הפרויקט</span>{projects === null ? <p className="ly-dim">טוען פרויקטים…</p> : <Choice label="הפרויקט" value={project} options={projects.map((p) => [p.slug, projectName(p), projectPlace(p) ? '' : 'אין כתובת'])} onChange={(s) => { setProject(s); remember({ project: s }) }} />}</div>}
      <p className={kind === 'tour' && proj && !place ? 'is-bad' : 'ly-dim'}>{kind === 'video' ? 'שיחת Google Meet. הקישור נוצר עם הזימון ונשלח לשניהם.' : kind === 'tour' && !proj ? 'בוחרים פרויקט, והכתובת שלו נכנסת לזימון.' : place ? `איפה: ${place}` : 'לפרויקט הזה אין כתובת. מוסיפים אותה בטאב פרויקטים.'}</p>
      <div className="rk-field"><span>אורך הפגישה, בדקות</span><Segment label="אורך הפגישה" value={minutes} options={[...new Set([30, 45, 60, 90, 120, minutes])].sort((a, b) => a - b).map((m) => [m, String(m)])} onChange={(m) => { setMinutes(m); remember({ minutes: m }) }} /></div>
    </section>

    <section className="cin-step"><h3>3. מתי?</h3>
      <CourseCalendar month={month} onMonth={setMonth} today={today} events={events} plans={plans} chosen={day} onPick={pick} off={busy} loading={reading} label="לקביעת הפגישה" legend={[['is-plan', 'הפגישה החדשה'], ['is-other', 'פגישה עם שלומי'], ['is-busy', 'תפוס ביומן']]} />
      {day && <div className={`cin-go${crash.length ? ' is-hot' : ''}`} role="status"><div><b>{draft.title}</b><p>{dayLong(day)}. {crash.length ? `השעה תפוסה ביומן (${crash.map((c) => `${israelOf(c.start).time} עד ${israelOf(c.end).time}`).join(', ')}).` : past ? 'השעה כבר עברה.' : person ? `ל${person.name} ולשלומי, מהיומן של אפיק הנחל.` : 'בוחרים איש קשר למעלה.'}</p></div>
        <div className="cin-hour"><TimePick label="שעת הפגישה" value={time} minutes={minutes} onChange={setTime} state={(t) => (israelToUtc(day, t) < new Date() ? 'past' : clashes(others(cal.busy), day, t, minutes).length || clashes(cal.ours, day, t, minutes).length ? 'busy' : '')} /></div>
        <button type="button" className="rk-btn is-main" disabled={!on || busy || !draft.ready || past} onClick={send}>{busy ? 'שולח…' : moving ? 'שליחת המועד החדש' : crash.length ? 'לשלוח בכל זאת' : 'שליחת הזימון'}</button>
        <button type="button" className="rk-btn" disabled={busy} onClick={() => setDay('')}>ביטול</button></div>}
      <details><summary>הערה ומה ייכתב בזימון</summary><div className="rk-stack">
        <Field label="הערה" hint="לא חובה: נושא הפגישה, מה להביא"><textarea rows={2} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="cin-text"><b>{draft.title}</b><pre>{draft.details}</pre><p>מוזמנים: {draft.guests.join(', ')}</p></div></div></details>
    </section>

    {on && <section className="cin-step"><h3>הפגישות שנקבעו מכאן</h3>{!coming.length ? <p className="ly-dim">{reading ? 'קורא מהיומן…' : 'אין פגישות קרובות בחודש שמוצג.'}</p> : <ul className="cin-list">{coming.map((m) => { const w = israelOf(m.start); return <li key={m.id}><div><b>{KINDS[m.kind]?.label} · {names[m.email] || m.email}</b><small>{dayLong(w.day)}, {w.time}{m.answer ? ` · ${ANSWER[m.answer] || ''}` : ''}{m.place ? ` · ${m.place}` : ''}</small></div><div className="rk-acts">{m.video && <a className="rk-link" href={m.video} target="_blank" rel="noopener noreferrer">קישור לשיחה</a>}{m.link && <a className="rk-link" href={m.link} target="_blank" rel="noopener noreferrer">ביומן</a>}<button type="button" className="rk-link" onClick={() => move(m)}>העברה</button><button type="button" className="rk-link is-bad" onClick={() => cancel(m)}>ביטול</button></div></li> })}</ul>}</section>}

    {form && <PersonForm onClose={() => setForm(false)} onSave={savePerson} />}
  </div>
}
