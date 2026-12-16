import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LineForm } from '../components/BudgetTab.jsx'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { ReminderForm } from '../components/ListForms.jsx'
import { StatusButton } from '../components/ExpenseTable.jsx'
import { Money, Select } from '../components/Ui.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { isLive, groupBy, lineTotal, sum } from '../lib/calc.js'
import { addDays, addMonths, money, monthName, showDate } from '../lib/format.js'
import { useStore } from '../lib/store.jsx'
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

export default function Calendar() {
  const { db, today, edit } = useStore(),
    [month, setMonth] = useState(today.slice(0, 7)),
    [project, setProject] = useState(''),
    [editing, setEditing] = useState(null),
    [over, setOver] = useState(''),
    [sel, setSel] = useState(''),
    addExpense = useAddExpense()
  const items = useMemo(() => {
    const name = new Map([...db.bud_categories, ...db.bud_suppliers, ...db.bud_projects].map((x) => [x.id, x.name])),
      units = new Map(db.bud_units.map((u) => [u.id, u]))
    const live = new Set(db.bud_projects.filter((p) => (project ? p.id === project : p.status === 'active')).map((p) => p.id))
    return [
      ...db.bud_expenses
        .filter((e) => live.has(e.project_id) && isLive(e))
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
  const move = (n) => {
    setSel('')
    setMonth(addMonths(first, n).slice(0, 7))
  }
  const chip = (i) => {
    const cls = `chip${i.kind === 'paid' ? ' chip--paid' : i.kind === 'note' ? ' chip--note' : i.kind === 'plan' ? ' chip--plan' : i.kind === 'due' && i.day < today ? ' chip--late' : ''}`,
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
  const late = sum(items.filter((i) => i.kind === 'due' && i.day < today), (i) => i.amount),
    shown = sel ? (by.get(sel) ?? []) : [...inMonth].sort((a, b) => (a.day < b.day ? -1 : 1))
  const row = (i) => (
    <li key={i.id}>
      <div className="grow">
        {!sel && <div className={`small ${i.kind === 'due' && i.day < today ? 'red strong' : 'muted'}`}>{showDate(i.day)}</div>}
        <div>
          <button className="linkish" onClick={() => setEditing(i)}>
            {i.title}
          </button>
        </div>
        <div className="small muted">{i.note}</div>
      </div>
      {i.amount > 0 && (
        <div style={{ display: 'grid', justifyItems: 'end', gap: 4 }}>
          <b>
            <Money n={i.amount} />
          </b>
          {i.e && <StatusButton e={i.e} />}
        </div>
      )}
    </li>
  )
  return (
    <div className="calpage">
      <header className="calhead">
        <div className="calhead__side">
          <h1>לוח תשלומים</h1>
          <Select className="picker--fit" label="פרויקט" value={project} onChange={setProject} options={[{ id: '', name: 'כל הפרויקטים הפעילים' }, ...db.bud_projects.map((p) => ({ id: p.id, name: p.name }))]} />
        </div>
        <div className="calhead__month">
          <button className="calhead__go" aria-label="החודש הקודם" onClick={() => move(-1)}>
            <ChevronRight size={26} />
          </button>
          <h2 aria-live="polite">{monthName(month, true)}</h2>
          <button className="calhead__go" aria-label="החודש הבא" onClick={() => move(1)}>
            <ChevronLeft size={26} />
          </button>
        </div>
        <div className="calhead__today">
          <button className="btn btn--s" disabled={month === today.slice(0, 7)} onClick={() => setMonth(today.slice(0, 7))}>
            חזרה להיום
          </button>
        </div>
        <dl className="calhead__sums">
          <div>
            <dt>עוד יורדים החודש</dt>
            <dd>
              <Money n={due} />
            </dd>
          </div>
          <div>
            <dt>שולמו החודש</dt>
            <dd>
              <Money n={paid} />
            </dd>
          </div>
          <div className={late ? 'is-late' : ''}>
            <dt>באיחור, מכל החודשים</dt>
            <dd>
              <Money n={late} />
            </dd>
          </div>
        </dl>
      </header>
      <div className="cal">
        {DAYS.map((d) => (
          <div key={d} className="cal__d">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const list = by.get(d) ?? [],
            total = sum(list.filter((i) => i.kind === 'due' || i.kind === 'paid'), (i) => i.amount),
            kinds = [...new Set(list.map((i) => (i.kind === 'due' && i.day < today ? 'late' : i.kind)))]
          return (
            <div
              key={d}
              className={`cal__c${d.startsWith(month) ? '' : ' cal__c--out'}${over === d ? ' cal__c--over' : ''}${d === today ? ' cal__c--today' : ''}${sel === d ? ' cal__c--sel' : ''}${list.length ? ' cal__c--has' : ''}`}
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
              <button className="cal__n" aria-pressed={sel === d} aria-label={`${showDate(d)}${list.length ? `, ${list.length} רשומות${total ? `, ${money(total)}` : ''}` : ''}${d === today ? ', היום' : ''}`} onClick={() => setSel(sel === d ? '' : d)}>
                {Number(d.slice(8))}
              </button>
              <span className="cal__dots" aria-hidden>
                {kinds.map((k) => (
                  <i key={k} className={`dot--${k}`} />
                ))}
              </span>
              <div className="cal__list">
                {list.slice(0, 3).map(chip)}
                {list.length > 3 && (
                  <button className="cal__more" onClick={() => setSel(d)}>
                    עוד {list.length - 3}
                  </button>
                )}
              </div>
              {list.length > 1 && total > 0 && <span className="cal__sum num">{money(total)}</span>}
            </div>
          )
        })}
      </div>
      <div className="legend small calkey">
        <span className="lkey">
          <i className="dot--due" /> עוד לא שולם
        </span>
        <span className="lkey">
          <i className="dot--late" /> באיחור
        </span>
        <span className="lkey">
          <i className="dot--paid" /> שולם
        </span>
        <span className="lkey">
          <i className="dot--plan" /> מתוכנן בתקציב
        </span>
        <span className="lkey">
          <i className="dot--note" /> תזכורת
        </span>
        <span className="muted desk">גוררים תשלום ליום אחר כדי לדחות אותו. לחיצה על יום פותחת אותו.</span>
      </div>
      <section className={`sheet calday${sel ? ' is-open' : ''}`} aria-live="polite">
        <div className="sheet__head">
          <h2>{sel ? showDate(sel) : `כל התשלומים ב${monthName(month, true)}`}</h2>
          {sel && (
            <div className="row">
              <button className="btn btn--s btn--main" onClick={() => addExpense({ dueDate: sel, projectId: project || undefined })}>
                תשלום ביום הזה
              </button>
              <button className="btn btn--s" onClick={() => setSel('')}>
                סגירה
              </button>
            </div>
          )}
        </div>
        {shown.length ? <ul className="list">{shown.map(row)}</ul> : <p className="sheet__body muted">{sel ? 'אין תשלומים ביום הזה.' : 'אין תשלומים בחודש הזה.'}</p>}
      </section>
      {editing?.e && <ExpenseForm key={editing.id} expense={editing.e} onClose={() => setEditing(null)} />}
      {editing?.l && <LineForm key={editing.id} project={db.bud_projects.find((p) => p.id === editing.l.project_id)} line={editing.l} onClose={() => setEditing(null)} />}
      {editing?.r && <ReminderForm key={editing.id} reminder={editing.r} onClose={() => setEditing(null)} />}
    </div>
  )
}
