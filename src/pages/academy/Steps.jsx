import { useEffect, useRef, useState } from 'react'
import { Icon } from '../library/ui.jsx'
import './steps.css'

/* Two cards of a lesson that were a wall of text on a phone (2026-12-30): one thing at a time, and the student acts before the next one.
   Nothing here gives points, and what is written in a tool is saved exactly as it was before */
function Dots({ list, at, on, name }) { return <ol className="sx-d" aria-label={name}>{list.map((x, i) => <li key={x.t}><button type="button" className={x.full ? 'is-full' : ''} aria-current={i === at ? 'step' : undefined} aria-label={`${i + 1} מתוך ${list.length}: ${x.t}${x.full ? ', יש תשובה' : ''}`} onClick={() => on(i)}><i /></button></li>)}</ol> }

/** the common mistakes: first what goes wrong, a moment to think, and then what to do instead */
export function Traps({ list }) {
  const [i, setI] = useState(0), [seen, setSeen] = useState({}), [a, b, c] = list[i], open = !!seen[i], last = i === list.length - 1
  return <div className="sx"><Dots name="הטעויות" list={list.map(([t], k) => ({ t, full: !!seen[k] }))} at={i} on={setI} />
    <div className="sx-bad" key={`b${i}`}><small>הטעות</small><h4>{a}</h4><p>{b}</p></div>
    {open ? <><div className="sx-good" role="status"><small>ככה עושים</small><p>{c}</p></div>{!last && <button type="button" className="sx-go" onClick={() => setI(i + 1)}>לטעות הבאה</button>}</> : <button type="button" className="sx-ask" onClick={() => setSeen({ ...seen, [i]: true })}><span>מה הייתם עושים במקום?</span><b>חושבים רגע, ולוחצים לתשובה</b></button>}
  </div>
}

/** a tool of a chapter: one question at a time, and at the end the whole page that was written */
export function ToolSteps({ t, value = {}, onChange, can = true }) {
  const n = t.items.length, has = (k) => !!String(value[k] || '').trim(), start = () => { const k = t.items.findIndex((_, q) => !has(q)); return k < 0 ? n : k }, [i, setI] = useState(start), full = t.items.filter((_, k) => has(k)).length, box = useRef(null), moved = useRef(false)
  useEffect(() => { if (moved.current) box.current?.focus({ preventScroll: true }) }, [i]); const go = (k) => { moved.current = true; setI(k) }
  if (!can) return <p className="ac-dim">הכלים האינטראקטיביים סגורים כרגע בחשבון שלכם.</p>
  const end = i >= n
  return <div className="sx is-tool"><Dots name="השאלות בכלי" list={t.items.map((x, k) => ({ t: x, full: has(k) }))} at={i} on={go} />
    {end ? <div className="sx-sum" ref={box} tabIndex={-1}><h4>{full === n ? 'הדף שלכם מוכן' : `עניתם על ${full} מתוך ${n}`}</h4><ul>{t.items.map((x, k) => <li key={x}><button type="button" onClick={() => go(k)}><span><b>{x}</b><em className={has(k) ? '' : 'is-no'}>{has(k) ? value[k] : 'עוד לא כתבתם'}</em></span><Icon n="next" /></button></li>)}</ul></div>
      : <><label className="sx-q"><span>{t.items[i]}</span><textarea key={i} ref={box} rows={4} value={value[i] || ''} maxLength={2000} onChange={(e) => onChange({ [i]: e.target.value })} placeholder={t.eg?.[i] ? `לדוגמה: ${t.eg[i]}` : 'כותבים כאן'} /></label>{i === 0 && t.when && <p className="ac-dim"><b>מתי משתמשים:</b> {t.when}</p>}
        <div className="sx-n">{i > 0 && <button type="button" className="sx-go is-back" onClick={() => go(i - 1)}>הקודמת</button>}<button type="button" className="sx-go" onClick={() => go(i + 1)}>{i === n - 1 ? 'לראות את הדף' : has(i) ? 'לשאלה הבאה' : 'אשיב אחר כך'}</button></div></>}
    <p className="ac-dim">נשמר לבד. הכלי עוזר לעשות סדר, ולא מחליף איש מקצוע.</p>
  </div>
}
