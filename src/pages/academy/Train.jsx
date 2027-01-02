import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { chapterName, dayOf, milestonesOf, pointsOf, rankOf, weekOf } from '../../lib/academy/core.js'
import { adviseLevel, confused, dayAsk, helpsLeft, levelOf, LEVELS, questsOf, SET, taught, weakOf, weekTasks } from '../../lib/academy/bank.js'
import { Icon } from '../library/ui.jsx'
import Ask from './Ask.jsx'
import { Cards } from './Memory.jsx'
import { WordGame } from './Game.jsx'
import { Section } from './Lesson.jsx'
import Measure from './Measure.jsx'
import { Wait } from './Moments.jsx'
import { KIND, PER, Site, Street } from './Build.jsx'
import Lot, { warmLot } from './Lot.jsx'
import { Rush, Wheel } from './Quick.jsx'
import Plate from './Plate.jsx'
import Floors from './Floors.jsx'
import Shot, { sceneOf } from './Shot.jsx'
import { nextQuestion } from './motion.js'
import { feel, play } from './sound.js'
import { SimCard } from './Sim.jsx'
import { TalkCard } from './Talk.jsx'
import { ProbeCard } from './Probe.jsx'
import { BudgetCard } from './Budget.jsx'
import { Unclear } from './Today.jsx'

const WAY = { day: 'אתגר היום', fix: 'מתקנים טעויות', doc: 'מסמכים ומספרים', mix: 'סיבוב מסכם', cards: 'כרטיסיות', pairs: 'התאמת מילים', rush: '60 שניות', wheel: 'גלגל הנושאים' }
const mix = (a, seed) => { const o = [...a]; let s = seed || 1; for (let i = o.length - 1; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [o[i], o[j]] = [o[j], o[i]] } return o }
export const bankOn = (cx) => (cx.data.course.bank || []).length > 0
/** Where the student stands in the practice, counted once for every screen that shows it */
export function useTrain(cx) {
  const { data, order } = cx, c = data.course, p = data.progress
  return useMemo(() => { const day = dayOf(), week = weekOf(p.days), known = taught(c, p, order), q = dayAsk(c, p, order, day); return { day, known, first: !order.some((n) => p.units?.[`${n}-0`]?.d), levels: LEVELS.map((l) => ({ ...l, ...levelOf(c, p, order, l.lv, known), total: levelOf(c, p, order, l.lv).all, today: known.length ? (c.bank || []).filter((x) => x.lv === l.lv && known.includes(x.n) && (x.need || []).every((n) => known.includes(n)) && (x.st || 'on') === 'on' && p.bank?.[x.id]?.at === day).length : 0 })), advice: adviseLevel(c, p, order), weak: weakOf(c, p, order), wrong: Object.values(p.bank || {}).filter((x) => !x.ok && !x.self && x.at !== day && !(x.alt && Date.parse(x.due) > Date.now())).length, again: confused(c, p, order), ask: q && { ...q, done: p.bank?.[q.id]?.at === day }, quests: questsOf(c, p, order), week: weekTasks(c, p, order, week, (t) => dayOf(Date.parse(t))) } }, [c, p, order])
}

/* where a round of one chapter was opened from: its X goes back there */
let came = ''
/* the level that was chosen on the stairs. Its button comes before everything that only explains, so on a phone it is on the first screen (S112) */
function Level({ x, few, fits, why, cx, known }) {
  const [ch, setCh] = useState(null), of = (n) => levelOf(cx.data.course, cx.data.progress, cx.order, x.lv, [n]).all, chs = known.filter(of), one = chs.includes(ch) ? ch : null
  const shut = !x.all, over = x.all > 0 && x.today >= x.all, n = Math.min(SET, one === null ? x.all : of(one)), full = x.total > 0 && x.right >= x.total
  return <section className={`tr-now is-${x.key}`}><span className="tr-now__p"><Floors lv={x.lv} /></span>
    <div><p className="ac-kick">רמה {x.lv} מתוך 5{fits && (few ? ', מתחילים כאן' : ', מתאימה לכם עכשיו')}</p><h2>{x.name}</h2><p><b>{x.say}.</b> {x.what}.</p>
      <p className="tr-facts">{shut ? `${x.total} שאלות. הן נפתחות עם הפרקים שתלמדו.` : <>{n === 1 ? 'שאלה אחת' : `${n} שאלות`}, {Math.max(1, Math.round((x.min * n) / 5)) === 1 ? 'בערך דקה' : `בערך ${Math.round((x.min * n) / 5)} דקות`}. {x.pts} נקודות לכל תשובה נכונה.</>}</p>
      
      
      <a className="ac-btn is-main is-big" onClick={() => { came = '#/train' }} href={over || shut ? undefined : `#/train/${x.lv}${one === null ? '' : `-${one}`}`} aria-disabled={over || shut || undefined}>{shut ? 'נפתח אחרי עוד פרקים' : over ? 'סיימתם להיום. מחר יש עוד' : x.asked ? 'ממשיכים בסיבוב' : 'מתחילים סיבוב'}</a>
      {!shut && !over && chs.length > 1 && <div className="tr-ch" role="group" aria-label="שאלות מאיזה פרק"><span>שאלות מ</span>{[null, ...chs].map((n) => <button type="button" key={n ?? 'all'} aria-pressed={n === one} onClick={() => setCh(n)}>{n === null ? 'כל מה שלמדתם' : chapterName(n)}</button>)}</div>}
      {x.asked > 0 && <><Measure small v={x.total ? x.right / x.total : 0} n={10} name={`ההתקדמות ברמת ${x.name}`} text={`${x.right} מתוך ${x.total}`} /><small className="tr-got">{full ? 'עניתם נכון על הכול' : `${x.right} מתוך ${x.total} נכונות`}</small></>}
      <p className="tr-ask"><small>שאלה לדוגמה</small>{x.ask}</p>{fits && why && <p className="tr-why">{why}</p>}</div></section>
}
/* Five levels, and it says so: a staircase from the easy side to the hard one, each step a level with its number, what it asks and how far it went.
   They used to be a list beside the card, and not everybody understood that these are levels (owner, 2026-12-29). A press chooses; the button of the card starts */
const Stairs = ({ list, now, fit, on }) => <section className="ls" aria-labelledby="ls-t"><header><h2 id="ls-t">{list.length === 5 ? 'חמש' : list.length} רמות קושי</h2><p>לוחצים על מדרגה כדי לבחור רמה. אפשר להחליף בכל רגע.</p></header>
  <div className="ls-s" role="group" aria-label="בחירת רמת קושי, מהקלה לקשה">{list.map((x) => <button type="button" key={x.lv} style={{ '--k': x.lv }} className={`ls-b is-${x.key}${x.all ? '' : ' is-shut'}`} aria-pressed={x === now} onClick={() => on(x.lv)}>{x === fit && <i className="ls-fit">בשבילכם</i>}<span className="ls-n"><small>רמה </small>{x.lv}</span><b>{x.name}</b><span className="ls-say">{x.say}</span><em>{!x.all ? 'נפתחת בהמשך' : x.asked ? `${x.right} מתוך ${x.total}` : `${x.total} שאלות`}</em></button>)}</div>
  <p className="ls-ax" aria-hidden="true"><span>קל</span><i /><span>קשה</span></p></section>
/* the games stand on a shelf of their own: a picture that says what happens there, a name and one line */
const Tile = ({ href, k, t, s, off, art }) => <li><a className={`gt is-${k}`} href={off ? undefined : href} aria-disabled={off || undefined}><span className="gt-p" aria-hidden="true">{art}</span><b>{t}</b><small>{s}</small></a></li>
const WheelArt = () => <svg viewBox="0 0 100 100">{['#2c4260', '#7a5120', '#8f5a0c', '#105572', '#b0440f', '#1b6d90'].map((c, i) => <path key={c} d="M50 50V6A44 44 0 0 1 88.1 28Z" fill={c} stroke="#fff" strokeWidth="2" transform={`rotate(${i * 60} 50 50)`} />)}<circle cx="50" cy="50" r="9" fill="#fff" /><path d="M43 0h14l-7 13Z" fill="#07293a" /></svg>
const Way = ({ href, k, t, s, off }) => <li><a className="tr-w" href={off ? undefined : href} aria-disabled={off || undefined}><span><Plate k={k} idea bare /></span><span><b>{t}</b><small>{s}</small></span>{!off && <Icon n="next" size={20} />}</a></li>
export function Quest({ q, open }) {
  return <li className={`tr-q${q.done ? ' is-done' : ''}`}><details open={open}><summary><span className="tr-q__p"><Shot k={sceneOf(q.ch[0])} plan={q.have === 0} small /></span><span><b>{q.title}</b><small>{q.done ? 'הושלם' : `${q.have} מתוך ${q.tasks.length} משימות`}</small></span><Measure small v={q.have / q.tasks.length} n={q.tasks.length} name={q.title} text={`${q.have} מתוך ${q.tasks.length}`} /></summary>{q.sub && <p>{q.sub}</p>}<ol>{q.tasks.map((t) => <li key={t.title} className={t.done ? 'is-ok' : ''}><i>{t.done && <Icon n="check" size={14} />}</i>{t.done ? <span>{t.title}</span> : <a href={t.href}>{t.title}</a>}<em><bdi>{t.have}</bdi> מתוך {t.need}</em></li>)}</ol></details></li>
}
function Hub({ cx }) {
  const [pick, setPick] = useState(null), t = useTrain(cx), c = cx.data.course, terms = c.lessons.filter((l) => t.known.includes(l.n)).flatMap((l) => l.terms).length, docs = t.levels.some((x) => x.asked), cur = t.quests.find((q) => !q.done), title = (n) => c.lessons.find((l) => l.n === n)?.title
  if (!bankOn(cx)) return <><h1>תרגול</h1><ul className="tr-ws"><Way href="#/review" k="learn" t="אימון יומי" s="חזרות ומילים מהפרקים שלמדתם" /></ul></>
  return <><header className={`tr-h${t.first ? ' is-first' : ''}`}><h1>תרגול</h1><p>{t.first ? <>השאלות עכשיו מהפרק הראשון. <a href={`#/c/${t.known[0]}/0`}>כדאי ללמוד אותו קודם</a>.</> : <>סיבוב הוא עד {SET} שאלות, רק על מה שכבר למדתם. אפשר לעצור באמצע, ומה שעניתם נשמר.</>}</p></header>
    {(() => { const here = t.levels.filter((x) => x.total), fit = here.find((x) => x.lv === t.advice.lv) || here[0], now = here.find((x) => x.lv === pick) || fit; return now && <div className="tr-ls"><Stairs list={here} now={now} fit={fit} on={setPick} /><Level key={now.lv} x={now} few={t.advice.few} fits={now === fit} why={t.advice.why} cx={cx} known={t.known} /></div> })()}
    <Street levels={t.levels} />
    {t.again.length > 0 ? <p className="ac-tip"><b>זה חוזר בטעויות: {t.again[0].t}.</b> נתרגל את אותו רעיון בשאלה אחרת. <a href="#/train/fix">לתיקון</a>, או <a href={`#/c/${t.again[0].n}/0`}>לקרוא שוב את {title(t.again[0].n)}</a>.</p> : t.weak.length > 0 && <p className="ac-tip">כדאי לחזור על: {t.weak.slice(0, 3).map((w, i) => <span key={w.n}>{i > 0 && ', '}<a href={`#/c/${w.n}/0`}>{title(w.n)}</a> ({w.right} מתוך {w.asked} נכונות)</span>)}.</p>}
    {cx.rights.tools && (c.run || c.talk || c.probe || c.budget) && <section className="tr-s" aria-labelledby="tr-sims"><h2 id="tr-sims">סימולציות</h2><p className="ac-dim">מחליטים כמו יזם, ורואים מה קורה. אפשר לצאת באמצע ולחזור לאותו מקום.</p><div className="tk-p"><SimCard cx={cx} /><TalkCard cx={cx} /><ProbeCard cx={cx} /><BudgetCard cx={cx} /></div></section>}
    <section className="tr-s"><h2>משחקים קצרים</h2><ul className="gt-s"><Tile href="#/train/wheel" k="wheel" t="גלגל הנושאים" s={t.known.length < 2 ? 'נפתח אחרי שני פרקים' : 'הגלגל בוחר פרק, אתם עונים'} off={t.known.length < 2} art={<WheelArt />} /><Tile href="#/train/rush" k="rush" t="60 שניות" s={terms < 8 ? 'נפתח אחרי שני פרקים' : 'כמה מושגים תזהו עד הצפירה?'} off={terms < 8} art={<strong>60</strong>} />{t.ask && <Tile href="#/train/day" k="day" t="אתגר היום" s={t.ask.done ? 'עניתם היום. מחר מקרה חדש' : t.ask.t} off={t.ask.done} art={<Plate k="storm" idea bare />} />}<Tile href="#/train/mix" k="mix" t="סיבוב מסכם" s="שמונה שאלות מכל הרמות" off={!docs} art={<Site n={5} got={[true, true, true, true, true]} lv={5} />} /></ul></section>
    <section className="tr-s"><h2>עוד דרכים לתרגל</h2><div className="tr-g"><h3>חוזרים על מה שלמדתם</h3><ul className="tr-ws">
      <Way href="#/review" k="shield" t="חזרות" s={cx.data.due.length ? `${cx.data.due.length === 1 ? 'דבר אחד חוזר' : `${cx.data.due.length} דברים חוזרים`} היום, רגע לפני ששוכחים` : 'מה שלמדתם חוזר בזמן הנכון'} />
      <Way href="#/train/fix" k="stuck" t="מתקנים טעויות" s={t.wrong ? `${t.wrong === 1 ? 'טעות אחת' : `${t.wrong} טעויות`}. אותו רעיון, בשאלה אחרת` : 'אין כרגע מה לתקן'} off={!t.wrong} /></ul></div><div className="tr-g"><h3>משחקי מילים</h3><ul className="tr-ws"><Way href="#/train/cards" k="learn" t="כרטיסיות" s={`${terms} מילים מהפרקים שלמדתם`} off={!terms} />
      <Way href="#/train/pairs" k="say" t="התאמת מילים" s="מילה, והפירוש שלה" off={terms < 4} /></ul></div><div className="tr-g"><h3>קוראים מסמכים</h3><ul className="tr-ws"><Way href="#/train/doc" k="zero" t="מסמכים ומספרים" s="קוראים טבלה ומחליטים" /></ul></div></section>
    <section className="tr-s"><h2>המשימות שלכם</h2><p className="ac-dim">כל חלק בתוכנית הוא משימה אחת. הכול נספר לבד, ממה שעשיתם באמת.</p><ul className="tr-qs">{t.quests.map((q) => <Quest key={q.i} q={q} open={q === cur} />)}</ul></section></>
}

function End({ cx, got, was, title, again, lv }) {
  const p = cx.data.progress, t = useTrain(cx), now = milestonesOf(cx.data.course, p, cx.order).filter((m) => m.done && !was.won.includes(m.title)), rank = rankOf(cx.data.course, p, cx.order), up = rank.k > was.rank, real = got.filter((x) => !x.r.self), ok = real.filter((x) => x.r.ok).length, pts = got.reduce((a, x) => a + (x.r.pts || 0), 0), by = (f, n) => [...new Set(real.map(f))].map((k) => { const l = real.filter((x) => f(x) === k); return [n(k), l.filter((x) => x.r.ok).length, l.length] }), mixd = lv === 'mix', grew = t.levels.filter((x) => { const add = got.filter((y) => y.q.lv === x.lv && y.r.ok && !y.r.self && !was.ok.includes(y.q.id)).length; return add > 0 && Math.floor(x.right / PER) > Math.floor((x.right - add) / PER) }), next = mixd || typeof lv !== 'number' ? null : t.advice.lv !== lv && !t.advice.few ? t.advice : null
  useEffect(() => { play(up ? 'rise' : now.length || grew.length ? 'prize' : real.length > 1 && ok === real.length ? 'perfect' : lv === 'day' && ok ? 'sun' : ok * 2 >= real.length && ok ? 'win' : 'tap') }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="tr-end" role="status"><div className="tr-end__h"><div><p className="ac-kick">{title}</p><h1>{!real.length ? 'התשובה נשמרה' : real.length === 1 ? (ok ? 'החלטה נכונה' : 'הפעם לא, והיא תחזור') : <><bdi>{ok}</bdi> מתוך {real.length} נכונות</>}</h1>{pts > 0 && <p className="tr-end__p">קיבלתם {pts} נקודות. ביחד {pointsOf(p)}.</p>}</div>{real.length === 1 && ok === 1 && <Lot name="sun" size={130} />}{real.length > 1 && <span className="tr-end__s"><Site n={real.length} got={real.map((x) => x.r.ok)} lv={typeof lv === 'number' ? lv : 5} />{ok === real.length && <Lot name="key" size={150} />}</span>}</div>{grew.map((x) => <div className="tr-new" key={`b${x.lv}`}><Lot name="tower" size={84} /><div><small>בניין חדש ברחוב שלכם</small><b>{KIND[x.lv].name}</b><span>{x.right} תשובות נכונות ברמת {x.name}</span></div></div>)}
    {up && <div className="tr-new"><Lot name="stairs" size={84} /><div><small>עליתם דרגה</small><b>{rank.name}</b></div></div>}{now.map((m) => <div className="tr-new" key={m.title}><Lot name="shield" size={84} /><div><small>הישג חדש</small><b>{m.title}</b><span>{m.text}</span></div></div>)}
    {mixd && <div className="tr-by"><div><h2>לפי רמה</h2><ul>{by((x) => x.q.lv, (k) => LEVELS[k - 1].name).map(([n, a, b]) => <li key={n}><span>{n}</span><b>{a} מתוך {b}</b></li>)}</ul></div><div><h2>לפי פרק</h2><ul>{by((x) => x.q.n, (k) => cx.data.course.lessons.find((l) => l.n === k)?.title || chapterName(k)).map(([n, a, b]) => <li key={n} className={a < b ? 'is-low' : ''}><span>{n}</span><b>{a} מתוך {b}</b></li>)}</ul></div></div>}
    {!mixd && real.length > 0 && <ul className="tr-list">{got.map((x) => <li key={x.q.id} className={x.r.self ? '' : x.r.ok ? 'is-ok' : 'is-no'}><i>{x.r.self ? '' : <Icon n={x.r.ok ? 'check' : 'reset'} size={14} />}</i><span>{x.q.t}</span><em>{x.r.self ? 'בדיקה עצמית' : x.r.ok ? 'נכון' : 'חוזרת מחר'}</em></li>)}</ul>}
    {next && <p className="ac-tip">{next.why} <a href={`#/train/${next.lv}`}>לרמת {LEVELS[next.lv - 1].name}</a></p>}
    {(() => { const no = real.filter((x) => !x.r.ok).length, [n, u] = (cx.next || '').split('-').map(Number), l = cx.next && cx.data.course.lessons.find((x) => x.n === n); return <div className="tr-what"><h2>מה עכשיו</h2>{no > 0 && <p>{no === 1 ? 'שאלה אחת תחזור' : `${no} שאלות יחזרו`} מחר, כדי שזה יישאר. אין צורך לעשות דבר.</p>}{again && <button type="button" className="ac-btn is-main is-big" onClick={again}>עוד סיבוב ברמה הזאת</button>}{l && <a className={`ac-btn is-big${again ? '' : ' is-main'}`} href={`#/c/${n}/${u}`}>ממשיכים בשיעור: {l.title}</a>}<a className="ac-text" href="#/train">לכל התרגולים</a></div> })()}</section>
}
/* beside the question there is a place for the whole site only on a computer */
const BIG = '(min-width: 1000px)'
function useWide() { const [w, setW] = useState(() => window.matchMedia(BIG).matches); useEffect(() => { const m = window.matchMedia(BIG), on = () => setW(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, []); return w }
function Round({ cx, k }) {
  const [, a, b] = /^([1-5])(?:-(\d{1,3}))?$/.exec(k) || [], lv = a ? +a : null, ch = b === undefined ? null : +b, [back] = useState(() => { const b = ch === null ? '#/train' : came || '#/map'; came = ''; return b }), [items, setItems] = useState(null), [at, setAt] = useState(0), [got, setGot] = useState([]), [err, setErr] = useState(''), [go, setGo] = useState(0), box = useRef(null), title = lv ? `רמת ${LEVELS[lv - 1].name}${ch === null ? '' : `, ${chapterName(ch)}`}` : WAY[k], snap = () => ({ won: milestonesOf(cx.data.course, cx.data.progress, cx.order).filter((m) => m.done).map((m) => m.title), rank: rankOf(cx.data.course, cx.data.progress, cx.order).k, ok: Object.entries(cx.data.progress.bank || {}).filter(([, x]) => x.ok).map(([i]) => i) }), was = useRef(null), run = (() => { let n = 0; for (const x of got.toReversed()) { if (!x.r.ok || x.r.self) break; n++ } return n })(), many = items?.length > 1
  useEffect(() => { let off = false; was.current = snap(); setItems(null); setAt(0); setGot([]); warmLot(); cx.train(lv ? { lv, ...(ch === null ? {} : { ch }) } : { way: k }).then((r) => !off && setItems(r.items)).catch((e) => !off && setErr(e.code === 0 ? 'התרגול צריך חיבור לאינטרנט, כי התשובות נבדקות בשרת.' : e.message)); return () => { off = true } }, [k, go]) // eslint-disable-line react-hooks/exhaustive-deps
  const wideScreen = useWide(), q = items?.[at], top = <header className="ac-top">{!(items?.length > 1 && q) && <b className="tr-n">{title}</b>}{many && q && <><b className="ac-cnt">שאלה <bdi>{at + 1}</bdi> מתוך {items.length}</b><span className="tr-gap" />{run >= 2 && <b className="sk" key={run}>{run} ברצף</b>}</>}<a href={back} className="ac-ic" aria-label="יציאה. מה שעניתם נשמר"><Icon n="close" /></a></header>
  if (err) return <div className="tr-r">{top}<div className="em"><h1>לא נטען</h1><p role="alert">{err}</p><a className="ac-btn is-main" href="#/train">חזרה</a></div></div>
  if (!items) return <div className="tr-r">{top}<Wait label="מכינים את הסיבוב" /></div>
  if (!items.length) return <div className="tr-r">{top}<div className="em">{actFor('fixed') && <Act id={actFor('fixed', 0)[0]} className="is-wide" />}<h1>סיימתם כאן להיום</h1><p>{k === 'fix' ? 'אין טעויות שמחכות. טעות של היום חוזרת מחר.' : 'שאלות חדשות נפתחות עם כל פרק שלומדים, ומה שעניתם היום יחזור בזמן הנכון.'}</p><a className="ac-btn is-main" href="#/train">לתרגול אחר</a></div></div>
  if (!q) return <div className="tr-r"><End cx={cx} got={got} was={was.current} title={title} lv={lv || k} again={k === 'day' ? null : () => setGo(go + 1)} /></div>
  return <div className={`tr-r${many ? ' has-site' : ''}`}><h1 className="ac-sr">{title}, שאלה {at + 1} מתוך {items.length}</h1>{top}{many && <aside className="tr-site"><Site n={items.length} got={got.map((x) => (x.r.self ? null : x.r.ok))} lv={lv || q.lv} wide={!wideScreen} /><p>{wideScreen && <b>{KIND[lv || q.lv].name}</b>} כל תשובה נכונה היא עוד קומה.</p></aside>}<div ref={box}><Ask key={q.id} q={q} help={<Unclear cx={cx} n={q.n} className="ac-text" say="השאלה לא ברורה?" where={`שאלה ${q.id}: ${q.q.slice(0, 70)}`} />} chapter={cx.data.course.lessons.find((l) => l.n === q.n)?.title} with={(q.need || []).map((n) => chapterName(n))} round={items.length > 1 ? { n: items.length, got: got.map((x) => (x.r.self ? null : x.r.ok)) } : null} was={cx.data.progress.bank?.[q.id]?.tx} last={at === items.length - 1} half={cx.half && { ask: cx.half, left: helpsLeft(cx.data.progress, dayOf()) }} send={(a, has) => cx.answer({ id: q.id, a, ...(has ? { has } : {}) })} say={(r) => { if (!r.self) feel(r.ok, run); if (!r.self || r.has) setGot((g) => [...g, { q, r }]) }} onNext={() => (at === items.length - 1 ? setAt(at + 1) : nextQuestion(box.current, false, () => setAt(at + 1)))} /></div></div>
}
/* cards of words. Knowing a word early changes nothing; not knowing it brings it back tomorrow */
function Deck({ cx, k }) {
  const t = useTrain(cx), [seed, setSeed] = useState(() => Math.floor(Date.now() / 1000) % 100000 + 1), words = useMemo(() => cx.data.course.lessons.filter((l) => t.known.includes(l.n)).flatMap((l) => l.terms.map(([term, means], i) => ({ k: `t-${l.n}-${i}`, n: l.n, title: l.title, term, means }))), [cx.data.course]), items = useMemo(() => mix(words, seed).slice(0, 10), [words, seed]), due = (x) => Date.parse(cx.data.progress.mem?.[x]?.due || 0) <= Date.now() // eslint-disable-line react-hooks/exhaustive-deps
  const own = { ...cx, call: (type, x) => (type === 'review' && cx.data.progress.mem?.[x.k] && (!x.knew || due(x.k)) ? cx.call(type, x) : Promise.resolve({ ok: !!x.knew })) }, [won, setWon] = useState(null)
  return <div className="tr-r"><header className="ac-top"><h1 className="tr-n">{WAY[k]}</h1><a href="#/train" className="ac-ic" aria-label="יציאה"><Icon n="close" /></a></header>{k === 'cards' ? <Cards key={seed} items={items} cx={own} endText="עברתם על הכרטיסיות" onEnd={() => cx.go('train')} /> : won ? <div className="em"><h1>{won}</h1><div className="ac-row"><button type="button" className="ac-btn is-main" onClick={() => { setWon(null); setSeed(seed + 1) }}>עוד סיבוב</button><a className="ac-btn" href="#/train">לכל התרגולים</a></div></div> : <Section className="is-game"><WordGame key={seed} list={items.slice(0, 8).map((x) => [x.term, x.means])} seed={seed} onDone={(r, n) => setWon(r === n ? 'בלי אף טעות' : `${r} מתוך ${n} בפעם הראשונה`)} /></Section>}</div>
}
function Quick({ cx, k }) {
  const t = useTrain(cx), c = cx.data.course, words = useMemo(() => c.lessons.filter((l) => t.known.includes(l.n)).flatMap((l) => l.terms.map(([term, means], i) => ({ k: `${l.n}-${i}`, term, means }))), [c, t.known]), chs = c.lessons.filter((l) => t.known.includes(l.n) && (c.bank || []).some((q) => q.n === l.n))
  /* the level that is advised, or the nearest one that still has something to ask in this chapter today */
  const levelFor = (n) => { const open = t.levels.filter((x) => (c.bank || []).some((q) => q.n === n && q.lv === x.lv && cx.data.progress.bank?.[q.id]?.at !== t.day)).map((x) => x.lv); return open.toSorted((a, b) => Math.abs(a - t.advice.lv) - Math.abs(b - t.advice.lv))[0] || t.advice.lv }
  const ok = k === 'rush' ? words.length >= 8 : chs.length >= 2
  return <div className="tr-r"><header className="ac-top"><h1 className="tr-n">{WAY[k]}</h1><span className="tr-gap" /><a href="#/train" className="ac-ic" aria-label="יציאה"><Icon n="close" /></a></header>{!ok ? <div className="em"><h2>נפתח אחרי שני פרקים</h2><p>המשחק בנוי ממה שכבר למדתם.</p><a className="ac-btn is-main" href="#/map">לפרקים</a></div> : k === 'rush' ? <Rush words={words} quiet="#/train/pairs" /> : <Wheel chapters={chs} levelFor={levelFor} onGo={(lv, n) => { came = '#/train'; cx.go(`train/${lv}-${n}`) }} />}</div>
}
export default function Train({ cx, at }) { return !at || (!bankOn(cx) && !['cards', 'pairs'].includes(at)) ? <Hub cx={cx} /> : ['cards', 'pairs'].includes(at) ? <Deck key={at} cx={cx} k={at} /> : ['rush', 'wheel'].includes(at) ? <Quick key={at} cx={cx} k={at} /> : /^([1-5](-\d{1,3})?|day|fix|doc|mix)$/.test(at) ? <Round key={at} cx={cx} k={at} /> : <Hub cx={cx} /> }
