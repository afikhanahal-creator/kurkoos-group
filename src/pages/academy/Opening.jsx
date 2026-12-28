import { dayOf } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import Shot from './Shot.jsx'
import './opening.css'

/* Three pages open with something that is only theirs, and only this student's. One head for every page was the mark of a template (owner, 2026-12-28) */
const seed = (day) => [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
/** The word of the day: one word of the chapters that were learned, set as large as the page allows */
export function WordOfDay({ words, marked, onMark, where, children }) {
  const w = words[seed(dayOf()) % words.length]; if (!w) return null
  return <header className="op-w"><div><h1>מילון ושאלות</h1><small>המילה שלכם להיום</small><p className={`op-w__b${w.w.length > 11 ? ' is-long' : ''}`}>{w.w}</p><p>{w.d}</p><div className="ac-row"><a className="ac-btn" href={`#/c/${w.l.n}/0`}>לפרק שבו למדנו אותה, {where(w.l.n)}</a><button type="button" className="ac-ic" aria-pressed={marked(w)} aria-label={`סימנייה: ${w.w}`} onClick={() => onMark(w)}><Icon n={marked(w) ? 'marked' : 'mark'} size={22} /></button>{children}</div></div><Shot k="words" first /></header>
}
/** The notebook: a ruled sheet with the student's name, today's date and a picture that was stuck in by hand */
export function NotebookTop({ name, say }) {
  const day = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem' }).format(new Date())
  return <header className="op-n"><div><time dateTime={dayOf()}>{day}</time><h1>המחברת של {name}</h1><p>{say}</p></div><span className="op-n__p"><Shot k="notes" first /></span></header>
}
/** What is known, as the front of a house: a column for a chapter, a window for a word. A window is lit when the word is remembered */
export function Facade({ cols, sel, onPick, state, title, phone }) {
  const all = cols.flatMap((c) => c.x), lit = all.filter((x) => x.state === 'kept').length, used = all.filter((x) => x.state === 'used').length
  return <header className="op-f"><Shot k="know" first /><div className="op-f__h"><h1>{title}</h1><p>כל חלון הוא מילה, וכל עמודה היא פרק. חלון נדלק כשזוכרים. {lit === 0 ? 'החלון הראשון עוד מחכה.' : lit === 1 ? 'חלון אחד כבר דולק.' : `${lit} חלונות כבר דולקים.`}{used > 0 && ` ${used === 1 ? 'עוד אחד' : `עוד ${used}`} בדרך.`}</p>
    <div className="op-f__w" style={{ '--n': cols.length }}>{cols.map((c) => <div key={c.n} role={phone ? 'img' : 'group'} aria-label={phone ? `${c.title}: ${c.x.filter((x) => x.state === 'kept').length} מתוך ${c.x.length} דולקים` : c.title}>{c.x.map((x) => phone ? <i key={x.key} className={`is-${x.state}`} /> : <button type="button" key={x.key} title={x.w} aria-label={`${x.w}, ${state[x.state]}`} aria-pressed={x.key === sel} className={`is-${x.state}`} onClick={() => onPick(x.key)} />)}</div>)}</div></div></header>
}

/** The deal as a file from the office: a cover with the plot on its label, a photograph under a clip, and a numbered tab for every part. A tab opens its part */
export function CaseFile({ parts, at, onPick, plot, children }) {
  const full = parts.filter((x) => x.full).length, stop = parts.find((x) => x.go === 'stop'), say = !full ? 'התיק ריק. מתחילים מהמקום, גם אם העסקה היא רק לתרגול.' : stop ? `עצרתם בשלב "${stop.name}". גם זו החלטה.` : full === parts.length ? 'כל החלקים כתובים. עכשיו עוברים עליו עם איש מקצוע.' : `${full === 1 ? 'חלק אחד כתוב' : `${full} חלקים כתובים`}, ונשארו ${parts.length - full}.`
  return <header className="op-d"><p className="op-d__tab">{plot || 'עוד בלי גוש וחלקה'}</p><div className="op-d__c"><div className="op-d__l"><h1>תיק העסקה שלי</h1><p>עסקה אחת, אמיתית או לתרגול, שגדלה עם כל פרק.</p><p><b>{say}</b></p>{children}</div><span className="op-d__p"><Shot k="deal" first /></span></div>
    <ol className="op-d__i" aria-label="חלקי התיק">{parts.map((x) => <li key={x.n}><button type="button" aria-label={`${x.name}: ${x.full ? 'כתוב' : 'ריק'}`} aria-current={at === x.n ? 'true' : undefined} title={x.name} className={`${x.full ? 'is-full' : ''}${x.go ? ` is-${x.go}` : ''}`} onClick={() => onPick(x.n)}>{x.n}</button></li>)}</ol></header>
}
/** The student's own pass to the site: the name, the grade, and the floors that stand */
export function SitePass({ name, grade, facts, floors, of, children }) {
  return <header className="op-p"><Shot k="me" first /><div className="op-p__b"><p>כרטיס כניסה לאתר</p><h1>{name}</h1><p className="op-p__g">{grade}</p><dl>{facts.map(([v, t]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl>{children}</div>
    <div className="op-p__f" role="img" aria-label={`${floors} מתוך ${of} פרקים הושלמו`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < floors ? 'is-on' : ''} />)}</div></header>
}
