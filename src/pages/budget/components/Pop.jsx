import { X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'

/* Where a dropdown stands: under its button, above it when there is no room, and a sheet at the bottom of a phone.
   `room` is the height of a window that must be seen whole (a calendar); without it the window shrinks and scrolls (a list). */
export function usePop({ open, pop, btn, box, shut, width: least = 270, fixed, room }) {
  const [place, setPlace] = useState(null)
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
        up = below < (room ?? 280) && above > below,
        width = fixed ? least : Math.min(Math.max(r.width, least), innerWidth - 24),
        left = Math.min(Math.max(12, r.right - width), innerWidth - width - 12)
      const y = up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }
      setPlace({
        style: { width, left, transformOrigin: `${up ? 'bottom' : 'top'} right`, ...(!room ? { maxHeight: Math.min(400, up ? above : below), ...y } : Math.max(above, below) < room ? { top: Math.max(12, innerHeight - room - 12) } : y) },
      })
    }
    put()
    const out = (e) => {
      if (!box.current?.contains(e.target)) shut('out')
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
  return place
}

/* the window itself. The dim part above the sheet belongs to it, so a touch there closes it and presses nothing underneath */
export const PopBox = ({ refer, place, label, shut, still, className = '', children, ...rest }) => (
  <div
    ref={refer}
    popover="manual"
    className={`picker__pop${place?.sheet ? ' picker__pop--sheet' : ''}${still ? ' is-still' : ''}${className ? ` ${className}` : ''}`}
    style={place?.style}
    onClick={(e) => e.target === e.currentTarget && place?.sheet && shut('out')}
    {...rest}
  >
    <div className="picker__head">
      <b>{label}</b>
      <button type="button" className="icon" aria-label="סגירה" onClick={() => shut('escape')}>
        <X size={20} />
      </button>
    </div>
    {children}
  </div>
)

/* a button that opens a window of any kind; children is a function that gets a way to close */
export function PopButton({ label, className, text, width, room, children }) {
  const [open, setOpen] = useState(false),
    box = useRef(null),
    btn = useRef(null),
    pop = useRef(null)
  const shut = (why) => {
    setOpen(false)
    if (why !== 'out') btn.current?.focus()
  }
  const place = usePop({ open, pop, btn, box, shut, width, room, fixed: true })
  return (
    <span
      ref={box}
      className="popbutton"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.preventDefault()
        e.stopPropagation()
        shut('escape')
      }}
    >
      <button ref={btn} type="button" className={className} aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {text}
      </button>
      {open && (
        <PopBox refer={pop} place={place} label={label} shut={shut} role="dialog" aria-label={label}>
          {children(shut)}
        </PopBox>
      )}
    </span>
  )
}
