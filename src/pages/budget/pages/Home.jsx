import { CalendarClock, FileSpreadsheet, MapPin, Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertList, useAlerts } from '../components/Alerts.jsx'
import { BudgetBar, LEVEL, WorkBar } from '../components/Bars.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, Money, Segments } from '../components/Ui.jsx'
import { Upcoming } from '../components/Upcoming.jsx'
import { control, portfolio } from '../lib/control.js'
import { money, pct, showDate } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { downloadProjects } from '../lib/excel.js'
import { useStore } from '../lib/store.jsx'

const VIEWS = [
  ['active', 'פעילים'],
  ['completed', 'הסתיימו'],
  ['archived', 'ארכיון'],
]

export default function Home() {
  const { db, today, toast } = useStore(),
    addExpense = useAddExpense(),
    [creating, setCreating] = useState(false),
    [editing, setEditing] = useState(null),
    [view, setView] = useState('active')
  const all = useMemo(() => db.bud_projects.map((p) => ({ p, c: control(db, p, today) })), [db, today])
  const active = all.filter((x) => x.p.status === 'active'),
    shown = all.filter((x) => x.p.status === view),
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
  const kpi = [
    ['תקציב', t.original],
    ['שולם', t.paid],
    ['התחייבויות פתוחות', t.open],
    ['פנוי', t.free],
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
        <dl className="port__kpi">
          {kpi.map(([name, n], i) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                <Money n={n} />
              </dd>
              {i === 1 && <small>{t.original ? `${pct((t.paid / t.original) * 100)} מהתקציב` : ''}</small>}
              {i === 4 && <small className={t.over > 0.5 ? 'is-bad' : ''}>{t.over > 0.5 ? `${money(t.over)} חריגות צפויות` : 'בלי חריגה צפויה'}</small>}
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
          {shown.map(({ p, c }) => (
            <ProjectCard key={p.id} p={p} c={c} onEdit={() => setEditing(p)} />
          ))}
        </div>
      ) : (
        <section className="sheet">
          <p className="sheet__body muted" style={{ paddingTop: 20 }}>
            אין כאן פרויקטים.
          </p>
        </section>
      )}

      <div className="cols">
        <div className="stack">
          <section className="sheet">
            <div className="sheet__head">
              <h2>דורש תשומת לב</h2>
              {alerts.length > 5 && <Link href="/alerts">כל {alerts.length} ההתראות</Link>}
            </div>
            {alerts.length ? <AlertList list={alerts.slice(0, 5)} showProject={active.length > 1} /> : <p className="sheet__body muted">הכול בתוך התקציב ובזמן.</p>}
          </section>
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
      {creating && <ProjectForm onClose={() => setCreating(false)} />}
      {editing && <ProjectForm key={editing.id} project={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ProjectCard({ p, c, onEdit }) {
  return (
    <article className="pbox">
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
            {(p.start_date || p.end_date) && (
              <span>
                <CalendarClock size={14} aria-hidden /> {p.start_date ? showDate(p.start_date) : ''}
                {p.end_date ? ` עד ${showDate(p.end_date)}` : ''}
              </span>
            )}
          </p>
        </div>
        <span className={`lvl lvl--${c.level}`}>{LEVEL[c.level]}</span>
        <button className="icon pbox__edit" title="עריכת הפרויקט" aria-label={`עריכת ${p.name}`} onClick={onEdit}>
          <Pencil size={18} />
        </button>
      </div>
      <div>
        <div className="row row--between pbox__say">
          <span>
            שולמו <b className="num">{money(c.paid)}</b>
          </span>
          <span className="muted">
            מתוך <span className="num">{money(c.original)}</span>
          </span>
        </div>
        <BudgetBar c={c} />
      </div>
      <dl className="pbox__n">
        <div>
          <dt>התחייבויות</dt>
          <dd>
            <Money n={c.pending} />
          </dd>
        </div>
        <div>
          <dt>פנוי</dt>
          <dd>
            <Money n={c.free} sign />
          </dd>
        </div>
        <div>
          <dt>תחזית סופית</dt>
          <dd>
            <Money n={c.forecast} />
          </dd>
        </div>
        <div>
          <dt>סטייה צפויה</dt>
          <dd className={c.deviation > 0.5 ? 'red' : ''}>{Math.abs(c.deviation) > 0.5 ? money(c.deviation) : 'אין'}</dd>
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
