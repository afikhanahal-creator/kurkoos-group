import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { basis, round2 } from '../lib/calc.js'
import { curve } from '../lib/control.js'
import { money, pct } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { PairBars } from './Bars.jsx'
import { CurveChart, Donut, MonthChart } from './Chart.jsx'
import { Inline, useQuick } from './Inline.jsx'
import { HealthTag, Money } from './Ui.jsx'

/* the forecast, what it is made of, and the place to correct it */
export function ForecastTab({ project: p, c, onEdit }) {
  const { db, today, add } = useStore(),
    quick = useQuick(),
    navigate = useNavigate(),
    value = basis(p),
    line = useMemo(() => curve(c, p, value, today), [c, p, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = (q) => navigate(`/projects/${p.id}?tab=expenses&${q}`)
  /* the manager types what is still missing; the expected final cost is what is kept, so a new expense does not count twice */
  const setProject = (remaining) => void quick('bud_projects', p, { final_cost: remaining === null ? null : round2(c.registered + remaining) }, remaining === null ? 'התחזית חזרה לחישוב לפי קטגוריות' : 'האומדן עודכן')
  const setRow = (r, remaining) => {
    const final_cost = remaining === null ? null : round2(r.registered + remaining),
      old = db.bud_controls.find((x) => x.project_id === p.id && x.category_id === r.id)
    if (old) void quick('bud_controls', old, { final_cost }, `האומדן של ${r.name} עודכן`)
    else void add('bud_controls', [{ id: newId(), project_id: p.id, category_id: r.id, final_cost, near_pct: null, note: '', created_at: stamp() }], `האומדן של ${r.name} נשמר`)
  }
  const parts = [
    ['שולם', c.paid, 'paid'],
    ['מחויב, עוד לא שולם', c.pending, 'open'],
    ...(c.waiting ? [['ממתין לאישור', c.waiting, 'wait']] : []),
    ['צפוי להמשך', c.remaining, 'rest'],
  ]
  const full = Math.max(c.forecast, c.original, 1),
    { low, mid, high, lowPct, highPct } = c.scenarios,
    diff = (n) => round2(n - c.original)
  const rows = c.rows.filter((r) => !r.gone && (r.planned || r.registered))
  return (
    <div className="stack">
      <section className="hero">
        <div>
          <p className="muted">תחזית עלות סופית, לפי מה שידוע היום</p>
          <p className="hero__say">
            <Money n={c.forecast} />
          </p>
          <p className={c.deviation > 0.5 ? 'red strong' : 'green strong'}>{c.original ? (c.deviation > 0.5 ? `${money(c.deviation)} מעל התקציב (${c.devPct.toFixed(1)}%)` : c.deviation < -0.5 ? `${money(-c.deviation)} מתחת לתקציב` : 'בדיוק בתקציב') : ''}</p>
        </div>
        <div className="made">
          {[
            ['תקציב', [[null, c.original, 'plan']]],
            ['תחזית', parts],
          ].map(([t, list]) => (
            <div key={t} className="made__row">
              <span>{t}</span>
              <span className="made__track">
                {list.map(([name, n, k], i) => n > 0 && <i key={i} className={`made__${k}`} style={{ width: `${(n / full) * 100}%` }} title={`${name ?? t}: ${money(n)}`} />)}
              </span>
            </div>
          ))}
          <dl className="facts">
            {parts.map(([t, n, k]) => (
              <div key={k}>
                <dt>
                  <span className={`dot made__${k}`} /> {t}
                </dt>
                <dd>
                  {k === 'rest' ? (
                    <Inline kind="amount" min={0} className="num" label="עלות צפויה להמשך" value={c.remaining} show={money(c.remaining)} onSave={setProject} />
                  ) : (
                    <Money n={n} />
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="muted small">
            {c.manual ? 'העלות שנותרה היא אומדן שהזנתם. כל הוצאה חדשה מקטינה אותה, ולכן לא נספרת פעמיים. ' : `העלות שנותרה מחושבת מהתקציב שעוד לא נוצל בכל קטגוריה${c.spare > 0.5 ? `, ועוד ${money(c.spare)} שלא חולקו` : ''}. קטגוריה שחרגה נספרת לפי מה שנרשם בה. אפשר ללחוץ על הסכום ולתקן. `}
            {c.manual && (
              <button className="linkish" style={{ textDecoration: 'underline' }} onClick={() => setProject(null)}>
                חזרה לחישוב לפי קטגוריות ({money(c.auto)})
              </button>
            )}
          </p>
        </div>
      </section>

      <section className="sheet">
        <div className="sheet__head">
          <h2>שלושה תרחישים</h2>
        </div>
        <div className="sheet__body">
          <div className="three">
            {[
              ['אופטימי', low, 'low_pct', lowPct, (x) => <>העבודות שנותרו יעלו {x} פחות</>],
              ['צפוי', mid, null, 0, () => 'העבודות שנותרו יעלו כמו באומדן'],
              ['שמרני', high, 'high_pct', highPct, (x) => <>העבודות שנותרו יעלו {x} יותר</>],
            ].map(([t, n, key, k, say]) => (
              <div key={t}>
                <h3>{t}</h3>
                <p className="three__n">
                  <Money n={n} />
                </p>
                <p className={diff(n) > 0.5 ? 'red' : 'green'}>{diff(n) > 0.5 ? `${money(diff(n))} מעל התקציב` : diff(n) < -0.5 ? `${money(-diff(n))} מתחת לתקציב` : 'בדיוק בתקציב'}</p>
                <p className="muted small">{say(key && <Inline kind="amount" min={0} max={key === 'low_pct' ? 100 : 500} className="num" label={`אחוז בתרחיש ה${t}`} value={k} show={`${k}%`} onSave={(x) => void quick('bud_projects', p, { [key]: x }, 'ההנחה עודכנה')} />)}</p>
              </div>
            ))}
          </div>
          <p className="muted small">מה ששולם, מה שמחויב ומה שממתין לאישור נספרים במלואם בשלושת התרחישים. רק {money(c.remaining)} שעוד לא נרשמו משתנים. זו הערכה ולא ודאות.</p>
        </div>
      </section>

      <section className="sheet">
        <div className="sheet__head">
          <h2>קצב ההוצאות</h2>
          {!line.end && (
            <button className="btn btn--s" onClick={onEdit}>
              הוספת תאריכי פרויקט
            </button>
          )}
        </div>
        <div className="sheet__body">
          <CurveChart rows={line.rows} original={c.original} />
          <p className="muted small">
            {!line.end ? 'בלי תאריך התחלה וסיום אין קו מתוכנן ואין תחזית לאורך זמן.' : `הקו המתוכנן: סעיפים עם מועד נספרים במועדם, והשאר מתחלק שווה לאורך הפרויקט.${line.late ? ' מועד הסיום עבר ועוד נשארו עלויות, ולכן אין קו תחזית. עדכנו את מועד הסיום.' : ''}`}
          </p>
        </div>
      </section>

      <div className="cols cols--half">
        <section className="sheet">
          <div className="sheet__head">
            <h2>תקציב מול ביצוע</h2>
            <div className="legend small">
              <span className="key key--plan">תקציב</span>
              <span className="key">נוצל</span>
            </div>
          </div>
          <PairBars label="תקציב מול ביצוע לפי קטגוריה" rows={[...c.rows].filter((r) => r.original || r.used).sort((a, b) => Math.max(b.original, b.used) - Math.max(a.original, a.used)).slice(0, 12)} onPick={(r) => open(`cat=${r.id}`)} />
        </section>
        <div className="stack">
          <section className="sheet">
            <div className="sheet__head">
              <h2>איך ההוצאות מתחלקות</h2>
            </div>
            <div className="sheet__body">
              <Donut rows={c.rows} onPick={(r) => open(`cat=${r.id}`)} />
            </div>
          </section>
          {c.monthly.length > 0 && (
            <section className="sheet">
              <div className="sheet__head">
                <h2>הוצאות לפי חודש</h2>
                <span className="muted small">לחיצה על חודש פותחת אותו</span>
              </div>
              <div className="sheet__body">
                <MonthChart data={c.monthly} kind="bars" now={today.slice(0, 7)} onPick={(m) => open(`month=${m}`)} />
              </div>
            </section>
          )}
        </div>
      </div>

      <section className="sheet">
        <div className="sheet__head">
          <h2>תחזית לפי קטגוריה</h2>
          {c.manual && <span className="muted small">הסכום הכולל נקבע כרגע מהאומדן שהזנתם למעלה</span>}
        </div>
        <div className="scroll">
          <table className="table cards">
            <thead>
              <tr>
                <th>קטגוריה</th>
                <th className="n">תקציב מקורי</th>
                <th className="n">שולם</th>
                <th className="n">מחויב</th>
                <th className="n">צפוי להמשך</th>
                <th className="n">תחזית סופית</th>
                <th className="n">סטייה</th>
                <th>מצב</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="strong">{r.name}</td>
                  <td className="n num end" data-l="תקציב מקורי">
                    {money(r.original)}
                  </td>
                  <td className="n num" data-l="שולם">
                    {money(r.paid)}
                  </td>
                  <td className="n num end" data-l="מחויב">
                    {money(r.pending)}
                  </td>
                  <td className="n" data-l="צפוי להמשך">
                    <Inline kind="amount" min={0} className="num" label={`עלות צפויה להמשך ב${r.name}`} value={r.remaining} show={money(r.remaining)} onSave={(n) => setRow(r, n)} />
                    {r.manual && (
                      <button className="linkish small" title="חזרה לחישוב האוטומטי" onClick={() => setRow(r, null)}>
                        איפוס
                      </button>
                    )}
                  </td>
                  <td className="n num strong end" data-l="תחזית סופית">
                    {money(r.forecast)}
                  </td>
                  <td className={`n num${r.deviation > 0.5 ? ' red strong' : ''}`} data-l="סטייה">
                    {money(r.deviation)}
                    {r.devPct !== null && Math.abs(r.deviation) > 0.5 && <small> ({pct(r.devPct)})</small>}
                  </td>
                  <td className="end">
                    <HealthTag h={r.health} p={r.pct} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
