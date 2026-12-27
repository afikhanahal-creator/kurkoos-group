import { useEffect, useRef, useState } from 'react'
import { lessonText, UNITS } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import Live, { liveTitle } from './Live.jsx'
import Scene from './Scene.jsx'
import { TeachBack, Warm } from './Memory.jsx'

export const Rich = ({ b: [k, v] }) => (k === 'p' ? <p><B t={v} /></p> : k === 'say' ? <blockquote><B t={v} /></blockquote> : k === 'tip' ? <p className="ac-tip"><B t={v} /></p> : k === 'table' ? <div className="ac-tablewrap" tabIndex={0} role="region" aria-label="טבלה"><table><thead><tr>{v[0].map((c, i) => <th key={i} scope="col"><B t={c} /></th>)}</tr></thead><tbody>{v.slice(1).map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}><B t={c} /></td> : <th key={j} scope="row"><B t={c} /></th>))}</tr>)}</tbody></table></div> : k === 'ol' ? <ol>{v.map((x, i) => <li key={i}><B t={x} /></li>)}</ol> : <ul>{v.map((x, i) => <li key={i}><B t={x} /></li>)}</ul>)
const B = ({ t }) => String(t).split('**').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))
export const Section = ({ k, t, children, className = '' }) => <section className={`ac-sec ${className}`}>{k && <p className="ac-kick">{k}</p>}{t && <h3>{t}</h3>}{children}</section>
/* the mentor's corner: built from the chapter. His name is on it only when he approved the words */
function Mentor({ l, by }) {
  return <aside className="ac-mentor"><div className="ac-mentor__head"><span aria-hidden="true">{l.approved ? 'ש' : <Icon n="play" size={20} />}</span><div><b>{l.approved ? `${by} מסביר מהשטח` : 'מה מחכה לכם כאן'}</b><small>{l.level}</small></div></div>{l.approved && l.open && <blockquote>{l.open}</blockquote>}<dl><div><dt>למה זה חשוב</dt><dd>{l.goal}</dd></div>{l.field.steps[0] && <div><dt>איפה זה פוגש אתכם</dt><dd>{l.field.title}. מתחילים כך: {l.field.steps[0][0]}.</dd></div>}{l.traps[0] && <div className="is-risk"><dt>טעות שכדאי להכיר</dt><dd><b>{l.traps[0][0]}.</b> {l.traps[0][1]}</dd></div>}</dl>{l.aims.length > 0 && <><b className="ac-mentor__t">בסוף הפרק תדעו</b><ul>{l.aims.map((a) => <li key={a}><Icon n="check" size={18} /> {a}</li>)}</ul></>}</aside>
}
export function Case({ c, picked, onPick }) {
  const [at, setAt] = useState(picked ?? null)
  return <div className="ac-case"><p className="ac-case__q">{c.q}</p><div className="ac-opts">{c.opts.map(([t, why, good], i) => { const on = at === i; return <button type="button" key={t} className={on ? (good ? 'is-good' : 'is-hmm') : ''} aria-expanded={on} onClick={() => { setAt(i); if (at === null) onPick?.(i) }}><b>{t}</b>{on && <span>{why}</span>}</button> })}</div><p className="ac-dim">{at === null ? 'בוחרים, ורואים מה המשמעות.' : 'אפשר ללחוץ גם על האחרות ולהשוות.'}</p></div>
}
export function Study({ s }) {
  const [open, setOpen] = useState([])
  return <div className="ac-study"><p className="ac-mock">תרחיש לימודי. עסקה בדויה</p><h4>{s.title}</h4><p>{s.bg}</p><ul className="ac-facts">{s.facts.map((f) => <li key={f}>{f}</li>)}</ul><p className="ac-case__q">{s.issue}</p><div className="ac-opts">{s.opts.map(([t, why], i) => <button type="button" key={t} className={open.includes(i) ? 'is-open' : ''} aria-expanded={open.includes(i)} onClick={() => setOpen((o) => (o.includes(i) ? o : [...o, i]))}><b>{t}</b>{open.includes(i) && <span>{why}</span>}</button>)}</div>{open.length === s.opts.length ? <p className="ac-good" role="status"><b>המסקנה:</b> {s.end}</p> : <p className="ac-dim">פותחים את כל האפשרויות כדי לראות את המסקנה.</p>}</div>
}
export function Quiz({ list, saved = {}, ask, onDone }) {
  const [res, setRes] = useState({}), [busy, setBusy] = useState(''), [err, setErr] = useState(''), of = (i) => res[i] || saved[i], done = list.every((_, i) => of(i))
  const pick = async (i, a) => { setBusy(`${i}-${a}`); setErr(''); try { const r = await ask(i, a); setRes((x) => ({ ...x, [i]: r })); if (list.every((_, k) => (k === i ? true : of(k)))) onDone?.() } catch (e) { setErr(e.message) } finally { setBusy('') } }
  return <div className="ac-quiz">{list.map(([q, a], i) => { const r = of(i); return <fieldset key={q}><legend>{i + 1}. {q}</legend>{a.map((t, k) => <button type="button" key={t} disabled={!!busy || !!r?.ok} className={r?.a === k ? (r.ok ? 'is-good' : 'is-bad') : ''} aria-pressed={r?.a === k} onClick={() => pick(i, k)}>{t}{busy === `${i}-${k}` && ' …'}</button>)}{r && <p role="status" className={r.ok ? 'ac-good' : 'ac-tip'}>{r.ok ? 'נכון. ' : 'עוד לא. '}{r.why || (r.ok ? '' : 'אפשר לנסות שוב.')}</p>}</fieldset> })}{err && <p className="ac-err" role="alert">{err}</p>}{done && <p className="ac-dim">התוצאה שנשמרת היא של התשובה הראשונה: {list.filter((_, i) => of(i).first).length} מתוך {list.length}.</p>}</div>
}
export function Tool({ t, value = {}, onChange, can = true, big }) {
  return <div className={`ac-tool${big ? ' is-big' : ''}`}>{t.when && <p className="ac-dim"><b>מתי:</b> {t.when}</p>}{t.items.map((x, i) => <label key={x} className="ac-field"><span>{x}</span><textarea rows={1} value={value[i] || ''} disabled={!can} maxLength={2000} onChange={(e) => onChange({ [i]: e.target.value })} placeholder={t.eg?.[i] ? `לדוגמה: ${t.eg[i]}` : 'כותבים כאן'} /></label>)}<p className="ac-dim">{can ? 'נשמר לבד, גם במכשירים האחרים שלכם. הכלי עוזר לעשות סדר, ולא מחליף איש מקצוע.' : 'הכלים האינטראקטיביים סגורים כרגע בחשבון שלכם.'}</p></div>
}
export function Clock({ minutes }) {
  const [left, setLeft] = useState(minutes * 60), [on, setOn] = useState(false)
  useEffect(() => { if (!on) return undefined; const end = Date.now() + left * 1000, t = setInterval(() => { const x = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(x); if (!x) setOn(false) }, 250); return () => clearInterval(t) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`ac-clock${left ? '' : ' is-over'}`} role="timer" aria-label="זמן לתרגול"><bdi dir="ltr">{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</bdi><button type="button" className="ac-ic" aria-label={on ? 'עצירה' : 'הפעלה'} onClick={() => { if (!left) setLeft(minutes * 60); setOn(!on) }}><Icon n={on ? 'pause' : 'play'} /></button><button type="button" className="ac-ic" aria-label="מההתחלה" onClick={() => { setOn(false); setLeft(minutes * 60) }}><Icon n="reset" /></button></div>
}
export function FileRow({ f, cx }) { return <li className="ac-file"><span className={`ac-ext is-${f.kind}`} aria-hidden="true">{f.ext}</span><div><b>{f.title}</b><small>{[f.cat, f.pages && `${f.pages} עמודים`].filter(Boolean).join(' · ')}</small></div><button type="button" className="ac-btn is-small" onClick={() => cx.view(f)}>צפייה</button><button type="button" className="ac-ic" disabled={!cx.rights.download} aria-label={`הורדת ${f.title}`} title={cx.rights.download ? 'הורדה' : 'תקופת ההורדות הסתיימה'} onClick={() => cx.download(f)}><Icon n="down" /></button></li> }
function Send({ l, cx }) {
  const key = `acad-draft-${l.n}`, [t, setT] = useState(() => { try { return sessionStorage.getItem(key) || '' } catch { return '' } }), [st, setSt] = useState(''), mine = cx.data.messages.filter((m) => m.kind === 'work' && m.module === l.n)
  const put = (v) => { setT(v); try { sessionStorage.setItem(key, v) } catch { /* חלון פרטי */ } }
  const go = async () => { setSt('שולח…'); try { await cx.send('work', l.n, t); put(''); setSt('המשימה הוגשה') } catch (e) { setSt(e.message) } }
  return <div className="ac-send"><p className="ac-case__q">{l.home}</p>{mine.map((m) => <div key={m.id} className="ac-msg"><p>{m.body}</p>{m.reply ? <blockquote><b>משוב מהמנטור</b>{m.reply}</blockquote> : <small>הוגש. ממתין למשוב.</small>}</div>)}<label className="ac-field"><span>{mine.length ? 'גרסה נוספת' : 'מה עשיתם, ומה גיליתם'}</span><textarea rows={4} value={t} maxLength={8000} onChange={(e) => put(e.target.value)} /></label><div className="ac-row"><button type="button" className="ac-btn is-main" disabled={t.trim().length < 2} onClick={go}>הגשת המשימה</button><span role="status" className="ac-dim">{st}</span></div></div>
}
/* a wa.me link opens the student's own WhatsApp with the text ready. We do not send, and we do not say it was sent */
export function WhatsApp({ l, cx }) {
  const at = cx.order.indexOf(l.n), next = cx.data.course.lessons.find((x) => x.n === cx.order[at + 1]), [show, setShow] = useState(false), text = lessonText(cx.data.course, l, next)
  return <div className="ac-wa"><div><b>סיכום הפרק בוואטסאפ</b><p>הסיכום מוכן. וואטסאפ נפתח, ואתם בוחרים למי לשלוח. אפשר גם לעצמכם.</p></div><a className="ac-btn is-wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => cx.summary(l.n)}>פתיחת וואטסאפ</a><button type="button" className="ac-text" aria-expanded={show} onClick={() => setShow(!show)}>{show ? 'הסתרה' : 'מה כתוב בסיכום?'}</button>{show && <pre>{text.replace(/\*/g, '')}</pre>}</div>
}

export default function Lesson({ l, u, cx }) {
  const p = cx.data.progress, key = `${l.n}-${u}`, done = !!p.units?.[key]?.d, quizDone = l.quiz.length > 0 && l.quiz.every((_, i) => p.quiz?.[l.n]?.[i]), files = cx.data.files.filter((f) => f.module === l.n || f.module === -1), top = useRef(null), bar = useRef(null), tools = l.tools.map((t, i) => ({ t, i })), [tool, setTool] = useState(0), at = cx.order.indexOf(l.n), nextCh = cx.order[at + 1]
  /* back to the exact place: how far down this part was read is kept when they leave it */
  useEffect(() => {
    cx.open(l.n, u); top.current?.focus({ preventScroll: true }); const box = top.current?.closest('dialog') || document.scrollingElement, was = p.pos?.[key], len = () => box.scrollHeight - box.clientHeight; let pct = was || 0
    if (was > 6 && !done) requestAnimationFrame(() => box.scrollTo(0, (was / 100) * len()))
    const on = () => { if (len() > 0) { pct = Math.round((box.scrollTop / len()) * 100); if (bar.current) bar.current.style.transform = `scaleX(${pct / 100})` } }, keep = () => { if (Math.abs(pct - (was || 0)) > 3) cx.save({ pos: { [key]: pct } }) }, hide = () => document.visibilityState === 'hidden' && keep(), from = box === document.scrollingElement ? window : box
    from.addEventListener('scroll', on, { passive: true }); document.addEventListener('visibilitychange', hide, true); return () => { from.removeEventListener('scroll', on); document.removeEventListener('visibilitychange', hide, true); keep() }
  }, [l.n, u]) // eslint-disable-line react-hooks/exhaustive-deps
  const finish = () => { if (!done) cx.save({ units: { [key]: { d: 1 } } }); if (u < 3) cx.go(`c/${l.n}/${u + 1}`); else if (nextCh !== undefined) cx.go(`c/${nextCh}/0`); else cx.go('me') }
  const star = !!p.marks?.[`u-${key}`]
  return <article className="ac-lesson" key={key}>
    <div className="ac-read" ref={bar} style={{ transform: 'scaleX(0)' }} aria-hidden="true" />
    <header className={`ac-hero is-u${u}`} ref={top} tabIndex={-1}><p>{l.n === 0 ? 'פרק פתיחה' : l.n === 11 ? 'סיום' : `פרק ${l.n}`} · {UNITS[u][0]} · {UNITS[u][1]} דקות</p><h1>{l.title}</h1><span>{l.sub}</span><div className="ac-hero__acts"><button type="button" className="ac-ic" aria-pressed={star} aria-label={star ? 'הסרת הסימנייה' : 'שמירה לסימניות'} onClick={() => cx.save({ marks: { [`u-${key}`]: !star } })}><Icon n={star ? 'marked' : 'mark'} /></button><button type="button" className="ac-ic" aria-label="מצב הדרכה על כל המסך" title="מצב הדרכה" onClick={() => cx.present(l.n)}><Icon n="screen" /></button></div></header>
    <nav className="ac-units" aria-label="חלקי הפרק">{UNITS.map(([t], i) => <a key={t} href={`#/c/${l.n}/${i}`} className={i === u ? 'is-on' : ''} aria-current={i === u ? 'step' : undefined}><i>{p.units?.[`${l.n}-${i}`]?.d ? <Icon n="check" size={15} /> : i + 1}</i><span>{t}</span></a>)}</nav>
    {u === 0 && <>
      <Warm key={l.n} n={l.n} cx={cx} />
      <Mentor l={l} by={cx.data.course.by || 'שלומי'} />
      {l.case.q && <Section k="רגע לפני" t="מה אתם הייתם עושים?"><Case c={l.case} picked={p.case?.[l.n]} onPick={(i) => cx.save({ case: { [l.n]: i } })} /></Section>}
      <Section k="התמונה הגדולה"><Scene scene={l.scene} /></Section>
      <Section k="מה צריך לדעת" t={`${l.ideas.length} רעיונות, וזהו`}><ol className="ac-ideas">{l.ideas.map(([h, t], i) => <li key={h} className="rise"><i>{i + 1}</i><div><h4>{h}</h4><p>{t}</p></div></li>)}</ol></Section>
      {l.ex && <Section className="is-ex" k="דוגמה להמחשה"><p>{l.ex}</p></Section>}
      {l.terms.length > 0 && <Section k="מילים של אנשי מקצוע"><dl className="ac-terms">{l.terms.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></Section>}
      {l.deep.length > 0 && <Section k="למי שרוצה יותר" t="להעמקה"><p className="ac-dim">מתוך המדריך המקצועי המלא. המספרים לדוגמה, והחוקים נבדקו ב{cx.data.course.about.updated || 'מועד העדכון'}. לפני שימוש בודקים מה נכון היום.</p>{l.deep.map(([h, b]) => <details key={h} className="ac-deep"><summary>{h}</summary><div>{b.map((x, i) => <Rich key={i} b={x} />)}</div></details>)}</Section>}
    </>}
    {u === 1 && <>
      <Section k="FROM THEORY TO PRACTICE" t={l.field.title || 'איך זה עובד בשטח'}><ol className="ac-path">{l.field.steps.map(([h, t], i) => <li key={h} className="rise" style={{ '--d': i }}><b>{h}</b><p>{t}</p></li>)}</ol>{l.field.say && <div className="ac-say"><small>משפט לקחת לפגישה</small><p>"{l.field.say}"</p></div>}</Section>
      {(l.told || []).map((t, i) => <Section key={i} className="is-told" k={`${cx.data.course.by || 'שלומי'} מספר`}>{t.split('\n').filter(Boolean).map((x, k) => <p key={k}>{x}</p>)}</Section>)}
      {l.study.title && <Section k="חושבים כמו יזם" t="מקרה בוחן"><Study s={l.study} /></Section>}
      {l.traps.length > 0 && <Section k="ללמוד מטעויות של אחרים" t="טעויות נפוצות"><ul className="ac-traps">{l.traps.map(([a, b, c]) => <li key={a}><h4>{a}</h4><p>{b}</p><p className="ac-good"><b>במקום:</b> {c}</p></li>)}</ul></Section>}
      {l.qa.length > 0 && <Section k="שאלות ששואלים">{l.qa.map(([q, a]) => <details key={q} className="ac-deep"><summary>{q}</summary><div><p>{a}</p></div></details>)}</Section>}
    </>}
    {u === 2 && <>
      {l.live && <Section k="כלי חי" t={liveTitle(l.live)}>{cx.rights.tools ? <Live kind={l.live} data={l.data} kept={p.sim?.[l.n]} onUse={(v) => cx.save({ sim: { [l.n]: v } })} /> : <p className="ac-tip">הכלים האינטראקטיביים סגורים כרגע בחשבון שלכם.</p>}</Section>}
      {l.do && <Section k="תרגול במפגש"><p className="ac-case__q">{l.do}</p><Clock minutes={10} /></Section>}
      {tools.length > 0 && <Section k="נשאר אצלכם" t="הכלים של הפרק"><div className="ac-chips" role="group" aria-label="בחירת כלי">{tools.map(({ t, i }) => <button type="button" key={t.title} className={i === tool ? 'is-on' : ''} aria-pressed={i === tool} onClick={() => setTool(i)}>{t.title}</button>)}</div><Tool key={tool} t={l.tools[tool]} value={p.fill?.[`${l.n}-${tool}`]} can={cx.rights.tools} onChange={(v) => cx.save({ fill: { [`${l.n}-${tool}`]: v } })} /></Section>}
      {files.length > 0 && <Section k="מסמכים להורדה"><ul className="ac-files">{files.map((f) => <FileRow key={f.id} f={f} cx={cx} />)}</ul></Section>}
    </>}
    {u === 3 && <>
      <Section k="מה לוקחים מהפרק" t={l.take}><ul className="ac-take">{l.ideas.slice(0, 5).map(([h]) => <li key={h}><Icon n="check" size={18} /> {h}</li>)}</ul></Section>
      {l.quiz.length > 0 && <Section k="בדיקת הבנה" t={`${l.quiz.length} שאלות קצרות`}><Quiz list={l.quiz} saved={p.quiz?.[l.n]} ask={(q, a) => cx.quiz(l.n, q, a)} /></Section>}
      {l.ideas.length > 0 && <TeachBack l={l} cx={cx} />}
      {l.home && <Section k="מהכיתה לשטח" t="המשימה שלכם"><Send l={l} cx={cx} /></Section>}
      {l.links.length > 0 && <Section k="מקורות וקריאת המשך"><ul className="ac-links">{l.links.map(([t, h]) => <li key={h}><a href={h} target="_blank" rel="noopener noreferrer">{t}</a></li>)}</ul></Section>}
      {(quizDone || done) && <WhatsApp l={l} cx={cx} />}
    </>}
    <footer className="ac-next">{u === 3 && !quizDone && l.quiz.length > 0 ? <p>עונים על כל השאלות, ואז הפרק מסומן כגמור.</p> : <button type="button" className="ac-btn is-main is-big" onClick={finish}>{u < 3 ? `סיימתי. ממשיכים ל${UNITS[u + 1][0] === 'איך זה עובד בשטח' ? 'שטח' : `"${UNITS[u + 1][0]}"`}` : nextCh !== undefined ? 'סיימתי. לפרק הבא' : 'סיימתי את התוכנית'} <Icon n="next" /></button>}{u === 3 && nextCh !== undefined && <p className="ac-dim">הבא: {cx.data.course.lessons.find((x) => x.n === nextCh)?.title}</p>}</footer>
  </article>
}
