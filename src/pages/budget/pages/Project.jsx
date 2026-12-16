import { Archive, Copy, FileSpreadsheet, FileText, Lock, MoreHorizontal, Pencil, Plus, Printer, ReceiptText, Share2, Trash2 } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { BudgetTab } from '../components/BudgetTab.jsx'
import { FixButton, LockDialog } from '../components/Actions.jsx'
import { AlertList, useAlerts } from '../components/Alerts.jsx'
import { BudgetBar, BudgetLegend, LEVEL, WorkBar } from '../components/Bars.jsx'
import { ForecastTab } from '../components/Forecast.jsx'
import { ProgressTab } from '../components/Progress.jsx'
import { HistoryTab, SuppliersTab } from '../components/ProjectLists.jsx'
import { ExpenseTable } from '../components/ExpenseTable.jsx'
import { FinanceDialog } from '../components/FinanceDialog.jsx'
import { Inline, PlanAmount, useQuick } from '../components/Inline.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { ShareDialog } from '../components/ShareDialog.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, HealthTag, Money } from '../components/Ui.jsx'
import { UnitsTab } from '../components/UnitsTab.jsx'
import { Upcoming } from '../components/Upcoming.jsx'
import { control } from '../lib/control.js'
import { downloadProjects } from '../lib/excel.js'
import { money, pct, showDate } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'

const TABS = [
  ['overview', 'סקירה'],
  ['budget', 'תקציב'],
  ['expenses', 'הוצאות'],
  ['progress', 'התקדמות'],
  ['forecast', 'תחזית'],
  ['suppliers', 'ספקים'],
  ['units', 'יחידות'],
  ['history', 'היסטוריה'],
]

export default function ProjectPage() {
  const { id } = useParams(),
    { db } = useStore(),
    p = db.bud_projects.find((x) => x.id === id)
  return p ? (
    <View key={id} p={p} />
  ) : (
    <Empty title="הפרויקט לא נמצא">
      <p>אולי הוא נמחק.</p>
      <Link href="/" className="btn">
        לכל הפרויקטים
      </Link>
    </Empty>
  )
}

function View({ p }) {
  const { db, today, add, edit, del, confirm, toast } = useStore(),
    quick = useQuick(),
    addExpense = useAddExpense(),
    navigate = useNavigate(),
    [search] = useSearchParams()
  const tab = TABS.find(([t]) => t === search.get('tab'))?.[0] ?? 'overview',
    s = control(db, p, today),
    expenses = useMemo(() => db.bud_expenses.filter((e) => e.project_id === p.id), [db.bud_expenses, p.id])
  const [editing, setEditing] = useState(false),
    [sharing, setSharing] = useState(false),
    [finance, setFinance] = useState(false)
  const go = (t) => navigate(`/projects/${p.id}${t === 'overview' ? '' : `?tab=${t}`}`, { replace: true })
  const keys = (e) => {
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
    if (!step) return
    const next = TABS[(TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length][0]
    go(next)
    document.getElementById(`tab-${next}`)?.focus()
  }
  const copy = async () => {
    const id = newId(),
      ids = new Map(s.units.map((u) => [u.id, newId()]))
    if (!(await add('bud_projects', [{ ...p, id, name: `${p.name} (עותק)`, status: 'active', legacy_id: null, final_cost: null, created_at: stamp() }], 'הפרויקט שוכפל, בלי ההוצאות'))) return
    if (s.units.length)
      await add(
        'bud_units',
        s.units.map((u) => ({ ...u, id: ids.get(u.id), project_id: id })),
      )
    if (s.lines.length)
      await add(
        'bud_lines',
        s.lines.map((l) => ({ ...l, id: newId(), project_id: id, unit_id: l.unit_id && ids.get(l.unit_id) })),
      )
    navigate(`/projects/${id}`)
  }
  const erase = async () => {
    if (
      !(await confirm({
        title: `מחיקת ${p.name}`,
        body: `יימחקו גם ${s.lines.length} סעיפי תקציב ו-${expenses.length} הוצאות בסך ${money(s.registered)}. אפשר במקום זה להעביר לארכיון.`,
        action: 'מחיקת הפרויקט',
      }))
    )
      return
    if (await del('bud_projects', [p.id], 'הפרויקט נמחק')) navigate('/')
  }
  return (
    <>
      <header className="head">
        <div>
          <h1>
            <Inline kind="text" required label="שם הפרויקט" value={p.name} onSave={(name) => void quick('bud_projects', p, { name }, 'השם עודכן')} />
          </h1>
          <div className="row muted">
            {p.status !== 'active' && <span className="tag tag--idle">{p.status === 'completed' ? 'הסתיים' : 'בארכיון'}</span>}
            <Inline kind="text" label="כתובת" empty="הוספת כתובת" value={p.address} onSave={(address) => void quick('bud_projects', p, { address }, 'הכתובת עודכנה')} />
          </div>
        </div>
        <div className="row noprint">
          <button className="btn" onClick={() => setEditing(true)}>
            <Pencil size={18} aria-hidden />
            עריכה
          </button>
          <button className="btn" onClick={() => void downloadProjects(db, [p], today).catch(() => toast('הקובץ לא נוצר. נסו שוב.', { bad: true }))}>
            <FileSpreadsheet size={18} aria-hidden />
            אקסל
          </button>
          <button className="btn" onClick={() => setSharing(true)}>
            <Share2 size={18} aria-hidden />
            שיתוף
          </button>
          <button className="btn btn--main btn--add" onClick={() => addExpense({ projectId: p.id })}>
            <Plus size={18} aria-hidden />
            הוצאה חדשה
          </button>
          <details
            className="menu"
            onClick={(e) => {
              if (e.target.closest('.menu__pop')) e.currentTarget.open = false
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.open = false
            }}
          >
            <summary className="icon" aria-label="פעולות נוספות">
              <MoreHorizontal size={22} />
            </summary>
            <div className="menu__pop">
              <button onClick={() => setFinance(true)}>
                <ReceiptText size={18} aria-hidden />
                חשבוניות ממערכת הכספים
              </button>
              <button onClick={() => navigate(`/reports?project=${p.id}`)}>
                <FileText size={18} aria-hidden />
                דוחות
              </button>
              <button onClick={() => window.print()}>
                <Printer size={18} aria-hidden />
                הדפסה
              </button>
              <button onClick={() => void copy()}>
                <Copy size={18} aria-hidden />
                שכפול
              </button>
              <button
                onClick={() =>
                  void edit(
                    'bud_projects',
                    [p.id],
                    { status: p.status === 'archived' ? 'active' : 'archived' },
                    p.status === 'archived' ? 'הפרויקט חזר לפעילים' : 'הפרויקט הועבר לארכיון',
                  )
                }
              >
                <Archive size={18} aria-hidden />
                {p.status === 'archived' ? 'החזרה מהארכיון' : 'העברה לארכיון'}
              </button>
              <button className="bad" onClick={() => void erase()}>
                <Trash2 size={18} aria-hidden />
                מחיקה
              </button>
            </div>
          </details>
        </div>
      </header>
      <div className="tabs noprint" role="tablist" aria-label="חלקי הפרויקט" onKeyDown={keys}>
        {TABS.map(([t, text]) => (
          <button key={t} id={`tab-${t}`} role="tab" aria-selected={t === tab} aria-controls="panel" tabIndex={t === tab ? 0 : -1} onClick={() => go(t)}>
            {text}
            {t === 'expenses' && s.expenses.length > 0 && <span className="badge">{s.expenses.length}</span>}
            {t === 'forecast' && s.deviation > 0.5 && <span className="dot dot--late" title="תחזית לחריגה" />}
          </button>
        ))}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <Overview p={p} s={s} expenses={expenses} go={go} onEdit={() => setEditing(true)} />}
        {tab === 'budget' && <BudgetTab project={p} stats={s} />}
        {tab === 'expenses' && <ExpenseTable key={search.toString()} project={p} expenses={expenses} onAdd={() => addExpense({ projectId: p.id })} />}
        {tab === 'progress' && <ProgressTab project={p} c={s} />}
        {tab === 'forecast' && <ForecastTab project={p} c={s} onEdit={() => setEditing(true)} />}
        {tab === 'suppliers' && <SuppliersTab project={p} c={s} expenses={expenses} />}
        {tab === 'units' && <UnitsTab project={p} stats={s} />}
        {tab === 'history' && <HistoryTab project={p} />}
      </div>
      {editing && <ProjectForm project={p} onClose={() => setEditing(false)} />}
      {sharing && <ShareDialog project={p} stats={s} onClose={() => setSharing(false)} />}
      {finance && <FinanceDialog project={p} onClose={() => setFinance(false)} />}
    </>
  )
}

function Overview({ p, s, expenses, go, onEdit }) {
  const quick = useQuick(),
    [lock, setLock] = useState(false),
    alerts = useAlerts([p]),
    where = p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ',
    covered = s.contingency - s.beyondPlan,
    top = [...s.rows].filter((r) => r.planned || r.used || r.original).sort((a, b) => b.used - a.used || b.planned - a.planned).slice(0, 10)
  if (!s.budget && !expenses.length)
    return (
      <section className="sheet">
        <Empty title="הפרויקט מוכן, חסר רק התקציב">
          <p>הכניסו תקציב כולל, ואז חלקו אותו לקטגוריות.</p>
          <div className="row">
            <button className="btn btn--main" onClick={onEdit}>
              הכנסת תקציב
            </button>
            <button className="btn" onClick={() => go('budget')}>
              פילוח לקטגוריות
            </button>
          </div>
        </Empty>
      </section>
    )
  const off = s.deviation > 0.5
  return (
    <div className="stack">
      <section className="hero">
        <div className="row row--between hero__top">
          <p className="hero__line">
            <span className={`lvl lvl--${s.level}`}>{LEVEL[s.level]}</span>{' '}
            {s.used > s.original + 0.005 ? (
              <>
                ההוצאות עברו את התקציב ב-<Money n={s.used - s.original} />.
              </>
            ) : off ? (
              <>
                לפי התחזית, הפרויקט יסתיים ב-<Money n={s.deviation} /> מעל התקציב ({s.devPct.toFixed(1)}%).
              </>
            ) : (
              <>התחזית היא לסיים בתוך התקציב.</>
            )}
          </p>
          {s.base ? (
            <button className="btn btn--s noprint" onClick={() => setLock(true)}>
              <Lock size={16} aria-hidden />
              בסיס, גרסה {s.base.version}
            </button>
          ) : (
            s.budget > 0 && (
              <button className="btn btn--s noprint" onClick={() => setLock(true)}>
                <Lock size={16} aria-hidden />
                נעילת תקציב הבסיס
              </button>
            )
          )}
        </div>
        <dl className="kpis kpis--big">
          <div>
            <dt>{s.base ? 'תקציב מקורי' : 'תקציב'}</dt>
            <dd>{s.base ? <Money n={s.original} /> : <Inline kind="amount" min={0} className="num" label="תקציב הפרויקט" value={p.budget} show={money(s.budget)} onSave={(budget) => void quick('bud_projects', p, { budget }, 'התקציב עודכן')} />}</dd>
            <small>
              {where}
              {s.base && Math.abs(s.budget - s.original) > 0.5 && `, היום ${money(s.budget)}`}
            </small>
          </div>
          <div>
            <dt>שולם בפועל</dt>
            <dd>
              <Money n={s.paid} />
            </dd>
            <small>{pct(s.paidPct)} מהתקציב</small>
          </div>
          <div>
            <dt>יתרה</dt>
            <dd>
              <Money n={s.unspent} sign />
            </dd>
            <small>
              מהם {money(s.pending)} מחויבים, ו-{money(s.free)} פנויים
            </small>
          </div>
          <div>
            <dt>תחזית סופית</dt>
            <dd className={off ? 'red' : ''}>
              <button className="linkish" onClick={() => go('forecast')}>
                <Money n={s.forecast} />
              </button>
            </dd>
            <small className={off ? 'red' : ''}>{off ? `${money(s.deviation)} מעל, ${s.devPct.toFixed(1)}%` : s.deviation < -0.5 ? `${money(-s.deviation)} מתחת לתקציב` : 'בדיוק בתקציב'}</small>
          </div>
        </dl>
        <div className="prog">
          <h3>הכסף</h3>
          <BudgetBar c={s} />
          <span />
          <BudgetLegend c={s} />
          <h3>הבנייה</h3>
          {s.physical === null ? (
            <p>
              <button className="btn btn--s" onClick={() => go('progress')}>
                הגדרת שלבי בנייה
              </button>{' '}
              <span className="muted small">אחוז הביצוע בשטח נמדד בנפרד מהכסף.</span>
            </p>
          ) : (
            <button className="prog__work" onClick={() => go('progress')} aria-label={`התקדמות הבנייה ${pct(s.physical)}, לפירוט`}>
              <WorkBar c={s} />
              <b className="num">{pct(s.physical)}</b>
              {s.physicalPlan !== null && <span className="muted small">לפי לוח הזמנים: {pct(s.physicalPlan)}</span>}
            </button>
          )}
        </div>
        <dl className="facts">
          <div>
            <dt>הוצאות כולל מע״מ</dt>
            <dd>
              <Money n={s.gross} />
              <small>מהן {money(s.vat)} מע״מ</small>
            </dd>
          </div>
          <div>
            <dt>
              בצ״מ{' '}
              <Inline
                kind="amount"
                min={0}
                max={100}
                className="num"
                label="אחוז הבצ״מ"
                value={p.contingency_pct}
                show={`${p.contingency_pct}%`}
                onSave={(n) => void quick('bud_projects', p, { contingency_pct: n }, 'הבצ״מ עודכן')}
              />
            </dt>
            <dd>
              {s.contingency ? (
                <>
                  <Money n={covered} sign />
                  <small>{s.beyondPlan ? `נשאר מתוך ${money(s.contingency)}` : 'עוד לא נגעתם בו'}</small>
                </>
              ) : (
                <span className="muted small">לא הוגדר</span>
              )}
            </dd>
          </div>
          <div>
            <dt>קצב חודשי</dt>
            <dd>
              <Money n={s.pace} />
              <small>{s.pace ? 'ממוצע שלושת החודשים האחרונים' : 'אין תשלומים בשלושת החודשים האחרונים'}</small>
            </dd>
          </div>
          <div>
            <dt>לוח זמנים</dt>
            <dd>
              {p.end_date ? showDate(p.end_date) : <span className="muted small">לא הוגדר</span>}
              <small>{s.timePct !== null ? `עברו ${pct(s.timePct)} מהזמן` : <button className="linkish small" onClick={onEdit}>הוספת תאריכים</button>}</small>
            </dd>
          </div>
        </dl>
      </section>

      {alerts.length > 0 && (
        <section className="sheet">
          <div className="sheet__head">
            <h2>דורש תשומת לב</h2>
            {alerts.length > 4 && <Link href={`/alerts?project=${p.id}`}>כל {alerts.length} ההתראות</Link>}
          </div>
          <AlertList list={alerts.slice(0, 4)} />
        </section>
      )}

      <div className="cols">
        <section className="sheet">
          <div className="sheet__head">
            <h2>לאן הולך הכסף</h2>
            <button className="btn btn--s" onClick={() => go('budget')}>
              כל הקטגוריות
            </button>
          </div>
          {top.length ? (
            top.map((r) => (
              <div key={r.id} className="catbar">
                <div className="row row--between">
                  <Link href={`/projects/${p.id}?tab=expenses&cat=${r.id}`} className="strong plain">
                    {r.name}
                  </Link>
                  <span className="small">
                    <span className="num strong">{money(r.used)}</span>
                    <span className="muted">
                      {r.planned > 0 && ' מתוך '} <PlanAmount project={p} r={r} onMany={() => go('budget')} />
                    </span>
                  </span>
                </div>
                {r.planned > 0 ? (
                  <BudgetBar small c={{ original: r.planned, used: r.used, paid: r.paid, pending: r.pending, free: r.left, forecast: r.forecast, level: r.health === 'unplanned' ? 'near' : r.health }} />
                ) : (
                  <div className="row">
                    <HealthTag h={r.health} />
                    {r.health === 'unplanned' && <FixButton project={p} row={r} />}
                  </div>
                )}
              </div>
            ))
          ) : (
            <p className="sheet__body muted">התקציב עוד לא חולק לקטגוריות.</p>
          )}
        </section>
        <section className="sheet">
          <div className="sheet__head">
            <h2>תשלומים קרובים</h2>
          </div>
          <Upcoming expenses={expenses} />
        </section>
      </div>
      {p.notes && (
        <section className="sheet">
          <div className="sheet__head">
            <h2>הערות</h2>
            <button className="icon" aria-label="עריכת ההערות" title="עריכה" onClick={onEdit}>
              <Pencil size={18} />
            </button>
          </div>
          <p className="sheet__body" style={{ whiteSpace: 'pre-wrap' }}>
            {p.notes}
          </p>
        </section>
      )}
      {lock && <LockDialog project={p} c={s} onClose={() => setLock(false)} />}
    </div>
  )
}
