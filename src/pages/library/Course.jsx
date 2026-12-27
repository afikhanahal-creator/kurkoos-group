import { useEffect, useMemo, useRef, useState } from 'react'
import { cashOf, PARTS, stepsOf, zeroOf } from '../../lib/library/core.js'
import { Btn, Icon, keep, useKeys } from './ui.jsx'

/* הקורס כמצגת חיה: רעיון אחד בכל מסך, מקשי חצים, שעון שיעור, כלים שממלאים, וחשבונות שזזים.
   למורה: משפט פתיחה, "שלומי מספר" והערות שנשמרים. לתלמיד (קישור שיתוף): אותו שיעור בלי החלקים האלה, ומה שהוא ממלא נשמר בדפדפן שלו */
const H = [26, 34, 41, 49, 56, 64, 73, 81, 90, 100]
export const Bars = ({ n, total = 10, done = {}, onPick, titles = [] }) => <div className="lb-bars">{Array.from({ length: total }, (_, i) => { const p = { className: i + 1 === n ? 'is-now' : done[i + 1]?.done ? 'is-done' : '', style: { height: `${total === 10 ? H[i] : 30 + (70 * i) / Math.max(1, total - 1)}%` } }; return onPick ? <button key={i} type="button" {...p} title={titles[i]} aria-label={`שיעור ${i + 1}: ${titles[i]}`} aria-current={i + 1 === n ? 'true' : undefined} onClick={() => onPick(i + 1)} /> : <i key={i} {...p} /> })}</div>
const num = (n) => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 }).format(n)
const Signed = ({ n }) => <bdi dir="ltr" className={n < 0 ? 'is-minus' : ''}>{n < 0 ? '−' : ''}{num(Math.abs(n))}</bdi>

function Zero({ id }) {
  const [v, setV] = useState(() => keep.get(id, { sale: 10, land: 4, build: 3, rest: 1.5, drop: 10, rise: 15 })), r = zeroOf(v)
  const set = (k, x) => { const n = { ...v, [k]: Math.max(0, +x || 0) }; setV(n); keep.set(id, n) }
  const row = (k, l, max, step, unit) => <label key={k} className="lb-slide"><span>{l}</span><input type="range" min="0" max={Math.max(max, v[k])} step={step} value={v[k]} onChange={(e) => set(k, e.target.value)} /><input type="number" inputMode="decimal" min="0" step={step} value={v[k]} onChange={(e) => set(k, e.target.value)} aria-label={l} />{unit && <i>{unit}</i>}</label>
  const say = r.good <= 0 ? 'גם ביום רגיל לא נשאר כלום. לא קונים במחיר הזה.' : r.bad < 0 ? 'ביום רגיל זה עובד. ביום רע מפסידים. חושבים שוב על מחיר הקרקע.' : r.bad < r.good * 0.35 ? 'נשאר משהו גם ביום רע, אבל כמעט כל הרווח נעלם.' : 'העסקה מחזיקה גם ביום רע. שווה להמשיך לבדוק.'
  return <div className="lb-live"><div className="lb-in"><h3>מזיזים ורואים</h3>{row('sale', 'כמה ייכנס', 20, 0.5)}{row('land', 'קרקע', 12, 0.1)}{row('build', 'בנייה', 12, 0.1)}{row('rest', 'כל השאר', 8, 0.1)}<h3>ויום רע?</h3>{row('drop', 'המחירים יורדים', 40, 1, '%')}{row('rise', 'הבנייה מתייקרת', 50, 1, '%')}</div>
    <div className="lb-out" aria-live="polite"><div><span>נשאר ביום רגיל</span><b><Signed n={r.good} /></b><small><bdi dir="ltr">{r.pct}%</bdi> ממה שהוצאנו</small></div><div className={r.bad < 0 ? 'is-bad' : ''}><span>נשאר ביום רע</span><b><Signed n={r.bad} /></b></div><p>{say}</p><small className="lb-dim">מספרים לדוגמה, באיזו יחידה שנוח.</small></div></div>
}
const CASH = [[5, 1], [0, 3], [0, 3], [3, 2], [0, 2], [6, 1]]
function Cash({ id }) {
  const [rows, setRows] = useState(() => keep.get(id, CASH)), [late, setLate] = useState(0), r = cashOf(rows, late), max = Math.max(1, ...r.line.map(Math.abs))
  const set = (i, j, x) => { const n = rows.map((q, k) => (k === i ? (j ? [q[0], x] : [x, q[1]]) : q)); setRows(n); keep.set(id, n) }
  return <div className="lb-live is-cash"><div className="lb-in"><h3>מה נכנס ומה יוצא</h3><table><thead><tr><th>חודש</th><th>נכנס</th><th>יוצא</th></tr></thead><tbody>{rows.map((q, i) => <tr key={i}><th scope="row">{i + 1}</th>{[0, 1].map((j) => <td key={j}><input type="number" inputMode="decimal" step="0.5" value={q[j]} onChange={(e) => set(i, j, e.target.value)} aria-label={`חודש ${i + 1}, ${j ? 'יוצא' : 'נכנס'}`} /></td>)}</tr>)}</tbody></table>
    <label className="lb-slide"><span>הקונים מאחרים</span><input type="range" min="0" max="3" value={late} onChange={(e) => setLate(+e.target.value)} /><b>{late ? `${late} חודשים` : 'לא'}</b></label></div>
    <div className="lb-out" aria-live="polite"><div className="lb-chart" role="img" aria-label={`כמה כסף יש בכל חודש: ${r.line.join(', ')}`}>{r.line.map((x, i) => <div key={i}><span className={x < 0 ? 'is-neg' : ''} style={{ height: `${(Math.abs(x) / max) * 50}%` }} /><em style={x < 0 ? { top: `calc(50% + ${(Math.abs(x) / max) * 50}%)` } : { bottom: `calc(50% + ${(Math.abs(x) / max) * 50}%)` }}><Signed n={x} /></em><i>{i + 1}</i></div>)}</div>
      <p>{r.low < 0 ? <>הבור הכי עמוק הוא <Signed n={r.low} />, בחודש {r.at + 1}. את הסכום הזה מכסים מראש.</> : 'אין בור. בכל חודש נשאר כסף ביד.'}</p></div></div>
}
function Clock({ minutes, label }) {
  const [left, setLeft] = useState(minutes * 60), [on, setOn] = useState(false)
  useEffect(() => { if (!on) return undefined; const end = Date.now() + left * 1000, t = setInterval(() => { const x = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(x); if (!x) setOn(false) }, 250); return () => clearInterval(t) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={`lb-clock${left === 0 ? ' is-over' : ''}`} role="timer" aria-label={label}><bdi dir="ltr">{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</bdi><Btn icon={on ? 'pause' : 'play'} label={on ? 'עצירה' : 'הפעלה'} onClick={() => { if (!left) setLeft(minutes * 60); setOn(!on) }} /><Btn icon="reset" label="מההתחלה" onClick={() => { setOn(false); setLeft(minutes * 60) }} /></div>
}

export default function Course({ id, course, mine = {}, onMine, staff }) {
  const key = `kc-course-${id}`, start = keep.get(key, {})
  const [n, setN] = useState(() => Math.min(Math.max(1, start.n || 1), course.lessons.length)), [step, setStep] = useState(() => start.s || 0), [side, setSide] = useState(false), [big, setBig] = useState(() => start.big || 0), [fill, setFill] = useState(() => keep.get(`${key}-fill`, {}))
  const [dir, setDir] = useState(1), [local, setLocal] = useState({}), [saved, setSaved] = useState(''), timer = useRef(0), box = useRef(null), waiting = useRef(null)
  const l = course.lessons[n - 1], steps = useMemo(() => stepsOf(l), [l]), at = Math.min(step, steps.length - 1), s = steps[at], notes = { ...mine[n], ...local[n] }, done = mine
  useEffect(() => { keep.set(key, { n, s: at, big }); box.current?.scrollTo?.({ top: 0 }) }, [key, n, at, big])
  /* נשמר שנייה אחרי שמפסיקים להקליד, ומיד כשעוברים מסך או סוגרים */
  const flush = useRef(() => {}); flush.current = () => { if (!waiting.current) return; clearTimeout(timer.current); const w = waiting.current; waiting.current = null; setSaved('שומר…'); onMine?.(w).then(() => setSaved('נשמר')).catch(() => setSaved('לא נשמר. בדקו את החיבור')) }
  useEffect(() => () => flush.current(), []); useEffect(() => { flush.current(); setSaved('') }, [n, at])
  const write = (p) => { setLocal((x) => ({ ...x, [n]: { ...x[n], ...p } })); waiting.current = { ...(waiting.current || {}), n, ...p }; clearTimeout(timer.current); timer.current = setTimeout(() => flush.current(), 1000) }
  const go = (m, i = 0, d = 1) => { setDir(d); setN(m); setStep(i); setSide(false) }
  const next = () => { if (at < steps.length - 1) { setDir(1); setStep(at + 1) } else if (n < course.lessons.length) go(n + 1) }
  const prev = () => { if (at > 0) { setDir(-1); setStep(at - 1) } else if (n > 1) go(n - 1, stepsOf(course.lessons[n - 2]).length - 1, -1) }
  useKeys({ ArrowLeft: next, ArrowRight: prev, PageDown: next, PageUp: prev, ' ': next, Home: () => go(n, 0, -1) })
  const put = (i, v) => { const x = { ...fill, [n]: { ...fill[n], [i]: v } }; setFill(x); keep.set(`${key}-fill`, x) }
  const L = { title: `שיעור ${n}`, open: 'פותחים ככה', idea: l.title, ex: 'דוגמה פשוטה', zero: 'החשבון החי', cash: 'לוח הכסף החי', tool: 'הכלי של היום', do: 'מתרגלים יחד', ask: 'שאלות לשיחה', story: 'שלומי מספר', end: 'לוקחים הביתה' }
  const body = {
    title: () => <><h2 className="lb-huge">{l.title}</h2><p className="lb-sub">{l.sub}</p><p className="lb-goal">{l.goal}</p></>,
    open: () => <p className="lb-say">{l.open}</p>,
    idea: () => <><h2>{l.ideas[s.i][0]}</h2><p className="lb-txt">{l.ideas[s.i][1]}</p></>,
    ex: () => <p className="lb-txt is-ex">{l.ex}</p>,
    zero: () => <Zero id={`${key}-zero`} />, cash: () => <Cash id={`${key}-cash`} />,
    tool: () => <><h2>{l.tool.title}</h2><div className="lb-tool">{l.tool.items.map((x, i) => <label key={i}><span>{x}</span><textarea rows={1} value={fill[n]?.[i] || ''} onChange={(e) => put(i, e.target.value)} placeholder="כותבים כאן" /></label>)}</div><p className="lb-dim">נשמר במכשיר הזה בלבד. {Object.values(fill[n] || {}).some(Boolean) && <button type="button" className="lb-text" onClick={() => { if (window.confirm('לנקות את התשובות של השיעור הזה?')) { const x = { ...fill, [n]: {} }; setFill(x); keep.set(`${key}-fill`, x) } }}>ניקוי</button>}</p></>,
    do: () => <><p className="lb-txt">{l.do}</p><Clock key={n} minutes={10} label="זמן לתרגול" /></>,
    ask: () => <ul className="lb-asks">{l.ask.map((x) => <li key={x}>{x}</li>)}</ul>,
    story: () => <div className="lb-story">{l.story.map((x, i) => <label key={i}><span>{x}</span><textarea rows={4} value={notes.story?.[i] || ''} onChange={(e) => write({ story: l.story.map((_, k) => (k === i ? e.target.value : notes.story?.[k] || '')) })} placeholder="הסיפור שלכם, בכמה משפטים" /></label>)}</div>,
    end: () => <><p className="lb-huge is-take">{l.take}</p><p className="lb-goal"><b>משימה לבית:</b> {l.home}</p>{staff && <><label className="lb-note"><span>הערות שלי על השיעור</span><textarea rows={3} value={notes.note || ''} onChange={(e) => write({ note: e.target.value })} /></label><Btn icon="check" className="is-main" text={done[n]?.done ? 'השיעור הועבר ✓' : 'סימון שהשיעור הועבר'} onClick={() => onMine({ n, done: !done[n]?.done })} /></>}{n < course.lessons.length && <Btn className="lb-go" text={`לשיעור ${n + 1}: ${course.lessons[n].title}`} onClick={() => go(n + 1)} />}</>,
  }
  return <div className={`lb-course size-${big}`}>
    <aside className={`lb-side${side ? ' is-open' : ''}`} aria-label="השיעורים"><ol>{course.lessons.map((x) => <li key={x.n}><button type="button" className={x.n === n ? 'is-on' : ''} aria-current={x.n === n ? 'true' : undefined} onClick={() => go(x.n)}><b>{x.n}</b><span>{x.title}</span>{done[x.n]?.done && <Icon n="check" size={16} />}</button></li>)}</ol></aside>
    {side && <button type="button" className="lb-shade" aria-label="סגירת הרשימה" onClick={() => setSide(false)} />}
    <section className={`lb-stage is-${s.k}`} ref={box} aria-live="polite" aria-label={`${l.title}, מסך ${at + 1} מתוך ${steps.length}`}>
      <div className="lb-slidebox" key={`${n}-${at}`} data-dir={dir}>{s.k !== 'idea' && <p className="lb-kick">{L[s.k]}</p>}{s.k === 'idea' && <p className="lb-kick">{s.i + 1} מתוך {l.ideas.length}</p>}{body[s.k]()}</div>
    </section>
    <div className="lb-foot">
      <Btn icon="list" label="רשימת השיעורים" className="lb-menu" onClick={() => setSide(!side)} aria-expanded={side} />
      <Bars n={n} total={course.lessons.length} done={done} onPick={(k) => go(k)} titles={course.lessons.map((x) => x.title)} />
      <div className="lb-parts" aria-hidden="true">{PARTS.map(([t, m], i) => <span key={t} className={i === s.part ? 'is-on' : i < s.part ? 'is-past' : ''}>{t}<i>{m} דק'</i></span>)}</div>
      <span className="lb-saved" role="status">{saved}</span>
      <Btn icon="text" label="גודל הטקסט" onClick={() => setBig((big + 1) % 3)} />
      <span className="lb-count">{at + 1}/{steps.length}</span>
      <Btn icon="prev" label="הקודם" onClick={prev} disabled={n === 1 && at === 0} /><Btn icon="next" label="הבא" className="is-main" onClick={next} disabled={n === course.lessons.length && at === steps.length - 1} />
    </div>
  </div>
}
