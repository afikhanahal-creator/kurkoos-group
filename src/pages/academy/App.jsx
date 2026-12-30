import { useEffect, useRef, useState } from 'react'
import { chapterName, goalOf, lessonText, milestonesOf } from '../../lib/academy/core.js'
import Look from '../library/Look.jsx'
import { Choose, Toggle } from './Controls.jsx'
import Measure from './Measure.jsx'
import { Goal } from './Mine.jsx'
import { Unclear } from './Today.jsx'
import { Section } from './Lesson.jsx'
import { play, setSound, soundOn } from './sound.js'
import { Keep, Notify } from './Device.jsx'
import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import Shot, { sceneOf } from './Shot.jsx'
import Plate from './Plate.jsx'

export function usePhone() { const q = '(max-width: 820px)', [on, set] = useState(() => window.matchMedia(q).matches); useEffect(() => { const m = window.matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, []); return on }

/* a chapter was finished: one more floor. Shown once, and the next step is under the thumb */
export function Finished({ n, cx, skin, lesson, onClose }) {
  const ref = useRef(null), c = cx.data.course, order = cx.order, next = order[order.indexOf(n) + 1], l = c.lessons.find((x) => x.n === n), done = cx.sum.chapters.filter((x) => x.complete).length, score = cx.sum.chapters.find((x) => x.n === n)?.score ?? null, him = actFor(next === undefined ? 'finish' : 'won', n), near = goalOf(milestonesOf(c, cx.data.progress, order))
  useEffect(() => { ref.current?.showModal(); play('win') }, [])
  const go = (h) => { onClose(); cx.go(h) }
  return <dialog ref={ref} className="ac ac-won" dir="rtl" {...skin} aria-label="הפרק הושלם" onCancel={(e) => { e.preventDefault(); go('') }}><div><span className="won-p">{him ? <Act id={him[0]} once /> : <Shot k={sceneOf(n)} />}</span>{Array.from({ length: 18 }, (_, i) => <span key={i} className="ac-bit" aria-hidden="true" style={{ '--i': i }} />)}<p className="ac-kick">{done} מתוך {c.lessons.length} פרקים הושלמו</p><h2>{next === undefined ? 'הבניין עומד' : 'סיימתם את הפרק'}</h2><p>{l.title}</p>{score !== null && <p className="won-s">במבחן: <b>{score}%</b> בניסיון הראשון. {score >= 60 ? 'החומר יושב.' : <>זה עוד לא יושב. <button type="button" onClick={() => go(`c/${n}/0`)}>לחזור על הפרק</button>, או להמשיך ולתרגל אותו אחר כך.</>}</p>}{near && <p className="ac-won__near">היעד הבא: <b>{near.title}</b>, {near.have} מתוך {near.need}</p>}
    <div className="ac-won__acts">{next !== undefined ? <button type="button" className="ac-btn is-white is-big" onClick={() => go(`c/${next}/0`)}>ל{chapterName(next)}: {c.lessons.find((x) => x.n === next)?.title}</button> : <button type="button" className="ac-btn is-white is-big" onClick={() => go('me')}>להישגים שלי</button>}{lesson && <a className="ac-btn is-line" href={`https://wa.me/?text=${encodeURIComponent(lessonText(c, lesson, c.lessons.find((x) => x.n === next)))}`} target="_blank" rel="noopener noreferrer" onClick={() => cx.summary(n)}>סיכום הפרק לוואטסאפ</a>}<button type="button" className="ac-text" onClick={() => go('')}>מספיק להיום</button></div></div></dialog>
}

const BADGE = ['crane', 'check', 'learn', 'map', 'owner', 'shield', 'ask', 'works', 'steps', 'key', 'say', 'comps', 'roads', 'learn', 'map', 'nego']
export function Milestones({ cx }) {
  const list = milestonesOf(cx.data.course, cx.data.progress, cx.order).map((m, i) => ({ ...m, spot: BADGE[i] })), won = list.filter((m) => m.done), wait = list.filter((m) => !m.done), next = goalOf(list), rest = wait.filter((m) => m !== next)
  return <>{next && <div className="aw-n"><Plate k={next.spot} idea /><div><p>היעד הבא</p><h3>{next.title}</h3><p>{next.text}</p>{next.need > 1 && <><Measure small v={next.have / next.need} n={next.need <= 12 ? next.need : 10} name={next.title} text={`${next.have} מתוך ${next.need}`} /><span>{next.have} מתוך {next.need}</span></>}</div></div>}
    {won.length > 0 && <ul className="aw">{won.map((m) => <li key={m.title}><Plate k={m.spot} idea /><b>{m.title}</b><small>{m.text}</small></li>)}</ul>}
    {rest.length > 0 && <details className="aw-m"><summary>{rest.length === 1 ? 'עוד הישג אחד בדרך' : `עוד ${rest.length} הישגים בדרך`}</summary><ul>{rest.map((m) => <li key={m.title}><span><b>{m.title}</b><small>{m.text}</small></span>{m.need > 1 && <em>{m.have} מתוך {m.need}</em>}</li>)}</ul></details>}</>
}

/* installing: Android offers it through the browser, an iPhone only from the share menu. Hidden once the app is installed */
let ask = null; const waiting = new Set()
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; waiting.forEach((f) => f()) })
export function Install() {
  const [, again] = useState(0), inside = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  useEffect(() => { const f = () => again((x) => x + 1); waiting.add(f); return () => waiting.delete(f) }, [])
  if (inside || (!ask && !ios)) return null
  return <Section k="האקדמיה על מסך הבית" t="מתקינים כאפליקציה">{ask ? <><p>נפתחת במסך מלא, בלי שורת הדפדפן.</p><button type="button" className="ac-btn is-main" onClick={async () => { const e = ask; ask = null; await e.prompt(); again((x) => x + 1) }}>התקנה</button></> : <ol><li>פותחים את הדף ב-Safari ולוחצים על כפתור השיתוף.</li><li>בוחרים "הוספה למסך הבית".</li><li>נכנסים פעם אחת עם המייל והסיסמה.</li></ol>}</Section>
}

const DAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'], FULL = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'], ICS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
/* study days. The reminder itself is given by the calendar of the phone, which works also when the app is closed */
export function Remind({ cx }) {
  const r = { days: [], at: '20:00', ...cx.data.progress.remind }, set = (p) => cx.save({ remind: { ...r, ...p } }), rule = `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => ICS[d]).join(',')}`
  const first = () => { const d = new Date(); for (let i = 0; i < 8; i++) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, +r.at.slice(0, 2), +r.at.slice(3)); if (r.days.includes(x.getDay()) && x > d) return x } return d }, p2 = (n) => String(n).padStart(2, '0'), stamp = (x) => `${x.getFullYear()}${p2(x.getMonth() + 1)}${p2(x.getDate())}T${p2(x.getHours())}${p2(x.getMinutes())}00`
  const times = () => { const a = first(); return [stamp(a), stamp(new Date(a.getTime() + 45 * 60e3))] }
  const google = () => { const [a, b] = times(); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('לומדים ב-Kurkoos Academy')}&dates=${a}/${b}&ctz=Asia/Jerusalem&recur=${encodeURIComponent(rule)}&details=${encodeURIComponent('https://www.kurkoos-group.co.il/academy')}` }
  const file = () => { const [a, b] = times(), t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kurkoos//Academy//HE', 'BEGIN:VEVENT', `UID:academy-${a}@kurkoos-group.co.il`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${a}`, `DTEND:${b}`, rule, 'SUMMARY:לומדים ב-Kurkoos Academy', 'URL:https://www.kurkoos-group.co.il/academy', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:לומדים ב-Kurkoos Academy', 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'), u = URL.createObjectURL(new Blob([t], { type: 'text/calendar;charset=utf-8' })), x = document.createElement('a'); x.href = u; x.download = 'kurkoos-academy.ics'; document.body.append(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000) }
  return <Section k="ימי הלימוד שלי" t="תזכורת קבועה"><p className="ac-dim">בוחרים ימים ושעה. מכאן אפשר לקבל התראה מהאפליקציה, או להוסיף ליומן של הטלפון.</p><div className="ac-days" role="group" aria-label="ימי לימוד">{DAYS.map((d, i) => <button type="button" key={d} aria-pressed={r.days.includes(i)} aria-label={`יום ${FULL[i]}`} onClick={() => set({ days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}>{FULL[i]}</button>)}</div><Hour value={r.at} on={(at) => set({ at })} /><div className="ac-row">{r.days.length ? <><a className="ac-btn is-main" href={google()} target="_blank" rel="noopener noreferrer">ליומן Google</a><button type="button" className="ac-btn" onClick={file}>ליומן של הטלפון</button></> : <span className="ac-dim">בוחרים לפחות יום אחד.</span>}</div></Section>
}

/* an hour of the day as it is said here, 24 hours, half an hour at a time. The browser's own field shows AM and PM on some computers */
const Hour = ({ value, on }) => { const [h, m] = value.split(':').map(Number), go = (d) => { const t = (h * 60 + m + d + 1440) % 1440, r = Math.round(t / 30) * 30 % 1440; on(`${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`) }; return <div className="hr-p" role="group" aria-label="שעת הלימוד"><button type="button" aria-label="חצי שעה קודם" onClick={() => go(-30)}>−</button><output aria-live="polite"><bdi dir="ltr">{value}</bdi></output><button type="button" aria-label="חצי שעה אחר כך" onClick={() => go(30)}>+</button></div> }
export function SetUp({ cx }) {
  const { data } = cx, [f, setF] = useState({ old: '', password: '' }), [st, setSt] = useState(''), [sound, setS] = useState(soundOn)
  return <><h1>הגדרות וחשבון</h1><div className="st"><Install /><Section k="היעד השבועי שלי" t="כמה ימים בשבוע נוח לכם ללמוד?"><Goal cx={cx} /><p className="ac-dim">בשבילכם בלבד. שבוע שלא הסתדר לא נספר נגדכם.</p></Section><Remind cx={cx} /><Notify cx={cx} /><Section k="התצוגה שלי"><p className="ac-dim">פונט, גודל טקסט, צבעים ואנימציות. השינוי בחשבון שלכם בלבד.</p><details className="wh-d" open={!cx.phone}><summary>לשנות את התצוגה</summary><Look Choose={Choose} look={cx.look} onChange={cx.setLook} onReset={cx.resetLook} /></details></Section>
    <Section k="צלילים"><Toggle label="צליל קצר על תשובה ובסיום חלק" value={sound} on={(v) => { setSound(v); setS(v); if (v) play('ok') }} /></Section>
    <Keep cx={cx} />
    <Section k="עזרה"><p>שאלה, תקלה או רעיון. זה מגיע לצוות, והתשובה מופיעה בעמוד הבית.</p><Unclear cx={cx} where="הגדרות" /></Section>
    <Section k="החשבון שלי"><p><b>{data.me.name}</b><br /><bdi dir="ltr">{data.me.email}</bdi></p><details className="ac-deep"><summary>החלפת סיסמה</summary><form onSubmit={async (e) => { e.preventDefault(); setSt('שומר…'); try { await cx.call('password', f); setF({ old: '', password: '' }); setSt('הסיסמה הוחלפה. שאר המכשירים נותקו') } catch (x) { setSt(x.message) } }}><label className="ac-field"><span>הסיסמה הנוכחית</span><input type="password" autoComplete="current-password" required value={f.old} onChange={(e) => setF({ ...f, old: e.target.value })} /></label><label className="ac-field"><span>סיסמה חדשה, לפחות 10 תווים</span><input type="password" autoComplete="new-password" minLength={10} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label><button type="submit" className="ac-btn is-main">שמירה</button></form></details><p role="status" className="ac-dim">{st}</p><div className="ac-row"><button type="button" className="ac-btn" onClick={() => cx.leave('logout')}>יציאה</button><button type="button" className="ac-text" onClick={() => window.confirm('להתנתק מכל המכשירים?') && cx.leave('logout-all')}>יציאה מכל המכשירים</button></div><p><a href="#/about">על התוכנית, כללי שימוש וזכויות</a></p></Section></div></>
}
