import { useEffect, useState } from 'react'
import { PrintButton } from './components/PrintButton.jsx'
import { HealthTag, Money, Ruler } from './components/Ui.jsx'
import { moneyExact, pct, showDate } from './lib/format.js'

/* The read-only report behind /b/<token>. The server (server/budget.js) sends only what is shown here. */
export default function SharedPage({ token }) {
  const [report, setReport] = useState(undefined)
  useEffect(() => {
    fetch(`/api/budget?action=share&token=${encodeURIComponent(token)}`, { cache: 'no-store' }).then(
      async (r) => setReport(r.ok ? await r.json() : r.status === 404 ? null : 'error'),
      () => setReport('error'),
    )
  }, [token])
  const logo = <img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" style={{ height: 46, width: 'auto' }} />
  if (report === undefined)
    return (
      <main className="report" role="status" aria-label="טוען">
        {logo}
        <div className="skeleton" />
        <div className="skeleton" />
      </main>
    )
  if (report === 'error')
    return (
      <main className="report">
        {logo}
        <h1>הדוח לא נטען</h1>
        <p>בדקו את החיבור וטענו את הדף מחדש.</p>
      </main>
    )
  if (!report)
    return (
      <main className="report">
        {logo}
        <h1>הקישור לא פעיל</h1>
        <p>תוקף הקישור הסתיים או שהוא בוטל. בקשו קישור חדש ממי ששלח אותו.</p>
      </main>
    )
  const { project: p, stats: s, payments, today } = report
  return (
    <main className="report">
      <header className="head" style={{ margin: 0 }}>
        <div className="stack stack--s">
          {logo}
          <div>
            <h1>{p.name}</h1>
            <p className="muted">
              {p.address && `${p.address}. `}מצב התקציב ל-{showDate(today)}
            </p>
          </div>
        </div>
        <PrintButton />
      </header>
      <section className={`hero${s.timePct !== null ? ' hero--time' : ''}`}>
        <p className="hero__say">
          {s.left < 0 ? (
            <span className="red">
              חריגה של <Money n={-s.left} />
            </span>
          ) : (
            <>
              נשארו <Money n={s.left} />
            </>
          )}
        </p>
        <div className="stack stack--s">
          <Ruler budget={s.budget} paid={s.paid} pending={s.pending} time={s.timePct} />
          <div className="legend small">
            <span className="key">שולם</span>
            <span className="key key--pending">ממתין לתשלום</span>
            <span className="key key--left">נשאר</span>
          </div>
        </div>
        <dl className="facts">
          <div>
            <dt>תקציב {p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ'}</dt>
            <dd>
              <Money n={s.budget} />
            </dd>
          </div>
          <div>
            <dt>שולם</dt>
            <dd>
              <Money n={s.paid} />
            </dd>
          </div>
          <div>
            <dt>ממתין לתשלום</dt>
            <dd>
              <Money n={s.pending} />
            </dd>
          </div>
          <div>
            <dt>מע״מ</dt>
            <dd>
              <Money n={s.vat} />
            </dd>
          </div>
          <div>
            <dt>הוצאות כולל מע״מ</dt>
            <dd>
              <Money n={s.gross} />
            </dd>
          </div>
          <div>
            <dt>ניצול</dt>
            <dd>{pct(s.usedPct)}</dd>
          </div>
          {s.contingency > 0 && (
            <div>
              <dt>בצ״מ</dt>
              <dd>
                <Money n={s.contingency} />
              </dd>
            </div>
          )}
        </dl>
      </section>
      {s.groups.map((g) => (
        <section key={g.name} className="sheet">
          <div className="sheet__head">
            <h2>{g.name}</h2>
            <span className="num">{moneyExact(Math.round(g.used))}</span>
          </div>
          <table className="table cards">
            <thead>
              <tr>
                <th>קטגוריה</th>
                <th className="n">תקציב</th>
                <th className="n">שולם</th>
                <th className="n">ממתין</th>
                <th className="n">נשאר</th>
                <th className="n">מע״מ</th>
                <th className="n">כולל מע״מ</th>
                <th>מצב</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.name}</b>
                  </td>
                  <td className="n end" data-l="תקציב">
                    <Money n={r.planned} />
                  </td>
                  <td className="n" data-l="שולם">
                    <Money n={r.paid} />
                  </td>
                  <td className="n end" data-l="ממתין">
                    <Money n={r.pending} />
                  </td>
                  <td className="n" data-l="נשאר">
                    {r.planned > 0 && <Money n={r.left} sign />}
                  </td>
                  <td className="n end" data-l="מע״מ">
                    <Money n={r.vat} />
                  </td>
                  <td className="n" data-l="כולל מע״מ">
                    <Money n={r.gross} />
                  </td>
                  <td className="end">
                    <HealthTag h={r.health} p={r.pct} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {payments.length > 0 && (
        <section className="sheet">
          <div className="sheet__head">
            <h2>תשלומים</h2>
          </div>
          <table className="table cards">
            <thead>
              <tr>
                <th>תאריך</th>
                <th>קטגוריה</th>
                <th>ספק</th>
                <th className="n">לפני מע״מ</th>
                <th className="n">מע״מ</th>
                <th className="n">סה״כ</th>
                <th>מצב</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((e, i) => (
                <tr key={i}>
                  <td className="num">{showDate(e.date)}</td>
                  <td className="end">{e.category}</td>
                  <td>{e.supplier}</td>
                  <td className="n num" data-l="לפני מע״מ">
                    {moneyExact(e.net)}
                  </td>
                  <td className="n num end" data-l="מע״מ">
                    {moneyExact(e.vat)}
                  </td>
                  <td className="n num strong" data-l="סה״כ">
                    {moneyExact(e.gross)}
                  </td>
                  <td className="end">
                    {e.status === 'paid' ? <span className="tag tag--paid">שולם</span> : <span className="tag tag--near">{e.approval === 'waiting' ? 'ממתין לאישור' : 'ממתין'}{e.due_date && `, ${showDate(e.due_date)}`}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="muted small">קבוצת קורקוס. הדוח לצפייה בלבד ומתעדכן אוטומטית.</p>
    </main>
  )
}
