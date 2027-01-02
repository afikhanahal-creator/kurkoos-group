import Act from './Act.jsx'
import { actFor } from '../../lib/academy/shlomi.js'
import { Choose } from './Controls.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { chapterName, conceptsOf, UNITS } from '../../lib/academy/core.js'
import { find, KINDS, shelf } from '../../lib/academy/find.js'
import { markOf } from '../../lib/academy/marks.js'
import { sheetArt, toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import Cover from '../library/Cover.jsx'
import { liveTitle } from './Live.jsx'
import Mark from './Mark.jsx'
import { sceneOf } from './Shot.jsx'
import { Facade, NotebookTop } from './Opening.jsx'
import Shot from './Shot.jsx'
import { picOf } from '../../lib/academy/tone.js'
import Tile from './Tile.jsx'
import { Art } from './Plate.jsx'
import { descOf, shortTitle } from '../../lib/library/core.js'
import { Preview } from '../library/Doc.jsx'
import { useSheet } from './touch.js'
import './mine.css'
import './browse.css'

/* ---------- a note beside the lesson: one for each part, the student's own and nobody else's ---------- */
export function Note({ cx, k, title, className = 'ac-ic', say }) {
  const box = useRef(null), sheet = useSheet(box), kept = cx.data.progress.notes?.[k]?.t || '', [open, setOpen] = useState(false)
  useEffect(() => { if (open) box.current?.showModal() }, [open])
  return <><button type="button" className={`${className}${kept.trim() ? ' has-note' : ''}`} aria-label={kept.trim() ? 'ההערה שלי לחלק הזה' : 'כתיבת הערה לחלק הזה'} onClick={() => setOpen(true)}><Mark k="note" size={24} />{say && <span>{say}</span>}</button>
    {open && <dialog ref={box} className="ac-looks nt" aria-label="ההערה שלי" onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current.close()}><header {...sheet}><h2>ההערה שלי</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => box.current.close()}><Icon n="close" /></button></header><p className="ac-dim">{title}</p><textarea rows={7} maxLength={4000} defaultValue={kept} aria-label={`הערה ל${title}`} placeholder="מה חשוב לכם לזכור מכאן?" onChange={(e) => cx.save({ notes: { [k]: { t: e.target.value } } })} /><p className="ac-dim">נשמר לבד, ומחכה לכם ב<a href="#/me/notes" onClick={() => box.current.close()}>מחברת</a>. ההערות לא מוצגות לצוות.</p><button type="button" className="ac-btn is-main" onClick={() => box.current.close()}>סיימתי</button></dialog>}</>
}

/* ---------- the notebook: what the student wrote and kept ---------- */
const EV = { login: 'כניסה', module_open: 'פתיחת פרק', lesson_done: 'סיום חלק', exercise: 'תרגיל', simulation: 'סימולציה', tool_use: 'שימוש בכלי', test_done: 'מבחן', file_view: 'צפייה במסמך', file_download: 'הורדת מסמך', work_sent: 'הגשת משימה', question_sent: 'שאלה למנטור', summary: 'סיכום', review: 'חזרה', rights: 'גישה' }
const when = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(t))
export function Notebook({ cx }) {
  const { data, sum } = cx, p = data.progress, L = Object.fromEntries(data.course.lessons.map((l) => [l.n, l])), [ev, setEv] = useState(null), [st, setSt] = useState(''), [only, setOnly] = useState('all')
  const split = (k) => k.split('-').map(Number), notes = Object.entries(p.notes || {}).filter(([k, v]) => (v?.t || '').trim() && L[split(k)[0]]).sort(([a], [b]) => split(a)[0] - split(b)[0] || split(a)[1] - split(b)[1])
  const on = Object.entries(p.marks || {}).filter(([, v]) => v).map(([k]) => k.split('-')), parts = on.filter(([t, n]) => t === 'u' && L[+n]), words = on.filter(([t, n, i]) => t === 't' && L[+n]?.terms[+i]), docs = data.files.filter((f) => p.marks?.[`f-${f.id}`]), wrote = data.files.filter((f) => (p.read?.[f.id]?.t || '').trim() || p.read?.[f.id]?.m?.length)
  const tasks = sum.chapters.filter((c) => c.done > 0 && !c.sent && L[c.n].home), sent = data.messages.filter((m) => m.kind === 'work'), weak = sum.chapters.filter((c) => c.score !== null && c.score < 60), some = notes.length + wrote.length > 0, first = tasks.find((c) => c.n === +(cx.next || '').split('-')[0]) || tasks[0]
  const tabs = [['all', 'הכול'], ['notes', 'הערות', notes.length + wrote.length], ['kept', 'שמורים', parts.length + words.length + docs.length], ['tasks', 'משימות', tasks.length + sent.length]], show = (k) => only === 'all' || only === k
  const load = async () => { setSt('טוען…'); try { setEv((await cx.call('history')).events); setSt('') } catch (e) { setSt(e.message) } }
  return <><NotebookTop name={data.me.name.split(' ')[0]} say={tasks.length ? `${tasks.length === 1 ? 'משימה אחת מחכה' : `${tasks.length} משימות מחכות`} להגשה.` : 'מה שכתבתם ומה ששמרתם, במקום אחד.'} /><div className="ac-chips" role="group" aria-label="מה להציג">{tabs.map(([k, t, n]) => <button type="button" key={k} className={only === k ? 'is-on' : ''} aria-pressed={only === k} onClick={() => setOnly(k)}>{t}{n > 0 && ` ${n}`}</button>)}</div>
    {show('notes') && (some || only === 'notes') && <section className="mn"><h2><Mark k="note" size={28} /> הערות</h2>{notes.length + wrote.length ? <ul className="mn-n">{notes.map(([k, v]) => { const [n, u] = split(k); return <li key={k}><header><b>{L[n].title}</b><small>{chapterName(n)}, {UNITS[u][0]}</small></header><p>{v.t}</p><div><a href={`#/c/${n}/${u}`}>לשיעור</a><Note cx={cx} k={k} title={`${L[n].title}, ${UNITS[u][0]}`} /></div></li> })}{wrote.map((f) => { const x = p.read[f.id]; return <li key={f.id}><header><b>{shortTitle({ ...f, internal: false })}</b><small>מסמך</small></header>{(x.t || '').trim() && <p>{x.t}</p>}<div><button type="button" className="ac-btn is-small" onClick={() => cx.view(f)}>לפתיחת המסמך</button>{(x.m || []).slice(0, 8).map((n) => <button key={n} type="button" className="ac-btn is-small is-white" onClick={() => cx.view(f, n)}>עמוד {n}</button>)}</div></li> })}</ul> : <p className="ac-dim">בכל שיעור יש למעלה כפתור של דף ועיפרון. מה שתכתבו שם יופיע כאן.</p>}</section>}
    {show('kept') && <section className="mn"><h2><Icon n="marked" size={26} /> שמורים</h2>{parts.length + words.length + docs.length ? <ul className="mn-k">{parts.map(([, n, u]) => <li key={`u${n}-${u}`}><a href={`#/c/${n}/${u}`}><Tile scene={sceneOf(+n)} full size={50} /><span><b>{L[+n].title}</b><small>{UNITS[+u]?.[0]}</small></span></a></li>)}{words.map(([, n, i]) => <li key={`t${n}-${i}`}><a href={`#/me/know/${n}-${i}`}><Mark k="words" size={26} /><span><b>{L[+n].terms[+i][0]}</b><small>{L[+n].terms[+i][1]}</small></span></a></li>)}{docs.map((f) => <li key={f.id}><button type="button" onClick={() => cx.view(f)}><Preview i={f} small /><span><b>{shortTitle({ ...f, internal: false })}</b><small>{descOf(f) || 'מסמך'}</small></span></button></li>)}</ul> : <p className="ac-dim">סימנייה בשיעור, במסמך או ליד מילה במילון שומרת אותם כאן.</p>}</section>}
    {show('tasks') && <section className="mn"><h2><Mark k="field" size={28} /> משימות</h2>{tasks.length + sent.length ? <>{first && <a className="mt-1" href={`#/c/${first.n}/3`}><Shot k={sceneOf(first.n)} /><span><small>הבאה בתור, {chapterName(first.n)}</small><b>{L[first.n].title}</b><span>{L[first.n].home}</span><em className="ac-btn">להגשה</em></span></a>}{tasks.length > 1 && <ul className="mt-l">{tasks.filter((c) => c !== first).map((c) => <li key={c.n}><a href={`#/c/${c.n}/3`}><Tile scene={sceneOf(c.n)} full size={56} /><span><b>{L[c.n].title}</b><small>{L[c.n].home}</small></span><Icon n="next" size={20} /></a></li>)}</ul>}{sent.length > 0 && <ul className="mn-t">{sent.map((m) => <li key={m.id} className={m.reply ? 'is-back' : ''}><b>{L[m.module]?.title}</b><p>{m.body}</p>{m.reply && <blockquote><b>משוב</b> {m.reply}</blockquote>}<em>{m.reply ? 'התקבל משוב' : 'הוגשה, מחכה למשוב'}</em></li>)}</ul>}</> : <p className="ac-dim">משימה נפתחת אחרי שמסיימים חלק בפרק.</p>}</section>}
    {only === 'all' && !some && actFor('notes') && <Act id={actFor('notes')[0]} className="is-wide" />}{only === 'all' && !some && <p className="mn-hint"><Mark k="note" size={28} /> עוד אין כאן הערות. בכל שיעור יש למעלה כפתור של דף ועיפרון, ומה שתכתבו שם יחכה כאן.</p>}
    {only === 'all' && weak.length > 0 && <section className="mn"><h2><Mark k="review" size={28} /> כדאי לחזק</h2><ul className="ac-links">{weak.map((c) => <li key={c.n}><a href={`#/c/${c.n}/0`}>{L[c.n].title}, מבחן {c.score}%</a></li>)}</ul></section>}
    {only === 'all' && <section className="mn"><h2><Mark k="diary" size={28} /> מה עשיתי</h2>{ev ? <ol className="ac-time">{ev.map((e, i) => <li key={i}><time dateTime={e.at}>{when(e.at)}</time><b>{EV[e.type] || e.type}</b><span>{[e.module !== null && L[e.module]?.title, ['file_view', 'file_download', 'rights'].includes(e.type) && e.resource, e.type === 'test_done' && `${e.meta?.score}%`].filter(Boolean).join(', ')}</span></li>)}</ol> : <button type="button" className="ac-btn" onClick={load}>הצגת ההיסטוריה</button>}<p role="status" className="ac-dim">{st}</p></section>}</>
}

/* ---------- the map of what is known: a word, how well it sits, and what it is tied to ---------- */
const STATE = { new: 'עוד לא למדתם', met: 'הכרתם', used: 'תרגלתם', kept: 'זוכרים', back: 'כדאי לחזור' }
export function Know({ cx, at }) {
  const all = useMemo(() => conceptsOf(cx.data.course, cx.data.progress, cx.order), [cx.data.course, cx.data.progress, cx.order]), by = useMemo(() => Object.fromEntries(all.map((x) => [x.key, x])), [all]), [want, setWant] = useState(null), sel = by[at] || all.find((x) => x.state === 'back') || all.find((x) => x.state !== 'new') || all[0], top = useRef(null), count = (s) => all.filter((x) => x.state === s).length
  useEffect(() => { if (at) top.current?.scrollIntoView({ block: 'nearest' }) }, [at])
  if (!sel) return <h1>מפת הידע</h1>
  const fresh = all.find((x) => x.state === 'new')
  const ties = sel.ties.map(([k, why]) => ({ ...by[k], why })).filter((x) => x.key).slice(0, 6), right = ties.filter((_, i) => i % 2 === 0), left = ties.filter((_, i) => i % 2), y = (i, n) => ((i + 0.5) / n) * 100
  const go = (k) => cx.turn(`me/know/${k}`), Side = ({ list }) => <div className="kn-side">{list.map((x) => <button type="button" key={x.key} className={`is-${x.state}`} onClick={() => go(x.key)}>{x.w}</button>)}</div>
  return <><Facade phone={cx.phone} title="מפת הידע" cols={cx.order.map((n) => ({ n, title: cx.data.course.lessons.find((z) => z.n === n)?.title, x: all.filter((y1) => y1.n === n) })).filter((c) => c.x.length)} sel={sel.key} state={STATE} onPick={go}>
      {/* the next thing first: what slips away is brought back before anything new is learned (S116) */}
      {count('back') > 0 ? <a className="ac-btn is-go op-f__go" href="#/review"><Icon n="play" size={20} /> {count('back') === 1 ? 'לחזור על מושג אחד' : `לחזור על ${count('back')} מושגים`}</a> : fresh && <a className="ac-btn is-go op-f__go" href={`#/c/${fresh.n}/0`}><Icon n="play" size={20} /> ללמוד עוד מושגים, {chapterName(fresh.n)}</a>}</Facade>
    <div className="kn-all"><section className="kn" ref={top}><div className="kn-web"><Side list={right} /><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{right.map((x, i) => <path key={x.key} d={`M100 ${y(i, right.length)}C75 ${y(i, right.length)} 75 50 50 50`} />)}{left.map((x, i) => <path key={x.key} d={`M0 ${y(i, left.length)}C25 ${y(i, left.length)} 25 50 50 50`} />)}</svg><div className={`kn-mid is-${sel.state}`} key={sel.key}><b>{sel.w}</b><small>{STATE[sel.state]}</small></div><Side list={left} /></div>
      <div className="kn-say" aria-live="polite"><h2>{sel.w}</h2><p>{sel.d}</p>{ties.length > 0 && <ul>{ties.map((x) => <li key={x.key}><button type="button" onClick={() => go(x.key)}>{x.w}</button> {x.why}</li>)}</ul>}<div className="ac-row"><a className="ac-btn is-main" href={`#/c/${sel.n}/0`}>{sel.state === 'new' ? 'ללמוד את זה' : 'לשיעור'}, {chapterName(sel.n)}</a></div></div></section>
    <div className="kn-list"><ul className="kn-key" aria-label="מקרא">{Object.entries(STATE).map(([k, t]) => <li key={k} className={`is-${k}`}><i aria-hidden="true" />{t} <b>{count(k)}</b></li>)}</ul>
    {cx.order.map((n) => { const x = all.filter((y1) => y1.n === n), l = cx.data.course.lessons.find((z) => z.n === n); return x.length ? <section key={n} className="kn-ch"><h3 data-tone={toneOf(n)}><Tile scene={sceneOf(n)} size={40} ok={x.some((c) => c.state === 'kept')} /> {l.title}</h3><div>{x.map((c) => <button type="button" key={c.key} className={`is-${c.state}${c.key === sel.key ? ' is-on' : ''}`} aria-pressed={c.key === sel.key} onClick={() => { go(c.key); if (cx.phone) window.requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' })) }}>{c.w}<span className="ac-sr">, {STATE[c.state]}</span></button>)}</div></section> : null })}</div></div>
    <p className="ac-dim">הכרתם: סיימתם את החלק הראשון של הפרק. תרגלתם: עניתם נכון פעם אחת בחזרה. זוכרים: עניתם נכון שוב, אחרי כמה ימים. כדאי לחזור: טעיתם, או שהגיע הזמן.</p></>
}

/* ---------- one search ---------- */
/* every place has a drawing of its own: one picture for ten tools says nothing */
const PAGE = { '#/sim': 'crane', '#/talk': 'nego', '#/deal': 'binder', '#/me/notes': 'page', '#/me/know': 'net', '#/me/set': 'lever', '#/review': 'shield', '#/me': 'journey' }
/* before anything is typed: the places as a board of drawings, and the chapters as a strip of film that is pulled with a finger. It opens on the chapter they are in */
function Browse({ cx, pages, chapters }) {
  const strip = useRef(null), now = cx.next ? +cx.next.split('-')[0] : null, done = Object.fromEntries((cx.sum?.chapters || []).map((c) => [c.n, c.complete]))
  useEffect(() => { const b = strip.current, x = b?.querySelector('[data-now]'); if (x) b.scrollLeft = x.offsetLeft - b.offsetLeft - (b.clientWidth - x.offsetWidth) / 2 }, [])
  return <>{chapters.length > 0 && <section className="bw"><h2>הפרקים</h2><ul className="bw-f" ref={strip} tabIndex={0} aria-label="הפרקים, גוללים לצדדים">{chapters.map((x) => <li key={x.href} data-now={x.n === now ? '' : undefined} className={x.n === now ? 'is-now' : done[x.n] ? 'is-ok' : ''}><a href={x.href}><Shot k={sceneOf(x.n)} /><span><small>{chapterName(x.n)}</small><b>{x.title}</b>{x.n === now ? <em>אתם כאן</em> : done[x.n] ? <em><Icon n="check" size={16} /> הושלם</em> : null}</span></a></li>)}</ul></section>}
    {pages.length > 0 && <section className="bw"><h2>מקומות באקדמיה</h2><ul className="bw-p">{pages.map((x) => <li key={x.href}><a href={x.href}><Art k={PAGE[x.href] || 'gate'} /><b>{x.title}</b><small>{x.say}</small></a></li>)}</ul></section>}</>
}
export function Find({ cx }) {
  const { data } = cx, [q, setQ] = useState(''), box = useRef(null), items = useMemo(() => shelf({ course: data.course, progress: data.progress, files: data.files, tools: cx.rights.tools, liveTitle }), [data, cx.rights.tools]), hit = useMemo(() => find(q, items), [q, items])
  useEffect(() => { box.current?.focus() }, [])
  const LIVE = useMemo(() => Object.fromEntries(data.course.lessons.filter((l) => l.live).map((l) => [liveTitle(l.live), picOf(l)])), [data.course])
  const Pic = ({ x }) => (x.kind === 'file' ? <Cover item={x.file} small /> : <Tile scene={x.kind === 'chapter' ? sceneOf(x.n) : undefined} full k={x.kind === 'chapter' ? '' : x.kind === 'tool' ? sheetArt(markOf(x.title), x.title) : x.kind === 'live' ? LIVE[x.title] || 'profit' : x.kind === 'page' ? PAGE[x.href] || 'gate' : { word: 'say', note: 'ask' }[x.kind]} size={50} />)
  const body = (x) => <><Pic x={x} /><span><b>{x.title}</b><small>{x.say || (x.kind === 'chapter' ? chapterName(x.n) : `${KINDS[x.kind]}${x.n !== null ? `, ${chapterName(x.n)}` : ''}`)}</small>{x.show && <em>{x.show}</em>}</span><Icon n="next" size={20} /></>
  return <><h1>חיפוש</h1><label className="ac-search is-wide"><Icon n="find" /><input ref={box} type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="פרק, כלי, מילה, מסמך או הערה" aria-label="חיפוש בכל האקדמיה" /></label>
    <p className="ac-dim" role="status">{q.trim().length < 2 ? '' : hit.length === 0 ? '' : hit.length === 1 ? 'תוצאה אחת' : `${hit.length} תוצאות`}</p>
    {q.trim().length > 1 ? hit.length ? <ul className="fd">{hit.map((x, i) => <li key={`${x.kind}${x.href || x.file?.id}${i}`}>{x.file ? <button type="button" onClick={() => cx.view(x.file)}>{body(x)}</button> : <a href={x.href}>{body(x)}</a>}</li>)}</ul> : <div className="ac-card"><h2>לא מצאנו</h2><p>מנסים מילה אחרת, או שואלים את המנטור.</p><a className="ac-btn" href="#/words">לשאלה למנטור</a></div> : <div className="ac-chips" role="group" aria-label="חיפושים לדוגמה">{['נסח', 'קבלן', 'הלוואה', 'מחשבון', 'סיכון'].map((x) => <button type="button" key={x} onClick={() => setQ(x)}>{x}</button>)}</div>}
    {q.trim().length < 2 && <Browse cx={cx} pages={items.filter((x) => x.kind === 'page' && x.href)} chapters={items.filter((x) => x.kind === 'chapter' && x.href)} />}</>
}

/* ---------- a goal for the week: days, chosen by the student. A week that was missed is not counted against anyone ---------- */
export function Goal({ cx }) { const g = cx.data.progress.goal || 0; return <Choose label="כמה ימים בשבוע" value={g} on={(goal) => cx.save({ goal })} list={[[0, 'בלי'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]} /> }
