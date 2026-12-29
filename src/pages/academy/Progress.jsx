import { minutesOf, milestonesOf, pointsBy, pointsOf, RANKS, rankOf, SKILL, skillsOf, streakOf, UNITS } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import { Milestones } from './App.jsx'
import { LevelMark } from './Floors.jsx'
import Mark from './Mark.jsx'
import Measure from './Measure.jsx'
import { plural } from './say.js'
import Shot from './Shot.jsx'
import { Plan } from './State.jsx'
import { bankOn, useTrain } from './Train.jsx'
import Where, { D } from './Where.jsx'
import './progress.css'

/* "My progress" (Hallmark, 2026-12-29). The same progress was shown three times and the first screen had only a name. Now: who, how much and the one thing to press next, beside a building that shows
   all the rest. Under it the ladder of the ranks, what was proven at each level, and the signs that were won, in sight. Every number is counted from what was finished */
const Bar = ({ v, l }) => <div className="ac-bar"><span>{l}</span><Measure small v={v / 100} n={10} name={l} text={`${v} אחוז`} /><em>{v}%</em></div>
const Fold = ({ t, n, icon, children }) => <details className="fd"><summary><Mark k={icon} size={26} /><b>{t}</b><span>{n}</span><Icon n="next" size={20} /></summary><div>{children}</div></details>

export default function Progress({ cx }) {
  const { data, sum, order } = cx, p = data.progress, c = data.course, skills = skillsOf(c, p, order), weak = skills.filter((s) => s.weak), mins = minutesOf(p), tr = useTrain(cx), pts = pointsBy(p), rank = rankOf(c, p, order), badges = milestonesOf(c, p, order), won = badges.filter((m) => m.done).length, streak = streakOf(p.days)
  const next = cx.next && cx.next.split('-').map(Number), title = next && c.lessons.find((l) => l.n === next[0])?.title, parts = order.length * UNITS.length, done = sum.chapters.reduce((a, x) => a + x.done, 0), full = sum.chapters.filter((x) => x.complete).length, starts = Object.values(p.units || {}).map((u) => u.o).filter((x) => typeof x === 'string').sort()[0], owe = sum.chapters.filter((x) => !x.sent).map((x) => ({ n: x.n, t: c.lessons.find((l) => l.n === x.n)?.title })), levels = bankOn(cx) ? tr.levels.filter((x) => x.total) : []
  return <div className="mp"><div className="mp-top"><header className="mp-me"><Shot k="me" first /><div className="mp-in"><p className="mp-who">{rank.name}</p><h1>{data.me.name}</h1>
    <p className="mp-pct"><b><bdi>{sum.learned}%</bdi></b><span>מהקורס מאחוריכם: {done} מתוך {parts} חלקים, {full === 0 ? 'ועוד לא הושלם פרק' : full === 1 ? 'ופרק אחד שלם' : `ו-${full} פרקים שלמים`}.{starts && ` התחלתם ב-${D(starts)}.`}</span></p>
    {next ? <a className="ac-btn is-main is-big mp-go" href={`#/c/${next[0]}/${next[1]}`}><Icon n="play" size={20} /><span><b>{done ? 'ממשיכים' : 'מתחילים'}: {UNITS[next[1]][0]}</b><small>{title}</small></span></a> : sum.complete ? <button type="button" className="ac-btn is-main is-big mp-go" onClick={cx.printPaper}><span><b>הדפסת אישור השתתפות</b><small>סיימתם את כל הפרקים, המבחנים והמשימות</small></span></button> : owe.length > 0 ? <p className="mp-wait">סיימתם את כל הפרקים הפתוחים. לאישור ההשתתפות {owe.length === 1 ? <>חסרה הגשה של משימה אחת: <a href={`#/c/${owe[0].n}/3`}>{owe[0].t}</a>.</> : <>חסרה הגשה של {owe.length} משימות, הראשונה בפרק <a href={`#/c/${owe[0].n}/3`}>{owe[0].t}</a>.</>}</p> : null}
    <dl>{[[pointsOf(p), 'נקודות'], [streak, streak === 1 ? 'יום לימוד' : 'ימים ברצף'], [`${won} מתוך ${badges.length}`, 'הישגים']].map(([v, t]) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>)}</dl></div></header>
    <Where cx={cx} /><Plan cx={cx} /></div>
    {weak.length > 0 && <section className="mp-weak"><h2>כדאי לחזור</h2><p>במבחנים האלה היה קשה. עוד סיבוב אחד יסדר את זה.</p><ul>{weak.map((s) => <li key={s.n}><a className="ac-btn" href={`#/c/${s.n}/0`}>{s.title}</a></li>)}</ul></section>}
    <section className="mp-r"><header><h2>הדרגה שלכם: {rank.name}</h2><p>דרגת לימוד בלבד. היא לא תעודה ולא רישיון.</p></header><ol>{RANKS.map((r, i) => <li key={r} className={i < rank.k ? 'is-ok' : i === rank.k ? 'is-at' : ''} style={{ '--i': i }} aria-current={i === rank.k ? 'step' : undefined}><span>{r}</span></li>)}</ol>
      {rank.next && <div className="mp-need"><h3>מה חסר כדי להיות {rank.next}</h3><ul>{rank.missing.map((m) => <li key={m.t}><b>{m.t}</b><Measure small v={m.have / m.need} n={Math.min(12, m.need)} name={m.t} text={`${m.have} מתוך ${m.need}`} /><span>{m.have} מתוך {m.need}</span></li>)}</ul></div>}</section>
    {levels.length > 0 && <section className="mp-l"><header><h2>מה כבר הוכחתם</h2><p>תשובות נכונות בתרגול, לפי רמת קושי.</p></header><ul>{levels.map((x) => <li key={x.lv}><LevelMark lv={x.lv} /><b>{x.name}</b><p><strong>{x.right}</strong> מתוך {x.total}</p><Measure small v={x.right / x.total} n={5} name={x.name} text={`${x.right} תשובות נכונות מתוך ${x.total}`} /><small>{x.asked === 0 ? 'עוד לא התחלתם' : `${x.sure} נכונות גם ביום אחר${x.self ? `, ${x.self} בבדיקה עצמית` : ''}`}</small></li>)}</ul><div className="ac-row"><a className="ac-btn is-main" href="#/train">לתרגול</a><a className="ac-btn" href="#/me/state">חזרות, שליטה וטעויות</a></div></section>}
    <section className="mp-w"><header><h2>ההישגים שלכם</h2><p>{won === 0 ? 'הראשון מחכה כבר בפרק הראשון.' : `${plural(won, 'הישג אחד', 'הישגים')} מתוך ${badges.length}.`}</p></header><Milestones cx={cx} /></section>
    <div className="mp-more">{pts.length > 0 && <Fold t="על מה הנקודות?" n={`${pointsOf(p)} נקודות`} icon="won"><ul className="pts">{pts.map(([k, v]) => <li key={k}><span>{k}</span><b>{v}</b></li>)}</ul><p className="ac-dim">נקודות מראות כמה עשיתם. מה שאתם יודעים רואים ברמות ובשליטה.</p></Fold>}<Fold t="מה אני כבר יודע לעשות?" n={`${skills.filter((s) => s.level > 0).length} מתוך ${skills.length} תחומים`} icon="skill"><div className="fd-bars"><Bar v={sum.learned} l="למדתי" /><Bar v={sum.understood} l="הבנתי" /><Bar v={sum.applied} l="יישמתי" />{mins > 0 && <p className="ac-dim">{mins === 1 ? 'דקה אחת' : mins < 60 ? `${mins} דקות` : `${Math.floor(mins / 60)} שעות ו-${mins % 60} דקות`} של למידה פעילה</p>}</div><p className="ac-dim">פתיחה של שיעור לא נחשבת. מתקדמים כשמסיימים, מתרגלים, עוברים מבחן ומגישים.</p><ul className="ac-skills">{skills.map((s) => <li key={s.n} className={`is-l${s.level}`}><header><b>{s.title}</b><span>{SKILL[s.level]}</span></header><i aria-hidden="true">{[1, 2, 3].map((k) => <b key={k} className={k <= s.level ? 'on' : ''} />)}</i><ul>{s.aims.map((a) => <li key={a}>{a}</li>)}</ul></li>)}</ul></Fold></div>
    <button type="button" className="ac-btn mp-out" onClick={() => cx.leave('logout')}><Icon n="exit" size={18} /> יציאה מהחשבון</button></div>
}
