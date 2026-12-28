import { useEffect, useRef, useState } from 'react'
import { chapterName, dayOf, streakOf, todayOf, UNITS, weekOf } from '../../lib/academy/core.js'
import { chapterMark } from '../../lib/academy/marks.js'
import { Icon } from '../library/ui.jsx'
import Face from './Face.jsx'
import { Flame } from './Game.jsx'
import Mark from './Mark.jsx'
import { useSheet } from './touch.js'
import './today.css'

export function Today({ cx }) {
  const { data, sum, order } = cx, p = data.progress, list = todayOf({ course: data.course, progress: p, due: data.due.length, order, sum, tools: cx.rights.tools }), week = weekOf(p.days), run = streakOf(p.days), n = week.filter((d) => d.on).length, goal = p.goal || 0, plan = p.remind, planned = plan?.days?.includes(new Date().getDay())
  return <section className="td"><header><h2>{planned ? `היום לומדים, ב-${plan.at}` : 'מה עוד היום'}</h2>{run > 0 && <span className="td-run"><Flame on={!!p.days?.[dayOf()]} size={26} />{run === 1 ? 'יום אחד' : `${run} ימים ברצף`}</span>}</header>
    {list.length > 0 ? <ul>{list.map((x) => <li key={x.k}><a href={x.href}><i><Mark k={x.icon} size={26} /></i><span><b>{x.title}</b><small>{x.text}</small></span><Icon n="next" size={20} /></a></li>)}</ul> : <p>הכול סגור. ממשיכים לשיעור הבא.</p>}
    <a className="td-week" href="#/me/set" aria-label={goal ? `היעד השבועי: ${n} מתוך ${goal} ימים. לשינוי` : 'בחירת יעד שבועי'}><ol aria-hidden="true">{week.map((d, i) => <li key={d.day} className={`${d.on ? 'is-on' : ''}${d.today ? ' is-today' : ''}`}>{'אבגדהוש'[i]}</li>)}</ol><span>{goal ? n >= goal ? 'עמדתם ביעד השבועי' : <>השבוע <b>{n} מתוך {goal}</b></> : 'לבחור יעד לשבוע'}</span></a></section>
}
/** The whole way in one line: every chapter by its own sign. A tap opens it */
export function Path({ cx }) {
  const { data, sum } = cx, now = cx.next ? +cx.next.split('-')[0] : null, here = useRef(null), all = data.course.tracks.flatMap((t) => t.ch), L = Object.fromEntries(data.course.lessons.map((l) => [l.n, l]))
  useEffect(() => { const el = here.current; if (el) el.parentElement.scrollLeft = el.offsetLeft - (el.parentElement.clientWidth - el.offsetWidth) / 2 }, [])
  return <section className="pa"><header><h2>הדרך שלכם</h2><a href="#/map">כל הפרקים</a></header><ol>{all.map((n) => { const s = sum.chapters.find((x) => x.n === n), l = L[n], me = n === now, state = !l ? 'סגור' : s?.complete ? 'הושלם' : me ? 'אתם כאן' : s?.done ? `${s.done} מתוך ${UNITS.length}` : ''; return <li key={n} ref={me ? here : undefined} className={!l ? 'is-shut' : s?.complete ? 'is-ok' : me ? 'is-me' : ''}>{l ? <a href={`#/c/${n}/${me ? cx.next.split('-')[1] : 0}`} aria-label={`${chapterName(n)}: ${l.title}. ${state || 'עוד לא התחיל'}`}><i><Mark k={chapterMark(n)} size={34} /></i><b>{l.title}</b><small>{state || chapterName(n)}</small></a> : <span><i><Icon n="lock" size={24} /></i><b>{data.course.closed.find((x) => x.n === n)?.title}</b><small>{state}</small></span>}</li> })}</ol></section>
}
/** The first day, on the page itself and not in a window over it: three things to know, and it is gone after the first part */
export const First = () => <section className="f1"><Face k="hi" size={92} /><div><h2>ככה זה עובד</h2><ol><li><b>לומדים בכרטיסים קצרים.</b> קוראים קצת, עושים משהו, ומקבלים תשובה מיד.</li><li><b>הכול נשמר לבד.</b> אפשר לעצור באמצע, ולהמשיך מהטלפון או מהמחשב.</li><li><b>נתקעתם? כותבים לנו.</b> בכל שיעור יש "משהו לא ברור?", וזה מגיע לצוות.</li></ol></div></section>

/** "Something is not clear?": from any lesson, two taps. It goes to the office with the questions, and says from which screen */
const ABOUT = ['לא הבנתי את ההסבר', 'משהו לא עובד', 'חסר לי מידע', 'יש לי רעיון לשיפור']
export function Unclear({ cx, where, n = null, className = 'ac-btn' }) {
  const box = useRef(null), sheet = useSheet(box), [open, setOpen] = useState(false), [k, setK] = useState(null), [t, setT] = useState(''), [st, setSt] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setK(null); setT(''); setSt(''); box.current?.showModal() } }, [open])
  const go = async () => { setBusy(true); setSt('שולח…'); try { await cx.send('question', n, `[${ABOUT[k]} · ${where}]${t.trim() ? `\n${t.trim()}` : ''}`); setSt('ok') } catch (e) { setSt(e.message) } finally { setBusy(false) } }
  return <><button type="button" className={className} onClick={() => setOpen(true)}>משהו לא ברור?</button>{open && <dialog ref={box} className="ac-looks un" aria-label="משהו לא ברור?" onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current.close()}><header {...sheet}><h2>{st === 'ok' ? 'תודה, קיבלנו' : 'משהו לא ברור?'}</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => box.current.close()}><Icon n="close" /></button></header>
    {st === 'ok' ? <><p>התשובה תופיע בעמוד הבית.</p><button type="button" className="ac-btn is-main" onClick={() => box.current.close()}>ממשיכים ללמוד</button></> : <><div className="un-k" role="group" aria-label="במה מדובר">{ABOUT.map((x, i) => <button type="button" key={x} className={k === i ? 'is-on' : ''} aria-pressed={k === i} onClick={() => setK(i)}>{x}</button>)}</div><label className="ac-field"><span>רוצים להוסיף? לא חובה</span><textarea rows={3} maxLength={2000} value={t} onChange={(e) => setT(e.target.value)} /></label><button type="button" className="ac-btn is-main" disabled={k === null || busy} onClick={go}>שליחה לצוות</button><p className="ac-dim" role="status">{st || `נשלח עם שם המסך: ${where}`}</p></>}</dialog>}</>
}
