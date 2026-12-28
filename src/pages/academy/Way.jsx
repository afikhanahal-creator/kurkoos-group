import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import { chapterName, UNITS } from '../../lib/academy/core.js'
import { around, partsState, stateOf } from '../../lib/academy/way.js'
import { toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import Measure from './Measure.jsx'
import Shot, { sceneOf } from './Shot.jsx'

const WORD = { done: 'הושלם', now: 'אתם כאן', new: 'עוד לא התחיל' }
/** The state of a chapter. A shape, a word and a colour together: never a colour alone */
export const Stand = ({ s }) => <span className={`wy-s is-${s.k}`}><i aria-hidden="true">{s.k === 'done' ? <Icon n="check" size={14} /> : s.k === 'shut' ? <Icon n="lock" size={14} /> : s.k === 'again' ? <Icon n="reset" size={14} /> : null}</i>{s.t}</span>
/** The four parts of a chapter in one line: the same line on the home page, at the beginning of a chapter and at the end of a part */
export function Parts({ progress, n, at = null, link = false, className = '' }) {
  return <ol className={`wy-p ${className}`} aria-label="ארבעת חלקי הפרק">{partsState(progress, n, at).map((x) => { const body = <><i aria-hidden="true">{x.k === 'done' ? <Icon n="check" size={16} /> : x.u + 1}</i><b>{x.short}</b><span className="ac-sr">{WORD[x.k]}</span></>; return <li key={x.u} className={`is-${x.k}`} aria-current={x.k === 'now' ? 'step' : undefined}>{link ? <a href={`#/c/${n}/${x.u}`}>{body}</a> : body}</li> })}</ol>
}
/** The home page: how much is behind, where they are, and what comes. Three lines, and the way to all of them */
export function HomeWay({ cx }) {
  const { data, sum, order, next } = cx, c = data.course, [n, u] = next ? next.split('-').map(Number) : [null, null], a = around(order, sum, n), all = c.tracks.flatMap((t) => t.ch), full = sum.chapters.filter((x) => x.complete).length, L = (k) => c.lessons.find((l) => l.n === k), S = (k, at) => stateOf(sum.chapters.find((x) => x.n === k), at)
  const row = (k, at, say) => k !== null && L(k) && <li key={k} data-tone={toneOf(k)} className={`is-${S(k, at).k}`}><a href={at === null ? '#/map' : `#/c/${k}/${at}`}><Shot k={sceneOf(k)} plan={say === 'הבא'} small /><span><small>{say}, {chapterName(k)}</small><b>{L(k).title}</b></span><Stand s={S(k, at)} /></a></li>
  return <section className="wy" aria-labelledby="wy-t"><header><h2 id="wy-t">איפה אתם בקורס</h2><p><b>{full} מתוך {all.length}</b> פרקים הושלמו</p></header><Measure v={sum.learned / 100} n={order.length} name="ההתקדמות בקורס" text={`${full} מתוך ${all.length} פרקים הושלמו`} />
    <ol className="wy-l">{row(a.before, null, 'האחרון שסיימתם')}{row(a.now, u, 'עכשיו')}{row(a.after, null, 'הבא')}</ol><a className="ac-btn wy-all" href="#/map">לכל {all.length} הפרקים</a></section>
}
/** A first visit: what a chapter is made of, before the first press */
export const HowItGoes = () => <section className="wy is-how">{actFor('welcome') && <Act id={actFor('welcome')[0]} className="is-wide" once />}<header><h2>כך נראה כל פרק</h2><p>ארבעה חלקים קצרים. אפשר לעצור בכל רגע, והכול נשמר.</p></header><ol className="wy-h">{UNITS.map(([t, m], i) => <li key={t}><i aria-hidden="true">{i + 1}</i><b>{t}</b><span>{['סיפור קצר, רעיונות ומילים חדשות', 'הדרך צעד אחר צעד, וטעויות נפוצות', 'כלי אמיתי ותרגיל', 'מבחן קצר, ומשימה מהשטח'][i]}</span><em>בערך {m} דקות</em></li>)}</ol></section>
