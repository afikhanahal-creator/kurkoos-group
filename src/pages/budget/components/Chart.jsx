import { useEffect, useRef, useState } from 'react'
import { money, monthName } from '../lib/format.js'

const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)))
const nice = (n) => {
  const p = 10 ** Math.floor(Math.log10(n || 1))
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= n)
}

/* Time runs from right to left, like the text and the ruler. One measure, one axis. */
export function MonthChart({ data, kind, budget, now, onPick }) {
  const box = useRef(null),
    [w, setW] = useState(640),
    [at, setAt] = useState(null)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)))
    o.observe(box.current)
    return () => o.disconnect()
  }, [])
  const H = 230,
    top = 14,
    bottom = 28,
    side = 46,
    plot = w - side,
    value = (d) => Math.max(0, kind === 'bars' ? d.total : d.running)
  const max = nice(Math.max(...data.map(value), kind === 'line' ? (budget ?? 0) : 0, 1)),
    step = plot / data.length
  const x = (i) => w - step * (i + 0.5),
    y = (n) => top + (H - top - bottom) * (1 - n / max),
    base = y(0)
  const every = Math.ceil(54 / step),
    bar = Math.min(28, step * 0.62),
    d = at === null ? null : data[at]
  return (
    <div className="chart" ref={box} onPointerLeave={() => setAt(null)}>
      <svg
        viewBox={`0 0 ${w} ${H}`}
        role="img"
        aria-label={`${kind === 'bars' ? 'הוצאות לפי חודש' : 'הוצאות מצטברות מול התקציב'}: ${data.map((m) => `${monthName(m.month)} ${money(value(m))}`).join(', ')}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.floor((w - ((e.clientX - r.left) / r.width) * w) / step)
          setAt(i >= 0 && i < data.length ? i : null)
        }}
        style={onPick ? { cursor: 'pointer' } : undefined}
        onClick={() => at !== null && onPick?.(data[at].month)}
      >
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={side} x2={w} y1={y(max * k)} y2={y(max * k)} stroke="var(--line)" />
            <text x={side - 8} y={y(max * k) + 4} textAnchor="end">
              {short(max * k)}
            </text>
          </g>
        ))}
        {kind === 'bars' ? (
          data.map((m, i) => {
            const t = y(value(m)),
              h = base - t,
              r = Math.min(4, h)
            return (
              h > 0.5 && (
                <path
                  key={m.month}
                  fill={m.month > now ? 'var(--mist)' : 'var(--teal-2)'}
                  opacity={at === null || at === i ? 1 : 0.55}
                  d={`M${x(i) - bar / 2},${base}V${t + r}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}V${base}Z`}
                />
              )
            )
          })
        ) : (
          <>
            <path d={`M${x(0)},${base}${data.map((m, i) => `L${x(i)},${y(value(m))}`).join('')}L${x(data.length - 1)},${base}Z`} fill="var(--teal-2)" opacity=".1" />
            <polyline
              points={data.map((m, i) => `${x(i)},${y(value(m))}`).join(' ')}
              fill="none"
              stroke="var(--teal-2)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {data.length === 1 && <circle cx={x(0)} cy={y(value(data[0]))} r="4" fill="var(--teal-2)" />}
            {!!budget && (
              <>
                <line x1={side} x2={w} y1={y(budget)} y2={y(budget)} stroke="var(--navy)" strokeDasharray="5 4" />
                <text x={side + 4} y={y(budget) - 5} textAnchor="end" style={{ fill: 'var(--navy)', direction: 'rtl' }}>
                  תקציב {`\u2066${short(budget)}\u2069`}
                </text>
              </>
            )}
            {at !== null && (
              <>
                <line x1={x(at)} x2={x(at)} y1={top} y2={base} stroke="var(--line-2)" />
                <circle cx={x(at)} cy={y(value(data[at]))} r="5" fill="var(--teal-2)" stroke="#fff" strokeWidth="2" />
              </>
            )}
          </>
        )}
        {data.map(
          (m, i) =>
            i % every === 0 && (
              <text key={m.month} x={x(i)} y={H - 8} textAnchor="middle">
                {monthName(m.month)}
              </text>
            ),
        )}
      </svg>
      {d && (
        <div className="tip" style={{ left: Math.min(w - 70, Math.max(70, x(at))) }}>
          {monthName(d.month, true)}
          <b className="num">{money(value(d))}</b>
        </div>
      )}
    </div>
  )
}

const LINES = [
  ['actual', 'שולם בפועל', 'var(--teal-2)', ''],
  ['plan', 'תקציב מתוכנן', 'var(--navy)', '2 5'],
  ['forecast', 'תחזית', '#b5560b', '8 5'],
]
/* what was paid, what was planned for the same day, and where it is going. One measure, one axis */
export function CurveChart({ rows, original, lines = LINES, name = (r, long) => monthName(r.month, long), today, area, label = 'הוצאות מצטברות לאורך זמן' }) {
  const box = useRef(null),
    [w, setW] = useState(640),
    [at, setAt] = useState(null)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)))
    o.observe(box.current)
    return () => o.disconnect()
  }, [])
  const H = 280,
    top = 18,
    bottom = 28,
    side = 46,
    step = (w - side) / rows.length,
    max = nice(Math.max(original || 0, 1, ...rows.flatMap((r) => lines.map(([k]) => r[k]).filter((x) => x !== null)))),
    x = (i) => w - step * (i + 0.5),
    y = (n) => top + (H - top - bottom) * (1 - Math.max(0, n) / max),
    every = Math.ceil(58 / step),
    d = at === null ? null : rows[at],
    now = today ? rows.findIndex((r) => r.at === today) : -1,
    used = lines.filter(([k]) => rows.some((r) => r[k] !== null))
  return (
    <div className="chart" ref={box} onPointerLeave={() => setAt(null)}>
      <div className="legend small" style={{ marginBottom: 8 }}>
        {used.map(([k, t, c, dash]) => (
          <span key={k} className="lkey">
            <svg width="26" height="8" aria-hidden>
              <line x1="0" x2="26" y1="4" y2="4" stroke={c} strokeWidth="2.5" strokeDasharray={dash} />
            </svg>
            {t}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${w} ${H}`}
        role="img"
        aria-label={`${label}: ${used.map(([k, text]) => `${text} ${money(rows.findLast((r) => r[k] !== null)[k])}`).join(', ')}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            i = Math.floor((w - ((e.clientX - r.left) / r.width) * w) / step)
          setAt(i >= 0 && i < rows.length ? i : null)
        }}
      >
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={side} x2={w} y1={y(max * k)} y2={y(max * k)} stroke="var(--line)" />
            <text x={side - 8} y={y(max * k) + 4} textAnchor="end">
              {short(max * k)}
            </text>
          </g>
        ))}
        {area && rows.some((r) => r[area] !== null) && (
          <path className="chart__area" d={`M${x(0)},${y(0)}${rows.map((r, i) => (r[area] === null ? '' : `L${x(i)},${y(r[area])}`)).join('')}L${x(rows.findLastIndex((r) => r[area] !== null))},${y(0)}Z`} fill={lines.find(([k]) => k === area)[2]} opacity=".12" />
        )}
        {now >= 0 && now < rows.length - 1 && (
          <>
            <line x1={x(now)} x2={x(now)} y1={top - 6} y2={y(0)} stroke="var(--line-2)" strokeDasharray="3 3" />
            <text x={x(now)} y={top - 8} textAnchor="middle">
              היום
            </text>
          </>
        )}
        {used.map(([k, , c, dash]) => {
          const pts = rows.map((r, i) => (r[k] === null ? null : `${x(i)},${y(r[k])}`)).filter(Boolean)
          return pts.length === 1 ? (
            <circle key={k} cx={pts[0].split(',')[0]} cy={pts[0].split(',')[1]} r="4" fill={c} />
          ) : (
            <polyline key={k} points={pts.join(' ')} fill="none" stroke={c} strokeWidth={dash ? 2.5 : 3} strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round" />
          )
        })}
        {d && <line x1={x(at)} x2={x(at)} y1={top} y2={y(0)} stroke="var(--line-2)" />}
        {d && used.map(([k, , c]) => d[k] !== null && <circle key={k} cx={x(at)} cy={y(d[k])} r="5" fill={c} stroke="#fff" strokeWidth="2" />)}
        {rows.map((r, i) => i % every === 0 && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle">
            {name(r)}
          </text>
        ))}
      </svg>
      {d && (
        <div className="tip" style={{ left: Math.min(w - 110, Math.max(110, x(at))) }}>
          {name(d, true)}
          {used.map(([k, t]) => d[k] !== null && (
            <div key={k}>
              {t} <b className="num" style={{ display: 'inline' }}>{money(d[k])}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const CASH = [
  ['paid', 'שולם', '#1a7fb0'],
  ['open', 'לתשלום', 'var(--navy)'],
  ['waiting', 'לאישור', '#c9740f'],
  ['expected', 'צפוי, עוד לא נרשם', '#b9d3df'],
]
/* one bar a month, made of what it is made of. A heavy month is marked in words, not only in colour */
export function CashChart({ rows, onPick }) {
  const box = useRef(null),
    [w, setW] = useState(640),
    [at, setAt] = useState(null)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)))
    o.observe(box.current)
    return () => o.disconnect()
  }, [])
  const H = 260,
    top = 26,
    bottom = 28,
    side = 46,
    step = (w - side) / rows.length,
    max = nice(Math.max(1, ...rows.map((r) => r.total))),
    x = (i) => w - step * (i + 0.5),
    y = (n) => top + (H - top - bottom) * (1 - n / max),
    bar = Math.min(44, step * 0.62),
    every = Math.ceil(52 / step),
    here = Math.max(0, rows.findIndex((r) => r.now)),
    used = CASH.filter(([k]) => rows.some((r) => r[k] > 0)),
    d = at === null ? null : rows[at]
  return (
    <div className="chart" ref={box} onPointerLeave={() => setAt(null)}>
      <div className="legend small" style={{ marginBottom: 8 }}>
        {used.map(([k, t, c]) => (
          <span key={k} className="key" style={{ '--k': c }}>
            {t}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${w} ${H}`}
        role="img"
        aria-label={`תזרים חודשי: ${rows.map((r) => `${monthName(r.month)} ${money(r.total)}${r.heavy ? ', חודש עמוס' : ''}`).join('. ')}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            i = Math.floor((w - ((e.clientX - r.left) / r.width) * w) / step)
          setAt(i >= 0 && i < rows.length ? i : null)
        }}
        style={onPick ? { cursor: 'pointer' } : undefined}
        onClick={() => at !== null && onPick?.(rows[at].month)}
      >
        {[0, 0.5, 1].map((k) => (
          <g key={k}>
            <line x1={side} x2={w} y1={y(max * k)} y2={y(max * k)} stroke="var(--line)" />
            <text x={side - 8} y={y(max * k) + 4} textAnchor="end">
              {short(max * k)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          let sum = 0
          const parts = CASH.filter(([k]) => r[k] > 0)
          return (
            <g key={r.month} opacity={at === null || at === i ? 1 : 0.5}>
              {r.now && <rect x={x(i) - step / 2 + 2} y={top - 22} width={step - 4} height={H - top - bottom + 22} rx="10" fill="var(--mist-2)" opacity=".7" />}
              {parts.map(([k, , c], j) => {
                const bottomY = y(sum) - (j ? 2 : 0)
                sum += r[k]
                const t = y(sum),
                  h = Math.max(1, bottomY - t),
                  q = j === parts.length - 1 ? Math.min(6, h) : 0
                return <path key={k} fill={c} d={`M${x(i) - bar / 2},${bottomY}V${t + q}q0,${-q} ${q},${-q}h${bar - 2 * q}q${q},0 ${q},${q}V${bottomY}Z`} />
              })}
              {r.heavy && (
                <text x={x(i)} y={y(r.total) - 7} textAnchor="middle" className="chart__heavy">
                  עמוס
                </text>
              )}
            </g>
          )
        })}
        {/* counted from this month, so its label never sits on a neighbour */}
        {rows.map((r, i) => (i - here) % every === 0 && (
          <text key={r.month} x={x(i)} y={H - 8} textAnchor="middle" style={r.now ? { fontWeight: 800, fill: 'var(--navy)' } : undefined}>
            {r.now ? 'החודש' : monthName(r.month)}
          </text>
        ))}
      </svg>
      {d && (
        <div className="tip" style={{ left: Math.min(w - 110, Math.max(110, x(at))) }}>
          {monthName(d.month, true)}
          {used.map(([k, t]) => d[k] > 0 && (
            <div key={k}>
              {t} <b className="num" style={{ display: 'inline' }}>{money(d[k])}</b>
            </div>
          ))}
          {!d.total && <div>אין תשלומים</div>}
        </div>
      )}
    </div>
  )
}

const RING = ['#1a7fb0', '#e08a1e', '#6a55c8', '#1fa37a', '#b5562b', '#3f74d6']
/* the six biggest categories and the rest together */
export function Donut({ rows, onPick }) {
  const [at, setAt] = useState(null),
    list = rows.filter((r) => r.used > 0).sort((a, b) => b.used - a.used),
    total = list.reduce((s, r) => s + r.used, 0),
    rest = list.slice(6).reduce((s, r) => s + r.used, 0)
  const parts = [...list.slice(0, 6).map((r, i) => ({ ...r, color: RING[i] })), ...(rest ? [{ id: '', name: `עוד ${list.length - 6} קטגוריות`, used: rest, color: '#7d8998' }] : [])],
    round = 2 * Math.PI * 70
  let start = 0
  if (!total) return <p className="muted">עוד אין הוצאות.</p>
  const on = parts.find((p) => p.id === at)
  return (
    <div className="ring">
      <svg viewBox="0 0 180 180" role="img" aria-label={parts.map((p) => `${p.name} ${Math.round((p.used / total) * 100)}%`).join(', ')}>
        <g transform="rotate(-90 90 90)">
          {parts.map((p) => {
            const len = (p.used / total) * round,
              off = -start
            start += len
            return <circle key={p.id} cx="90" cy="90" r="70" fill="none" stroke={p.color} strokeWidth={at === p.id ? 28 : 22} strokeDasharray={`${Math.max(1, len - (parts.length > 1 ? 2 : 0))} ${round}`} strokeDashoffset={off} onPointerEnter={() => setAt(p.id)} onPointerLeave={() => setAt(null)} />
          })}
        </g>
        <text x="90" y="88" textAnchor="middle" style={{ fontSize: 19, fontWeight: 800, fill: 'var(--navy)' }}>
          {money(on ? on.used : total)}
        </text>
        <text x="90" y="108" textAnchor="middle" style={{ direction: 'rtl' }}>
          {on ? `${Math.round((on.used / total) * 100)}% מההוצאות` : 'סה״כ'}
        </text>
      </svg>
      <ul>
        {parts.map((p) => (
          <li key={p.id} onPointerEnter={() => setAt(p.id)} onPointerLeave={() => setAt(null)}>
            <button disabled={!p.id} onClick={() => onPick(p)}>
              <i style={{ background: p.color }} />
              <span className="grow">{p.name}</span>
              <span className="num">{Math.round((p.used / total) * 100)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
