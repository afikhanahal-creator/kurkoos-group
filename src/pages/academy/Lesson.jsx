import { mixIn } from '../../lib/academy/bank.js'
import { Fragment, useEffect, useRef, useState } from 'react'
import { dayOf, gameItems, lessonText, minutesOf, pointsOf, streakOf, UNITS } from '../../lib/academy/core.js'
import { Unclear } from './Today.jsx'
import Face from './Face.jsx'
import Plot from './Plot.jsx'
import { Note } from './Mine.jsx'
import Shot, { sceneOf } from './Shot.jsx'
import Tile from './Tile.jsx'
import { nextQuestion } from './motion.js'
import { descOf } from '../../lib/library/core.js'
import { UNIT_ART } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import { ToolSteps, Traps } from './Steps.jsx'
import Live, { liveTitle } from './Live.jsx'
import { Art } from './Plate.jsx'
import { ChapterLevels, QuestLine } from './Levels.jsx'
import { Parts, PartsBar, PartsTop } from './Way.jsx'
import './full.css'
import Listen, { quiet } from './Listen.jsx'
import { TalkCard } from './Talk.jsx'
import { ProbeCard } from './Probe.jsx'
import { BudgetCard } from './Budget.jsx'
import Scene from './Scene.jsx'
import { TeachBack, Warm } from './Memory.jsx'
import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import Play, { gameTitle, PlayFirst } from './Play.jsx'
import { IdeaGame, OrderGame, PartDone, SortGame, Verdict, WordGame } from './Game.jsx'
import Cover, { TYPE } from '../library/Cover.jsx'
import { feel, play as tune, setSound, soundOn } from './sound.js'
import Lot from './Lot.jsx'
import { device } from './offline.js'
import { useSheet, useSwipe } from './touch.js'

export const Rich = ({ b: [k, v] }) => (k === 'p' ? <p><B t={v} /></p> : k === 'say' ? <blockquote><B t={v} /></blockquote> : k === 'tip' ? <p className="ac-tip"><B t={v} /></p> : k === 'table' ? <div className="ac-tablewrap" tabIndex={0} role="region" aria-label="טבלה"><table><thead><tr>{v[0].map((c, i) => <th key={i} scope="col"><B t={c} /></th>)}</tr></thead><tbody>{v.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}><B t={c} /></td> : <th key={j} scope="row"><B t={c} /></th>))}</tr>)}</tbody></table></div> : k === 'ol' ? <ol>{v.map((x, i) => <li key={i}><B t={x} /></li>)}</ol> : <ul>{v.map((x, i) => <li key={i}><B t={x} /></li>)}</ul>)
const B = ({ t }) => String(t).split('**').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))
/** A part of a lesson. With `art` it is a spread: a picture (a drawing by its name, `@` and a scene, or `mentor`) on the paper of the chapter with the label and `side`, and the content beside it. On a phone the picture is a strip on top */
export const Section = ({ k, t, children, className = '', art, side }) => art ? <section className={`ac-sec sp ${className}${art === 'mentor' ? ' is-face' : art[0] === '@' ? ' is-shot' : art[0] === '!' ? ' is-act' : ''}${side ? ' has-side' : ''}`}><div className="sp-a">{t && k && <p className="sp-k">{k}</p>}{art === 'mentor' ? <img src="/academy-cast/think-big.webp" alt="" width="800" height="752" decoding="async" /> : art[0] === '!' ? <Act id={art.slice(1)} /> : art[0] === '@' ? <Shot k={art.slice(1)} /> : <Art k={art} />}{side && <div className="sp-side">{side}</div>}</div><div className="sp-b"><h3>{t || k}</h3>{children}</div></section> : <section className={`ac-sec ${className}`}>{t ? <h3>{t}</h3> : k && <h3 className="is-k">{k}</h3>}{t && k && <p className="ac-kick">{k}</p>}{children}</section>
/* the mentor's corner: built from the chapter. His name is on it only when he approved the words */
function Mentor({ l, by }) {
  return <aside className="ac-mentor"><div className="ac-mentor__head"><Face k={l.approved ? 'hi' : 'trainee'} size={64} /><div><b>{l.approved ? `${by} מסביר מהשטח` : 'מה מחכה לכם כאן'}</b><small>{l.level}</small></div></div>{l.approved && l.open && <blockquote>{l.open}</blockquote>}<dl><div><dt>למה זה חשוב</dt><dd>{l.goal}</dd></div>{l.field.steps[0] && <div><dt>איפה זה פוגש אתכם</dt><dd>{l.field.title}. מתחילים כך: {l.field.steps[0][0]}.</dd></div>}{l.traps[0] && <div className="is-risk"><dt>טעות שכדאי להכיר</dt><dd><b>{l.traps[0][0]}.</b> {l.traps[0][1]}</dd></div>}</dl>{l.aims.length > 0 && <><b className="ac-mentor__t">בסוף הפרק תדעו</b><ul>{l.aims.map((a) => <li key={a}><Icon n="check" size={18} /> {a}</li>)}</ul></>}</aside>
}
export function Case({ c, picked, onPick, tell }) {
  const [at, setAt] = useState(picked ?? null)
  return <div className="ac-case"><p className="ac-case__q">{c.q}</p><div className="ac-opts">{mixIn(c.opts, c.q).map(([[t, why, good], i]) => { const on = at === i; return <button type="button" key={t} className={on ? (good ? 'is-good' : 'is-hmm') : ''} aria-expanded={on} onClick={() => { setAt(i); if (at === null) onPick?.(i); if (tell) { feel(good); tell(good, why) } }}><b>{t}</b>{on && !tell && <span>{why}</span>}</button> })}</div><p className="ac-dim">{at === null ? 'בוחרים, ורואים מה המשמעות.' : 'אפשר ללחוץ גם על האחרות ולהשוות.'}</p></div>
}
const facts = (s) => <ul className="ac-facts">{s.facts.map((f) => <li key={f}>{f}</li>)}</ul>
export function Study({ s, split }) {
  const [open, setOpen] = useState([])
  return <div className="ac-study"><p className="ac-mock">תרחיש לימודי. עסקה בדויה</p><h4>{s.title}</h4><p>{s.bg}</p>{!split && facts(s)}<p className="ac-case__q">{s.issue}</p><div className="ac-opts">{mixIn(s.opts, s.issue).map(([[t, why], i]) => <button type="button" key={t} className={open.includes(i) ? 'is-open' : ''} aria-expanded={open.includes(i)} onClick={() => setOpen((o) => (o.includes(i) ? o : [...o, i]))}><b>{t}</b>{open.includes(i) && <span>{why}</span>}</button>)}</div>{open.length === s.opts.length ? <p className="ac-good" role="status"><b>המסקנה:</b> {s.end}</p> : <p className="ac-dim">פותחים את כל האפשרויות כדי לראות את המסקנה.</p>}</div>
}
export function Quiz({ list, saved = {}, ask, onDone, only = null, tell }) {
  const [res, setRes] = useState({}), [busy, setBusy] = useState(''), [err, setErr] = useState(''), of = (i) => res[i] || saved[i], done = list.every((_, i) => of(i))
  const pick = async (i, a) => { setBusy(`${i}-${a}`); setErr(''); try { const r = await ask(i, a); setRes((x) => ({ ...x, [i]: r })); feel(r.ok); tell?.(i, r); if (list.every((_, k) => (k === i ? true : of(k)))) onDone?.() } catch (e) { setErr(e.message) } finally { setBusy('') } }
  return <div className="ac-quiz">{list.map(([q, a], i) => { if (only !== null && i !== only) return null; const r = of(i); return <fieldset key={q}><legend>{only === null && `${i + 1}. `}{q}</legend>{mixIn(a, q).map(([t, k]) => <button type="button" key={t} disabled={!!busy || !!r?.ok} className={r?.a === k ? (r.ok ? 'is-good' : 'is-bad') : ''} aria-pressed={r?.a === k} onClick={() => pick(i, k)}>{t}{busy === `${i}-${k}` && ' …'}</button>)}{r && !tell && <p role="status" className={r.ok ? 'ac-good' : 'ac-tip'}>{r.ok ? 'נכון. ' : 'עוד לא. '}{r.why || (r.ok ? '' : 'אפשר לנסות שוב.')}</p>}</fieldset> })}{err && <p className="ac-err" role="alert">{err}</p>}{done && only === null && <p className="ac-dim">התוצאה שנשמרת היא של התשובה הראשונה: {list.filter((_, i) => of(i).first).length} מתוך {list.length}.</p>}</div>
}
export function Tool({ t, value = {}, onChange, can = true, big }) {
  return <div className={`ac-tool${big ? ' is-big' : ''}`}>{t.when && <p className="ac-dim"><b>מתי:</b> {t.when}</p>}{t.items.map((x, i) => <label key={x} className="ac-field"><span>{x}</span><textarea rows={1} value={value[i] || ''} disabled={!can} maxLength={2000} onChange={(e) => onChange({ [i]: e.target.value })} placeholder={t.eg?.[i] ? `לדוגמה: ${t.eg[i]}` : 'כותבים כאן'} /></label>)}<p className="ac-dim">{can ? 'נשמר לבד, גם במכשירים האחרים שלכם. הכלי עוזר לעשות סדר, ולא מחליף איש מקצוע.' : 'הכלים האינטראקטיביים סגורים כרגע בחשבון שלכם.'}</p></div>
}
export function Clock({ minutes, big }) {
  const [left, setLeft] = useState(minutes * 60), [on, setOn] = useState(false)
  useEffect(() => { if (!on) return undefined; const end = Date.now() + left * 1000, t = setInterval(() => { const x = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(x); if (!x) setOn(false) }, 250); return () => clearInterval(t) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`ac-clock${left ? '' : ' is-over'}${big ? ' is-huge' : ''}`} role="timer" aria-label="זמן לתרגול"><bdi dir="ltr">{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</bdi><button type="button" className="ac-ic" aria-label={on ? 'עצירה' : 'הפעלה'} onClick={() => { if (!left) setLeft(minutes * 60); setOn(!on) }}><Icon n={on ? 'pause' : 'play'} /></button><button type="button" className="ac-ic" aria-label="מההתחלה" onClick={() => { setOn(false); setLeft(minutes * 60) }}><Icon n="reset" /></button></div>
}
export function FileRow({ f, cx }) { return <li className="ac-file"><button type="button" className="ac-file__o" aria-label={`פתיחת ${f.title}`} onClick={() => cx.view(f)} /><Cover item={f} small /><div><b>{f.title}</b>{descOf(f) && <p>{descOf(f)}</p>}<small>{[TYPE[f.kind], f.cat, f.pages && `${f.pages} עמודים`].filter(Boolean).join(', ')}</small></div><button type="button" className="ac-btn is-small" onClick={() => cx.view(f)}>צפייה</button><button type="button" className="ac-ic" disabled={!cx.rights.download} aria-label={`הורדת ${f.title}`} title={cx.rights.download ? 'הורדה' : 'תקופת ההורדות הסתיימה'} onClick={() => cx.download(f)}><Icon n="down" /></button></li> }
function Send({ l, cx }) {
  const key = `acad-draft-${l.n}`, [t, setT] = useState(() => { try { return localStorage.getItem(key) || '' } catch { return '' } }), [st, setSt] = useState(''), mine = cx.data.messages.filter((m) => m.kind === 'work' && m.module === l.n)
  const [sent, setSent] = useState(0)
  const put = (v) => { setT(v); try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key) } catch { /* חלון פרטי */ } }
  const go = async () => { setSt('שולח…'); try { await cx.send('work', l.n, t); put(''); setSt('המשימה הוגשה'); setSent((x) => x + 1); tune('sent') } catch (e) { setSt(e.message) } }
  return <div className="ac-send"><p className="ac-case__q">{l.home}</p>{mine.map((m) => <div key={m.id} className="ac-msg"><p>{m.body}</p>{m.reply ? <blockquote><b>משוב מהמנטור</b>{m.reply}</blockquote> : <small>הוגש. ממתין למשוב.</small>}</div>)}<label className="ac-field"><span>{mine.length ? 'גרסה נוספת' : 'מה עשיתם, ומה גיליתם'}</span><textarea rows={4} value={t} maxLength={8000} onChange={(e) => put(e.target.value)} /></label><div className="ac-row"><button type="button" className="ac-btn is-main" disabled={t.trim().length < 2} onClick={go}>הגשת המשימה</button>{sent > 0 && <Lot key={sent} name="plane" size={84} />}<span role="status" className="ac-dim">{st}</span></div></div>
}
/* a wa.me link opens the student's own WhatsApp with the text ready. We do not send, and we do not say it was sent */
export function WhatsApp({ l, cx }) {
  const at = cx.order.indexOf(l.n), next = cx.data.course.lessons.find((x) => x.n === cx.order[at + 1]), [show, setShow] = useState(false), text = lessonText(cx.data.course, l, next)
  return <div className="ac-wa"><div><b>סיכום הפרק בוואטסאפ</b><p>הסיכום מוכן. וואטסאפ נפתח, ואתם בוחרים למי לשלוח. אפשר גם לעצמכם.</p></div><a className="ac-btn is-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => cx.summary(l.n)}>פתיחת וואטסאפ</a><button type="button" className="ac-text" aria-expanded={show} onClick={() => setShow(!show)}>{show ? 'הסתרה' : 'מה כתוב בסיכום?'}</button>{show && <pre>{text.replace(/\*/g, '')}</pre>}</div>
}

/* active minutes: the page is in front and was touched in the last minute. Kept with the progress, and sent together with other changes */
function useTime(n, cx) {
  const c = useRef(cx); c.current = cx
  useEffect(() => {
    const k = `${n}-${device()}`; let last = Date.now(), add = 0; const base = c.current.data.progress.time?.[k] || 0, on = () => { last = Date.now() }, keep = () => { if (add >= 10) c.current.save({ time: { [k]: base + add } }) }
    const t = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last < 60e3) { add += 10; if (add % 60 === 0) keep() } }, 10e3), hide = () => document.visibilityState === 'hidden' && keep(), E = ['pointerdown', 'keydown', 'scroll', 'touchmove']
    E.forEach((e) => window.addEventListener(e, on, { passive: true, capture: true })); document.addEventListener('visibilitychange', hide, true); return () => { clearInterval(t); E.forEach((e) => window.removeEventListener(e, on, { capture: true })); document.removeEventListener('visibilitychange', hide, true); keep() }
  }, [n])
}
/* the parts of a chapter, one list for every screen. A phone shows them one at a time, and there an idea and a question get a card of their own */
function partsOf({ l, u, cx, phone, tool, setTool, tell = () => {}, play }) {
  const p = cx.data.progress, by = cx.data.course.by || 'שלומי', files = cx.data.files.filter((f) => f.module === l.n || f.module === -1), quizDone = l.quiz.length > 0 && l.quiz.every((_, i) => p.quiz?.[l.n]?.[i]), done = !!p.units?.[`${l.n}-${u}`]?.d, ask = (q, a) => cx.quiz(l.n, q, a)
  const art = (x) => (phone ? x : undefined)
  /* the mentor's own moment for this card, or the drawing it always had */
  const him = (at, or) => { const x = actFor(at, l.n, at === 'chapter' ? l.n : null); return x ? `!${x[0]}` : art(or) }
  const idea = ([h, t], i) => <li key={h} className="rise"><i>{i + 1}</i><div><Art k={l.spots?.[i]} /><h4>{h}</h4><p>{t}</p></div></li>
  const kept = (k) => p.play?.[`${l.n}-${k}`], can = (k) => gameItems(l, k).length > 0, won = (k) => (r, of) => play(k, r, of), wide = (k) => !phone && can(k) && [`play-${k}`, <Section k="משחק קצר" t={gameTitle(k)} className="is-play"><Play key={`${l.n}-${k}`} kind={k} l={l} saved={kept(k)} onDone={won(k)} /></Section>], card = (k, t, G) => phone && can(k) && [`play-${k}`, <Section t={t} className="is-game">{G}</Section>, { wait: true }]
  const ideas = l.ideas.map((x, i) => [`idea${i}`, <Section k={`רעיון ${i + 1} מתוך ${l.ideas.length}`} className="is-idea"><Art k={l.spots?.[i]} /><h3>{x[0]}</h3><p>{x[1]}</p></Section>]), steps = l.field.steps
  return [
    ...(u === 0 ? [
      ['open', <><Warm key={l.n} n={l.n} cx={cx} />{phone ? <Intro l={l} by={by} cx={cx} /> : <Mentor l={l} by={by} />}</>],
      l.case.q && ['case', <Section k="רגע לפני" t="מה אתם הייתם עושים?" art={him('case', 'mentor')}><Case c={l.case} picked={p.case?.[l.n]} onPick={(i) => cx.save({ case: { [l.n]: i } })} tell={phone ? (ok, text) => tell({ ok, text, points: 2 }) : undefined} /></Section>, { wait: p.case?.[l.n] === undefined }],
      ['scene', <Section k={l.scene.film ? 'הסיפור של הפרק' : 'התמונה הגדולה'}><Scene scene={l.scene} label={l.title} answered={p.play?.[`${l.n}-film`] ? l.scene.ask?.ok : undefined} outside={phone} onAnswer={(ok, go) => { play('film', ok ? 1 : 0, 1, true); if (phone) tell({ ok, text: l.scene.ask.why, points: ok ? 2 : 0, label: 'רואים מה קרה', go, counted: true }) }} /></Section>],
      ...(phone ? ideas.slice(0, 2) : [['ideas', <Section k="מה צריך לדעת" t={`${l.ideas.length} רעיונות, וזהו`}><ol className="ac-ideas">{l.ideas.map(idea)}</ol></Section>]]),
      l.terms.length > 0 && ['terms', <Section k="מילים של אנשי מקצוע" t={phone ? 'לוחצים על מילה, ומגלים' : undefined} art={him('terms', '@know')}>{phone ? <Flips list={l.terms} /> : <dl className="ac-terms">{l.terms.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}</Section>],
      l.show === 'plot' && ['plot', <Plot />],
      ...(phone ? ideas.slice(2) : []),
      card('ideas', 'איזה רעיון מסתתר כאן?', <IdeaGame list={gameItems(l, 'ideas')} seed={l.n + 1} onDone={won('ideas')} />),
      l.ex && !l.scene.film && ['ex', <Section className="is-ex" k="דוגמה להמחשה"><p>{l.ex}</p></Section>],
      l.deep.length > 0 && ['deep', <Section k="למי שרוצה יותר" t="להעמקה" art={him('deep', '@files')}><p className="ac-dim">מתוך המדריך המקצועי המלא. המספרים לדוגמה, והחוקים משתנים. לפני שימוש בודקים מה נכון היום.</p>{l.deep.map(([h, b]) => <details key={h} className="ac-deep"><summary>{h}</summary><div>{b.map((x, i) => <Rich key={i} b={x} />)}</div></details>)}</Section>],
    ] : []),
    ...(u === 1 ? [
      ...(phone ? steps.map(([h, t], i) => [`step${i}`, <Section k={`${l.field.title || 'איך זה עובד בשטח'}, צעד ${i + 1} מתוך ${steps.length}`} className="is-idea is-step on-blue"><Art k={l.stepSpots?.[i]} blue /><h3>{h}</h3><p>{t}</p></Section>]) : [['field', <Section k="FROM THEORY TO PRACTICE" t={l.field.title || 'איך זה עובד בשטח'}><PlayFirst key={l.n} kind="steps" l={l} saved={kept('steps')} onDone={won('steps')} open={done} more="להראות לי את הדרך"><ol className="ac-path">{steps.map(([h, t], i) => <li key={h} className="rise" style={{ '--d': i }}><b>{h}</b><p>{t}</p></li>)}</ol></PlayFirst></Section>]]),
      card('steps', 'מסדרים את הדרך', <OrderGame list={gameItems(l, 'steps').map(([h]) => h)} seed={l.n + 1} onDone={won('steps')} />),
      l.field.say && ['say', <Section k="לקחת לפגישה" className="is-idea is-line"><Shot k={sceneOf(l.n)} /><h3>"{l.field.say}"</h3><p>משפט אחד שעושה עבודה. אומרים אותו בקול פעם אחת, עכשיו.</p></Section>],
      ...(l.told || []).map((t, i) => [`told${i}`, <Section className="is-told" k={`${by} מספר`}>{t.split('\n').filter(Boolean).map((x, k) => <p key={k}>{x}</p>)}</Section>]),
      l.study.title && ['study', <Section k="חושבים כמו יזם" t="מקרה בוחן" art={art(`@${sceneOf(l.n)}`)} side={phone && facts(l.study)}><Study s={l.study} split={phone} /></Section>],
      card('traps', 'טעות, או ככה עושים?', <SortGame traps={gameItems(l, 'traps')} art="roads" seed={l.n + 1} onDone={won('traps')} />),
      l.traps.length > 0 && ['traps', <Section k="ללמוד מטעויות של אחרים" t="טעויות נפוצות">{phone ? <Traps key={l.n} list={l.traps} /> : <PlayFirst key={l.n} kind="traps" l={l} saved={kept('traps')} onDone={won('traps')} open={done} more="להראות לי את כל הטעויות"><ul className="ac-traps">{l.traps.map(([a, b, c]) => <li key={a}><h4>{a}</h4><p>{b}</p><p className="ac-good"><b>במקום:</b> {c}</p></li>)}</ul></PlayFirst>}</Section>],
      l.qa.length > 0 && ['qa', <Section k="שאלות ששואלים" art={him('chapter', 'ask')}>{l.qa.map(([q, a]) => <details key={q} className="ac-deep"><summary>{q}</summary><div><p>{a}</p></div></details>)}</Section>],
    ] : []),
    ...(u === 2 ? [
      card('words', 'מה זכרתם מהחלק הראשון?', <WordGame list={gameItems(l, 'words')} seed={l.n + 1} onDone={won('words')} />), wide('words'),
      l.live && ['live', <Section k="כלי חי" t={liveTitle(l.live)}>{cx.rights.tools ? <Live kind={l.live} data={l.data} kept={p.sim?.[l.n]} onUse={(v) => cx.save({ sim: { [l.n]: v } })} /> : <p className="ac-tip">הכלים האינטראקטיביים סגורים כרגע בחשבון שלכם.</p>}</Section>],
      cx.data.course.talk?.ch === l.n && cx.rights.tools && ['talk', <Section k="עכשיו אתם ליד השולחן" t="משא ומתן, משפט אחרי משפט"><p>יושבים מול רחל. כל משפט משנה את האמון שלה ואת המחיר, ומה שתגלו פותח לכם תשובות חדשות.</p><TalkCard cx={cx} /></Section>],
      cx.data.course.probe?.ch === l.n && cx.rights.tools && ['probe', <Section k="עכשיו אתם בשטח" t="עשרה ימים, מגרש אחד"><p>שלושה מגרשים, ולא מספיק ימים לבדוק הכול. אתם מחליטים מה קודם, ומתי יש לכם מספיק.</p><ProbeCard cx={cx} /></Section>],
      cx.data.course.budget?.ch === l.n && cx.rights.tools && ['budget', <Section k="עכשיו הכסף שלכם" t="התקציב פוגש את האתר"><p>קודם כותבים תקציב לשלושה בתים. אחר כך עוברים שישה רבעונים, ורואים אם הוא מחזיק.</p><BudgetCard cx={cx} /></Section>],
      l.do && ['do', <Section k="תרגול במפגש" t={phone ? 'עשר דקות של עבודה' : undefined} art={him('tool', 'steps')} side={phone && <Clock minutes={10} big />}><p className="ac-case__q">{l.do}</p>{!phone && <Clock minutes={10} />}</Section>],
      l.tools.length > 0 && ['tools', <Section k="נשאר אצלכם" t="הכלים של הפרק"><div className="ac-chips" role="group" aria-label="בחירת כלי">{l.tools.map((t, i) => <button type="button" key={t.title} className={i === tool ? 'is-on' : ''} aria-pressed={i === tool} onClick={() => setTool(i)}>{t.title}</button>)}</div>{phone ? <ToolSteps key={tool} t={l.tools[tool]} value={p.fill?.[`${l.n}-${tool}`]} can={cx.rights.tools} onChange={(v) => cx.save({ fill: { [`${l.n}-${tool}`]: v } })} /> : <Tool key={tool} t={l.tools[tool]} value={p.fill?.[`${l.n}-${tool}`]} can={cx.rights.tools} onChange={(v) => cx.save({ fill: { [`${l.n}-${tool}`]: v } })} />}</Section>],
      files.length > 0 && ['files', <Section k="מסמכים להורדה" art={art('check')}><ul className="ac-files">{files.map((f) => <FileRow key={f.id} f={f} cx={cx} />)}</ul></Section>],
    ] : []),
    ...(u === 3 ? [
      wide('ideas'),
      ['take', <Section k="מה לוקחים מהפרק" t={phone ? 'מה נשאר איתכם' : l.take} className={phone ? 'is-poster' : ''} art={art(`@${sceneOf(l.n)}`)} side={phone && <p>{l.take}</p>}><ul className="ac-take">{l.ideas.slice(0, 5).map(([h]) => <li key={h}><Icon n="check" size={18} /> {h}</li>)}</ul></Section>],
      ...(phone ? l.quiz.map((_, i) => [`quiz${i}`, <Section k={`שאלה ${i + 1} מתוך ${l.quiz.length}`} className="is-quiz"><Art k={l.spots?.[i % Math.max(1, l.spots.length)] || 'ask'} /><Quiz list={l.quiz} saved={p.quiz?.[l.n]} ask={ask} only={i} tell={(q, r) => tell({ ok: r.ok, text: r.why, points: r.ok && r.first ? 10 : 0, again: !r.ok, seed: q })} /></Section>, { q: i, wait: !p.quiz?.[l.n]?.[i] }]) : [l.quiz.length > 0 && ['quiz', <Section k="בדיקת הבנה" t={`${l.quiz.length} שאלות קצרות`}><Quiz list={l.quiz} saved={p.quiz?.[l.n]} ask={ask} /></Section>]]),
      (cx.data.course.bank || []).some((q) => q.n === l.n) && ['levels', <Section k="עוד סיבוב" t="עד כמה זה יושב?" art={him('levels', 'lever')}><ChapterLevels cx={cx} n={l.n} /></Section>],
      l.ideas.length > 0 && ['teach', <TeachBack l={l} cx={cx} art={him('teach', 'say')} />],
      l.home && ['send', <Section k="מהכיתה לשטח" t="המשימה שלכם" art={him('send', 'map')}><Send l={l} cx={cx} /></Section>],
      l.links.length > 0 && ['links', <Section k="מקורות וקריאת המשך" art={art('roads')}><ul className="ac-links">{l.links.map(([t, h]) => <li key={h}><a href={h} target="_blank" rel="noopener noreferrer">{t}</a></li>)}</ul></Section>],
      !phone && (quizDone || done) && ['wa', <WhatsApp l={l} cx={cx} />],
    ] : []),
  ].filter(Boolean)
}
/* the first card: a picture, why it matters, and what you will be able to do. The rest is told later, in its place */
function Intro({ l, by, cx }) { return <section className="ac-intro"><div className="ac-intro__pic"><Shot k={sceneOf(l.n)} first /></div><div className="ac-intro__b"><h2>{l.title}</h2><p>{l.goal}</p><Parts progress={cx.data.progress} n={l.n} at={0} />{l.approved && l.open && <blockquote><b>{by}:</b> {l.open}</blockquote>}{l.aims.length > 0 && <><h3>בסוף הפרק תדעו</h3><ul className="ac-take">{l.aims.map((a) => <li key={a}><Icon n="check" size={20} /> {a}</li>)}</ul></>}</div></section> }
/* the words of the trade: guess first, then turn the card */
function Flips({ list }) { const [open, setOpen] = useState([]); return <div className="ac-flips">{list.map(([t, d], i) => <button type="button" key={t} className={open.includes(i) ? 'is-open' : ''} aria-expanded={open.includes(i)} onClick={() => setOpen(open.includes(i) ? open.filter((x) => x !== i) : [...open, i])}><b>{t}</b><span>{open.includes(i) ? d : 'מה זה?'}</span></button>)}</div> }
const chapter = (n) => (n === 0 ? 'פרק פתיחה' : n === 11 ? 'סיום' : `פרק ${n}`)
export default function Lesson(props) {
  const { l, u, cx } = props, [tool, setTool] = useState(0), p = cx.data.progress, key = `${l.n}-${u}`, done = !!p.units?.[key]?.d, quizDone = l.quiz.length === 0 || l.quiz.every((_, i) => p.quiz?.[l.n]?.[i]), nextCh = cx.order[cx.order.indexOf(l.n) + 1], star = !!p.marks?.[`u-${key}`]
  useTime(l.n, cx)
  const mark = () => cx.save({ marks: { [`u-${key}`]: !star } }), close = () => { if (!done) cx.save({ units: { [key]: { d: 1 } } }) }
  const all = { ...props, key0: key, done, quizDone, nextCh, star, mark, close, tool, setTool }
  return cx.cards ? <Cards key={key} {...all} /> : <Wide {...all} />
}
const slides = (el) => { for (let x = el; x && !x.classList.contains('ac-one'); x = x.parentElement) if (x.scrollWidth > x.clientWidth + 6 && ['auto', 'scroll'].includes(getComputedStyle(x).overflowX)) return true; return false }
/* one card at a time, on every screen: read a little, do something, get an answer at once. The next step is always in the same place */
function Cards({ l, u, cx, step, key0, done, quizDone, nextCh, star, mark, close, tool, setTool }) {
  const p = cx.data.progress, [v, setV] = useState(null), score = useRef({ r: 0, t: 0 }), before = useRef([pointsOf(p), minutesOf(p, l.n)]), [end, setEnd] = useState(false), [passed, setPassed] = useState([]), [sound, setS] = useState(soundOn)
  const count = (ok, t = 1) => { score.current = { r: score.current.r + ok, t: score.current.t + t } }, tell = (x) => { if (x.counted) { setV({ seed: at, ...x }); return } if (x.again === undefined || !x.again) count(x.ok ? 1 : 0); else count(0); setV({ seed: at, ...x }) }
  const play = (kind, r, t, quiet) => { const of = kind === 'film' ? 1 : gameItems(l, kind).length, kept = Math.round((r / t) * of); cx.save({ play: { [`${l.n}-${kind}`]: { r: kept, of } } }); count(r, t); if (quiet) return; setPassed((x) => [...x, parts[at][0]]); setV({ ok: r * 2 >= t, title: r === t ? 'בלי אף טעות!' : `${r} מתוך ${t} בפעם הראשונה`, text: r === t ? '' : kind === 'words' ? 'המילים האלה יחזרו אליכם באימון היומי.' : 'אפשר לחזור לכאן ולשחק שוב, מתי שרוצים.', points: kept * 2 }) }
  const parts = partsOf({ l, u, cx, phone: true, tool, setTool, tell, play })
  const N = parts.length, [start] = useState(() => (done ? 0 : Math.round(((p.pos?.[key0] || 0) / 100) * (N - 1)))), at = Math.min(N - 1, Math.max(0, step ?? start)), box = useRef(null), menu = useRef(null), was = useRef(at), way = at >= was.current ? 1 : -1, last = at === N - 1, x = parts[at][2], wait = !!x?.wait && !passed.includes(parts[at][0]), open = l.quiz.findIndex((_, i) => !p.quiz?.[l.n]?.[i]), stuck = last && u === 3 && !quizDone
  useEffect(() => { cx.open(l.n, u); return quiet }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { was.current = at; setV(null); (box.current?.closest('dialog') || window).scrollTo(0, 0); box.current?.focus({ preventScroll: true }); const pct = N > 1 ? Math.round((at / (N - 1)) * 100) : 0; if (Math.abs(pct - (p.pos?.[key0] || 0)) > 1) cx.save({ pos: { [key0]: pct } }) }, [at]) // eslint-disable-line react-hooks/exhaustive-deps
  const asks = (i) => parts[i]?.[2]?.q !== undefined
  const to = (i) => { if (i < 0) { if (u > 0) cx.turn(`c/${l.n}/${u - 1}/99`); return } if (i >= N) return; tune('page'); const go = () => cx.turn(`c/${l.n}/${u}/${i}`); if (asks(at) && asks(i)) nextQuestion(box.current, i < at, go); else go() }
  const next = () => { if (stuck) { to(parts.findIndex((y) => y[2]?.q === open)); return } if (!last) { to(at + 1); return } close(); if (u < 3) setEnd(true); else if (!done) cx.finished(l.n); else cx.go(nextCh !== undefined ? `c/${nextCh}/0` : 'me') }
  /* the card moves with the finger. Sliders, tables, games and the edge of the screen keep their own gesture */
  const swipe = useSwipe({ can: (d) => !v && (d > 0 ? at < N - 1 : at > 0 || u > 0), go: (d) => to(at + d), blocked: (t) => t.closest('input, textarea, select') || slides(t) }), sheet = useSheet(menu)
  if (end) return <article className="ac-cards"><PartDone head={`סיימתם את חלק ${u + 1} מתוך ${UNITS.length}`} title={l.title} score={score.current} points={Math.max(0, pointsOf(p) - before.current[0])} minutes={Math.max(0, minutesOf(p, l.n) - before.current[1])} streak={streakOf({ ...p.days, [dayOf()]: 1 })} next={`לחלק ${u + 2}: ${UNITS[u + 1][0]}`} onNext={() => cx.turn(`c/${l.n}/${u + 1}/0`)} onHome={() => cx.go('')}><Parts progress={p} n={l.n} at={u + 1} /><QuestLine cx={cx} n={l.n} />{u === 0 && <a className="ac-text" href={`#/train/1-${l.n}`}>קודם כמה שאלות על מה שלמדתי</a>}</PartDone></article>
  return <article className="ac-cards"><h1 className="ac-sr">{chapter(l.n)}, {l.title}. חלק {u + 1} מתוך {UNITS.length}: {UNITS[u][0]}</h1>
    <header className="ac-top"><Note say={cx.phone ? undefined : 'הערה'} cx={cx} k={key0} title={`${l.title}, ${UNITS[u][0]}`} />{cx.phone ? <PartsTop progress={p} n={l.n} at={u} step={at + 1} of={N} onOpen={() => menu.current.showModal()} /> : <PartsBar progress={p} n={l.n} at={u} v={(at + 1) / N} text={`${at + 1} מתוך ${N}`} />}<a href="#/map" className="ac-ic" aria-label="יציאה לכל הפרקים"><Icon n="close" /></a></header>
    {!cx.phone && <button type="button" className="ac-where" aria-haspopup="dialog" onClick={() => menu.current.showModal()}><Tile scene={sceneOf(l.n)} full size={44} /><span>{chapter(l.n)}, {l.title}<b>{UNITS[u][0]}, צעד {at + 1} מתוך {N}</b></span><em>חלקים ועזרה</em></button>}
    {cx.off && <p className="ac-off" role="status"><b>אין חיבור.</b> ממשיכים כרגיל. מה שתכתבו נשמר ויעלה לבד. לבדיקת תשובות צריך חיבור.</p>}
    <Listen key={`v-${u}-${parts[at][0]}`} v={(cx.data.voice || []).find((x) => x.n === l.n && x.u === u)} card={parts[at][0]} cx={cx} onEnd={last ? undefined : () => { if (!v && !menu.current?.open && !box.current?.closest('.ac-cards')?.querySelector('dialog[open]')) to(at + 1) }} />
    <div className={`ac-one${asks(at) ? ' is-ask' : ''}`} key={parts[at][0]} ref={box} tabIndex={-1} style={{ '--way': way }} {...swipe}>{parts[at][1]}</div>
    <footer className="ac-under"><button type="button" className="ac-btn ac-prev" disabled={at === 0 && u === 0} aria-label="לכרטיס הקודם" onClick={() => to(at - 1)}><Icon n="prev" /></button><button type="button" className={`ac-btn is-big${wait && !stuck ? '' : ' is-main'}`} onClick={next}>{stuck ? 'לשאלה שעוד לא עניתם' : last ? (u < 3 ? `סיימתי את חלק ${u + 1}` : done ? 'לפרק הבא' : 'סיימתי את הפרק') : wait ? 'לדלג בינתיים' : 'הבא'}</button></footer>
    {v && <Verdict key={`${at}-${v.text}`} v={v} onNext={() => { setV(null); if (v.go) v.go(); else next() }} onAgain={v.again ? () => setV(null) : null} />}
    <dialog ref={menu} className="ac-looks" aria-label="חלקי הפרק" onClick={(e) => e.target === menu.current && menu.current.close()}><header {...sheet}><h2>{l.title}</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => menu.current.close()}><Icon n="close" /></button></header><ul className="ac-jump">{UNITS.map(([t, m], i) => <li key={t}><button type="button" aria-current={i === u ? 'step' : undefined} onClick={() => { menu.current.close(); if (i !== u) cx.turn(`c/${l.n}/${i}/0`) }}><Tile k={UNIT_ART[i]} ok={!!p.units?.[`${l.n}-${i}`]?.d} now={i === u} size={48} /><span><b>{i + 1}. {t}</b><small>{p.units?.[`${l.n}-${i}`]?.d ? 'הושלם' : i === u ? 'אתם כאן' : `בערך ${m} דקות`}</small></span></button></li>)}</ul><div className="ac-row"><Unclear cx={cx} n={l.n} where={`${l.title}, ${UNITS[u][0]}, כרטיס ${at + 1}`} /><button type="button" className="ac-btn" aria-pressed={star} onClick={mark}><Icon n={star ? 'marked' : 'mark'} size={20} /> {star ? 'נשמר בסימניות' : 'סימנייה'}</button><button type="button" className="ac-btn" aria-pressed={sound} onClick={() => { setSound(!sound); setS(!sound) }}>{sound ? 'צלילים: פועלים' : 'צלילים: כבויים'}</button><button type="button" className="ac-btn" onClick={() => { menu.current.close(); cx.present(l.n) }}><Icon n="screen" size={20} /> מצב הדרכה</button>{!cx.phone && <button type="button" className="ac-btn" onClick={() => { menu.current.close(); cx.asPage(true) }}>הכול בעמוד אחד</button>}</div>{minutesOf(p, l.n) > 0 && <p className="ac-dim">{minutesOf(p, l.n) === 1 ? 'דקה אחת' : `${minutesOf(p, l.n)} דקות`} של למידה פעילה בפרק הזה</p>}</dialog>
  </article>
}
/* a computer, for whoever prefers it: the whole part on one page */
function Wide({ l, u, cx, key0, done, quizDone, nextCh, star, mark, close, tool, setTool }) {
  const parts = partsOf({ l, u, cx, phone: false, tool, setTool, play: (kind, r, of) => cx.save({ play: { [`${l.n}-${kind}`]: { r, of } } }) }), finish = () => { close(); if (u < 3) cx.go(`c/${l.n}/${u + 1}`); else if (!done) cx.finished(l.n); else cx.go(nextCh !== undefined ? `c/${nextCh}/0` : 'me') }
  const p = cx.data.progress, top = useRef(null), bar = useRef(null)
  /* back to the exact place: how far down this part was read is kept when they leave it */
  useEffect(() => {
    cx.open(l.n, u); top.current?.focus({ preventScroll: true }); const box = top.current?.closest('dialog') || document.scrollingElement, was = p.pos?.[key0], len = () => box.scrollHeight - box.clientHeight; let pct = was || 0
    if (was > 6 && !done) requestAnimationFrame(() => box.scrollTo(0, (was / 100) * len()))
    const on = () => { if (len() > 0) { pct = Math.round((box.scrollTop / len()) * 100); if (bar.current) bar.current.style.transform = `scaleX(${pct / 100})` } }, keep = () => { if (Math.abs(pct - (was || 0)) > 3) cx.save({ pos: { [key0]: pct } }) }, hide = () => document.visibilityState === 'hidden' && keep(), from = box === document.scrollingElement ? window : box
    from.addEventListener('scroll', on, { passive: true }); document.addEventListener('visibilitychange', hide, true); return () => { from.removeEventListener('scroll', on); document.removeEventListener('visibilitychange', hide, true); keep() }
  }, [l.n, u]) // eslint-disable-line react-hooks/exhaustive-deps
  return <article className="ac-lesson" key={key0}>
    <div className="ac-read" ref={bar} style={{ transform: 'scaleX(0)' }} aria-hidden="true" />
    <header className={`ac-hero is-u${u}`} ref={top} tabIndex={-1}><p>{chapter(l.n)}, {UNITS[u][0]}, {UNITS[u][1]} דקות</p><h1>{l.title}</h1><span>{l.sub}</span><div className="ac-hero__pic" aria-hidden="true"><Shot k={sceneOf(l.n)} /></div><div className="ac-hero__acts"><button type="button" className="ac-ic" aria-label="חזרה לכרטיסים" title="כרטיסים" onClick={() => cx.asPage(false)}><Icon n="prev" /></button><button type="button" className="ac-ic" aria-pressed={star} aria-label={star ? 'הסרת הסימנייה' : 'שמירה לסימניות'} onClick={mark}><Icon n={star ? 'marked' : 'mark'} /></button><Note cx={cx} k={key0} title={`${l.title}, ${UNITS[u][0]}`} /><button type="button" className="ac-ic" aria-label="מצב הדרכה על כל המסך" title="מצב הדרכה" onClick={() => cx.present(l.n)}><Icon n="screen" /></button></div></header>
    <nav className="ac-units" aria-label="חלקי הפרק">{UNITS.map(([t], i) => <a key={t} href={`#/c/${l.n}/${i}`} className={i === u ? 'is-on' : ''} aria-current={i === u ? 'step' : undefined}><i>{p.units?.[`${l.n}-${i}`]?.d ? <Icon n="check" size={15} /> : i + 1}</i><span>{t}</span></a>)}</nav>
    {parts.map(([k, x]) => <Fragment key={k}>{x}</Fragment>)}
    <footer className="ac-next">{u === 3 && !quizDone ? <p>עונים על כל השאלות, ואז הפרק מסומן כגמור.</p> : <button type="button" className="ac-btn is-main is-big" onClick={finish}>{u < 3 ? `סיימתי. ממשיכים ל${UNITS[u + 1][0] === 'איך זה עובד בשטח' ? 'שטח' : `"${UNITS[u + 1][0]}"`}` : done && nextCh !== undefined ? 'לפרק הבא' : 'סיימתי את הפרק'} <Icon n="next" /></button>}{u === 3 && nextCh !== undefined && <p className="ac-dim">הבא: {cx.data.course.lessons.find((x) => x.n === nextCh)?.title}</p>}</footer>
  </article>
}
