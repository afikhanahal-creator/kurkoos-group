import { mixIn } from '../../lib/academy/bank.js'
import { useEffect, useRef, useState } from 'react'
import { DEAL } from '../../lib/academy/core.js'
import { DEAL_HELP, GO_HELP } from '../../lib/academy/deal.js'
import { toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import { Section } from './Lesson.jsx'
import { CaseFile } from './Opening.jsx'
import { Buddy, mix, Verdict, WordGame } from './Game.jsx'
import { feel, play } from './sound.js'
import Measure from './Measure.jsx'
import { nextQuestion } from './motion.js'
import Parcel from './Parcel.jsx'
import Act from './Act.jsx'
import Flip from './Flip.jsx'
import Lot from './Lot.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import Shot, { sceneOf } from './Shot.jsx'
import Tile from './Tile.jsx'

/* a few cards from earlier chapters. The server checks a question; the student marks a word */
export function Cards({ items: given, cx, onEnd, endText = 'סיימנו את הסיבוב' }) {
  const [items, setItems] = useState(given), [again, setAgain] = useState(false), [at, setAt] = useState(0), [res, setRes] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [got, setGot] = useState([]), box = useRef(null), x = items[at], good = got.filter((g) => g.ok).length, miss = got.filter((g) => !g.ok && g.x.term).map((g) => g.x), step = () => nextQuestion(box.current, false, () => { setAt(at + 1); setRes(null) })
  /* a second look at what was not known: only for the eye. The answer that counts was already given, and it comes back tomorrow */
  useEffect(() => { if (!x && got.length) play(good === items.length ? 'perfect' : 'win') }, [!x]) // eslint-disable-line react-hooks/exhaustive-deps
  const redo = () => { setItems(miss); setAgain(true); setGot([]); setAt(0); setRes(null) }
  if (!x) return <div className="wc-end" role="status"><Lot name={good === items.length ? 'key' : 'row'} size={150} /><h2>{endText}</h2><p><b>{good} מתוך {items.length}</b> ידעתם. {good === items.length ? 'הם יחזרו בעוד זמן, כדי שזה יישאר.' : 'מה שהיה קשה יחזור מחר, ומה שהיה קל יחזור בעוד זמן.'}</p>{miss.length > 0 && <div className="gm-sum"><h3>{miss.length === 1 ? 'מילה אחת לקרוא שוב' : 'לקרוא שוב'}</h3><ul>{miss.map((m) => <li key={m.k} className="is-miss"><Icon n="mark" size={22} /><span><b>{m.term}</b>{m.means}</span></li>)}</ul></div>}<div className="ac-row">{miss.length > 0 && <button type="button" className="ac-btn is-big" onClick={redo}>{miss.length === 1 ? 'עוד פעם על המילה הזאת' : `עוד פעם על ה-${miss.length} האלה`}</button>}{onEnd && <button type="button" className="ac-btn is-main is-big" onClick={onEnd}>ממשיכים</button>}</div></div>
  const go = async (p) => { setBusy(true); setErr(''); try { const r = again ? { ok: p.knew } : await cx.call('review', { k: x.k, ...p }); feel(r.ok, good); setGot((g) => [...g, { x, ok: r.ok }]); if (x.term) { setAt(at + 1); setRes(null) } else setRes({ ...r, a: p.a }); return true } catch (e) { setErr(e.message); return false } finally { setBusy(false) } }
  return <div className={`ac-cardbox is-ask${x.term ? ' is-word' : ''}`} ref={box} data-tone={toneOf(x.n)}><div className="wc-top"><small>{x.title}</small><small><bdi>{at + 1}</bdi> מתוך {items.length}</small></div><Measure small v={at / items.length} n={items.length} name="חזרות" text={`${at + 1} מתוך ${items.length}`} />
    {x.term ? <Flip x={x} yes={good} no={got.length - good} left={items.length - at} busy={busy} onPick={(knew) => go({ knew })} />
      : <fieldset className="ac-q"><legend>{x.q}</legend>{mixIn(x.a, x.q).map(([t, i]) => <button type="button" key={t} disabled={busy || !!res} className={res ? (i === res.right ? 'is-good' : i === res.a ? 'is-bad' : '') : ''} onClick={() => go({ a: i })}>{t}</button>)}{res && <div role="status"><p className={res.ok ? 'ac-good' : 'ac-tip'}>{res.ok ? 'נכון. ' : 'עוד לא. '}{res.why}</p><div className="ac-row"><button type="button" className="ac-btn is-main" onClick={step}>הבא</button>{!res.ok && <a href={`#/c/${x.n}/0`}>לחזור לפרק</a>}</div></div>}</fieldset>}
    {err && <p className="ac-err" role="alert">{err}</p>}</div>
}
/* before a new chapter: three questions from what was already learned. It never blocks the way */
export function Warm({ n, cx }) {
  const [items, setItems] = useState(null), [open, setOpen] = useState(false), seen = cx.data.progress.units?.[`${n}-0`]?.d
  useEffect(() => { let off = false; if (!seen) cx.call('recall', { before: n }).then((r) => !off && setItems(r.items)).catch(() => {}); return () => { off = true } }, [n]) // eslint-disable-line react-hooks/exhaustive-deps
  if (seen || !items?.length) return null
  return <Section k="חימום קצר" t="מה זוכרים מהפרקים הקודמים?" className="is-warm">{open ? <Cards items={items} cx={cx} endText="חיממנו. עכשיו לפרק החדש" onEnd={() => setItems([])} /> : <div className="ac-row"><button type="button" className="ac-btn is-main" onClick={() => setOpen(true)}>{items.length === 1 ? 'שאלה אחת' : `${items.length} שאלות`}</button><button type="button" className="ac-text" onClick={() => setItems([])}>בפעם אחרת</button></div>}</Section>
}
/* the daily practice: what is due today, and then a round of words from the chapters that were learned. Three minutes */
export function Review({ cx }) {
  const [items, setItems] = useState(null), [err, setErr] = useState(''), [stage, setStage] = useState(0), [v, setV] = useState(null), day = Math.floor(Date.now() / 86400e3)
  useEffect(() => { cx.call('recall').then((r) => setItems(r.items.slice(0, 6))).catch((e) => (e.code === 0 ? setItems([]) : setErr(e.message))) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [words] = useState(() => mix(cx.data.course.lessons.filter((l) => cx.data.progress.units?.[`${l.n}-0`]?.d).flatMap((l) => l.terms), day).slice(0, 8)), at = items && !items.length && stage === 0 ? 1 : stage
  const none = items && !items.length && at === 1 && words.length <= 3
  return <div className="rv">{!none && at < 2 && <header className="rv-h"><h1>אימון יומי</h1><span className="rv-p">{actFor('review') ? <Act id={actFor('review')[0]} /> : <Shot k="rev" />}</span><ol aria-label="שלבי האימון">{['חזרות', 'מילים'].map((t, i) => <li key={t} className={i < at ? 'is-ok' : i === at ? 'is-on' : ''} aria-current={i === at ? 'step' : undefined}>{t}</li>)}</ol></header>}{err ? <p className="ac-err" role="alert">{err}</p> : !items ? <p role="status">טוען…</p> : at === 0 ? <><p className="ac-lead">מתחילים במה שחוזר היום. מה שקשה חוזר מהר, ומה שקל חוזר בעוד שבוע, שבועיים וחודש.</p><Cards items={items} cx={cx} endText="החזרות של היום מאחוריכם" onEnd={() => setStage(1)} /></> : at === 1 && words.length > 3 ? <><p className="ac-lead">סיבוב מילים מהפרקים שלמדתם.</p><Section className="is-game"><WordGame list={words} seed={day} onDone={(r, t) => setV({ ok: r * 2 >= t, title: r === t ? 'בלי אף טעות!' : `${r} מתוך ${t} בפעם הראשונה` })} /></Section></> : <div className="em"><Buddy pose={at > 1 ? 'ok' : 'hi'} size={window.matchMedia('(min-width: 1000px)').matches ? 220 : 96} /><h1>{at > 1 ? 'זהו להיום' : 'האימון ייפתח אחרי הפרק הראשון'}</h1><p>{at > 1 ? 'מחר מחכה סיבוב חדש.' : 'שאלות ומילים מהפרקים שלכם יחזרו לכאן בזמן הנכון.'}</p><a className="ac-btn is-main" href="#/map">לכל הפרקים</a></div>}{v && <Verdict v={v} onNext={() => { setV(null); setStage(2) }} />}</div>
}
/* explaining in your own words, and then checking against the ideas of the chapter */
export function TeachBack({ l, cx, art }) {
  const v = cx.data.progress.teach?.[l.n] || {}, has = v.has || [], miss = l.ideas.filter((_, i) => !has.includes(i)), [check, setCheck] = useState(has.length > 0), set = (p) => cx.save({ teach: { [l.n]: p } })
  return <Section k="מסבירים בעצמכם" t="איך הייתם מסבירים את זה לחבר?" art={art}><label className="ac-field"><span>בכמה משפטים, בלי לחזור לפרק</span><textarea rows={4} maxLength={3000} value={v.t || ''} onChange={(e) => set({ t: e.target.value })} /></label>{!check ? <button type="button" className="ac-btn" disabled={(v.t || '').trim().length < 20} onClick={() => setCheck(true)}>בודקים מה נכנס</button> : <><p><b>אילו רעיונות הופיעו בהסבר שלכם?</b></p>{l.ideas.map(([h], i) => <label key={h} className="lv-check"><input type="checkbox" checked={has.includes(i)} onChange={(e) => set({ has: e.target.checked ? [...has, i] : has.filter((x) => x !== i) })} /> {h}</label>)}<p role="status" className={miss.length ? 'ac-tip' : 'ac-good'}>{miss.length ? <>מה שחסר: {miss.map(([h]) => h).join(', ')}. <a href={`#/c/${l.n}/0`}>חוזרים לזה רגע</a></> : 'כל הרעיונות בפנים. מי שיודע להסביר, הבין.'}</p></>}</Section>
}
const GO = [['go', 'ממשיכים'], ['wait', 'ממשיכים רק אם'], ['stop', 'עוצרים']]
export function Deal({ cx }) {
  const d = cx.data.progress.deal || {}, list = DEAL.filter(([n]) => cx.order.includes(n)), text = (n) => (d[n]?.t || '').trim(), title = (n) => cx.data.course.lessons.find((l) => l.n === n)?.title, [at, setAt] = useState(() => list.find(([n]) => !text(n))?.[0] ?? null)
  const pick = (n) => { setAt(n); requestAnimationFrame(() => document.getElementById(`deal-${n}`)?.parentElement.scrollIntoView({ block: 'start', behavior: cx.look?.calm || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })) }, next = list.find(([n]) => !text(n))
  return <><CaseFile parts={list.map(([n, name]) => ({ n, name, full: !!text(n), go: d[n]?.go }))} at={at} plot={d[1]?.g && d[1]?.h ? `גוש ${d[1].g}, חלקה ${d[1].h}` : ''} onPick={pick}>{next && cx.rights.tools && <button type="button" className="ac-btn is-main is-small" onClick={() => pick(next[0])}><Icon n="pen" size={20} /> {list.some(([n]) => text(n)) ? 'ממשיכים' : 'מתחילים'}: {next[1]}</button>}<button type="button" className="ac-btn is-small" onClick={cx.printFolder}><Icon n="print" size={20} /> הדפסת התיק</button></CaseFile>
    <ol className="dl">{list.map(([n, h, hint]) => { const v = d[n] || {}, on = text(n), open = at === n, help = DEAL_HELP[n]; return <li key={n} data-tone={toneOf(n)} className={`${on ? 'is-full' : ''}${open ? ' is-open' : ''}`}><button type="button" className="dl-h" aria-expanded={open} aria-controls={`deal-${n}`} onClick={() => setAt(open ? null : n)}><Tile scene={sceneOf(n)} ok={!!on} now={open && !on} n={n} size={62} /><span><b>{h}</b><small className="dl-why" id={`why-${n}`}>{help.why}</small>{!open && (on || (n === 1 && v.g && v.h)) && <small className="dl-mine">{[n === 1 && v.g && v.h && `גוש ${v.g}, חלקה ${v.h}`, on].filter(Boolean).join('. ')}</small>}</span>{v.go && <em className={`is-${v.go}`}><Icon n={v.go} size={16} /> {GO.find(([k]) => k === v.go)?.[1]}</em>}<Icon n="next" size={20} /></button>{!open && <div className="dl-tip" aria-hidden="true"><b>מה כותבים כאן</b><ul>{help.ask.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {open && <div className="dl-b" id={`deal-${n}`}><div className="dl-help"><div><h3>מה כותבים כאן</h3><ul>{help.ask.map((x) => <li key={x}>{x}</li>)}</ul></div><div><h3>דוגמה בדויה</h3><p>{help.eg}</p></div></div>{n === 1 && <Parcel cx={cx} v={v} />}<label className="ac-field"><span>אצלכם</span><textarea rows={5} aria-describedby={`why-${n}`} placeholder={hint} maxLength={3000} value={v.t || ''} disabled={!cx.rights.tools} onChange={(e) => cx.save({ deal: { [n]: { t: e.target.value } } })} /></label><h3 className="dl-q">מה ההחלטה בשלב הזה?</h3><div className="ac-chips" role="radiogroup" aria-label={`ההחלטה בשלב ${h}`}>{GO.map(([k, t]) => <button type="button" key={k} role="radio" aria-checked={v.go === k} className={v.go === k ? `is-on is-${k}` : ''} disabled={!cx.rights.tools} onClick={() => cx.save({ deal: { [n]: { go: v.go === k ? '' : k } } })}><Icon n={k} size={20} /> {t}</button>)}</div><p className="ac-dim" role="status">{GO_HELP[v.go || '']}</p><a href={`#/c/${n}/0`}>לפרק: {title(n)}</a></div>}</li> })}</ol><p className="ac-dim">מהמחברת לשטח: לפני עסקה אמיתית, כל שלב נבדק עם איש המקצוע שלו.</p></>
}
export function Helper({ cx }) {
  const [q, setQ] = useState(''), [log, setLog] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const go = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { const r = await cx.call('ask', { q }); setLog([{ q, ...r }, ...log]); setQ('') } catch (x) { setErr(x.message) } finally { setBusy(false) } }
  return <Section k="עוזר לימודי, בינה מלאכותית" t="שואלים את חומר הקורס"><form onSubmit={go}><label className="ac-field"><span>עונה רק מהפרקים שלכם, ומראה מאיפה</span><input value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder="למשל: מה ההבדל בין רווח לתזרים?" /></label><button type="submit" className="ac-btn is-main" disabled={busy || q.trim().length < 3}>{busy ? 'מחפש…' : 'שואלים'}</button></form><p className="ac-err" role="alert">{err}</p>{log.map((x, i) => <div key={i} className="ac-msg" role={i ? undefined : 'status'}><b>{x.q}</b><p style={{ whiteSpace: 'pre-line' }}>{x.answer}</p>{x.sources.map((s) => <a key={s.n} href={`#/c/${s.n}/0`}>{s.title}</a>)}</div>)}<p className="ac-dim">העוזר יכול לטעות. הוא לא שלומי, והוא לא נותן ייעוץ.</p></Section>
}
