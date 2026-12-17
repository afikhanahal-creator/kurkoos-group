import { Check, ChevronDown, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { LineForm } from '../components/BudgetTab.jsx'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { ReminderForm } from '../components/ListForms.jsx'
import { StatusButton } from '../components/ExpenseTable.jsx'
import { Money, Select } from '../components/Ui.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { isLive, groupBy, lineTotal, sum } from '../lib/calc.js'
import { addDays, addMonths, money, monthName, showDate } from '../lib/format.js'
import { useStore } from '../lib/store.jsx'
import { MonthGrid } from '../components/DateField.jsx'
import { PopButton } from '../components/Pop.jsx'
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const SAYS = { due: 'עוד לא שולם', late: 'באיחור', paid: 'שולם', plan: 'מתוכנן בתקציב', note: 'תזכורת' }
const ORDER = ['late', 'due', 'note', 'paid', 'plan']
const longDay = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const dayName = (d) => longDay.format(new Date(`${d}T00:00:00Z`))
const money1 = (i) => i.kind === 'due' || i.kind === 'paid'
const phone = matchMedia('(max-width: 820px)')
const onPhone = (f) => {
  phone.addEventListener('change', f)
  return () => phone.removeEventListener('change', f)
}

/* The card of one day, beside its square. Hovering shows it; a click keeps it open with its buttons. */
function DayCard({ day, cell, box, kept, busy, onClose, children }) {
  const ref = useRef(null),
    [at, setAt] = useState(null)
  useLayoutEffect(() => {
    const put = () => {
      const c = cell.getBoundingClientRect(),
        b = box.current.getBoundingClientRect(),
        { offsetWidth: w, offsetHeight: h } = ref.current
      const left = c.left - w - 10 >= Math.max(8, b.left - 60),
        mid = c.top + c.height / 2
      const top = Math.min(Math.max(mid - h / 2, 12), Math.max(12, innerHeight - h - 12))
      setAt({ left: (left ? c.left - w - 10 : c.right + 10) - b.left, top: top - b.top, '--tip': `${Math.min(Math.max(mid - top, 22), h - 22)}px`, side: left ? 'left' : 'right' })
    }
    put()
    const watch = new ResizeObserver(put)
    watch.observe(ref.current)
    const b = box.current
    watch.observe(b)
    b.addEventListener('animationend', put) // a month that is still sliding in is measured again once it stands
    return () => {
      watch.disconnect()
      b.removeEventListener('animationend', put)
    }
  }, [day, cell, box, kept])
  useEffect(() => {
    if (!kept) return
    if (!busy) ref.current.focus({ preventScroll: true })
    const key = (e) => {
      if (e.key !== 'Escape' || busy) return
      onClose()
      cell.querySelector('.cal__n')?.focus()
    }
    const out = (e) => {
      if (!busy && !ref.current?.contains(e.target) && !e.target.closest?.('.cal__c, .toasts')) onClose()
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', out)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', out)
    }
  }, [kept, busy, day, cell]) // eslint-disable-line react-hooks/exhaustive-deps
  const { side, ...style } = at ?? { visibility: 'hidden' }
  return (
    <div ref={ref} className={`daycard daycard--${side ?? 'left'}${kept ? ' is-kept' : ''}`} style={style} tabIndex={-1} {...(kept ? { role: 'dialog', 'aria-label': dayName(day) } : { 'aria-hidden': true })}>
      {children}
    </div>
  )
}

export default function Calendar() {
  const { db, today, edit } = useStore(),
    [month, setMonth] = useState(today.slice(0, 7)),
    [project, setProject] = useState(''),
    [editing, setEditing] = useState(null),
    [over, setOver] = useState(''),
    [sel, setSel] = useState(''),
    [hover, setHover] = useState(''),
    [way, setWay] = useState(0),
    small = useSyncExternalStore(onPhone, () => phone.matches),
    box = useRef(null),
    cells = useRef({}),
    touch = useRef(null),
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
  const go = (m) => {
    setSel('')
    setHover('')
    setWay(m < month ? -1 : 1)
    setMonth(m)
  }
  const move = (n) => go(addMonths(first, n).slice(0, 7))
  const kindOf = (i) => (i.kind === 'due' && i.day < today ? 'late' : i.kind)
  const listOf = (d) => [...(by.get(d) ?? [])].sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)) || b.amount - a.amount)
  const totalOf = (list) => sum(list.filter(money1), (i) => i.amount)
  const late = sum(items.filter((i) => kindOf(i) === 'late'), (i) => i.amount)
  const chip = (i) => (
    <button
      key={i.id}
      className={`ev ev--${kindOf(i)}`}
      aria-label={`${i.title}, ${i.note}${i.amount ? `, ${money(i.amount)}` : ''}, ${SAYS[kindOf(i)]}`}
      draggable={i.kind === 'due'}
      onDragStart={(e) => {
        setHover('')
        e.dataTransfer.setData('text/plain', i.id)
      }}
      onClick={() => setEditing(i)}
    >
      <span className="ev__t">{i.title}</span>
      {i.amount > 0 && <span className="ev__n num">{money(i.amount)}</span>}
    </button>
  )
  const row = (i, act = true) => (
    <li key={i.id} className={`dayrow ev--${kindOf(i)}`}>
      <div className="dayrow__t">
        {act ? (
          <button className="dayrow__open" onClick={() => setEditing(i)}>
            {i.title}
          </button>
        ) : (
          <b>{i.title}</b>
        )}
        {i.note && <small>{i.note}</small>}
      </div>
      <div className="dayrow__n">
        {i.amount > 0 && (
          <b>
            <Money n={i.amount} />
          </b>
        )}
        {act && i.e ? (
          <StatusButton e={i.e} />
        ) : (
          <small className="dayrow__s">
            {i.kind === 'paid' && <Check size={14} aria-hidden />}
            {SAYS[kindOf(i)]}
          </small>
        )}
      </div>
    </li>
  )
  const pick = (d) => {
    setSel(sel === d ? '' : d)
    // on a phone the day's payments are listed under the month: bring both into view
    if (small && sel !== d) box.current.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }
  const add = (d) => addExpense({ dueDate: d, projectId: project || undefined })
  const open = small ? '' : sel || (over ? '' : hover),
    openList = open ? listOf(open) : []
  const listed = small && sel ? [sel] : [...new Set(inMonth.map((i) => i.day))].sort()
  return (
    <div className="calpage">
      <header className="calhead">
        <h1 className="sr">לוח תשלומים</h1>
        <h2 aria-live="polite">
          <PopButton
            label="מעבר לחודש אחר"
            className="calhead__month"
            width={328}
            room={330}
            text={
              <>
                {monthName(month, true).replace(/\s*\d+$/, '')} <span>{month.slice(0, 4)}</span>
                <ChevronDown size={24} aria-hidden />
              </>
            }
          >
            {(shut) => (
              <MonthGrid
                value={month}
                onPick={(m) => {
                  if (m !== month) go(m)
                  shut('pick')
                }}
              />
            )}
          </PopButton>
        </h2>
        <div className="calhead__nav">
          <button aria-label="החודש הקודם" onClick={() => move(-1)}>
            <ChevronRight size={22} />
          </button>
          <button className="calhead__today" onClick={() => (month === today.slice(0, 7) ? setSel(today) : go(today.slice(0, 7)))}>
            היום
          </button>
          <button aria-label="החודש הבא" onClick={() => move(1)}>
            <ChevronLeft size={22} />
          </button>
        </div>
        <Select className="picker--fit" label="פרויקט" value={project} onChange={setProject} options={[{ id: '', name: 'כל הפרויקטים הפעילים' }, ...db.bud_projects.map((p) => ({ id: p.id, name: p.name }))]} />
      </header>
      <dl className="calsums">
        <div>
          <dt>
            <i className="dot--paid" /> שולמו החודש
          </dt>
          <dd>
            <Money n={paid} />
          </dd>
        </div>
        <div>
          <dt>
            <i className="dot--due" /> עוד יורדים החודש
          </dt>
          <dd>
            <Money n={due} />
          </dd>
        </div>
        <div className={late ? 'is-late' : ''}>
          <dt>
            <i className="dot--late" /> באיחור, מכל החודשים
          </dt>
          <dd>
            <Money n={late} />
          </dd>
        </div>
      </dl>
      <div
        className="calbox"
        ref={box}
        onPointerLeave={() => setHover('')}
        onTouchStart={(e) => (touch.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null)}
        onTouchEnd={(e) => {
          const from = touch.current,
            to = e.changedTouches[0]
          if (!small || !from) return
          const x = to.clientX - from[0]
          if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(to.clientY - from[1])) move(x > 0 ? 1 : -1)
        }}
      >
        <div className="cal">
          <div className="cal__days">
            {DAYS.map((d, n) => (
              <div key={d}>
                <span className="desk">{d}</span>
                <span className="cal__letter" aria-hidden>
                  {LETTERS[n]}
                </span>
              </div>
            ))}
          </div>
          <div key={month} className={`cal__grid${way ? (way > 0 ? ' is-next' : ' is-prev') : ''}`}>
            {days.map((d, n) => {
              const list = listOf(d),
                total = totalOf(list),
                kinds = [...new Set(list.map(kindOf))],
                most = list.length > 4 ? 3 : 4
              return (
                <div
                  key={d}
                  ref={(el) => {
                    if (el) cells.current[d] = el
                  }}
                  className={`cal__c${d.startsWith(month) ? '' : ' cal__c--out'}${n % 7 > 4 ? ' cal__c--rest' : ''}${over === d ? ' cal__c--over' : ''}${d === today ? ' cal__c--today' : ''}${sel === d ? ' cal__c--sel' : ''}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && !e.buttons && setHover(list.length ? d : '')}
                  onClick={(e) => e.target.closest('.ev') || pick(d)}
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
                  <div className="cal__top">
                    <button className="cal__n" aria-pressed={sel === d} aria-label={`${dayName(d)}${list.length ? `, ${list.length === 1 ? 'רשומה אחת' : `${list.length} רשומות`}${total ? `, ${money(total)}` : ''}` : ''}${d === today ? ', היום' : ''}`}>
                      {Number(d.slice(8))}
                    </button>
                    {list.length > 1 && total > 0 && <span className="cal__sum num">{money(total)}</span>}
                  </div>
                  <span className="cal__dots" aria-hidden>
                    {kinds.slice(0, 3).map((k) => (
                      <i key={k} className={`dot--${k}`} />
                    ))}
                  </span>
                  <div className="cal__list">
                    {list.slice(0, most).map(chip)}
                    {list.length > most && <span className="cal__more">עוד {list.length - most}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        {open && cells.current[open] && (
          <DayCard key={open} day={open} cell={cells.current[open]} box={box} kept={open === sel} busy={!!editing} onClose={() => setSel('')}>
            <div className="daycard__head">
              <div>
                <h3>{dayName(open)}</h3>
                {openList.some(money1) && (
                  <p>
                    {openList.filter(money1).length === 1 ? 'תשלום אחד' : `${openList.filter(money1).length} תשלומים`}, <Money n={totalOf(openList)} />
                  </p>
                )}
              </div>
              {open === sel && (
                <button className="icon" aria-label="סגירה" onClick={() => setSel('')}>
                  <X size={18} />
                </button>
              )}
            </div>
            {openList.length ? <ul>{openList.map((i) => row(i, open === sel))}</ul> : <p className="muted daycard__none">אין תשלומים ביום הזה.</p>}
            {open === sel && (
              <button className="daycard__add" onClick={() => add(open)}>
                <Plus size={18} aria-hidden /> תשלום ביום הזה
              </button>
            )}
          </DayCard>
        )}
      </div>
      <div className="small calkey">
        {['due', 'late', 'paid', 'plan', 'note'].map((k) => (
          <span key={k} className="lkey">
            <i className={`dot--${k}`} /> {SAYS[k]}
          </span>
        ))}
      </div>
      <section className="callist" aria-live="polite">
        <div className="callist__head">
          <h2>{small && sel ? dayName(sel) : 'כל התשלומים החודש'}</h2>
          {small && sel && (
            <button className="btn btn--s" onClick={() => add(sel)}>
              <Plus size={18} aria-hidden /> תשלום ביום הזה
            </button>
          )}
        </div>
        {!listed.some((d) => by.get(d)) && <p className="muted callist__none">{small && sel ? 'אין תשלומים ביום הזה.' : 'אין תשלומים בחודש הזה.'}</p>}
        {listed
          .filter((d) => by.get(d))
          .map((d) => (
            <div key={d} className="callist__day">
              {!(small && sel) && (
                <h3>
                  {dayName(d)}
                  {d === today && ' (היום)'}
                  {totalOf(listOf(d)) > 0 && <Money n={totalOf(listOf(d))} />}
                </h3>
              )}
              <ul>{listOf(d).map((i) => row(i))}</ul>
            </div>
          ))}
      </section>
      {editing?.e && <ExpenseForm key={editing.id} expense={editing.e} onClose={() => setEditing(null)} />}
      {editing?.l && <LineForm key={editing.id} project={db.bud_projects.find((p) => p.id === editing.l.project_id)} line={editing.l} onClose={() => setEditing(null)} />}
      {editing?.r && <ReminderForm key={editing.id} reminder={editing.r} onClose={() => setEditing(null)} />}
    </div>
  )
}
