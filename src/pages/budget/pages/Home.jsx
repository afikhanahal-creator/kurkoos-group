import { CalendarClock, FileSpreadsheet, MapPin, Pencil, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAlerts } from '../components/Alerts.jsx'
import { BudgetBar, WorkBar } from '../components/Bars.jsx'
import { Cash, Insights, TrackRing, TrackTag } from '../components/Pulse.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, Money, Segments } from '../components/Ui.jsx'
import { Upcoming } from '../components/Upcoming.jsx'
import { control, portfolio } from '../lib/control.js'
import { money, pct, showDate } from '../lib/format.js'
import { cashflow, cashTogether, TRACK, track } from '../lib/pulse.js'
import { Link } from '../lib/nav.jsx'
import { downloadProjects } from '../lib/excel.js'
import { useStore } from '../lib/store.jsx'

const VIEWS = [
  ['active', 'פעילים'],
  ['completed', 'הסתיימו'],
  ['archived', 'ארכיון'],
]

const MOOD = { bad: 0, warn: 1, idle: 2, ok: 3 } // what needs a decision comes first

export default function Home() {
  const { db, today, toast } = useStore(),
    addExpense = useAddExpense(),
    [creating, setCreating] = useState(false),
    [editing, setEditing] = useState(null),
    [view, setView] = useState('active')
  const all = useMemo(() => db.bud_projects.map((p) => { const c = control(db, p, today); return { p, c, t: track(c, p) } }), [db, today])
  const active = useMemo(() => all.filter((x) => x.p.status === 'active'), [all]),
    flowOf = useCallback((ahead) => cashTogether(active.map((x) => cashflow(x.c, x.p, today, ahead))), [active, today]),
    shown = all.filter((x) => x.p.status === view).sort((a, b) => MOOD[a.t.level] - MOOD[b.t.level]),
    t = portfolio(active.map((x) => x.c)),
    alerts = useAlerts(active.map((x) => x.p)),
    mixed = new Set(active.map((x) => x.p.budget_vat)).size > 1
  if (!db.bud_projects.length)
    return (
      <section className="sheet">
        <Empty title="נתחיל מהפרויקט הראשון">
          <p>מכניסים תקציב, מחלקים אותו לקטגוריות, ומוסיפים הוצאות כשמשלמים. המערכת תראה כמה נשאר, איפה יש חריגה ובכמה הפרויקט צפוי להסתיים.</p>
          <div className="row">
            <button className="btn btn--main" onClick={() => setCreating(true)}>
              <Plus size={18} aria-hidden />
              פרויקט חדש
            </button>
            <Link className="btn" href="/settings">
              טעינת גיבוי
            </Link>
          </div>
        </Empty>
        {creating && <ProjectForm onClose={() => setCreating(false)} />}
      </section>
    )
  const moods = ['bad', 'warn', 'ok', 'idle'].map((k) => [k, active.filter((x) => x.t.level === k).length]).filter(([, n]) => n),
    kpi = [
      ['תקציב', t.original],
      ['שולם', t.paid],
      ['התחייבויות פתוחות', t.open],
      ['תחזית סופית', t.forecast],
    ]
  return (
    <div className="stack">
      <section className="port">
        <div className="port__top">
          <h1>{active.length === 1 ? 'פרויקט אחד פעיל' : `${active.length} פרויקטים פעילים`}</h1>
          <div className="row">
            <button
              className="btn"
              onClick={() =>
                void downloadProjects(
                  db,
                  all.filter((x) => x.p.status !== 'archived').map((x) => x.p),
                  today,
                ).catch(() => toast('הקובץ לא נוצר. נסו שוב.', { bad: true }))
              }
            >
              <FileSpreadsheet size={18} aria-hidden />
              אקסל
            </button>
            <button className="btn" onClick={() => setCreating(true)}>
              פרויקט חדש
            </button>
            <button className="btn btn--light" onClick={() => addExpense()}>
              <Plus size={18} aria-hidden />
              הוצאה חדשה
            </button>
          </div>
        </div>
        {active.length > 0 && (
          <div className="port__main">
            <div>
              {t.original > 0 ? (
                <>
                  <p>{t.free < -0.5 ? 'כל הפרויקטים יחד עברו את התקציב ב-' : 'נשאר לכם להוציא בכל הפרויקטים'}</p>
                  <p className="port__n">
                    <Money n={Math.abs(t.free)} />
                  </p>
                  <p className="port__note">אחרי כל מה ששולם וכל מה שכבר התחייבתם עליו</p>
                </>
              ) : (
                <p>עוד לא הוכנס תקציב. אחרי שתכניסו אותו, כאן יופיע כמה נשאר להוציא.</p>
              )}
            </div>
            <ul className="port__moods" aria-label="מצב הפרויקטים">
              {moods.map(([k, n]) => (
                <li key={k} className={`port__mood port__mood--${k}`}>
                  <b className="num">{n}</b> {TRACK[k]}
                </li>
              ))}
            </ul>
          </div>
        )}
        <dl className="port__kpi">
          {kpi.map(([name, n], i) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                <Money n={n} />
              </dd>
              {i === 1 && <small>{t.original ? `${pct((t.paid / t.original) * 100)} מהתקציב` : ''}</small>}
              {i === 3 && t.original > 0 && <small className={t.over > 0.5 ? 'is-bad' : ''}>{t.over > 0.5 ? `${money(t.over)} חריגות צפויות` : 'בלי חריגה צפויה'}</small>}
            </div>
          ))}
        </dl>
        {mixed && <p className="port__note">חלק מהפרויקטים מתוקצבים לפני מע״מ וחלק כולל, ולכן הסכום הכולל הוא קירוב.</p>}
      </section>

      <div className="row row--between">
        <h2>פרויקטים</h2>
        {all.length > active.length && <Segments label="מצב הפרויקטים" value={view} onChange={setView} options={VIEWS} />}
      </div>
      {shown.length ? (
        <div className="pgrid">
          {shown.map(({ p, c, t }) => (
            <ProjectCard key={p.id} p={p} c={c} t={t} onEdit={() => setEditing(p)} />
          ))}
        </div>
      ) : (
        <section className="sheet">
          <p className="sheet__body muted" style={{ paddingTop: 20 }}>
            אין כאן פרויקטים.
          </p>
        </section>
      )}

      {active.some((x) => x.c.original || x.c.used) && (
        <>
          <Insights list={alerts} showProject={active.length > 1} all="/alerts" />
          <div className="cols">
            <div className="stack">
              <Cash flowOf={flowOf} title="הכסף שיוצא מכל הפרויקטים" />
              {active.length > 1 && <Compare list={active} />}
            </div>
            <section className="sheet">
              <div className="sheet__head">
                <h2>הכסף שיורד בקרוב</h2>
                <Link href="/calendar">ללוח המלא</Link>
              </div>
              <Upcoming expenses={db.bud_expenses.filter((e) => active.some((x) => x.p.id === e.project_id))} days={14} showProject />
            </section>
          </div>
        </>
      )}
      {creating && <ProjectForm onClose={() => setCreating(false)} />}
      {editing && <ProjectForm key={editing.id} project={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ProjectCard({ p, c, t, onEdit }) {
  return (
    <article className={`pbox pbox--${t.level}`}>
      <div className="pbox__top">
        <div className="grow">
          <h3>
            <Link href={`/projects/${p.id}`} className="pbox__link">
              {p.name}
            </Link>
          </h3>
          <p className="muted small">
            {p.address && (
              <span>
                <MapPin size={14} aria-hidden /> {p.address}
              </span>
            )}
            {p.end_date && (
              <span>
                <CalendarClock size={14} aria-hidden /> מסירה {showDate(p.end_date)}
              </span>
            )}
          </p>
        </div>
        <button className="icon pbox__edit" title="עריכת הפרויקט" aria-label={`עריכת ${p.name}`} onClick={onEdit}>
          <Pencil size={18} />
        </button>
      </div>
      <div className="pbox__mid">
        <div className="grow">
          {c.original > 0 ? (
            <>
              <p className="muted">{c.free < -0.5 ? 'מעל התקציב' : 'נשאר להוציא'}</p>
              <p className={`pbox__free${c.free < -0.5 ? ' red' : ''}`}>
                <Money n={Math.abs(c.free)} />
              </p>
              <p className="muted small">מתוך {money(c.original)}</p>
            </>
          ) : (
            <>
              <p className="muted">עוד לא הוכנס תקציב</p>
              <Link href={`/projects/${p.id}`}>הכנסת תקציב</Link>
            </>
          )}
        </div>
        <div className="pbox__ring">
          <TrackRing t={t} size={92} />
          <TrackTag level={t.level} />
        </div>
      </div>
      <BudgetBar c={c} />
      <dl className="pbox__n">
        <div>
          <dt>שולם</dt>
          <dd>
            <Money n={c.paid} />
          </dd>
        </div>
        <div>
          <dt>התחייבויות</dt>
          <dd>
            <Money n={c.pending} />
          </dd>
        </div>
        <div>
          <dt>תחזית סופית</dt>
          <dd className={c.deviation > 0.5 ? 'red' : ''}>
            <Money n={c.forecast} />
          </dd>
        </div>
      </dl>
      <div className="pbox__work">
        {c.physical === null ? (
          <Link className="small" href={`/projects/${p.id}?tab=progress`}>
            הוספת שלבי בנייה, כדי לראות גם את ההתקדמות בשטח
          </Link>
        ) : (
          <>
            <span className="small">
              הבנייה <b className="num">{pct(c.physical)}</b>
            </span>
            <WorkBar c={c} small />
          </>
        )}
      </div>
    </article>
  )
}

/* projects of different sizes on one scale: the part of each budget */
function Compare({ list }) {
  const navigate = useNavigate(),
    max = Math.max(100, ...list.map(({ c }) => Math.max(c.usedPct, c.original ? (c.forecast / c.original) * 100 : 0)))
  return (
    <section className="sheet">
      <div className="sheet__head">
        <h2>השוואה בין הפרויקטים</h2>
        <div className="legend small">
          <span className="key">נוצל מהתקציב</span>
          <span className="key key--work">הבנייה</span>
          <span className="key key--end">תחזית לסיום</span>
        </div>
      </div>
      <ul className="comp">
        {list.map(({ p, c }) => {
          const end = c.original ? (c.forecast / c.original) * 100 : 0
          return (
            <li key={p.id}>
              <button onClick={() => navigate(`/projects/${p.id}`)} aria-label={`${p.name}: נוצלו ${pct(c.usedPct)} מהתקציב${c.physical === null ? '' : `, הבנייה ${pct(c.physical)}`}, תחזית ${pct(end)}`}>
                <b>{p.name}</b>
                <span className="comp__bars">
                  <i className={c.level === 'over' ? 'is-over' : ''} style={{ width: `${(Math.max(0, c.usedPct) / max) * 100}%` }} />
                  {c.physical !== null && <i className="comp__work" style={{ width: `${(c.physical / max) * 100}%` }} />}
                  <span className="comp__full" style={{ right: `${(100 / max) * 100}%` }} title="100% מהתקציב" />
                  {end > 0 && <span className="comp__end" style={{ right: `${(end / max) * 100}%` }} title={`תחזית: ${pct(end)} מהתקציב`} />}
                </span>
                <span className="num comp__n">
                  {pct(c.usedPct)}
                  <small className="muted">{c.physical === null ? '' : `בנייה ${pct(c.physical)}`}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
