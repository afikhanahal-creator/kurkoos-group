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
  ['clicks', 'קליקים', num],
  ['impressions', 'חשיפות', num],
  ['ctr', 'אחוז הקלקה', pct],
  ['position', 'מיקום ממוצע', pos],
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
    <div className="se-figs" role="group" aria-label="מה להציג בגרף">{METRICS.map(([k, l, f]) => <button key={k} type="button" className={`se-fig${m === k ? ' is-on' : ''}`} aria-pressed={m === k} aria-controls={id} onClick={() => setM(k)}>
      <span>{l}</span><b>{f(totals.cur[k])}</b><small><Change cur={totals.cur[k]} prev={totals.prev?.[k]} position={k === 'position'} />{totals.prev?.[k] != null && <> לעומת {f(totals.prev[k])}</>}</small></button>)}</div>
    <div className={`se-plot${words ? ' has-words' : ''}`} id={id}><div>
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
      </div>{words && <dl className="se-words" aria-live="polite">{[['מה זה', words[m].what], ['מה זה אומר אצלכם', words[m].now], ['מה עושים עם זה', words[m].act]].map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
    </div>
  </section>
}
/** The screen in a few words, before any number: what holds it back is the headline, because that is what is decided here */
export function Brief({ lines, onGo }) {
  const head = lines.find((x) => x.t === 'מה עוצר') || lines[0], rest = lines.filter((x) => x !== head), go = rest.find((x) => x.view)
  return <section className="se-brief" aria-label="בקצרה"><h4>{head.s.replace(/\.$/, '')}</h4><p>{rest.map((x) => x.s).join(' ')}</p>{go && <button type="button" className="se-btn" onClick={() => onGo(go.view)}>מה כדאי לעשות עכשיו</button>}</section>
}
/** What the shades and the small signs of the tables mean */
export const Key = () => <div className="se-keys"><b>איך קוראים את הטבלאות</b><ul>{[[2, '1 עד 3'], [7, '4 עד 10, עמוד ראשון'], [15, '11 עד 20, עמוד שני'], [30, '21 ומעלה']].map(([v, t]) => <li key={v}><i className={`is-${bandOf(v)}`} aria-hidden="true" />מיקום {t}</li>)}<li><span className="an-delta se-ch is-good"><Icon n="caret" size={13} />2</span> עלה שני מקומות</li></ul><p>חשיפה היא הופעה בתוצאות. קליק הוא כניסה לאתר. "חדש" הוא חיפוש שלא היה בתקופה הקודמת.</p></div>

/** One bar cut into its parts. The words and the numbers are in the list next to it, so the bar itself is silent */
export function Parts({ rows }) { const all = rows.reduce((a, r) => a + r.n, 0); return all > 0 && <div className="se-parts" aria-hidden="true">{rows.map((r) => r.n > 0 && <i key={r.k} className={`is-${r.tone}`} style={{ flexGrow: r.n }} />)}</div> }

const BANDS = [['top', 'מקומות 1 עד 3'], ['first', '4 עד 10, עמוד ראשון'], ['second', '11 עד 20, עמוד שני'], ['far', '21 ומעלה']]
/* The moment of the screen: every search stands on one scale rule by its place in Google, the first on the right. A mark is one search while they can be counted,
   and a solid column when there are too many. What is just past the first page is pointed at, because that is where the next work is */
export function Ruler({ bands, queries }) {
  const P = bands.places, [W, setW] = useState(0), [at, setAt] = useState(null), box = useRef(null)
  useEffect(() => { const el = box.current; if (!el) return undefined; const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(el); return () => o.disconnect() }, [])
  const small = W < 560, N = small ? 31 : 41, V = small ? [...P.slice(0, 30), P.slice(30).reduce((a, b) => a + b, 0)] : P, body = V.slice(0, N - 1), max = Math.max(4, ...body), c = W / N, unit = Math.min(small ? 14 : 20, (small ? 150 : 190) / max), H = Math.round(max * unit), marks = unit >= 7
  const near = P.slice(10, 15).reduce((a, b) => a + b, 0), x = (i) => W - (i + 1) * c, tone = (i) => (i < 3 ? 1 : i < 10 ? 2 : i < 20 ? 3 : 4), h = (n) => Math.min(H, n * unit), top = 44, base = top + H, bracket = base - Math.max(...P.slice(10, 15).map(h), 0) - 14
  const names = at == null ? [] : queries.filter((q) => { const k = Math.min(N, Math.max(1, Math.ceil(q.position))); return k === at + 1 }).slice(0, 4)
  const find = (e) => { const r = box.current.getBoundingClientRect(), i = Math.floor((r.right - e.clientX) / c); setAt(i >= 0 && i < N ? i : null) }
  const key = (e) => { const s = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (s) { e.preventDefault(); setAt((a) => Math.min(N - 1, Math.max(0, a == null ? 0 : a + s))) } else if (e.key === 'Escape') setAt(null) }
  return <div className="se-rule" ref={box} style={{ minHeight: base + 52 }} tabIndex={0} role="group" aria-label="סרגל המקומות בגוגל. חצים עוברים בין המקומות" onPointerMove={find} onPointerDown={find} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
    {W > 0 && <svg width={W} height={base + 52} dir="ltr" aria-hidden="true">
      {at != null && <rect x={x(at)} y={top - 8} width={c} height={H + 8} className="se-rule__on" />}
      {V.map((n, i) => n > 0 && (marks && i < N - 1 ? Array.from({ length: n }, (_, k) => <rect key={`${i}-${k}`} x={x(i) + 1.5} y={base - (k + 1) * unit + 1} width={Math.max(2, c - 3)} height={unit - 2} className={`is-${tone(i)}`} />) : <rect key={i} x={x(i) + 1.5} y={base - h(n)} width={Math.max(2, c - 3)} height={h(n)} className={`is-${tone(i)}`} />))}
      {V[N - 1] > 0 && <text x={1} y={base - h(V[N - 1]) - 7} direction="ltr" textAnchor="start" className="an-axis">{num(V[N - 1])}</text>}
      {V[N - 1] * unit > H && <path d={`M0 ${base - H / 2 + 6}L${c} ${base - H / 2 - 2}`} className="se-rule__cut" />}
      {near > 0 && at == null && <g className="se-rule__near"><path d={`M${x(14) + 2},${bracket + 7}v-7H${x(10) + c - 2}v7`} /><text x={x(14) + 2} y={bracket - 10} direction="rtl" textAnchor="end">{near === 1 ? 'חיפוש אחד' : `${num(near)} חיפושים`} במרחק נגיעה</text></g>}
      {[0, 1, 2, 3].filter((k) => k * 10 < N - 1).map((k) => <rect key={k} x={x(k * 10 + 9)} y={base} width={c * 10} height="8" className={k % 2 ? 'se-rule__b' : 'se-rule__a'} />)}
      <rect x={x(N - 2)} y={base} width={c * (N - 1)} height="8" className="se-rule__f" />
      {[1, 10, 20, 30].filter((n) => n < N - 1).map((n) => <text key={n} x={x(n - 1) + c / 2} y={base + 27} textAnchor="middle" className="an-axis">{n}</text>)}
      <text x={2} y={base + 27} direction="ltr" textAnchor="start" className="an-axis">{N - 1}+</text>
      {['עמוד ראשון', 'עמוד שני', 'עמוד שלישי', 'עמוד רביעי'].map((t, k) => k * 10 < N - 1 && <text key={t} x={x(k * 10 + 4)} y={base + 47} textAnchor="middle" direction="rtl" className="se-rule__p">{t}</text>)}
    </svg>}
    {at != null && <div className="an-tip" role="status" style={{ left: `clamp(110px, ${x(at) + c / 2}px, calc(100% - 110px))`, right: 'auto', insetInlineStart: 'auto' }}><b>{at === N - 1 ? `אחרי מקום ${N - 1}` : `מקום ${at + 1}`}: {V[at] === 0 ? 'אין חיפושים' : V[at] === 1 ? 'חיפוש אחד' : `${num(V[at])} חיפושים`}</b>{names.map((q) => <bdi key={q.key}>{q.key}</bdi>)}{names.length > 0 && V[at] > names.length && <span className="an-tip__prev">ועוד {num(V[at] - names.length)}</span>}</div>}
  </div>
}
export const Legend = ({ bands }) => <ul className="se-four">{BANDS.map(([k, t], i) => <li key={k}><i className={`is-${i + 1}`} aria-hidden="true" /><b>{num(bands.cur[k])}</b><span>{t}</span>{bands.prev && <small>לעומת {num(bands.prev[k])}</small>}</li>)}</ul>
export function Split({ split }) {
  const S = [['service', 'חיפשו שירות', 'בניית וילה, פיקוח בנייה', 1], ['brand', 'חיפשו את השם', 'קורקוס, ראיתה', 3]], all = split.service.cur.clicks + split.brand.cur.clicks
  return <>{all > 0 && <p className="se-lead"><b>{Math.round((split.service.cur.clicks / all) * 100)}%</b> מהקליקים הגיעו ממי שחיפש שירות</p>}
    <Parts rows={S.map(([k, , , tone]) => ({ k, n: split[k].cur.clicks, tone }))} />
    <ul className="se-legend is-two">{S.map(([k, t, eg, tone]) => { const v = split[k]; return <li key={k}><i className={`is-${tone}`} aria-hidden="true" /><span>{t}<small>{eg}</small></span><b>{num(v.cur.clicks)} קליקים</b><small>{v.prev && <Change cur={v.cur.clicks} prev={v.prev.clicks} />} {num(v.cur.impressions)} חשיפות{v.cur.impressions > 0 && `, מיקום ${pos(v.cur.position)}`}</small></li> })}</ul></>
}
export const Loading = () => <div className="an se-load" role="status"><span className="se-sr">טוען דירוגים מגוגל</span><i /><i className="is-tall" /><div><i /><i /></div></div>
