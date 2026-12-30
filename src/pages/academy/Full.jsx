import { useEffect, useRef, useState } from 'react'
import { Icon } from '../library/ui.jsx'
import { useSheet } from './touch.js'
import { inside } from './notify.js'
import './full.css'

/* The whole screen, like any other app (owner, 2026-12-30). No page can hide the bars of a browser on an iPhone; the same academy, opened from its icon, has none.
   Android offers it by itself (`beforeinstallprompt`), an iPhone only from the share menu, in Safari and in Chrome alike */
let ask = null; const waiting = new Set()
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; waiting.forEach((f) => f()) })
const UA = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), chrome = /CriOS/.test(UA), android = /Android/.test(UA)
const LATER = 14 * 86400e3, put = () => { try { localStorage.setItem('acad-full', String(Date.now())) } catch { /* a private window */ } }, rest = () => { try { return Date.now() - +(localStorage.getItem('acad-full') || 0) < LATER } catch { return false } }
export function useInstall() { const [, again] = useState(0); useEffect(() => { const f = () => again((x) => x + 1); waiting.add(f); return () => waiting.delete(f) }, []); return !inside() && (ask || ios || android) ? (ask ? 'ask' : ios ? 'ios' : 'menu') : null }
export const install = async () => { const e = ask; ask = null; await e?.prompt(); waiting.forEach((f) => f()) }
export function Steps({ way }) {
  const apple = way === 'ios'
  return <ol className="fs-s">{(way === 'ios' ? [[chrome ? 'לוחצים על כפתור השיתוף, ליד הכתובת' : 'לוחצים על כפתור השיתוף', chrome ? 'ריבוע עם חץ למעלה.' : 'ריבוע עם חץ למעלה. אם לא רואים אותו, לוחצים קודם על שלוש הנקודות.'], ['בוחרים "הוספה למסך הבית"', 'גוללים קצת למטה ברשימה, ואז לוחצים "הוספה".']] : [['פותחים את התפריט של הדפדפן', 'שלוש הנקודות, למעלה.'], ['בוחרים "הוספה למסך הבית" או "התקנת האפליקציה"', '']]).concat([['פותחים את Academy מהאייקון החדש', way === 'ios' ? 'בפעם הראשונה נכנסים שוב עם המייל והסיסמה. מה שלמדתם נשמר בחשבון.' : 'ממשיכים בדיוק מאיפה שעצרתם.']]).map(([t, s], i) => <li key={t}><i aria-hidden="true"><Icon n={i === 0 ? (apple ? 'boxup' : 'more') : i === 1 ? 'plus' : 'go'} size={24} /></i><div><b>{t}</b>{s && <p>{s}</p>}</div></li>)}</ol>
}
/** On the home page of a phone, until it is installed or put off for two weeks */
export default function Full() {
  const way = useInstall(), box = useRef(null), sheet = useSheet(box), [off, setOff] = useState(rest)
  if (!way || off) return null
  return <section className="fs" aria-labelledby="fs-t"><img src="/academy-icons/icon-192.png" alt="" width="56" height="56" /><div><h2 id="fs-t">ללמוד על כל המסך</h2><p>מוסיפים את האקדמיה למסך הבית, והפסים של הדפדפן נעלמים.</p></div>
    <div className="fs-a"><button type="button" className="ac-btn is-main" onClick={() => (way === 'ask' ? install() : box.current.showModal())}>{way === 'ask' ? 'התקנה' : 'איך עושים את זה'}</button><button type="button" className="ac-text" onClick={() => { put(); setOff(true) }}>לא עכשיו</button></div>
    <dialog ref={box} className="ac-looks" aria-label="הוספה למסך הבית" onClick={(e) => e.target === box.current && box.current.close()}><header {...sheet}><h2>שלושה צעדים, פעם אחת</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => box.current.close()}><Icon n="close" /></button></header><Steps way={way} /></dialog></section>
}
