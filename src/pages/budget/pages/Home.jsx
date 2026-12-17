import { CalendarClock, FileSpreadsheet, Pencil, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAlerts } from '../components/Alerts.jsx'
import { BudgetBar, WorkBar } from '../components/Bars.jsx'
import { Fold, MonthFlow, Todo, Week } from '../components/Flow.jsx'
import { Split, TrackTag } from '../components/Pulse.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, Money, Segments } from '../components/Ui.jsx'
import { control, portfolio } from '../lib/control.js'
import { money, pct, showDate } from '../lib/format.js'
import { cashflow, cashTogether, track } from '../lib/pulse.js'
import { Link } from '../lib/nav.jsx'
import { downloadProjects } from '../lib/excel.js'
import { useStore } from '../lib/store.jsx'

const VIEWS = [
  ['active', 'פעילים'],
  ['completed', 'הסתיימו'],
  ['archived', 'ארכיון'],
]

const MOOD = { bad: 0, warn: 1, idle: 2, ok: 3 } // what needs a decision comes first
const dayName = (d) => new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

export default function Home() {
  const { db, today, toast } = useStore(),
    addExpense = useAddExpense(),
    [creating, setCreating] = useState(false),
    [editing, setEditing] = useState(null),
    [view, setView] = useState('active')
  const all = useMemo(() => db.bud_projects.map((p) => { const c = control(db, p, today); return { p, c, t: track(c, p) } }), [db, today])
  const active = useMemo(() => all.filter((x) => x.p.status === 'active'), [all]),
    flowOf = useCallback((ahead, back) => cashTogether(active.map((x) => cashflow(x.c, x.p, today, ahead, back))), [active, today]),
    running = useMemo(() => {
      const live = new Set(active.map((x) => x.p.id))
      return db.bud_expenses.filter((e) => live.has(e.project_id))
    }, [db.bud_expenses, active]),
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
  const minus = t.free < -0.5,
    used = t.paid + t.open,
    whole = { ...t, used, pending: t.open, level: minus ? 'over' : t.over > 0.5 ? 'near' : 'ok', paidPct: t.original ? (t.paid / t.original) * 100 : 0, openPct: t.original ? (t.open / t.original) * 100 : 0 }
  return (
    <div className="stack">
      <header className="head head--home">
        <div>
          <h1>מה המצב היום</h1>
          <p className="muted">{dayName(today)}</p>
        </div>
        <div className="row">
          <button
            className="btn btn--quiet"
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
            <Plus size={18} aria-hidden />
            פרויקט חדש
          </button>
        </div>
      </header>

      {active.length > 0 && (
        <div className="cols cols--top">
          <section className={`bal bal--${minus ? 'bad' : whole.level === 'near' ? 'warn' : 'ok'}`}>
            {t.original > 0 ? (
              <>
                <div className="bal__top">
                  <h2>{minus ? 'עברתם את התקציב ב-' : 'נשאר לכם להוציא'}</h2>
                </div>
                <p className="bal__n">
                  <Money n={Math.abs(t.free)} />
                </p>
                <p className="bal__say">
                  מתוך {money(t.original)} {active.length === 1 ? `בפרויקט ${active[0].p.name}` : `ב-${active.length} פרויקטים`}.{' '}
                  {t.over > 0.5 ? (
                    <b>צפויות חריגות של {money(t.over)}.</b>
                  ) : (
                    'לפי מה שידוע היום, תסיימו בתוך התקציב.'
                  )}
                </p>
                <BudgetBar c={whole} />
                <Split c={whole} />
                {mixed && <p className="small">חלק מהפרויקטים מתוקצבים לפני מע״מ וחלק כולל, ולכן הסכום הכולל הוא קירוב.</p>}
              </>
            ) : (
              <>
                <h2>עוד לא הוכנס תקציב</h2>
                <p className="bal__say">אחרי שתכניסו תקציב לפרויקט, כאן יופיע כמה נשאר להוציא.</p>
              </>
            )}
          </section>
          <Week expenses={running} showProject={active.length > 1} />
        </div>
      )}

      <section className="block">
        <div className="block__head">
          <h2>הפרויקטים</h2>
          {all.length > active.length && <Segments label="מצב הפרויקטים" value={view} onChange={setView} options={VIEWS} />}
        </div>
        {shown.length ? (
          <div className="pgrid">
            {shown.map(({ p, c, t }) => (
              <ProjectCard key={p.id} p={p} c={c} t={t} onEdit={() => setEditing(p)} />
            ))}
          </div>
        ) : (
          <div className="sheet">
            <p className="sheet__body muted" style={{ paddingTop: 20 }}>
              אין כאן פרויקטים.
            </p>
          </div>
        )}
      </section>

      {active.some((x) => x.c.original || x.c.used) && (
        <>
          <div className="cols cols--even">
            <MonthFlow flowOf={flowOf} />
            <Todo list={alerts} max={3} showProject={active.length > 1} />
          </div>
          {active.length > 1 && (
            <Fold title="השוואה בין הפרויקטים" hint="כמה נוצל, כמה נבנה ואיפה כל פרויקט צפוי להסתיים">
              <Compare list={active} />
            </Fold>
          )}
        </>
      )}
      {creating && <ProjectForm onClose={() => setCreating(false)} />}
      {editing && <ProjectForm key={editing.id} project={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ProjectCard({ p, c, t, onEdit }) {
  return (
    <article className="pbox">
      <div className="pbox__top">
        <div className="grow">
          <h3>
            <Link href={`/projects/${p.id}`} className="pbox__link">
              {p.name}
            </Link>
          </h3>
          {p.end_date && (
            <p className="muted small">
              <span>
                <CalendarClock size={14} aria-hidden /> מסירה {showDate(p.end_date)}
              </span>
            </p>
          )}
        </div>
        <TrackTag level={t.level} />
        <button className="icon pbox__edit" title="עריכת הפרויקט" aria-label={`עריכת ${p.name}`} onClick={onEdit}>
          <Pencil size={18} />
        </button>
      </div>
      {c.original > 0 ? (
        <div>
          <p className="muted">{c.free < -0.5 ? 'מעל התקציב' : 'נשאר להוציא'}</p>
          <p className={`pbox__free${c.free < -0.5 ? ' red' : ''}`}>
            <Money n={Math.abs(c.free)} />
          </p>
        </div>
      ) : (
        <div className="pbox__work">
          <span className="muted">עוד לא הוכנס תקציב. </span>
          <Link href={`/projects/${p.id}`}>הכנסת תקציב</Link>
        </div>
      )}
      <div>
        <BudgetBar c={c} small />
        <p className="pbox__line">
          <span>
            יצאו <Money n={c.used} /> מתוך {money(c.original)}
          </span>
          {c.deviation > 0.5 && <b className="red">צפויה חריגה של {money(c.deviation)}</b>}
        </p>
      </div>
      {c.physical !== null && (
        <div className="pbox__work">
          <span className="small">
            הבנייה <b className="num">{pct(c.physical)}</b>
          </span>
          <WorkBar c={c} small />
        </div>
      )}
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
