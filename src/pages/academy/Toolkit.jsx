import { useState } from 'react'
import { chapterName } from '../../lib/academy/core.js'
import { sheetArt, picOf, toneOf } from '../../lib/academy/tone.js'
import { markOf } from '../../lib/academy/marks.js'
import { Icon } from '../library/ui.jsx'
import Banner from './Banner.jsx'
import { Section, Tool } from './Lesson.jsx'
import { liveTitle, MONEY } from './Live.jsx'
import Plate from './Plate.jsx'
import { plural } from './say.js'
import { sceneOf } from './Shot.jsx'
import Tile from './Tile.jsx'
import './tools.css'

/* The toolbox (Hallmark, 2026-12-29). Fifty sheets and a dozen live tools were one page of nine phone screens. Now: what is being worked on lies on a clipboard, the live tools hang on a
   board, and the sheets are in four drawers, one for each stage of the programme. The drawer of the chapter that is open now is open too */
export default function Toolkit({ cx, open }) {
  const { data } = cx, [q, setQ] = useState(''), find = q.trim(), now = cx.next ? +cx.next.split('-')[0] : null, all = data.course.lessons.flatMap((l) => l.tools.map((t, i) => { const v = data.progress.fill?.[`${l.n}-${i}`] || {}, said = Object.entries(v).filter(([, x]) => String(x).trim()); return { l, t, i, key: `${l.n}-${i}`, v, n: t.n ? Math.min(said.length, t.n) : said.length } })), tracks = data.course.tracks
  const [out, setOut] = useState(() => new Set([Math.max(0, tracks.findIndex((t) => t.ch.includes(now)))])), sel = all.find((x) => x.key === open), done = (x) => x.n > 0 && x.n >= (x.t.n || 1)
  if (sel) return <One cx={cx} x={sel} full={cx.lesson(sel.l.n)} all={all} />
  const hit = all.filter((x) => !find || `${x.t.title} ${x.t.when} ${x.l.title}`.includes(find)), lives = data.course.lessons.filter((l) => l.live && (!find || liveTitle(l.live).includes(find))), mine = find ? null : lives.find((l) => l.n === now), rest = lives.filter((l) => l !== mine), plot = !find && data.course.lessons.some((l) => l.show === 'plot')
  /* what was started comes first, then the sheets of this chapter that are still empty */
  const begun = all.filter((x) => x.n > 0), desk = [...begun.filter((x) => !done(x)), ...all.filter((x) => x.l.n === now && x.n === 0)].slice(0, 3), turn = (i) => setOut((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n })
  const hang = (l, big) => <li key={l.n} className={big ? 'is-now' : ''} data-tone={toneOf(l.n)}><a href={`#/c/${l.n}/2`}><Plate k={picOf(l)} bare /><b>{liveTitle(l.live)}</b><small>{big ? `הכלי של הפרק שאתם בו: ${l.title}` : `${MONEY.includes(l.live) ? 'מחשבון' : 'סימולציה'}, ${chapterName(l.n)}`}</small></a></li>
  return <div className="tk2"><Banner title="ארגז הכלים של היזם" sub="מה שממלאים נשמר, ומצטבר לתיק היזם שלכם." scene="tools" wide have={begun.length} of={all.length} unit="כלים בשימוש">{!find && (desk[0] ? <a className="ac-btn is-go is-small" href={`#/tools/${desk[0].key}`}><Icon n="pen" size={20} /> {desk[0].n ? 'ממשיכים' : 'מתחילים'}: {desk[0].t.title}</a> : mine && <a className="ac-btn is-go is-small" href={`#/c/${mine.n}/2`}><Icon n="play" size={20} /> {liveTitle(mine.live)}</a>)}<button type="button" className="ac-btn is-white is-small" onClick={cx.printFolder}><Icon n="print" size={20} /> הדפסת תיק היזם</button></Banner>
    <label className="ac-search is-wide"><Icon n="find" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש כלי" aria-label="חיפוש כלי" /></label>
    {!find && desk.length > 0 && <section className="tk-d"><h2>{begun.some((x) => !done(x)) ? 'ממשיכים מכאן' : 'מתחילים מכאן'}</h2><ul>{desk.map((x) => <li key={x.key} data-tone={toneOf(x.l.n)}><a href={`#/tools/${x.key}`}><Clip /><b>{x.t.title}</b><small>{x.t.when}</small><Lines x={x} /><em>{x.n ? `ממשיכים, מולאו ${x.n} מתוך ${x.t.n}` : 'מתחילים למלא'}</em></a></li>)}</ul></section>}
    {lives.length > 0 && <section className="tk-l"><header><h2>כלים חיים</h2><p>מזיזים, מנסים, ורואים מיד מה קורה.</p></header><ul>{mine && hang(mine, true)}{plot && <li data-tone="land"><a href="#/plot"><Plate k="plot" bare /><b>המגרש נבנה מולכם</b><small>המחשה, כמה אפשר לבנות</small></a></li>}{rest.map((l) => hang(l))}</ul></section>}
    {hit.length > 0 && <section className="tk-c"><header><h2>{find ? 'דפי עבודה שמצאנו' : 'דפי עבודה'}</h2><p>{find ? plural(hit.length, 'כלי אחד', 'כלים') : 'ארבע מגירות, לפי שלבי העסקה. לוחצים כדי לפתוח.'}</p></header>
      {tracks.map((t, i) => { const x = hit.filter((h) => t.ch.includes(h.l.n)), on = !!find || out.has(i), used = x.filter((h) => h.n > 0).length; return x.length > 0 && <div key={t.title} className={`dw${on ? ' is-out' : ''}`}><h3><button type="button" aria-expanded={on} aria-controls={`dw-${i}`} disabled={!!find} onClick={() => turn(i)}><span className="dw-l"><b>{t.title}</b><small>{plural(x.length, 'כלי אחד', 'כלים')}{used > 0 && `, ${used} בשימוש`}</small></span><span className="dw-h" aria-hidden="true" /><span className="dw-s">{t.sub}</span></button></h3>
        {on && <div className="dw-in" id={`dw-${i}`}>{t.ch.map((n) => { const y = x.filter((h) => h.l.n === n); return y.length > 0 && <div key={n} className="dw-g" data-tone={toneOf(n)}><h4><span>{chapterName(n)}</span> {y[0].l.title}</h4><ul>{y.map((h) => <li key={h.key}><a href={`#/tools/${h.key}`}><Tile k={sheetArt(markOf(h.t.title), h.t.title)} ok={done(h)} size={54} /><span><b>{h.t.title}</b><small>{h.t.when}</small></span>{h.n > 0 && <em className={done(h) ? 'is-full' : ''}><span className="ac-sr">מולאו </span>{done(h) ? 'מלא' : `${h.n} מתוך ${h.t.n}`}</em>}</a></li>)}</ul></div> })}</div>}</div> })}</section>}
    {!hit.length && !lives.length && <div className="tk-0"><b>לא נמצא כלי כזה</b><p>מנסים מילה אחרת, או פותחים אחת מהמגירות.</p><button type="button" className="ac-btn" onClick={() => setQ('')}>לכל הכלים</button></div>}</div>
}
const Clip = () => <span className="clip" aria-hidden="true"><i /></span>
/** The sheet as it really is now: a line for each question, with what the student wrote on it */
const Lines = ({ x }) => <span className="lns" aria-hidden="true">{Array.from({ length: Math.min(x.t.n || 0, 5) }, (_, i) => { const s = String(x.v[i] || '').trim(); return <i key={i} className={s ? 'is-on' : ''}>{s}</i> })}</span>

/** One sheet, on its clipboard, and the way to its neighbours in the drawer */
function One({ cx, x, full, all }) {
  const near = all.filter((y) => y.l.n === x.l.n && y !== x), t = full?.tools[x.i]
  return <div className="tk2"><a className="ac-back" href="#/tools"><Icon n="prev" size={18} /> לארגז הכלים</a><Banner title={x.t.title} sub={x.t.when} scene={sceneOf(x.l.n)}><p><a href={`#/c/${x.l.n}/2`}>{x.l.title}</a></p></Banner>
    {t ? <div className="tk-1" data-tone={toneOf(x.l.n)}><div className="tk-b"><Clip /><Section><p className="tk-n" role="status">{x.n === 0 ? `${x.t.n} שאלות. אפשר להתחיל מכל אחת.` : x.n >= x.t.n ? 'הדף מלא. אפשר לתקן בכל זמן.' : `מולאו ${x.n} מתוך ${x.t.n}`}</p><Tool t={t} value={cx.data.progress.fill?.[x.key]} can={cx.rights.tools} onChange={(v) => cx.save({ fill: { [x.key]: v } })} big /></Section></div>
      {near.length > 0 && <aside className="tk-m"><h2>עוד מאותו פרק</h2><ul>{near.map((y) => <li key={y.key}><a href={`#/tools/${y.key}`}><Tile k={sheetArt(markOf(y.t.title), y.t.title)} size={48} /><span><b>{y.t.title}</b><small>{y.n ? `מולאו ${y.n} מתוך ${y.t.n}` : y.t.when}</small></span></a></li>)}</ul></aside>}</div> : <p role="status">טוען…</p>}</div>
}
