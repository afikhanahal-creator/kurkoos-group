import { money, pct, showDate } from '../lib/format.js'
import { BarTip, moneyRows, stripes } from './BarTip.jsx'

export const LEVEL = { ok: 'בתוך התקציב', near: 'מתקרב לחריגה', over: 'חריגה מהתקציב', idle: 'אין תקציב' }

/* the whole project on one bar: paid, committed, what is left, what is over, and where it is expected to end */
export function BudgetBar({ c, small }) {
  const full = Math.max(c.original, c.used, small ? 0 : c.forecast) || 1,
    w = (n) => `${(Math.max(0, n) / full) * 100}%`,
    inPaid = Math.min(Math.max(0, c.paid), c.original),
    inOpen = Math.min(Math.max(0, c.pending), Math.max(0, c.original - inPaid)),
    over = Math.max(0, c.used - c.original)
  return (
    <BarTip
      lone
      rows={moneyRows({ paid: c.paid, pending: c.pending, budget: c.original, c: ['var(--c)', stripes('var(--c2)')] })}
      foot={c.original > 0 && Math.abs(c.forecast - c.original) > 0.5 ? `תחזית סופית: ${money(c.forecast)}` : ''}
      className={`bbar bbar--${c.level}${small ? ' bbar--s' : ''}`}
      role="img"
      aria-label={`שולמו ${money(c.paid)}, מחויבים ${money(c.pending)}, מתוך ${money(c.original)}${over ? `, חריגה של ${money(over)}` : `, פנויים ${money(c.free)}`}. תחזית סופית ${money(c.forecast)}`}
    >
      <div className="bbar__track" data-k="free">
        {inPaid > 0 && <i className="bbar__paid" data-k="paid" style={{ width: w(inPaid) }}>{!small && inPaid / full > 0.14 && <b className="num">{pct(c.paidPct)}</b>}</i>}
        {inOpen > 0 && <i className="bbar__open" data-k="open" style={{ width: w(inOpen) }}>{!small && inOpen / full > 0.14 && <b className="num">{pct(c.openPct)}</b>}</i>}
        {over > 0 && <i className="bbar__over" data-k="over" style={{ width: w(over) }} />}
      </div>
      {!small && c.original > 0 && (
        <>
          {c.forecast > c.original && <span className="bbar__line" style={{ right: w(c.original) }} />}
          <span className="bbar__end" style={{ right: w(Math.min(c.forecast, full)) }} />
        </>
      )}
    </BarTip>
  )
}

/* a small part keeps its decimal: 2.8% is not 3% when the bar is this short */
const fine = (n) => (n > 0 && n < 10 ? `${Math.round(n * 10) / 10}%` : pct(n))
/* the money and the construction one under the other, on one scale: the same place on both is the same part of the project */
export function Pace({ c, setup }) {
  const max = Math.max(100, c.usedPct),
    at = (n) => `${(Math.min(Math.max(0, n), max) / max) * 100}%`,
    of = (n) => (n / c.original) * 100,
    over = c.used - c.original > 0.5,
    paid = Math.min(c.paid, c.original),
    plan = c.physicalPlan,
    gap = plan === null ? 0 : Math.round(c.physicalDated - plan)
  return (
    <div className="pace">
      {c.original > 0 && (
        <div className="pace__row">
          <p>
            <span>הכסף</span>
            <span className="pace__of num">
              {money(c.used)} מתוך {money(c.original)}
            </span>
            <b className={`num${over ? ' red' : ''}`}>{fine(c.usedPct)}</b>
          </p>
          <BarTip lone title="הכסף" rows={moneyRows({ paid: c.paid, pending: c.pending, budget: c.original })} role="img" aria-label={`הכסף: נוצלו ${money(c.used)} מתוך ${money(c.original)}`}>
            <div className="pace__track" style={{ '--full': at(100) }} data-k="free">
              <i className="pace__paid" data-k="paid" style={{ width: at(of(paid)) }} />
              <i className="pace__open" data-k="open" style={{ width: at(of(Math.min(c.pending, c.original - paid))) }} />
              {over && <i className="pace__over" data-k="over" style={{ width: at(c.usedPct - 100) }} />}
            </div>
          </BarTip>
        </div>
      )}
      <div className="pace__row">
        <p>
          <span>הבנייה</span>
          <span className="pace__of">
            {c.physical === null ? '' : plan === null ? 'אין תאריכים לשלבים' : gap < -1 ? `${-gap}% מאחורי לוח הזמנים` : gap > 1 ? `${gap}% לפני לוח הזמנים` : 'לפי לוח הזמנים'}
          </span>
          {c.physical === null ? setup : <b className="num">{fine(c.physical)}</b>}
        </p>
        <BarTip
          lone={c.physical !== null}
          title="הבנייה"
          rows={
            c.physical === null
              ? []
              : [
                  { k: 'work', t: 'בוצע עד היום', n: fine(c.physical), c: 'var(--work)' },
                  plan !== null && { k: 'plan', t: 'לפי לוח הזמנים, עד היום', n: fine(plan), c: 'var(--navy)' },
                  { k: 'rest', t: 'נשאר לבצע', n: fine(Math.max(0, 100 - c.physical)), c: '#dfeee6' },
                ]
          }
          foot={c.physical === null ? 'עוד לא הוגדרו שלבי בנייה' : plan === null ? '' : gap < -1 ? `${-gap}% מאחורי לוח הזמנים` : gap > 1 ? `${gap}% לפני לוח הזמנים` : 'לפי לוח הזמנים'}
          role="img"
          aria-label={c.physical === null ? 'הבנייה: עוד לא הוגדרו שלבים' : `הבנייה: בוצעו ${fine(c.physical)}${plan !== null ? `, לפי לוח הזמנים ${fine(plan)}` : ''}`}
        >
          <div className="pace__track pace__track--work" style={{ '--full': at(100) }} data-k="rest">
            {c.physical !== null && <i className="pace__work" data-k="work" style={{ width: at(c.physical) }} />}
            {plan !== null && <span className="pace__plan" data-k="plan" style={{ right: at(plan) }} />}
          </div>
        </BarTip>
      </div>
      {(c.pending > 0.5 || plan !== null) && (
        <p className="pace__key">
          {c.pending > 0.5 && c.paid > 0.5 && <span className="key pace--paid">שולם</span>}
          {c.pending > 0.5 && <span className="key pace--open">מחויב, עוד לא שולם</span>}
          {plan !== null && <span className="key pace--plan">איפה היינו אמורים להיות ({fine(plan)})</span>}
        </p>
      )}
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
