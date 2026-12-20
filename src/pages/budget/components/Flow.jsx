import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { money, monthName, relativeDay, showDate } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { useStore } from '../lib/store.jsx'
import { weekOf } from '../lib/week.js'
import { AlertList } from './Alerts.jsx'
import { ExpenseForm } from './ExpenseForm.jsx'
import { StatusButton } from './ExpenseTable.jsx'
import { Money } from './Ui.jsx'

const DAY = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'],
  short = (d) => `${+d.slice(8)}.${+d.slice(5, 7)}`

/* ---------- one number for the week ---------- */
export function Week({ expenses, showProject }) {
  const { db, today } = useStore(),
    w = useMemo(() => weekOf(expenses, today), [expenses, today]),
    [editing, setEditing] = useState(null),
    name = (t, id) => db[t].find((x) => x.id === id)?.name
  const who = (e) => name('bud_suppliers', e.supplier_id) ?? name('bud_categories', e.category_id)
  return (
    <section className="week" aria-label="התשלומים של השבוע">
      <div className="week__top">
        <h2>{w.due > 0 ? 'לשלם עד שבת' : 'השבוע'}</h2>
        <span className="num">
          {short(w.from)}-{short(w.to)}
        </span>
      </div>
      <p className="week__n">{w.due > 0 ? <Money n={w.due} /> : w.paid > 0 ? 'הכול שולם' : 'אין תשלומים'}</p>
      <p className="week__say">
        {w.late > 0 ? (
          <>
            {w.lateCount === 1 ? 'תשלום אחד כבר באיחור' : `${w.lateCount} תשלומים כבר באיחור`}
            {w.late < w.due && <>, {money(w.late)}</>}.{' '}
          </>
        ) : null}
        {w.paid > 0 && <>השבוע כבר שולמו {money(w.paid)}. </>}
        {!w.due && w.next && (
          <>
            התשלום הבא: {who(w.next)}, {money(w.next.gross)}, {relativeDay(w.next.due_date, today)}.
          </>
        )}
      </p>
      <ol className="week__days">
        {w.days.map((d, i) => (
          <li
            key={d.day}
            className={`${d.now ? 'is-now' : ''}${d.due ? (d.past ? ' is-late' : ' is-due') : d.paid ? ' is-paid' : ''}`}
            aria-label={`${showDate(d.day)}${d.now ? ', היום' : ''}: ${d.due ? `לתשלום ${money(d.due)}` : d.paid ? `שולמו ${money(d.paid)}` : 'אין תשלומים'}`}
            title={d.due ? money(d.due) : d.paid ? `שולמו ${money(d.paid)}` : undefined}
          >
            <span>{DAY[i]}</span>
            <b className="num">{!d.due && d.paid ? <Check size={17} strokeWidth={3} aria-hidden /> : +d.day.slice(8)}</b>
          </li>
        ))}
      </ol>
      {w.toPay.length > 0 && (
        <ul className="week__list">
          {w.toPay.slice(0, 3).map((e) => (
            <li key={e.id}>
              <button className="week__who" onClick={() => setEditing(e)}>
                <b>{who(e)}</b>
                <small>
                  {relativeDay(e.due_date, today)}
                  {showProject && `, ${name('bud_projects', e.project_id)}`}
                </small>
              </button>
              <Money n={e.gross} />
              <StatusButton e={e} />
            </li>
          ))}
        </ul>
      )}
      <Link href="/calendar" className="week__all">
        {w.toPay.length > 3 ? `עוד ${w.toPay.length - 3} תשלומים בלוח` : 'ללוח התשלומים'} <ArrowLeft size={18} aria-hidden />
      </Link>
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

/* ---------- the month: press a column to move between months ---------- */
const PARTS = [
  ['paid', 'שולם'],
  ['open', 'לתשלום'],
  ['waiting', 'ממתין לאישור'],
  ['expected', 'צפוי לפי התקציב'],
]
export function MonthFlow({ flowOf, href, onEdit }) {
  const f = useMemo(() => flowOf(6, 5), [flowOf]),
    now = f.rows.findIndex((r) => r.now),
    [at, setAt] = useState(now),
    r = f.rows[at],
    max = Math.max(1, ...f.rows.map((x) => x.total)),
    link = href?.(r.month)
  return (
    <section className="sheet mflow">
      <div className="mflow__head">
        <h2>התזרים של {monthName(r.month, true)}</h2>
        <div className="calhead__nav">
          <button aria-label="החודש הקודם" disabled={at === 0} onClick={() => setAt(at - 1)}>
            <ChevronRight size={20} />
          </button>
          <button className="calhead__today" disabled={at === now} onClick={() => setAt(now)}>
            החודש
          </button>
          <button aria-label="החודש הבא" disabled={at === f.rows.length - 1} onClick={() => setAt(at + 1)}>
            <ChevronLeft size={20} />
          </button>
        </div>
      </div>
      <div className="mflow__main" aria-live="polite">
        <div>
          <p className="muted">{r.future ? 'צפויים לצאת' : r.now ? 'עוד צפויים לצאת החודש' : 'יצאו בחודש הזה'}</p>
          <p className="mflow__n">
            <Money n={r.future || r.now ? r.due : r.total} />
          </p>
          <p className="muted small">כולל מע״מ, כמו שיורד מהבנק</p>
        </div>
        <ul className="mflow__parts">
          {PARTS.filter(([k]) => r[k] > 0).map(([k, t]) => (
            <li key={k} className={`part part--${k}`}>
              <span>{t}</span>
              <Money n={r[k]} />
            </li>
          ))}
          {!r.total && <li className="muted">אין תשלומים בחודש הזה.</li>}
        </ul>
      </div>
      <div className="mflow__bars" role="group" aria-label="בחירת חודש">
        {f.rows.map((x, i) => (
          <button key={x.month} aria-pressed={i === at} aria-label={`${monthName(x.month, true)}: ${money(x.total)}${x.heavy ? ', חודש עמוס' : ''}`} onClick={() => setAt(i)}>
            <span className="mflow__col" style={{ '--h': x.total / max }}>
              {[...PARTS].reverse().map(([k]) => x[k] > 0 && <i key={k} className={`part--${k}`} style={{ flexGrow: x[k] }} />)}
            </span>
            <small>{monthName(x.month).split(' ')[0]}</small>
          </button>
        ))}
      </div>
      {(f.undated > 0.5 || f.why || link) && (
        <div className="mflow__foot small muted">
          {f.undated > 0.5 && <p>עוד {money(f.undated)} בלי מועד תשלום, ולכן לא נספרים כאן.</p>}
          {f.why && (
            <p>
              {f.why === 'past' ? 'מועד הסיום עבר, ולכן אין תחזית לחודשים הבאים. ' : f.why === 'none' ? 'בלי מועד סיום אין תחזית לחודשים הבאים. ' : 'לחלק מהפרויקטים אין מועד סיום עתידי, ולכן התחזית חלקית. '}
              {onEdit && (
                <button className="linkish" onClick={onEdit}>
                  עדכון המועד
                </button>
              )}
            </p>
          )}
          {link && r.total - r.expected > 0 && <Link href={link}>ההוצאות של {monthName(r.month, true)}</Link>}
        </div>
      )}
    </section>
  )
}

/* ---------- what to do now ---------- */
export function Todo({ list, showProject, max = 4, project }) {
  const all = project ? `/alerts?project=${project}` : '/alerts'
  return (
    <section className="sheet todo">
      <div className="sheet__head">
        <h2>מה כדאי לעשות עכשיו</h2>
        {list.length > max && <Link href={all}>הכול ({list.length})</Link>}
      </div>
      {list.length ? (
        <AlertList list={list.slice(0, max)} showProject={showProject} />
      ) : (
        <p className="todo__none">
          <Check size={22} aria-hidden /> הכול מסודר. אין כרגע שום דבר שדורש טיפול.
        </p>
      )}
    </section>
  )
}

/* ---------- the professional part, one press away ---------- */
export function Fold({ title, hint, children }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="fold" open={open} onToggle={(e) => e.target === e.currentTarget && setOpen(e.currentTarget.open)}>
      <summary>
        <span className="grow">
          <b>{title}</b>
          <small>{hint}</small>
        </span>
        <ChevronDown size={22} aria-hidden />
      </summary>
      {open && <div className="fold__body stack">{children}</div>}
    </details>
  )
}
