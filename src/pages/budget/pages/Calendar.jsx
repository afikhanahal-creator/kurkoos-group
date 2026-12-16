import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LineForm } from '../components/BudgetTab.jsx'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { ReminderForm } from '../components/ListForms.jsx'
import { StatusButton } from '../components/ExpenseTable.jsx'
import { Money } from '../components/Ui.jsx'
import { groupBy, lineTotal, sum } from '../lib/calc.js'
import { addDays, addMonths, money, monthName, showDate } from '../lib/format.js'
import { useStore } from '../lib/store.jsx'
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

export default function Calendar() {
  const { db, today, edit } = useStore(),
    [month, setMonth] = useState(today.slice(0, 7)),
    [project, setProject] = useState(''),
    [editing, setEditing] = useState(null),
    [over, setOver] = useState('')
  const items = useMemo(() => {
    const name = new Map([...db.bud_categories, ...db.bud_suppliers, ...db.bud_projects].map((x) => [x.id, x.name])),
      units = new Map(db.bud_units.map((u) => [u.id, u]))
    const live = new Set(db.bud_projects.filter((p) => (project ? p.id === project : p.status === 'active')).map((p) => p.id))
    return [
      ...db.bud_expenses
        .filter((e) => live.has(e.project_id))
        .flatMap((e) => {
          const paid = e.status === 'paid',
            day = paid ? (e.paid_date ?? e.date) : e.due_date
          return day
            ? [
                {
                  id: e.id,
                  day,
                  title: name.get(e.supplier_id ?? '') ?? name.get(e.category_id) ?? '',
                  note: [e.supplier_id && name.get(e.category_id), name.get(e.project_id)].filter(Boolean).join(', '),
                  amount: e.gross,
                  kind: paid ? 'paid' : 'due',
                  e,
                },
              ]
            : []
        }),
      ...db.bud_lines
        .filter((l) => live.has(l.project_id) && l.planned_date)
        .map((l) => ({
          id: l.id,
          day: l.planned_date,
          title: `מתוכנן: ${name.get(l.category_id)}`,
          note: name.get(l.project_id) ?? '',
          amount: lineTotal(l, units),
          kind: 'plan',
          l,
        })),
      ...db.bud_reminders
        .filter((r) => !r.done && (r.project_id ? live.has(r.project_id) : !project))
        .map((r) => ({ id: r.id, day: r.remind_on, title: r.title, note: name.get(r.project_id ?? '') ?? '', amount: 0, kind: 'note', r })),
    ]
  }, [db, project])
  const by = useMemo(() => groupBy(items, (i) => i.day), [items])
  const first = `${month}-01`,
    start = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay())
  const weeks = Math.ceil((new Date(`${first}T00:00:00Z`).getUTCDay() + Number(addDays(addMonths(first, 1), -1).slice(8))) / 7),
    days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const inMonth = items.filter((i) => i.day.startsWith(month)),
    due = sum(
      inMonth.filter((i) => i.kind === 'due'),
      (i) => i.amount,
    ),
    paid = sum(
      inMonth.filter((i) => i.kind === 'paid'),
      (i) => i.amount,
    )
  const move = (n) => setMonth(addMonths(first, n).slice(0, 7))
  const chip = (i) => {
    const cls = `chip${i.kind === 'paid' ? ' chip--paid' : i.kind === 'note' ? ' chip--note' : i.kind === 'due' && i.day < today ? ' chip--late' : ''}`,
      body = (
        <>
          <span className="clip" style={{ display: 'block' }}>
            {i.title}
          </span>
          {i.amount > 0 && <b className="num">{money(i.amount)}</b>}
        </>
      )
    return (
      <button
        key={i.id}
        className={cls}
        title={`${i.title}, ${i.note}${i.amount ? `, ${money(i.amount)}` : ''}${i.kind === 'paid' ? ', שולם' : ''}`}
        draggable={i.kind === 'due'}
        onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)}
        onClick={() => setEditing(i)}
      >
        {body}
      </button>
    )
  }
  return (
    <>
      <header className="head">
        <div>
          <h1>לוח תשלומים</h1>
          <p className="muted">
            יורדים החודש <Money n={due} />, כבר שולמו <Money n={paid} />. כולל מע״מ.
          </p>
        </div>
        <div className="row">
          <select className="input" style={{ width: 'auto' }} aria-label="פרויקט" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">כל הפרויקטים הפעילים</option>
            {db.bud_projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </header>
      <section className="sheet">
        <div className="sheet__head">
          <h2 aria-live="polite">{monthName(month, true)}</h2>
          <div className="row">
            <button className="icon" aria-label="החודש הקודם" onClick={() => move(-1)}>
              <ChevronRight size={22} />
            </button>
            <button className="btn btn--s" onClick={() => setMonth(today.slice(0, 7))}>
              היום
            </button>
            <button className="icon" aria-label="החודש הבא" onClick={() => move(1)}>
              <ChevronLeft size={22} />
            </button>
          </div>
        </div>
        <div className="cal">
          {DAYS.map((d) => (
            <div key={d} className="cal__d">
              {d}
            </div>
          ))}
          {days.map((d) => {
            const list = by.get(d) ?? []
            return (
              <div
                key={d}
                className={`cal__c${d.startsWith(month) ? '' : ' cal__c--out'}${over === d ? ' cal__c--over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(d)
                }}
                onDragLeave={() => setOver('')}
                onDrop={(e) => {
                  e.preventDefault()
                  setOver('')
                  const x = db.bud_expenses.find((r) => r.id === e.dataTransfer.getData('text/plain'))
                  if (x && x.status === 'pending' && x.due_date !== d) void edit('bud_expenses', [x.id], { due_date: d }, `התשלום עבר ל-${showDate(d)}`)
                }}
              >
                <span className={`cal__n${d === today ? ' cal__n--today' : ''}`}>
                  {Number(d.slice(8))}
                  {d === today && <span className="sr"> היום</span>}
                </span>
                {list.slice(0, 4).map(chip)}
                {list.length > 4 && (
                  <details>
                    <summary className="small" style={{ cursor: 'pointer' }}>
                      עוד {list.length - 4}
                    </summary>
                    <div className="stack" style={{ gap: 4 }}>
                      {list.slice(4).map(chip)}
                    </div>
                  </details>
                )}
              </div>
            )
          })}
        </div>
        <div className="agenda">
          {inMonth.length ? (
            <ul className="list">
              {[...inMonth]
                .sort((a, b) => (a.day < b.day ? -1 : 1))
                .map((i) => (
                  <li key={i.id}>
                    <div className="grow">
                      <div className={`small ${i.kind === 'due' && i.day < today ? 'red strong' : 'muted'}`}>{showDate(i.day)}</div>
                      <div>
                        <button className="linkish" onClick={() => setEditing(i)}>
                          {i.title}
                        </button>
                      </div>
                      <div className="small muted">{i.note}</div>
                    </div>
                    {i.amount > 0 && (
                      <div style={{ display: 'grid', justifyItems: 'end' }}>
                        <b>
                          <Money n={i.amount} />
                        </b>
                        {i.e && <StatusButton e={i.e} />}
                      </div>
                    )}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="sheet__body muted">אין תשלומים בחודש הזה.</p>
          )}
        </div>
      </section>
      <div className="legend small" style={{ marginTop: 16 }}>
        <span className="key" style={{ ['--k']: 'var(--mist)' }}>
          ממתין
        </span>
        <span className="key" style={{ ['--k']: 'var(--red)' }}>
          באיחור
        </span>
        <span className="key" style={{ ['--k']: 'var(--green)' }}>
          שולם
        </span>
        <span className="key" style={{ ['--k']: 'var(--amber)' }}>
          תזכורת
        </span>
        <span className="muted">במחשב אפשר לגרור תשלום ליום אחר. לחיצה פותחת אותו לעריכה.</span>
      </div>
      {editing?.e && <ExpenseForm key={editing.id} expense={editing.e} onClose={() => setEditing(null)} />}
      {editing?.l && <LineForm key={editing.id} project={db.bud_projects.find((p) => p.id === editing.l.project_id)} line={editing.l} onClose={() => setEditing(null)} />}
      {editing?.r && <ReminderForm key={editing.id} reminder={editing.r} onClose={() => setEditing(null)} />}
    </>
  )
}
