import { AlertTriangle, Check, ChevronDown, CircleDashed, Plus, TrendingUp, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { money, pct } from '../lib/format.js'

export const Money = ({ n, sign }) => <span className={`num${sign && n < -0.5 ? ' red' : ''}`}>{money(n)}</span>

export function Dialog({ title, onClose, wide, children }) {
  const ref = useRef(null),
    id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d.open) d.showModal()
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
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {children}
      {error ? (
        <small className="err" role="alert">
          {error}
        </small>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </label>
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
export function Picker({ label, value, options, onPick, onCreate, placeholder = 'בחירה', clearable }) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(''),
    [at, setAt] = useState(0),
    [busy, setBusy] = useState(false)
  const box = useRef(null),
    btn = useRef(null),
    id = useId()
  const text = q.trim(),
    hits = options.filter((o) => !text || o.name.includes(text) || o.group?.includes(text))
  const canCreate = !!onCreate && !!text && !options.some((o) => o.name === text)
  const none = !!clearable && !!value && !text ? 1 : 0 // the first option is then "nothing"
  const total = none + hits.length + (canCreate ? 1 : 0),
    chosen = options.find((o) => o.id === value)
  useEffect(() => {
    if (!open) return
    const out = (e) => {
      if (!box.current?.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', out)
    return () => document.removeEventListener('pointerdown', out)
  }, [open])
  useEffect(() => {
    document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: 'nearest' })
  }, [at, id, open])
  const close = () => {
    setOpen(false)
    setQ('')
    setAt(0)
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
  let group = ''
  return (
    <div className="picker" ref={box}>
      <button
        ref={btn}
        type="button"
        className="picker__btn"
        data-empty={chosen ? undefined : ''}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${chosen?.name ?? placeholder}`}
        onClick={() => setOpen(!open)}
      >
        <span className="clip">{chosen?.name ?? placeholder}</span>
        <ChevronDown size={18} aria-hidden />
      </button>
      {open && (
        <div className="picker__pop">
          <input
            className="input"
            autoFocus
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
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setAt(Math.min(total - 1, at + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setAt(Math.max(0, at - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                if (total) void pick(at)
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close()
              } else if (e.key === 'Tab') setOpen(false)
            }}
          />
          <div className="picker__list" role="listbox" id={id} aria-label={label}>
            {none > 0 && (
              <div id={`${id}-0`} role="option" aria-selected={at === 0} className="picker__o muted" onPointerMove={() => setAt(0)} onClick={() => void pick(0)}>
                ללא
              </div>
            )}
            {hits.map((o, k) => {
              const i = k + none
              const head = o.group && o.group !== group ? (group = o.group) : ''
              return (
                <div key={o.id}>
                  {head && <div className="picker__g">{head}</div>}
                  <div id={`${id}-${i}`} role="option" aria-selected={i === at} className="picker__o" onPointerMove={() => setAt(i)} onClick={() => void pick(i)}>
                    <span>{o.name}</span>
                    {o.id === value ? <Check size={18} aria-label="נבחר" /> : o.note ? <span className="muted small num">{o.note}</span> : null}
                  </div>
                </div>
              )
            })}
            {canCreate && (
              <div
                id={`${id}-${total - 1}`}
                role="option"
                aria-selected={at === total - 1}
                className="picker__o picker__o--new"
                onPointerMove={() => setAt(total - 1)}
                onClick={() => void pick(total - 1)}
              >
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
    <h3>{title}</h3>
    {children}
  </div>
)

/* a number typed by a person: 1,200 or 1200.50. null = not a number */
export const parseAmount = (s) => {
  const t = s.replace(/[,₪\s]/g, '')
  return /^-?\d+(\.\d{1,2})?$|^-?\d*\.\d{1,2}$/.test(t) ? Number(t) : null
}
export const AmountInput = ({ value, onChange, small, label, autoFocus, onDone }) => (
  <input
    className={`input input--num${small ? ' input--s' : ''}`}
    inputMode="decimal"
    autoComplete="off"
    aria-label={label}
    autoFocus={autoFocus}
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
