import { useEffect, useRef, useState } from 'react'
import { dayOf, todayOf, weekOf } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import Shot, { sceneOf } from './Shot.jsx'
import { useSheet } from './touch.js'
import Measure from './Measure.jsx'
import { bankOn, useTrain } from './Train.jsx'
import './today.css'

export function Today({ cx }) {
  const { data, sum, order } = cx, p = data.progress, list = todayOf({ course: data.course, progress: p, due: data.due.length, order, sum, tools: cx.rights.tools }), tr = useTrain(cx), ask = bankOn(cx) && tr.ask && !tr.ask.done && !tr.first ? [{ k: 'ask', icon: 'ask', title: `אתגר היום: ${tr.ask.t}`, text: 'מקרה אחד, החלטה אחת, והסבר', href: '#/train/day' }] : [], shown = [...ask, ...list].slice(0, 2), week = weekOf(p.days), n = week.filter((d) => d.on).length, goal = p.goal || 0, plan = p.remind, planned = plan?.days?.includes(new Date().getDay())
  const last = Object.keys(p.days || {}).filter((d) => d < dayOf()).sort().pop(), away = last ? Math.round((Date.parse(dayOf()) - Date.parse(last)) / 864e5) : 0, him = away > 3 && !p.days?.[dayOf()] ? actFor('back', away) : null
  return <section className="td">{him && <div className="td-back"><Act id={him[0]} once /><p><b>הכול נשמר.</b> ממשיכים בדיוק מהמקום שבו עצרתם.</p></div>}<header><h2>{planned ? `היום לומדים, ב-${plan.at}` : 'מה עוד היום'}</h2></header>
    {shown.length > 0 ? <ul className="td-c">{shown.map((x) => <li key={x.k} data-tone={{ ask: 'money', review: 'plan', sim: 'build', learn: 'money', field: 'land', deal: 'people' }[x.icon]}><a href={x.href} className="cd"><span className="cd-p">{x.k === 'ask' && actFor('hard') ? <Act id={actFor('hard', new Date().getDate())[0]} /> : <Shot k={x.href.startsWith('#/c/') ? sceneOf(+x.href.split('/')[2]) : { ask: 'rev', review: 'words', learn: 'files', field: 'know', deal: 'deal', sim: 'c7' }[x.icon]} small />}</span><span><b>{x.title}</b><small>{x.text}</small></span><Icon n="next" size={20} /></a></li>)}</ul> : <p>הכול סגור. ממשיכים לשיעור הבא.</p>}
    <a className="td-week" href={goal || plan?.days?.length ? '#/me' : '#/me/set'} aria-label={goal ? `היעד השבועי: ${n} מתוך ${goal} ימים. לתוכנית השבועית` : 'בחירת יעד שבועי'}><ol aria-hidden="true">{week.map((d, i) => <li key={d.day} className={`${d.on ? 'is-on' : ''}${d.today ? ' is-today' : ''}`}>{'אבגדהוש'[i]}</li>)}</ol><span>{goal ? n >= goal ? 'עמדתם ביעד השבועי' : <>למדתם השבוע <b>{n} מתוך {goal} ימים</b></> : 'לבחור יעד לשבוע'}</span></a>{bankOn(cx) && !tr.first && <details className="td-more"><summary>המשימות של השבוע: {tr.week.slice(1).filter((x) => x.done).length} מתוך {tr.week.slice(1).length}</summary><ul className="td-w3" aria-label="המשימות של השבוע">{tr.week.slice(1).map((x) => <li key={x.k} className={x.done ? 'is-ok' : ''}><a href={x.href}><span>{x.title}</span><Measure small v={x.have / x.need} n={x.need} name={x.title} text={`${x.have} מתוך ${x.need}`} /><em>{x.done ? 'הושלם' : `${x.have} מתוך ${x.need}`}</em></a></li>)}</ul></details>}</section>
}
/** "Something is not clear?": from any lesson, two taps. It goes to the office with the questions, and says from which screen */
const ABOUT = ['לא הבנתי את ההסבר', 'משהו לא עובד', 'חסר לי מידע', 'יש לי רעיון לשיפור']
export function Unclear({ cx, where, n = null, className = 'ac-btn', say = 'משהו לא ברור?' }) {
  const box = useRef(null), sheet = useSheet(box), [open, setOpen] = useState(false), [k, setK] = useState(null), [t, setT] = useState(''), [st, setSt] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (open) { setK(null); setT(''); setSt(''); box.current?.showModal() } }, [open])
  const go = async () => { setBusy(true); setSt('שולח…'); try { await cx.send('question', n, `[${ABOUT[k]} · ${where}]${t.trim() ? `\n${t.trim()}` : ''}`); setSt('ok') } catch (e) { setSt(e.message) } finally { setBusy(false) } }
  return <><button type="button" className={className} onClick={() => setOpen(true)}>{say}</button>{open && <dialog ref={box} className="ac-looks un" aria-label="משהו לא ברור?" onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current.close()}><header {...sheet}><h2>{st === 'ok' ? 'תודה, קיבלנו' : 'משהו לא ברור?'}</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => box.current.close()}><Icon n="close" /></button></header>
    {st === 'ok' ? <><p>התשובה תופיע בעמוד הבית.</p><button type="button" className="ac-btn is-main" onClick={() => box.current.close()}>ממשיכים ללמוד</button></> : <><div className="un-k" role="group" aria-label="במה מדובר">{ABOUT.map((x, i) => <button type="button" key={x} className={k === i ? 'is-on' : ''} aria-pressed={k === i} onClick={() => setK(i)}>{x}</button>)}</div><label className="ac-field"><span>רוצים להוסיף? לא חובה</span><textarea rows={3} maxLength={2000} value={t} onChange={(e) => setT(e.target.value)} /></label><button type="button" className="ac-btn is-main" disabled={k === null || busy} onClick={go}>שליחה לצוות</button><p className="ac-dim" role="status">{st || `נשלח עם שם המסך: ${where}`}</p></>}</dialog>}</>
}
