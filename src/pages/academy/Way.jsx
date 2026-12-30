import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import { chapterName, pointsOf, streakOf, UNITS } from '../../lib/academy/core.js'
import { partsState, stateOf } from '../../lib/academy/way.js'
import { Icon } from '../library/ui.jsx'
import Shot, { sceneOf } from './Shot.jsx'
import './home.css'
import './frame.css'

const WORD = { done: 'הושלם', now: 'אתם כאן', new: 'עוד לא התחיל' }
/** The state of a chapter. A shape, a word and a colour together: never a colour alone */
export const Stand = ({ s }) => <span className={`wy-s is-${s.k}`}><i aria-hidden="true">{s.k === 'done' ? <Icon n="check" size={14} /> : s.k === 'shut' ? <Icon n="lock" size={14} /> : s.k === 'again' ? <Icon n="reset" size={14} /> : null}</i>{s.t}</span>
/** The four parts of a chapter in one line: the same line on the home page, at the beginning of a chapter and at the end of a part */
export function Parts({ progress, n, at = null, link = false, className = '' }) {
  return <ol className={`wy-p ${className}`} aria-label="ארבעת חלקי הפרק">{partsState(progress, n, at).map((x) => { const body = <><i aria-hidden="true">{x.k === 'done' ? <Icon n="check" size={16} /> : x.u + 1}</i><b>{x.short}</b><span className="ac-sr">{WORD[x.k]}</span></>; return <li key={x.u} className={`is-${x.k}`} aria-current={x.k === 'now' ? 'step' : undefined}>{link ? <a href={`#/c/${n}/${x.u}`}>{body}</a> : body}</li> })}</ol>
}
/** The top of a lesson: the four parts of the chapter by name. What was finished is green, the part of now fills up as they go on */
export const PartsBar = ({ progress, n, at, v, text }) => <ol className="pb" aria-label="איפה אתם בפרק">{partsState(progress, n, at).map((x) => { const now = x.u === at; return <li key={x.u} className={`${now ? 'is-now' : x.k === 'done' ? 'is-ok' : ''}`} aria-current={now ? 'step' : undefined}><i aria-hidden="true"><b style={{ transform: `scaleX(${now ? v : x.k === 'done' ? 1 : 0})` }} /></i><span>{x.short}</span><span className="ac-sr">{now ? `צעד ${text}` : x.k === 'done' ? 'הושלם' : 'עוד לא התחיל'}</span></li> })}</ol>
/** The same on a phone: one line and one button. It says the chapter, the part and the step, and opens the parts and the help */
export const PartsTop = ({ progress, n, at, step, of, onOpen }) => { const all = partsState(progress, n, at), now = all.find((x) => x.u === at); return <button type="button" className="tp" aria-haspopup="dialog" aria-label={`${chapterName(n)}, ${now.short}, צעד ${step} מתוך ${of}. לחלקי הפרק ולעזרה`} onClick={onOpen}><span className="tp-b" aria-hidden="true">{all.map((x) => <i key={x.u} className={x.u === at ? 'is-now' : ''}><b style={{ transform: `scaleX(${x.u === at ? step / of : x.k === 'done' ? 1 : 0})` }} /></i>)}</span><span className="tp-t"><b>{now.short}</b><em>{chapterName(n)}, <bdi>{step}</bdi> מתוך <bdi>{of}</bdi></em><Icon n="caret" size={14} /></span></button> }
/** On every page: who, which chapter and which part, and one press back to it. The points are under it, small: they say how much was done and not where */
export function Here({ cx }) {
  const { data, sum, next, phone } = cx, [n, u] = next ? next.split('-').map(Number) : [null, null], all = data.course.tracks.flatMap((t) => t.ch).length, full = sum.chapters.filter((x) => x.complete).length, l = data.course.lessons.find((x) => x.n === n), days = streakOf(data.progress.days)
  return <div className="hx"><a className="hx-a" href={l ? `#/c/${n}/${u}` : '#/me'}><small>{phone ? 'אתם כאן' : `${data.me.name.split(' ')[0]}, אתם כאן`}</small><b>{l ? `${chapterName(n)}, חלק ${u + 1} מתוך ${UNITS.length}` : 'סיימתם את הפרקים'}</b></a>
    {!phone && <a className="hx-b" href="#/me"><span className="hx-w" aria-hidden="true">{data.course.tracks.flatMap((t) => t.ch).map((k) => <i key={k} className={sum.chapters.find((x) => x.n === k)?.complete ? 'is-ok' : k === n ? 'is-at' : ''} />)}</span><span>הושלמו {full} מתוך {all} פרקים</span><small>{pointsOf(data.progress)} נקודות{days > 1 && `, ${days} ימים ברצף`}</small></a>}</div>
}
/** The home page: what was learned and what is still ahead, by the four stages of a deal. The stage of now is open, chapter by chapter; the others are one line that says what is in them */
export function Course({ cx, children }) {
  const { data, sum, next } = cx, c = data.course, p = data.progress, [n, u] = next ? next.split('-').map(Number) : [null, null], all = c.tracks.flatMap((t) => t.ch), S = (k) => sum.chapters.find((x) => x.n === k), full = all.filter((k) => S(k)?.complete).length, left = all.length - full, here = c.tracks.findIndex((t) => t.ch.includes(n)), name = (k) => c.lessons.find((l) => l.n === k)?.title || c.closed.find((x) => x.n === k)?.title || ''
  const mins = all.reduce((a, k) => a + UNITS.reduce((b, [, m], i) => b + (p.units?.[`${k}-${i}`]?.d ? 0 : m), 0), 0), hours = Math.round(mins / 60)
  const chapter = (k) => { const l = c.lessons.some((x) => x.n === k), st = stateOf(l && S(k), k === n ? u : null), body = <><Shot k={sceneOf(k)} plan={st.k === 'new' || st.k === 'shut'} small /><span><small>{chapterName(k)}</small><b>{name(k)}</b></span><Stand s={st} /></>; return <li key={k} className={`is-${st.k}`}>{l ? <a href={`#/c/${k}/${k === n ? u : 0}`} aria-current={k === n ? 'step' : undefined}>{body}</a> : <div>{body}</div>}</li> }
  return <section className="cr" aria-labelledby="cr-t"><header><h2 id="cr-t">{!left ? `סיימתם את כל ${all.length} הפרקים` : !full ? `${all.length} פרקים לפניכם` : <>{full === 1 ? 'סיימתם פרק אחד' : `סיימתם ${full} פרקים`}, {left === 1 ? 'נשאר אחד' : `נשארו ${left}`}</>}</h2><p>{!left ? 'אפשר לחזור לכל פרק, מתי שרוצים.' : <>{here >= 0 && <>אתם בשלב {here + 1} מתוך {c.tracks.length}. </>}{hours > 1 ? `נשארו בערך ${hours} שעות לימוד, בקצב שלכם.` : 'נשארה פחות משעתיים של לימוד.'}</>}</p></header>
    <ol className="cr-s">{c.tracks.map((t, i) => { const ok = t.ch.filter((k) => S(k)?.complete).length, end = ok === t.ch.length, on = i === here; return <li key={t.title} className={end ? 'is-ok' : on ? 'is-on' : ''}><i aria-hidden="true">{end ? <Icon n="check" size={18} /> : i + 1}</i><div><h3>{t.title}<small>{end ? 'השלב הושלם' : on ? `${ok} מתוך ${t.ch.length} פרקים הושלמו` : ok ? `${ok} מתוך ${t.ch.length} הושלמו` : t.ch.length === 1 ? 'פרק אחד' : `${t.ch.length} פרקים`}</small></h3>{on ? <ol className="cr-c">{t.ch.map(chapter)}</ol> : <p>{t.ch.map(name).join(', ')}</p>}</div></li> })}</ol>
    <a className="ac-btn" href="#/map">לכל {all.length} הפרקים</a>{children}</section>
}
/** A first visit: what a chapter is made of, before the first press */
export const HowItGoes = () => <section className="wy is-how">{actFor('welcome') && <Act id={actFor('welcome')[0]} className="is-wide" once />}<header><h2>כך נראה כל פרק</h2><p>ארבעה חלקים קצרים. אפשר לעצור בכל רגע, והכול נשמר.</p></header><ol className="wy-h">{UNITS.map(([t, m], i) => <li key={t}><i aria-hidden="true">{i + 1}</i><b>{t}</b><span>{['סיפור קצר, רעיונות ומילים חדשות', 'הדרך צעד אחר צעד, וטעויות נפוצות', 'כלי אמיתי ותרגיל', 'מבחן קצר, ומשימה מהשטח'][i]}</span><em>בערך {m} דקות</em></li>)}</ol></section>
