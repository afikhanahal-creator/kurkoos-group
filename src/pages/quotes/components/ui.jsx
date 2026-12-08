import { LoaderCircle, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { formatNumber, parseNumber } from '../lib/money.js'
import { buttonClass } from './buttonClass.js'

export { buttonClass }

export function Button({ variant, busy = false, className = '', children, disabled, ...rest }) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy} className={buttonClass(variant, className)}>
      {busy && <LoaderCircle className="spin size-5" aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({ label, className = '', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`grid size-11 shrink-0 place-items-center rounded-lg text-soft transition-colors hover:bg-navy/8 hover:text-navy disabled:opacity-30 ${className}`}
    />
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.9375rem] text-soft">{hint}</span>}
    </label>
  )
}

/** A number box that takes what people type ("1,500", "₪1500") and never guesses at what it cannot read. */
export function NumberInput({ value, onChange, decimals = 2, className = '', onEnter, ...rest }) {
  const { allowNegative = false, onFocus, ...inputProps } = rest
  const [draft, setDraft] = useState(null)
  const justFocused = useRef(false)
  const read = (text) => {
    const n = parseNumber(text)
    return n !== null && (allowNegative || n >= 0) && Math.abs(n) <= 9_999_999 ? n : undefined
  }
  const invalid = draft !== null && draft.trim() !== '' && draft.trim() !== '-' && read(draft) === undefined
  return (
    <input
      {...inputProps}
      type="text"
      inputMode={allowNegative ? 'text' : 'decimal'}
      autoComplete="off"
      dir="ltr"
      aria-invalid={invalid}
      className={`input num text-left ${className}`}
      value={draft ?? (value === null ? '' : formatNumber(value, decimals))}
      onFocus={(e) => {
        // The whole number is selected at once, so the first digit typed replaces it.
        flushSync(() => setDraft(value === null ? '' : String(value)))
        e.currentTarget.select()
        justFocused.current = true
        onFocus?.()
      }}
      onMouseUp={(e) => {
        if (justFocused.current) e.preventDefault()
        justFocused.current = false
      }}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        if (!text.trim()) onChange(null)
        else {
          const n = read(text)
          if (n !== undefined) onChange(n)
        }
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter?.()
        }
      }}
    />
  )
}

export function GrowingTextarea({ className = '', ...rest }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.height = '0'
      el.style.height = `${el.scrollHeight + 2}px`
    }
    fit()
    let width = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth
        fit()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [rest.value])
  return <textarea ref={ref} rows={1} {...rest} className={`input resize-none overflow-hidden ${className}`} />
}

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl bg-white p-0 shadow-xl ${wide ? 'max-w-4xl' : 'max-w-lg'}`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-navy">{title}</h2>
          <IconButton label="סגירה" onClick={onClose}>
            <X className="size-6" aria-hidden />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  )
}

// ---- Short messages at the bottom of the screen ----

let listener = null
let nextToast = 1

export function toast(text, options = {}) {
  listener?.({ id: nextToast++, text, ...options })
}

export function Toaster() {
  const [current, setCurrent] = useState(null)
  const box = useRef(null)
  useEffect(() => {
    listener = setCurrent
    return () => {
      listener = null
    }
  }, [])
  useEffect(() => {
    const el = box.current
    if (!current || !el) return
    // A popover opened last is drawn above everything, including an open dialog.
    el.showPopover?.()
    const timer = setTimeout(() => setCurrent(null), current.action || current.bad ? 8000 : 4000)
    return () => {
      clearTimeout(timer)
      el.hidePopover?.()
    }
  }, [current])
  return (
    <div
      ref={box}
      popover="manual"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-auto bottom-24 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-visible bg-transparent"
    >
      {current && (
        <div className={`pointer-events-auto flex items-center gap-4 rounded-lg px-5 py-3 text-white shadow-lg ${current.bad ? 'bg-bad' : 'bg-ink'}`}>
          <span>{current.text}</span>
          {current.action && (
            <button
              type="button"
              className="min-h-9 font-bold underline underline-offset-4"
              onClick={() => {
                current.action?.run()
                setCurrent(null)
              }}
            >
              {current.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
