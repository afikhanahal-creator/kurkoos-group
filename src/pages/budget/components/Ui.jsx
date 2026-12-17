import { AlertTriangle, Check, ChevronDown, CircleDashed, FileText, Plus, Search, TrendingUp, Upload, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { money, pct } from '../lib/format.js'
import { Rings } from './Brand.jsx'

export const Money = ({ n, sign }) => <span className={`num${sign && n < -0.5 ? ' red' : ''}`}>{money(n)}</span>

export function Dialog({ title, onClose, wide, children }) {
  const ref = useRef(null),
    id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d.open) d.showModal()
    // the dialog opens on its close button: start from the first field instead (autoFocus runs while it is still hidden)
    d.querySelector('[data-focus]')?.focus()
    window.dispatchEvent(new Event('dialogs'))
    return () => {
      d.close()
      window.dispatchEvent(new Event('dialogs'))
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? ' dialog--wide' : ''}`}
      aria-labelledby={id}
      onCancel={(e) => {
        if (e.target !== ref.current) return
        e.preventDefault()
        onClose()
      }}
    >
      <div className="dialog__head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="סגירה">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Field({ label, hint, error, wide, children }) {
  const Box = [Picker, Select, FilePick, Segments].includes(children?.type) ? 'div' : 'label' // a label would press the button inside it again
  return (
    <Box className={`field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {children}
      {error ? (
        <small className="err" role="alert">
          {error}
        </small>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </Box>
  )
}

export function Segments({ label, value, options, onChange }) {
  const name = useId()
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, t]) => (
        <label key={v}>
          <input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} />
          <span>{t}</span>
        </label>
      ))}
    </div>
  )
}
/* One dropdown for the whole system: a search box when the list is long, keys, groups and notes.
   It opens above everything (also inside a dialog), turns upwards when there is no room, and is a sheet at the bottom on a phone. */
export function Picker({ label, value, options, onPick, onCreate, placeholder = 'בחירה', clearable, clearText = 'ללא', small, autoOpen, onClosed, className = '' }) {
  const [open, setOpen] = useState(!!autoOpen),
    [q, setQ] = useState(''),
    [at, setAt] = useState(0),
    [busy, setBusy] = useState(false),
    [place, setPlace] = useState(null)
  const box = useRef(null),
    btn = useRef(null),
    pop = useRef(null),
    list = useRef(null),
    id = useId()
  const search = !!onCreate || options.length > 8
  const text = q.trim(),
    hits = options.filter((o) => !text || o.name.includes(text) || o.group?.includes(text))
  const canCreate = !!onCreate && !!text && !options.some((o) => o.name === text)
  const none = !!clearable && !!value && !text ? 1 : 0 // the first option is then "nothing"
  const total = none + hits.length + (canCreate ? 1 : 0),
    chosen = options.find((o) => o.id === value)
  const shut = () => {
    setOpen(false)
    setQ('')
    onClosed?.()
  }
  const toggle = () => {
    if (open) return shut()
    setAt(Math.max(0, options.findIndex((o) => o.id === value)) + (clearable && value ? 1 : 0))
    setOpen(true)
  }
  useLayoutEffect(() => {
    if (!open) return
    const p = pop.current
    if (p.showPopover && !p.matches(':popover-open')) p.showPopover()
    const put = () => {
      if (innerWidth <= 820) {
        // the keyboard of a phone covers the bottom of the page: the sheet stands above it
        const v = window.visualViewport,
          under = v ? Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) : 0
        return setPlace({ sheet: true, style: under > 60 ? { bottom: under, maxHeight: Math.round(v.height - 12) } : undefined })
      }
      const r = btn.current.getBoundingClientRect(),
        below = innerHeight - r.bottom - 14,
        above = r.top - 14,
        up = below < 280 && above > below,
        width = Math.min(Math.max(r.width, 270), innerWidth - 24)
      setPlace({ width, left: Math.min(Math.max(12, r.right - width), innerWidth - width - 12), maxHeight: Math.min(400, up ? above : below), ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) })
    }
    put()
    // on a touch screen the list comes first; the keyboard opens only when the search is pressed
    ;((!matchMedia('(pointer: coarse)').matches && p.querySelector('input')) || list.current)?.focus({ preventScroll: true })
    const out = (e) => {
      if (!box.current?.contains(e.target)) shut()
    }
    const moved = (e) => !p.contains(e.target) && put()
    document.addEventListener('pointerdown', out)
    addEventListener('resize', put)
    addEventListener('scroll', moved, true)
    window.visualViewport?.addEventListener('resize', put)
    window.visualViewport?.addEventListener('scroll', put)
    return () => {
      document.removeEventListener('pointerdown', out)
      removeEventListener('resize', put)
      removeEventListener('scroll', moved, true)
      window.visualViewport?.removeEventListener('resize', put)
      window.visualViewport?.removeEventListener('scroll', put)
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: 'nearest' })
  }, [at, id, open, place])
  const close = () => {
    shut()
    btn.current?.focus()
  }
  const pick = async (x) => {
    if (none && x === 0) {
      onPick(null)
      close()
      return
    }
    const i = x - none
    if (i < hits.length) {
      onPick(hits[i].id)
      close()
      return
    }
    if (!canCreate || busy) return
    setBusy(true)
    const made = await onCreate(text)
    setBusy(false)
    if (made) {
      onPick(made)
      close()
    }
  }
  const keys = (e) => {
    const go = { ArrowDown: Math.min(total - 1, at + 1), ArrowUp: Math.max(0, at - 1), ...(search ? {} : { Home: 0, End: total - 1 }) }[e.key]
    if (go !== undefined) {
      e.preventDefault()
      setAt(go)
    } else if (e.key === 'Enter' || (!search && e.key === ' ')) {
      e.preventDefault()
      if (total) void pick(at)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') shut()
  }
  let group = ''
  return (
    <div className={`picker${small ? ' picker--s' : ''}${className ? ` ${className}` : ''}`} ref={box}>
      <button
        ref={btn}
        type="button"
        className="picker__btn"
        data-empty={chosen && chosen.id !== '' ? undefined : ''}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.name ?? placeholder}`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            toggle()
          }
        }}
      >
        <span className="clip">{chosen?.name ?? placeholder}</span>
        <ChevronDown size={18} aria-hidden />
      </button>
      {open && (
        <div ref={pop} popover="manual" className={`picker__pop${place?.sheet ? ' picker__pop--sheet' : ''}`} style={place?.sheet ? place.style : (place ?? undefined)}>
          <div className="picker__head">
            <b>{label}</b>
            <button type="button" className="icon" aria-label="סגירה" onClick={close}>
              <X size={20} />
            </button>
          </div>
          {search && (
            <div className="picker__search">
              <Search size={17} aria-hidden />
              <input
                role="combobox"
                aria-expanded
                aria-controls={id}
                aria-activedescendant={total ? `${id}-${at}` : undefined}
                aria-label={`חיפוש ${label}`}
                placeholder={onCreate ? 'חיפוש, או שם חדש' : 'חיפוש'}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setAt(0)
                }}
                onKeyDown={keys}
              />
            </div>
          )}
          <div className="picker__list" role="listbox" id={id} ref={list} aria-label={label} tabIndex={-1} aria-activedescendant={!search && total ? `${id}-${at}` : undefined} onKeyDown={search ? undefined : keys}>
            {none > 0 && (
              <div id={`${id}-0`} role="option" aria-selected={false} data-at={at === 0 || undefined} className="picker__o muted" onPointerMove={(e) => e.pointerType === 'mouse' && setAt(0)} onClick={() => void pick(0)}>
                {clearText}
              </div>
            )}
            {hits.map((o, k) => {
              const i = k + none
              const head = o.group && o.group !== group ? (group = o.group) : ''
              return (
                <div key={o.id}>
                  {head && <div className="picker__g">{head}</div>}
                  <div id={`${id}-${i}`} role="option" aria-selected={o.id === value} data-at={i === at || undefined} className="picker__o" onPointerMove={(e) => e.pointerType === 'mouse' && setAt(i)} onClick={() => void pick(i)}>
                    <span className="picker__name">{o.name}</span>
                    {o.note && <span className="muted small num">{o.note}</span>}
                    {o.id === value && <Check size={18} aria-hidden />}
                  </div>
                </div>
              )
            })}
            {canCreate && (
              <div id={`${id}-${total - 1}`} role="option" aria-selected={false} data-at={at === total - 1 || undefined} className="picker__o picker__o--new" onPointerMove={(e) => e.pointerType === 'mouse' && setAt(total - 1)} onClick={() => void pick(total - 1)}>
                <span>
                  <Plus size={16} aria-hidden /> הוספת ״{text}״
                </span>
              </div>
            )}
            {!total && <div className="picker__g">{onCreate ? 'אין תוצאות. הקלידו שם כדי להוסיף.' : 'אין תוצאות'}</div>}
          </div>
        </div>
      )}
    </div>
  )
}
/* a closed list: [[value, name]] or [{ id, name, group, note }] */
export const Select = ({ value, onChange, options, ...rest }) => <Picker {...rest} value={value} onPick={onChange} options={options.map((o) => (Array.isArray(o) ? { id: o[0], name: o[1] } : o))} />

/* choosing a file: press it, or drop the file on it */
export function FilePick({ label, accept, file, text = 'בחירת קובץ או גרירה לכאן', onPick }) {
  const [over, setOver] = useState(false),
    input = useRef(null)
  return (
    <div
      className={`filepick${over ? ' is-over' : ''}${file ? ' has-file' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files?.[0]
        if (f) onPick(f)
      }}
    >
      <label>
        {file ? <FileText size={20} aria-hidden /> : <Upload size={20} aria-hidden />}
        <span className="clip">{file?.name ?? text}</span>
        <input
          ref={input}
          type="file"
          className="sr"
          aria-label={label}
          accept={accept}
          onChange={(e) => {
            if (e.target.files?.[0]) onPick(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {file && (
        <button type="button" className="icon" aria-label="הסרת הקובץ" onClick={() => onPick(null)}>
          <X size={18} />
        </button>
      )}
    </div>
  )
}

const HEALTH = {
  ok: ['בתקציב', Check],
  near: ['קרוב לתקרה', TrendingUp],
  over: ['חריגה', AlertTriangle],
  unplanned: ['בלי תקציב', AlertTriangle],
  idle: ['טרם התחיל', CircleDashed],
}
export function HealthTag({ h, p }) {
  const [t, I] = HEALTH[h]
  return (
    <span className={`tag tag--${h}`}>
      <I size={15} aria-hidden />
      {t}
      {h === 'over' && p ? ` ${pct(p - 100)}` : ''}
    </span>
  )
}

/* the budget as a dimension line: paid, waiting, what is left, and where the schedule stands */
export function Ruler({ budget, paid, pending, time, small }) {
  const used = Math.max(0, paid) + Math.max(0, pending),
    over = budget > 0 ? Math.max(0, used - budget) : 0
  const full = Math.max(budget, used) || 1,
    w = (n) => `${(Math.max(0, n) / full) * 100}%`
  const inPaid = Math.min(Math.max(0, paid), budget || full),
    inPending = Math.min(Math.max(0, pending), Math.max(0, (budget || full) - inPaid))
  return (
    <div
      className={`ruler${small ? ' ruler--s' : ''}`}
      role="img"
      aria-label={`שולם ${money(paid)}, ממתין ${money(pending)}, מתוך ${money(budget)}${over ? `, חריגה של ${money(over)}` : ''}${time != null ? `. עבר ${pct(time)} מהזמן` : ''}`}
    >
      <div className="ruler__track">
        {inPaid > 0 && <div className="ruler__paid" style={{ width: w(inPaid) }} />}
        {inPending > 0 && <div className="ruler__pending" style={{ width: w(inPending) }} />}
        {over > 0 && <div className="ruler__over" style={{ width: w(over) }} />}
      </div>
      <div className="ruler__ticks" />
      {time != null && !small && (
        <div className="ruler__mark" style={{ right: `${time}%` }}>
          <span className="ruler__marktext" style={time > 85 ? { transform: 'none', left: 0 } : time < 15 ? { transform: 'none', right: 0 } : undefined}>
            היום, {pct(time)} מהזמן
          </span>
        </div>
      )}
    </div>
  )
}

export const Empty = ({ title, children }) => (
  <div className="empty">
    <Rings />
    <h3>{title}</h3>
    {children}
  </div>
)

/* a number typed by a person: 1,200 or 1200.50. null = not a number */
export const parseAmount = (s) => {
  const t = s.replace(/[,₪\s]/g, '')
  return /^-?\d+(\.\d{1,2})?$|^-?\d*\.\d{1,2}$/.test(t) ? Number(t) : null
}
export const AmountInput = ({ value, onChange, small, label, autoFocus, onDone, 'data-focus': first }) => (
  <input
    className={`input input--num${small ? ' input--s' : ''}`}
    inputMode="decimal"
    autoComplete="off"
    aria-label={label}
    autoFocus={autoFocus}
    data-focus={first}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder="0"
    onFocus={(e) => e.target.select()}
    onBlur={() => {
      onDone
        ? onDone(true)
        : (() => {
            const n = parseAmount(value)
            if (n !== null) onChange(n.toLocaleString('en-US', { maximumFractionDigits: 2 }))
          })()
    }}
    onKeyDown={(e) => {
      if (onDone && e.key === 'Enter') {
        e.preventDefault()
        e.currentTarget.blur()
      }
      if (onDone && e.key === 'Escape') {
        e.stopPropagation()
        onDone(false)
      }
    }}
  />
)
