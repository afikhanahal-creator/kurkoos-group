import { FileSpreadsheet, Pencil, Plus } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useNavigate } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { Dashboard } from '../components/Dashboard.jsx'
import { PlanAmount } from '../components/Inline.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, HealthTag, Ruler, Segments } from '../components/Ui.jsx'
import { Upcoming } from '../components/Upcoming.jsx'
import { downloadProjects } from '../lib/excel.js'
import { projectStats } from '../lib/calc.js'
import { money, pct } from '../lib/format.js'
import { useStore } from '../lib/store.jsx'

export default function Overview() {
  const { db, today, toast } = useStore(),
    addExpense = useAddExpense(),
    navigate = useNavigate(),
    [creating, setCreating] = useState(false),
    [editing, setEditing] = useState(null),
    [view, setView] = useState('active')
  const all = useMemo(() => db.bud_projects.map((p) => ({ p, s: projectStats(db, p, today) })), [db, today])
  const active = all.filter((x) => x.p.status === 'active'),
    shown = all.filter((x) => x.p.status === view)
  const alerts = active
    .flatMap(({ p, s }) => [
      ...s.over.map((r) => ({ key: p.id + r.id, p, r, text: `${r.name}: ${money(-r.left)} מעל התקציב`, h: 'over', n: -r.left })),
      ...s.unplanned.map((r) => ({ key: p.id + r.id, p, r, text: `${r.name}: ${money(r.used)} בלי תקציב מוגדר`, h: 'unplanned', n: r.used })),
    ])
    .sort((a, b) => b.n - a.n)
  if (!db.bud_projects.length)
    return (
      <section className="sheet">
        <Empty title="נתחיל מהפרויקט הראשון">
          <p>מכניסים תקציב, מחלקים אותו לקטגוריות, ומוסיפים הוצאות כשמשלמים. המערכת תראה כמה נשאר ואיפה יש חריגה.</p>
          <button className="btn btn--main" onClick={() => setCreating(true)}>
            <Plus size={18} aria-hidden />
            פרויקט חדש
          </button>
        </Empty>
        {creating && <ProjectForm onClose={() => setCreating(false)} />}
      </section>
    )
  return (
    <div className="stack">
      <Dashboard
        actions={
          <>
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
          </>
        }
      />

      <section className="sheet">
        <div className="sheet__head">
          <h2>פרויקטים</h2>
          {all.length > active.length && (
            <Segments
              label="מצב הפרויקטים"
              value={view}
              onChange={setView}
              options={[
                ['active', 'פעילים'],
                ['completed', 'הסתיימו'],
                ['archived', 'ארכיון'],
              ]}
            />
          )}
        </div>
        {shown.length ? (
          shown.map(({ p, s }) => (
            <div key={p.id} className="project__row">
              <Link href={`/projects/${p.id}`} className="project">
                <div style={{ minWidth: 0 }}>
                  <b>{p.name}</b>
                  <span className="muted small">{p.address || `${s.expenses.length} הוצאות`}</span>
                </div>
                <div>
                  <Ruler small budget={s.budget} paid={s.paid} pending={s.pending} />
                  <div className="row row--between small muted">
                    <span>
                      נוצלו <span className="num">{money(s.used)}</span> ({pct(s.usedPct)})
                    </span>
                    <span>
                      תקציב <span className="num">{money(s.budget)}</span>
                    </span>
                  </div>
                </div>
                <HealthTag h={s.health} p={s.usedPct} />
              </Link>
              <button className="icon" title="עריכת הפרויקט" aria-label={`עריכת ${p.name}`} onClick={() => setEditing(p)}>
                <Pencil size={18} />
              </button>
            </div>
          ))
        ) : (
          <p className="sheet__body muted">אין כאן פרויקטים.</p>
        )}
      </section>

      <div className="cols">
        <section className="sheet">
          <div className="sheet__head">
            <h2>הכסף שיורד בקרוב</h2>
            <Link href="/calendar">ללוח המלא</Link>
          </div>
          <Upcoming expenses={db.bud_expenses.filter((e) => active.some((x) => x.p.id === e.project_id))} days={14} showProject />
        </section>
        <section className="sheet">
          <div className="sheet__head">
            <h2>דורש תשומת לב</h2>
          </div>
          {alerts.length ? (
            <ul className="list">
              {alerts.slice(0, 8).map((a) => (
                <li key={a.key}>
                  <div className="grow">
                    <div>{a.text}</div>
                    <Link className="small" href={`/projects/${a.p.id}?tab=budget`}>
                      {a.p.name}
                    </Link>
                  </div>
                  <PlanAmount project={a.p} r={a.r} onMany={() => navigate(`/projects/${a.p.id}?tab=budget`)} />
                  <HealthTag h={a.h} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="sheet__body muted">כל הקטגוריות בתוך התקציב.</p>
          )}
        </section>
      </div>
      {creating && <ProjectForm onClose={() => setCreating(false)} />}
      {editing && <ProjectForm key={editing.id} project={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
