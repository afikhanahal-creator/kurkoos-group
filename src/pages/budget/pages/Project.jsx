import { Archive, Copy, FileSpreadsheet, MoreHorizontal, Pencil, Plus, Printer, ReceiptText, Share2, Trash2 } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { BudgetTab } from '../components/BudgetTab.jsx'
import { MonthChart } from '../components/Chart.jsx'
import { ExpenseTable } from '../components/ExpenseTable.jsx'
import { FinanceDialog } from '../components/FinanceDialog.jsx'
import { Inline, PlanAmount, useQuick } from '../components/Inline.jsx'
import { ProjectForm } from '../components/ProjectForm.jsx'
import { ShareDialog } from '../components/ShareDialog.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, HealthTag, Money, Ruler } from '../components/Ui.jsx'
import { UnitsTab } from '../components/UnitsTab.jsx'
import { Upcoming } from '../components/Upcoming.jsx'
import { projectStats } from '../lib/calc.js'
import { downloadProjects } from '../lib/excel.js'
import { money, pct } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'

const TABS = [
  ['overview', 'סקירה'],
  ['budget', 'תקציב'],
  ['expenses', 'תשלומים'],
  ['units', 'יחידות'],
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
    s = useMemo(() => projectStats(db, p, today), [db, p, today])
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
    if (!(await add('bud_projects', [{ ...p, id, name: `${p.name} (עותק)`, status: 'active', legacy_id: null, created_at: stamp() }], 'הפרויקט שוכפל, בלי ההוצאות'))) return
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
        body: `יימחקו גם ${s.lines.length} סעיפי תקציב ו-${s.expenses.length} הוצאות בסך ${money(s.used)}. אפשר במקום זה להעביר לארכיון.`,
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
            <HealthTag h={s.health} p={s.usedPct} />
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
            {t === 'expenses' && s.expenses.length > 0 && ` (${s.expenses.length})`}
          </button>
        ))}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <Overview p={p} s={s} go={go} onEdit={() => setEditing(true)} />}
        {tab === 'budget' && <BudgetTab project={p} stats={s} />}
        {tab === 'expenses' && <ExpenseTable project={p} expenses={s.expenses} onAdd={() => addExpense({ projectId: p.id })} />}
        {tab === 'units' && <UnitsTab project={p} stats={s} />}
      </div>
      {editing && <ProjectForm project={p} onClose={() => setEditing(false)} />}
      {sharing && <ShareDialog project={p} stats={s} onClose={() => setSharing(false)} />}
      {finance && <FinanceDialog project={p} onClose={() => setFinance(false)} />}
    </>
  )
}

function Overview({ p, s, go, onEdit }) {
  const { today } = useStore(),
    quick = useQuick(),
    where = p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ',
    covered = s.contingency - s.beyondPlan,
    month = today.slice(0, 7)
  const top = [...s.rows].sort((a, b) => b.used - a.used || b.planned - a.planned).slice(0, 10),
    bad = [...s.over, ...s.unplanned]
  if (!s.budget && !s.expenses.length)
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
  const tempo = s.timePct === null ? null : s.usedPct - s.timePct
  return (
    <div className="stack">
      <section className={`hero${s.timePct !== null ? ' hero--time' : ''}`}>
        <div>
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
          <p className="muted">
            מתוך תקציב של{' '}
            <Inline
              kind="amount"
              min={0}
              className="num strong"
              label="תקציב הפרויקט"
              value={p.budget}
              show={money(s.budget)}
              onSave={(budget) => void quick('bud_projects', p, { budget }, 'התקציב עודכן')}
            />{' '}
            {where}.
            {tempo !== null &&
              (tempo > 10
                ? ` הכסף מתקדם מהר מהזמן: נוצלו ${pct(s.usedPct)} מהתקציב.`
                : tempo < -10
                  ? ` נוצלו ${pct(s.usedPct)} מהתקציב, פחות מקצב הזמן.`
                  : ' הקצב תואם ללוח הזמנים.')}
          </p>
        </div>
        <div className="stack stack--s">
          <Ruler budget={s.budget} paid={s.paid} pending={s.pending} time={s.timePct} />
          <div className="legend small">
            <span className="key">שולם</span>
            <span className="key key--pending">ממתין לתשלום</span>
            <span className="key key--left">נשאר</span>
            {s.left < 0 && (
              <span className="key" style={{ ['--k']: 'var(--red)' }}>
                מעל התקציב
              </span>
            )}
          </div>
        </div>
        <dl className="facts">
          <div>
            <dt>שולם, {where}</dt>
            <dd>
              <Money n={s.paid} />
              <small>{pct(s.paidPct)} מהתקציב</small>
            </dd>
          </div>
          <div>
            <dt>ממתין, {where}</dt>
            <dd>
              <Money n={s.pending} />
              {s.overdue.length > 0 && <small className="red">{s.overdue.length} באיחור</small>}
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
              <small>
                {s.monthsLeft
                  ? `בקצב הזה התקציב יספיק ל-${Math.max(1, Math.round(s.monthsLeft))} חודשים`
                  : s.pace
                    ? 'ממוצע שלושת החודשים האחרונים'
                    : 'אין תשלומים בשלושת החודשים האחרונים'}
              </small>
            </dd>
          </div>
        </dl>
      </section>

      {bad.length > 0 && (
        <section className="sheet">
          <div className="sheet__head">
            <h2>{bad.length === 1 ? 'קטגוריה אחת דורשת תשומת לב' : `${bad.length} קטגוריות דורשות תשומת לב`}</h2>
            <button className="btn btn--s" onClick={() => go('budget')}>
              לתקציב
            </button>
          </div>
          <ul className="list">
            {bad.slice(0, 6).map((r) => (
              <li key={r.id}>
                <div className="grow">
                  <b>{r.name}</b>
                  <div className="small muted">{r.planned ? `${money(r.used)} מתוך ${money(r.planned)}, ${money(-r.left)} מעל` : `הוצאו ${money(r.used)} בלי תקציב מוגדר`}</div>
                </div>
                <PlanAmount project={p} r={r} onMany={() => go('budget')} />
                <HealthTag h={r.health} p={r.pct} />
              </li>
            ))}
          </ul>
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
                  <b>{r.name}</b>
                  <span className="small">
                    <span className="num strong">{money(r.used)}</span>
                    <span className="muted">
                      {r.planned > 0 && ' מתוך '} <PlanAmount project={p} r={r} onMany={() => go('budget')} />
                    </span>
                  </span>
                </div>
                {r.planned > 0 ? (
                  <Ruler small budget={r.planned} paid={r.paid} pending={r.pending} />
                ) : (
                  <div>
                    <HealthTag h={r.health} />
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
          <Upcoming expenses={s.expenses} />
        </section>
      </div>

      {s.monthly.length > 0 && (
        <div className="cols" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))' }}>
          <section className="sheet">
            <div className="sheet__head">
              <h2>הוצאות לפי חודש</h2>
            </div>
            <div className="sheet__body">
              <MonthChart data={s.monthly} kind="bars" now={month} />
            </div>
          </section>
          <section className="sheet">
            <div className="sheet__head">
              <h2>התקדמות מול התקציב</h2>
            </div>
            <div className="sheet__body">
              <MonthChart data={s.monthly} kind="line" budget={s.budget} now={month} />
            </div>
          </section>
        </div>
      )}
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
    </div>
  )
}
