import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../library/ui.jsx'
import './searchFigures.css'

/* How the numbers of "דירוגים בגוגל" are drawn: the figures that choose the chart, the chart, where the searches stand, and one bar of parts.
   The same four shades mean the same places everywhere: the darker, the closer to the top */
export const num = (n) => (n == null ? '—' : Math.round(n).toLocaleString('he-IL'))
export const pct = (n) => (n == null ? '—' : `${(n * 100).toFixed(1)}%`)
export const pos = (n) => (n == null ? '—' : n.toFixed(1))
export const day = (d) => (d ? d.slice(0, 10).split('-').reverse().map(Number).join('.') : '—')
const bandOf = (v) => (v <= 3 ? 1 : v <= 10 ? 2 : v <= 20 ? 3 : 4)

/* שינוי באחוזים, או במקומות כשמדובר במיקום (שם ירידה במספר היא שיפור) */
export function Change({ cur, prev, position = false }) {
  if (cur == null || prev == null || (!position && !prev)) return null
  const d = position ? prev - cur : (cur - prev) / prev
  if (Math.abs(d) < (position ? 0.1 : 0.005)) return <span className="an-delta an-delta--na">ללא שינוי</span>
  const size = position ? Math.abs(d).toFixed(1) : `${Math.abs(d * 100).toFixed(0)}%`
  return <span className={`an-delta se-ch ${d > 0 ? 'is-good' : 'is-bad'}`}><span className="se-sr">{d > 0 ? 'שיפור של' : 'ירידה של'} </span><Icon n="caret" size={13} />{size}</span>
}
export const Rank = ({ v }) => <span className={`se-rank ${v == null ? 'is-none' : `is-${bandOf(v)}`}`}>{pos(v)}</span>

const METRICS = [
  ['clicks', 'קליקים', num, 'לחצו ונכנסו לאתר'],
  ['impressions', 'חשיפות', num, 'ראו את האתר בתוצאות'],
  ['ctr', 'אחוז הקלקה', pct, 'מתוך מי שראה, כמה לחצו'],
  ['position', 'מיקום ממוצע', pos, 'נמוך יותר הוא טוב יותר'],
]
/* round steps: 0, 5, 10 and never 3.5 clicks */
const ticks = (max, whole) => { const raw = max / 3, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw), step = whole ? Math.max(1, s) : s; return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step) }

export function Trend({ totals, series, prev, words }) {
  const [m, setM] = useState('clicks'), [at, setAt] = useState(null), [W, setW] = useState(0), box = useRef(null), id = useId()
  useEffect(() => { const el = box.current; if (!el) return undefined; const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(el); return () => o.disconnect() }, [])
  const [, label, fmt] = METRICS.find((x) => x[0] === m), flip = m === 'position', n = series.length
  const H = W < 560 ? 230 : 290, L = m === 'impressions' ? 48 : 42, R = 14, T = 16, B = 30
  const vals = [...series, ...prev].map((d) => d[m]).filter((v) => v != null)
  const marks = flip ? [1, ...ticks(Math.max(10, ...vals), true).slice(1)] : ticks(Math.max(m === 'ctr' ? 0.01 : 1, ...vals), m !== 'ctr'), low = marks[0], high = marks.at(-1)
  const x = (i, k) => L + (i / Math.max(1, k - 1)) * (W - L - R), y = (v) => { const f = (v - low) / (high - low); return T + (flip ? f : 1 - f) * (H - T - B) }
  // a day without a value breaks the line, it is never drawn as zero
  const line = (l) => l.reduce((a, d, i) => (d[m] == null ? { s: a.s, on: false } : { s: `${a.s}${a.on ? 'L' : 'M'}${x(i, l.length).toFixed(1)},${y(d[m]).toFixed(1)}`, on: true }), { s: '', on: false }).s
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(W / 120)))), whole = series.every((d) => d[m] != null), last = series[n - 1]
  const move = (e) => { const r = box.current.getBoundingClientRect(), i = Math.round(((e.clientX - r.left - L) / (W - L - R)) * (n - 1)); setAt(i >= 0 && i < n ? i : null) }
  const key = (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); setAt((a) => Math.min(n - 1, Math.max(0, a == null ? n - 1 : a + s))) } else if (e.key === 'Escape') setAt(null) }
  return <section className="se-panel">
    <div className="se-figs" role="group" aria-label="מה להציג בגרף">{METRICS.map(([k, l, f, tip]) => <button key={k} type="button" className={`se-fig${m === k ? ' is-on' : ''}`} aria-pressed={m === k} aria-controls={id} onClick={() => setM(k)}>
      <span>{l}</span><b>{f(totals.cur[k])}</b><Change cur={totals.cur[k]} prev={totals.prev?.[k]} position={k === 'position'} /><small>{tip}</small></button>)}</div>
    <div className="se-plot" id={id}>
      <p className="se-key"><b>{label} לפי יום</b><span className="is-now">התקופה הזו</span>{prev.length > 1 && <span className="is-was">התקופה הקודמת</span>}</p>
      {n < 2 ? <p className="an-empty">אין עדיין מספיק ימים לגרף</p> : <div className="an-hero__plot" ref={box} style={{ minHeight: H }} tabIndex={0} role="group" aria-label={`גרף ${label} לפי יום. חצים ימינה ושמאלה עוברים בין הימים`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} dir="ltr" aria-hidden="true">
          {marks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={flip && v === 10 ? 'se-edge' : 'an-grid'} /><text x={L - 9} y={y(v) + 5} className="an-axis" textAnchor="end">{m === 'ctr' ? `${+(v * 100).toFixed(1)}%` : num(v)}</text></g>)}
          {flip && marks.includes(10) && <text x={W - R} y={y(10) - 7} className="an-axis" textAnchor="end" direction="rtl" style={{ textAnchor: 'start' }}>כאן נגמר העמוד הראשון</text>}
          {series.map((d, i) => i % every === 0 && <text key={d.date} x={x(i, n)} y={H - 8} className="an-axis" textAnchor={i === 0 ? 'start' : 'middle'}>{day(d.date).replace(/\.\d{4}$/, '')}</text>)}
          {whole && !flip && <path d={`${line(series)}L${x(n - 1, n)},${y(low)}L${x(0, n)},${y(low)}Z`} className="an-area" />}
          {prev.length > 1 && <path d={line(prev)} className="an-line--prev" fill="none" />}
          <path d={line(series)} className="an-line" fill="none" />
          {at == null ? last[m] != null && <circle cx={x(n - 1, n)} cy={y(last[m])} r="4.5" className="an-dot--last" /> : <><line x1={x(at, n)} x2={x(at, n)} y1={T} y2={H - B} className="an-cross" />{series[at][m] != null && <circle cx={x(at, n)} cy={y(series[at][m])} r="5" className="an-dot--last" />}</>}
        </svg>}
        {at != null && <div className="an-tip" role="status" style={{ left: `clamp(84px, ${x(at, n)}px, calc(100% - 84px))`, right: 'auto', insetInlineStart: 'auto' }}>
          <b>{day(series[at].date)}</b><span>{label}: <b>{fmt(series[at][m])}</b></span>{prev[at] && <span className="an-tip__prev">בתקופה הקודמת: {fmt(prev[at][m])}</span>}</div>}
      </div>}
      {words && <dl className="se-words" aria-live="polite">{[['מה זה', words[m].what], ['מה זה אומר אצלכם', words[m].now], ['מה עושים עם זה', words[m].act]].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
    </div>
  </section>
}
/** The screen in three sentences, before any number */
export const Brief = ({ lines, onGo }) => <section className="se-brief" aria-label="בקצרה">{lines.map((x) => <p key={x.t}><b>{x.t}</b>{x.s}{x.view && <button type="button" onClick={() => onGo(x.view)}>להמלצות</button>}</p>)}</section>
/** What the shades and the small signs of the tables mean */
export const Key = () => <div className="se-keys"><b>איך קוראים את הטבלאות</b><ul>{[[2, '1 עד 3'], [7, '4 עד 10, עמוד ראשון'], [15, '11 עד 20, עמוד שני'], [30, '21 ומעלה']].map(([v, t]) => <li key={v}><i className={`is-${bandOf(v)}`} aria-hidden="true" />מיקום {t}</li>)}<li><span className="an-delta se-ch is-good"><Icon n="caret" size={13} />2</span> עלה שני מקומות</li></ul><p>חשיפה היא הופעה בתוצאות. קליק הוא כניסה לאתר. "חדש" הוא חיפוש שלא היה בתקופה הקודמת.</p></div>

/** One bar cut into its parts. The words and the numbers are in the list next to it, so the bar itself is silent */
export function Parts({ rows }) { const all = rows.reduce((a, r) => a + r.n, 0); return all > 0 && <div className="se-parts" aria-hidden="true">{rows.map((r) => r.n > 0 && <i key={r.k} className={`is-${r.tone}`} style={{ flexGrow: r.n }} />)}</div> }

const BANDS = [['top', 'מקומות 1 עד 3'], ['first', 'המשך העמוד הראשון, 4 עד 10'], ['second', 'עמוד שני, 11 עד 20'], ['far', 'רחוק יותר']]
export function Bands({ bands }) {
  const all = BANDS.reduce((a, [k]) => a + bands.cur[k], 0)
  return <><p className="se-lead"><b>{num(bands.cur.top + bands.cur.first)}</b> מתוך {num(all)} חיפושים בעמוד הראשון</p>
    <Parts rows={BANDS.map(([k], i) => ({ k, n: bands.cur[k], tone: i + 1 }))} />
    <ul className="se-legend">{BANDS.map(([k, t], i) => <li key={k}><i className={`is-${i + 1}`} aria-hidden="true" /><span>{t}</span><b>{num(bands.cur[k])}</b><small>{bands.prev ? `היו ${num(bands.prev[k])}` : ''}</small></li>)}</ul></>
}
export function Split({ split }) {
  const S = [['service', 'חיפשו שירות', 'בניית וילה, פיקוח בנייה', 1], ['brand', 'חיפשו את השם', 'קורקוס, ראיתה', 3]], all = split.service.cur.clicks + split.brand.cur.clicks
  return <>{all > 0 && <p className="se-lead"><b>{Math.round((split.service.cur.clicks / all) * 100)}%</b> מהקליקים הגיעו ממי שחיפש שירות</p>}
    <Parts rows={S.map(([k, , , tone]) => ({ k, n: split[k].cur.clicks, tone }))} />
    <ul className="se-legend is-two">{S.map(([k, t, eg, tone]) => { const v = split[k]; return <li key={k}><i className={`is-${tone}`} aria-hidden="true" /><span>{t}<small>{eg}</small></span><b>{num(v.cur.clicks)} קליקים</b><small>{v.prev && <Change cur={v.cur.clicks} prev={v.prev.clicks} />} {num(v.cur.impressions)} חשיפות{v.cur.impressions > 0 && `, מיקום ${pos(v.cur.position)}`}</small></li> })}</ul></>
}
export const Loading = () => <div className="an se-load" role="status"><span className="se-sr">טוען דירוגים מגוגל</span><i /><i className="is-tall" /><div><i /><i /></div></div>
