import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { parseDay, sixWeeks } from '../lib/day.js'
import { addDays, addMonths, israelToday, monthName, showDate } from '../lib/format.js'
import { PopBox, usePop } from './Pop.jsx'

const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const spoken = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthOnly = new Intl.DateTimeFormat('he-IL', { month: 'long', timeZone: 'UTC' })
const touch = () => matchMedia('(pointer: coarse)').matches

function Steps({ title, onTitle, open, back, next, onBack, onNext }) {
  return (
    <div className="dcal__top">
      {onTitle ? (
        <button type="button" className="dcal__title" aria-expanded={open} aria-label={`${title}, מעבר לחודש אחר`} onClick={onTitle}>
          <span aria-live="polite">{title}</span>
          <ChevronDown size={18} aria-hidden />
        </button>
      ) : (
        <b className="dcal__title num" aria-live="polite">
          {title}
        </b>
      )}
      <button type="button" className="icon" aria-label={back} onClick={onBack}>
        <ChevronRight size={20} />
      </button>
      <button type="button" className="icon" aria-label={next} onClick={onNext}>
        <ChevronLeft size={20} />
      </button>
    </div>
  )
}

/* twelve months of one year */
export function MonthGrid({ value, min, max, onPick }) {
  const [year, setYear] = useState(+value.slice(0, 4)),
    now = israelToday().slice(0, 7)
  return (
    <div className="dcal">
      <Steps title={String(year)} back="השנה הקודמת" next="השנה הבאה" onBack={() => setYear(year - 1)} onNext={() => setYear(year + 1)} />
      <div className="dcal__months">
        {Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).map((m) => (
          <button key={m} type="button" aria-pressed={m === value} aria-current={m === now ? 'date' : undefined} disabled={(min && m < min.slice(0, 7)) || (max && m > max.slice(0, 7))} onClick={() => onPick(m)}>
            {monthOnly.format(new Date(`${m}-01T00:00:00Z`))}
          </button>
        ))}
      </div>
    </div>
  )
}

/* One date field for the whole system. On a computer a date can be typed (5.3.26) or picked; on a phone the calendar is a sheet.
   onChange gets YYYY-MM-DD, or '' when the date was removed. from / to shade the range this date belongs to. */
export function DateField({ label = 'תאריך', value, onChange, min, max, from, to, required, small, autoOpen, onClosed, className = '' }) {
  const today = israelToday(),
    [open, setOpen] = useState(!!autoOpen),
    [draft, setDraft] = useState(null),
    [view, setView] = useState((value || today).slice(0, 7)),
    [at, setAt] = useState(value || today),
    [months, setMonths] = useState(false),
    [still, setStill] = useState(false)
  const box = useRef(null),
    input = useRef(null),
    pop = useRef(null),
    grid = useRef(null),
    follow = useRef(false), // the keyboard is in the grid: the focus goes with the day
    swipe = useRef(null)
  const ok = (d) => !(min && d < min) && !(max && d > max)
  const shut = (why) => {
    setDraft(null)
    if (!open) return
    setOpen(false)
    setMonths(false)
    if (why !== 'out' && !touch()) input.current?.focus()
    onClosed?.(why)
  }
  const show = (keyboard) => {
    if (open) return
    const d = value || (max && today > max ? max : min && today < min ? min : today)
    setAt(d)
    setView(d.slice(0, 7))
    setStill(!!keyboard)
    setOpen(true)
  }
  const place = usePop({ open, pop, btn: input, box, shut, width: 328, room: 436, fixed: true })
  useEffect(() => {
    if (!autoOpen) return
    if (touch()) pop.current?.focus()
    else {
      input.current?.focus()
      input.current?.select()
    }
  }, [autoOpen])
  useEffect(() => {
    if (open && follow.current) grid.current?.querySelector('[tabindex="0"]')?.focus()
    follow.current = false
  }, [at, view, open, months])
  const go = (d) => {
    setAt(d)
    setView(d.slice(0, 7))
  }
  const step = (n) => go(addMonths(at.slice(0, 7) === view ? at : `${view}-01`, n))
  const pick = (d) => {
    onChange(d)
    shut('pick')
  }
  const type = (e) => {
    const t = e.target.value,
      d = parseDay(t, today)
    setDraft(t)
    if (d && ok(d)) {
      onChange(d)
      go(d)
    } else if (!t.trim() && !required) onChange('')
  }
  const inField = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      follow.current = true
      if (open) {
        grid.current?.querySelector('[tabindex="0"]')?.focus()
        follow.current = false
      } else show(true)
    } else if (e.key === 'Enter' && open) {
      e.preventDefault()
      shut('enter')
    }
  }
  const inGrid = (e) => {
    const dow = new Date(`${at}T00:00:00Z`).getUTCDay(),
      d = { ArrowRight: () => addDays(at, -1), ArrowLeft: () => addDays(at, 1), ArrowUp: () => addDays(at, -7), ArrowDown: () => addDays(at, 7), Home: () => addDays(at, -dow), End: () => addDays(at, 6 - dow), PageUp: () => addMonths(at, e.shiftKey ? -12 : -1), PageDown: () => addMonths(at, e.shiftKey ? 12 : 1) }[e.key]
    if (!d) return
    e.preventDefault()
    follow.current = true
    go(d())
  }
  const bad = draft !== null && !!draft.trim() && !(parseDay(draft, today) && ok(parseDay(draft, today)))
  const a = from && value && from < value ? from : value && to && value < to ? value : '',
    b = a === from ? value : to
  return (
    <div
      ref={box}
      className={`picker datef${small ? ' picker--s' : ''}${className ? ` ${className}` : ''}`}
      onBlur={(e) => {
        if (e.relatedTarget && !box.current.contains(e.relatedTarget)) shut('out')
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.preventDefault()
        e.stopPropagation()
        if (months) setMonths(false)
        else shut('escape')
      }}
    >
      <input
        ref={input}
        className={`input${small ? ' input--s' : ''}`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        readOnly={touch()}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={bad || undefined}
        placeholder="בחירת תאריך"
        value={draft ?? showDate(value)}
        onClick={() => show()}
        onChange={type}
        onKeyDown={inField}
      />
      <CalendarDays size={18} aria-hidden />
      {open && (
        <PopBox refer={pop} place={place} label={label} shut={shut} still={still} className="picker__pop--date" role="dialog" aria-label={`לוח שנה: ${label}`} tabIndex={-1}>
          {months ? (
            <MonthGrid
              value={view}
              min={min}
              max={max}
              onPick={(m) => {
                follow.current = !touch()
                go(addMonths(`${m}-01`, 0))
                setMonths(false)
              }}
            />
          ) : (
            <div className="dcal">
              <Steps title={monthName(view, true)} onTitle={() => setMonths(true)} open={false} back="החודש הקודם" next="החודש הבא" onBack={() => step(-1)} onNext={() => step(1)} />
              <div className="dcal__week" aria-hidden>
                {WEEK.map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div
                ref={grid}
                className="dcal__days"
                role="grid"
                aria-label={monthName(view, true)}
                onKeyDown={inGrid}
                onTouchStart={(e) => (swipe.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null)}
                onTouchEnd={(e) => {
                  const [x, y] = swipe.current ?? [],
                    t = e.changedTouches[0]
                  if (x === undefined) return
                  const dx = t.clientX - x
                  if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(t.clientY - y)) {
                    e.preventDefault()
                    step(dx > 0 ? 1 : -1) // right to left: the next month comes from the left
                  }
                }}
              >
                {sixWeeks(view).map((w) => (
                  <div key={w[0]} role="row">
                    {w.map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="gridcell"
                        tabIndex={d === (at.slice(0, 7) === view ? at : `${view}-01`) ? 0 : -1}
                        disabled={!ok(d)}
                        aria-label={spoken.format(new Date(`${d}T00:00:00Z`))}
                        aria-selected={d === value}
                        aria-current={d === today ? 'date' : undefined}
                        className={`${d.slice(0, 7) === view ? '' : 'is-out'}${a && d >= a && d <= b ? ' is-in' : ''}${a && d === a ? ' is-from' : ''}${a && d === b ? ' is-to' : ''}`}
                        onClick={() => pick(d)}
                      >
                        <span>{+d.slice(8)}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <div className="dcal__foot">
                <button type="button" disabled={!ok(today)} onClick={() => pick(today)}>
                  היום
                </button>
                {!required && value && (
                  <button type="button" onClick={() => pick('')}>
                    ניקוי
                  </button>
                )}
              </div>
            </div>
          )}
        </PopBox>
      )}
    </div>
  )
}
