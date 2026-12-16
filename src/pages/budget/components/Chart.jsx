import { useEffect, useRef, useState } from 'react'
import { money, monthName } from '../lib/format.js'

const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)))
const nice = (n) => {
  const p = 10 ** Math.floor(Math.log10(n || 1))
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= n)
}

/* Time runs from right to left, like the text and the ruler. One measure, one axis. */
export function MonthChart({ data, kind, budget, now }) {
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
