import { Archive, Building2, ChevronDown, Copy, FileSpreadsheet, FileText, History, Lock, MoreHorizontal, Pencil, Printer, ReceiptText, Share2, Trash2, TrendingUp, Users } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BudgetTab } from '../components/BudgetTab.jsx'
import { LockDialog } from '../components/Actions.jsx'
import { useAlerts } from '../components/Alerts.jsx'
import { Fold, MonthFlow, Todo, Week } from '../components/Flow.jsx'
import { Balance, Health, OnTrack, Performance } from '../components/Pulse.jsx'
import { ForecastTab } from '../components/Forecast.jsx'
import { ProgressTab } from '../components/Progress.jsx'
import { HistoryTab, SuppliersTab } from '../components/ProjectLists.jsx'
import { ExpenseTable } from '../components/ExpenseTable.jsx'
import { FinanceDialog } from '../components/FinanceDialog.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { ShareDialog } from '../components/ShareDialog.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, Money } from '../components/Ui.jsx'
import { UnitsTab } from '../components/UnitsTab.jsx'
import { control } from '../lib/control.js'
import { cashflow } from '../lib/pulse.js'
import { downloadProjects } from '../lib/excel.js'
import { money, pct, showDate } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'

const TABS = [
  ['overview', 'סקירה'],
  ['expenses', 'הוצאות'],
  ['budget', 'תקציב'],
  ['progress', 'התקדמות'],
]
/* opened once in a while: they wait under "more", and the open one joins the row */
const MORE = [
  ['forecast', 'תחזית', TrendingUp],
  ['suppliers', 'ספקים בפרויקט', Users],
  ['units', 'יחידות', Building2],
  ['history', 'היסטוריית שינויים', History],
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
  const tab = [...TABS, ...MORE].find(([t]) => t === search.get('tab'))?.[0] ?? 'overview',
    tabs = [...TABS, ...MORE.filter(([t]) => t === tab)],
    s = control(db, p, today),
    expenses = useMemo(() => db.bud_expenses.filter((e) => e.project_id === p.id), [db.bud_expenses, p.id])
  const [editing, setEditing] = useState(false),
    [sharing, setSharing] = useState(false),
    [finance, setFinance] = useState(false)
  const strip = useRef(null)
  /* on a phone the open tab may sit outside the row: bring it in, without moving the page */
  useEffect(() => {
    const box = strip.current?.getBoundingClientRect(),
      on = document.getElementById(`tab-${tab}`)?.getBoundingClientRect()
    if (!box || !on) return
    if (on.left < box.left) strip.current.scrollLeft += on.left - box.left
    else if (on.right > box.right) strip.current.scrollLeft += on.right - box.right
  }, [tab])
  const go = (t) => navigate(`/projects/${p.id}${t === 'overview' ? '' : `?tab=${t}`}`, { replace: true })
  const keys = (e) => {
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
    if (!step) return
    const next = tabs[(tabs.findIndex(([t]) => t === tab) + step + tabs.length) % tabs.length][0]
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
          <button className="btn" onClick={() => setSharing(true)}>
            <Share2 size={18} aria-hidden />
            <span className="head__word">שיתוף</span>
          </button>
          <Menu>
            <summary className="icon" aria-label="פעולות נוספות">
              <MoreHorizontal size={22} />
            </summary>
            <div className="menu__pop">
              <button onClick={() => setEditing(true)}>
                <Pencil size={18} aria-hidden />
                עריכת הפרויקט
              </button>
              <button onClick={() => void downloadProjects(db, [p], today).catch(() => toast('הקובץ לא נוצר. נסו שוב.', { bad: true }))}>
                <FileSpreadsheet size={18} aria-hidden />
                הורדה לאקסל
              </button>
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
          </Menu>
        </div>
      </header>
      <div className="tabs noprint">
        <div ref={strip} role="tablist" aria-label="חלקי הפרויקט" onKeyDown={keys}>
          {tabs.map(([t, text]) => (
            <button key={t} id={`tab-${t}`} role="tab" aria-selected={t === tab} aria-controls="panel" tabIndex={t === tab ? 0 : -1} onClick={() => go(t)}>
              {text}
              {t === 'expenses' && s.expenses.length > 0 && <span className="badge">{s.expenses.length}</span>}
            </button>
          ))}
        </div>
        <Menu>
          <summary>
            עוד
            {s.deviation > 0.5 && <span className="dot dot--late" title="תחזית לחריגה" />}
            <ChevronDown size={18} aria-hidden />
          </summary>
          <div className="menu__pop">
            {MORE.map(([t, text, Icon]) => (
              <button key={t} onClick={() => go(t)}>
                <Icon size={18} aria-hidden />
                {text}
              </button>
            ))}
          </div>
        </Menu>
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

/* a small menu: closes after a choice, on Escape and when the focus leaves */
function Menu({ children }) {
  const box = useRef(null)
  useEffect(() => {
    const out = (e) => {
      if (box.current?.open && !box.current.contains(e.target)) box.current.open = false
    }
    document.addEventListener('pointerdown', out)
    return () => document.removeEventListener('pointerdown', out)
  }, [])
  return (
    <details
      ref={box}
      className="menu"
      onClick={(e) => {
        if (e.target.closest('.menu__pop')) e.currentTarget.open = false
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return
        e.currentTarget.open = false
        e.currentTarget.querySelector('summary').focus()
      }}
    >
      {children}
    </details>
  )
}

function Overview({ p, s, expenses, go, onEdit }) {
  const { today } = useStore(),
    quick = useQuick(),
    [lock, setLock] = useState(false),
    alerts = useAlerts([p]),
    where = p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ',
    covered = s.contingency - s.beyondPlan,
    flowOf = useCallback((ahead, back) => cashflow(s, p, today, ahead, back), [s, p, today])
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
    <div className="stack pulse">
      <div className="cols cols--top">
        <Balance
          p={p}
          c={s}
          actions={
            s.budget > 0 && (
              <button className="btn btn--s noprint" onClick={() => setLock(true)}>
                <Lock size={16} aria-hidden />
                {s.base ? `תקציב נעול, גרסה ${s.base.version}` : 'נעילת התקציב'}
              </button>
            )
          }
        />
        <Week expenses={expenses} />
      </div>

      <Todo list={alerts} max={3} project={p.id} />

      <div className="cols cols--even">
        <MonthFlow flowOf={flowOf} onEdit={onEdit} href={(m) => `/projects/${p.id}?tab=expenses&month=${m}`} />
        <OnTrack p={p} c={s} />
      </div>

      <Health p={p} c={s} go={go} />

      <Fold title="פרטי הפרויקט" hint="תקציב, תחזית, בצ״מ, מע״מ ולוח זמנים">

      <dl className="tiles">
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
          <dt>התחייבויות פתוחות</dt>
          <dd>
            <Money n={s.pending} />
          </dd>
          <small>אושרו, עוד לא שולמו</small>
        </div>
        <div>
          <dt>תחזית סופית</dt>
          <dd className={off ? 'red' : ''}>
            <button className="linkish" onClick={() => go('forecast')}>
              <Money n={s.forecast} />
            </button>
          </dd>
          <small className={off ? 'red' : 'green'}>{off ? `${money(s.deviation)} מעל, ${s.devPct.toFixed(1)}%` : s.deviation < -0.5 ? `${money(-s.deviation)} מתחת לתקציב` : 'בדיוק בתקציב'}</small>
        </div>
        <div>
          <dt>הבנייה</dt>
          <dd>
            <button className="linkish" onClick={() => go('progress')}>
              {s.physical === null ? 'הגדרה' : pct(s.physical)}
            </button>
          </dd>
          <small>{s.physical === null ? 'עוד אין שלבי בנייה' : s.evm.planPct !== null ? `לפי התוכנית ${pct(s.evm.planPct)}` : 'לפי משקלי השלבים'}</small>
        </div>
      </dl>

      <section className="sheet">
        <div className="sheet__body" style={{ paddingTop: 8 }}>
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
        </div>
      </section>
      </Fold>
      <Fold title="ניתוח למתקדמים" hint="תכנון מול ביצוע, ערך העבודה ויעילות הכסף">
        <Performance p={p} c={s} onEdit={onEdit} />
      </Fold>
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
