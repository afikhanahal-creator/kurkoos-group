import { useCallback, useEffect, useState } from 'react'
import { TELL } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import { Section } from './Lesson.jsx'
import Measure from './Measure.jsx'
import { pushOff, pushOn, pushState, warm } from './notify.js'
import { dropLesson, keepLesson, keptInfo, offlineOn, setOffline } from './offline.js'
import './device.css'

/** Notifications of the app itself. It says what will come before the phone asks for the permission, and every kind can be closed */
export function Notify({ cx }) {
  const [st, setSt] = useState('wait'), [busy, setBusy] = useState(false), [say, setSay] = useState(''), r = { days: [], at: '20:00', ...cx.data.progress.remind }, on = r.tell || TELL.map(([k]) => k), run = async (f) => { setBusy(true); setSay(''); try { await f() } catch (e) { setSay(e.message) } finally { setBusy(false) } }
  useEffect(() => { let off = false; pushState(cx.call).then((x) => { if (off) return; if (x === 'off') warm(cx.call); setSt(x) }).catch(() => !off && setSt('off')); return () => { off = true } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (st === 'wait' || st === 'none') return null
  return <Section k="התראות" t={st === 'on' ? 'המכשיר הזה מקבל התראות' : 'שהאפליקציה תזכיר לכם'}>
    {st === 'install' ? <p>באייפון התראות עובדות רק מהאפליקציה שעל מסך הבית. מתקינים לפי השלבים למעלה, פותחים משם, וההגדרה תופיע כאן.</p>
      : st === 'denied' ? <p>ההתראות חסומות במכשיר הזה. פותחים את הגדרות הטלפון או הדפדפן, מאשרים התראות ל-Academy, וחוזרים לכאן.</p>
        : st === 'off' ? <><p>תזכורת בימים ובשעה שבחרתם, והודעה כשהמנטור עונה או כשנפתח פרק. לא יותר מתזכורת אחת ביום, ולא ביום שכבר למדתם בו.</p><button type="button" className="ac-btn is-main" disabled={busy} onClick={() => run(async () => setSt(await pushOn(cx.call)))}>להפעיל התראות</button></>
          : <><fieldset className="dv-t"><legend>על מה להודיע לי</legend>{TELL.map(([k, t]) => <label className="lv-check" key={k}><input type="checkbox" checked={on.includes(k)} onChange={(e) => cx.save({ remind: { ...r, tell: e.target.checked ? [...on, k] : on.filter((x) => x !== k) } })} /> {t}</label>)}</fieldset>{on.includes('learn') && !r.days.length && <p className="ac-tip">עוד לא בחרתם ימי לימוד, אז אין מתי להזכיר. בוחרים אותם כאן למעלה.</p>}
            <div className="ac-row"><button type="button" className="ac-btn" disabled={busy} onClick={() => run(async () => { const { sent } = await cx.call('push-test'); setSay(sent ? 'נשלחה. היא אמורה להופיע תוך כמה שניות.' : 'ההתראה לא יצאה. מכבים, מפעילים ומנסים שוב.') })}>לשלוח לי אחת לניסיון</button><button type="button" className="ac-text" disabled={busy} onClick={() => run(async () => { await pushOff(cx.call); setSt('off') })}>לכבות במכשיר הזה</button></div></>}
    {say && <p role="status">{say}</p>}</Section>
}

const size = (kb) => (kb < 1000 ? `${kb} KB` : `${(kb / 1024).toFixed(1)} MB`)
/** Learning without a connection: which chapters are here, how much room they take, and all the open ones in one tap */
export function Keep({ cx }) {
  const { data, order, off } = cx, [on, setOn] = useState(offlineOn), [kept, setKept] = useState([]), [at, setAt] = useState(null), [err, setErr] = useState(''), key = data.me.key, look = useCallback(() => keptInfo(key).then(setKept), [key]), title = (n) => data.course.lessons.find((l) => l.n === n)?.title, miss = order.filter((n) => !kept.some((k) => k.n === n)), sum = kept.reduce((a, k) => a + k.kb, 0)
  useEffect(() => { look() }, [on, look])
  const all = async () => { setErr(''); setOffline(true) /* a tap is a decision: from here it does not depend on the kind of screen */; try { for (const [i, n] of miss.entries()) { setAt(i); const r = await cx.call('chapter', { n, keep: true }); if (!(await keepLesson(key, n, r.lesson))) throw new Error('המכשיר לא נתן לשמור. אולי אין בו מקום, או שזה חלון פרטי.'); await look() } } catch (e) { setErr(e.code === 0 ? 'החיבור נותק באמצע. מה שכבר ירד נשמר.' : e.message) } finally { setAt(null) } }
  return <Section k="למידה בלי אינטרנט" t={on && kept.length ? `${kept.length} מתוך ${order.length} פרקים במכשיר` : undefined}><label className="lv-check"><input type="checkbox" checked={on} onChange={(e) => { setOffline(e.target.checked); setOn(e.target.checked) }} /> לשמור במכשיר הזה את הפרקים שנפתחו</label>
    {!on ? <p className="ac-dim">במחשב משותף עדיף להשאיר כבוי.</p> : <>
      {at !== null ? <div role="status"><Measure small v={at / miss.length} n={Math.max(2, Math.min(12, miss.length))} name="שמירת הפרקים" text={`${at} מתוך ${miss.length}`} /><p>שומרים את {title(miss[Math.min(at, miss.length - 1)])}…</p></div> : miss.length > 0 && <button type="button" className="ac-btn is-main" disabled={off} onClick={all}>{off ? 'צריך חיבור כדי לשמור' : kept.length ? `לשמור גם את ${miss.length === 1 ? 'הפרק שנשאר' : `${miss.length} הפרקים שנשארו`}` : 'לשמור את כל הפרקים שלי'}</button>}
      {err && <p role="alert">{err}</p>}
      <details className="ac-deep"><summary>מה שמור כאן{sum > 0 && `, ${size(sum)}`}</summary><ul className="dv-l">{order.map((n) => { const k = kept.find((x) => x.n === n); return <li key={n}><span><b>{title(n)}</b><small>{k ? `זמין בלי אינטרנט, ${size(k.kb)}` : 'צריך חיבור'}</small></span>{k && <button type="button" className="ac-ic" aria-label={`להסיר מהמכשיר את ${title(n)}`} onClick={() => dropLesson(n).then(look)}><Icon n="trash" /></button>}</li> })}</ul></details>
      <p className="ac-dim">הפרקים, הכלים וההערות עובדים בלי חיבור, ומה שעשיתם עולה לבד כשהוא חוזר. סרטונים, תרגול ברמות, מבחנים ומסמכים צריכים אינטרנט. השמירה לשבוע, ונמחקת ביציאה מהחשבון.</p></>}</Section>
}
