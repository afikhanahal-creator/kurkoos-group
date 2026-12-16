import { money, pct, showDate } from '../lib/format.js'

export const LEVEL = { ok: 'בתוך התקציב', near: 'מתקרב לחריגה', over: 'חריגה מהתקציב', idle: 'אין תקציב' }

/* the whole project on one bar: paid, committed, what is left, what is over, and where it is expected to end */
export function BudgetBar({ c, small }) {
  const full = Math.max(c.original, c.used, small ? 0 : c.forecast) || 1,
    w = (n) => `${(Math.max(0, n) / full) * 100}%`,
    inPaid = Math.min(Math.max(0, c.paid), c.original),
    inOpen = Math.min(Math.max(0, c.pending), Math.max(0, c.original - inPaid)),
    over = Math.max(0, c.used - c.original)
  return (
    <div
      className={`bbar bbar--${c.level}${small ? ' bbar--s' : ''}`}
      role="img"
      aria-label={`שולמו ${money(c.paid)}, מחויבים ${money(c.pending)}, מתוך ${money(c.original)}${over ? `, חריגה של ${money(over)}` : `, פנויים ${money(c.free)}`}. תחזית סופית ${money(c.forecast)}`}
    >
      <div className="bbar__track">
        {inPaid > 0 && <i className="bbar__paid" style={{ width: w(inPaid) }}>{!small && inPaid / full > 0.09 && <b className="num">{pct(c.paidPct)}</b>}</i>}
        {inOpen > 0 && <i className="bbar__open" style={{ width: w(inOpen) }}>{!small && inOpen / full > 0.07 && <b className="num">{pct(c.openPct)}</b>}</i>}
        {over > 0 && <i className="bbar__over" style={{ width: w(over) }} />}
      </div>
      {!small && c.original > 0 && (
        <>
          {c.forecast > c.original && <span className="bbar__line" style={{ right: w(c.original) }} title={`התקציב: ${money(c.original)}`} />}
          <span className="bbar__end" style={{ right: w(Math.min(c.forecast, full)) }} title={`תחזית: ${money(c.forecast)}`} />
        </>
      )}
    </div>
  )
}
export function BudgetLegend({ c }) {
  return (
    <div className="legend small">
      <span className={`key key--${c.level}`}>שולם</span>
      <span className={`key key--${c.level} key--open`}>מחויב, עוד לא שולם</span>
      <span className="key key--free">פנוי</span>
      {c.used > c.original && <span className="key key--over">מעל התקציב</span>}
      <span className="key key--end">תחזית לסיום</span>
      {c.forecast > c.original && <span className="key key--line">התקציב</span>}
    </div>
  )
}

/* construction progress is a separate measure, drawn differently on purpose */
export function WorkBar({ c, small }) {
  if (c.physical === null) return null
  return (
    <div className={`wbar${small ? ' wbar--s' : ''}`} role="img" aria-label={`התקדמות הבנייה ${pct(c.physical)}${c.physicalPlan !== null ? `, לפי התכנון ${pct(c.physicalPlan)}` : ''}`}>
      <div className="wbar__track">
        <i style={{ width: `${c.physical}%` }} />
        {c.physicalPlan !== null && <span style={{ right: `${c.physicalPlan}%` }} title={`לפי לוח הזמנים: ${pct(c.physicalPlan)}`} />}
      </div>
    </div>
  )
}
export const lastDate = (p) => (p.end_date ? showDate(p.end_date) : '')

/* horizontal pairs on one scale: the plan above, the money below */
export function PairBars({ rows, label, onPick }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.original, r.used, r.forecast]))
  return (
    <ul className="pairs" aria-label={label}>
      {rows.map((r) => {
        const w = (n) => `${(Math.max(0, n) / max) * 100}%`
        return (
          <li key={r.id}>
            <button onClick={() => onPick?.(r)} title={`תקציב ${money(r.original)}, נוצל ${money(r.used)}, תחזית ${money(r.forecast)}`}>
              <span className="pairs__name">{r.name}</span>
              <span className="pairs__bars">
                <i className="pairs__plan" style={{ width: w(r.original) }} />
                <i className={`pairs__used${r.original > 0 && r.used > r.original + 0.005 ? ' is-over' : ''}`} style={{ width: w(r.used) }} />
              </span>
              <span className="pairs__n num">
                {money(r.used)} <small className="muted">/ {money(r.original)}</small>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
