import { useEffect, useLayoutEffect, useRef, useState } from 'react'
export { moneyRows, stripes } from '../lib/tip.js'

/* What stands behind a bar: a small card over it, for a mouse, for the keyboard and for a finger.
   rows are { k, t, n, sub, c }: c is the colour of the part, and the part under the pointer is the strong one.
   `lone` is a bar that stands by itself (not inside a button): it also opens on focus and on a touch. */
export function BarTip({ as: Tag = 'div', title, rows, foot, lone, className = '', children, ...rest }) {
  const [at, setAt] = useState(null),
    box = useRef(null),
    pop = useRef(null),
    touch = useRef(false)
  const list = rows.filter(Boolean),
    part = (e) => e.target.closest?.('[data-k]')?.dataset.k ?? null,
    middle = () => {
      const r = box.current.getBoundingClientRect()
      return r.left + r.width / 2
    }

  useLayoutEffect(() => {
    const p = pop.current
    if (!at || !p) return
    if (p.showPopover && !p.matches(':popover-open')) p.showPopover()
    const r = box.current.getBoundingClientRect(),
      w = p.offsetWidth,
      h = p.offsetHeight,
      left = Math.min(Math.max(8, at.x - w / 2), innerWidth - w - 8),
      up = r.top - h - 10 >= 8 || r.bottom + h + 10 > innerHeight
    p.style.left = `${left}px`
    p.style.top = `${up ? Math.max(8, r.top - h - 10) : r.bottom + 10}px`
    p.style.setProperty('--ax', `${Math.min(Math.max(14, at.x - left), w - 14)}px`)
    p.dataset.side = up ? 'up' : 'down'
  }, [at])

  const open = !!at
  useEffect(() => {
    if (!open) return
    const shut = () => setAt(null),
      out = (e) => !box.current?.contains(e.target) && shut()
    addEventListener('scroll', shut, true)
    addEventListener('resize', shut)
    document.addEventListener('pointerdown', out)
    return () => {
      removeEventListener('scroll', shut, true)
      removeEventListener('resize', shut)
      document.removeEventListener('pointerdown', out)
    }
  }, [open])

  const alone = lone
    ? {
        tabIndex: 0,
        onFocus: (e) => e.target.matches(':focus-visible') && setAt((a) => a ?? { x: middle(), k: null }),
        onBlur: () => setAt(null),
        onKeyDown: (e) => e.key === 'Escape' && at && (e.stopPropagation(), setAt(null)),
        onClick: (e) => touch.current && setAt(at ? null : { x: e.clientX || middle(), k: part(e) }),
      }
    : null
  return (
    <Tag
      ref={box}
      className={`hastip${className ? ` ${className}` : ''}`}
      onPointerDown={(e) => (touch.current = e.pointerType !== 'mouse')}
      onPointerMove={(e) => e.pointerType === 'mouse' && setAt({ x: e.clientX, k: part(e) })}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
      {...alone}
      {...rest}
    >
      {children}
      {at && (
        <span ref={pop} popover="manual" className="bartip" aria-hidden>
          {title && <b className="bartip__t">{title}</b>}
          {list.map((r) => (
            <span key={r.k} className={`bartip__r${at.k === r.k ? ' is-on' : ''}${r.sum ? ' is-sum' : ''}`}>
              <i style={r.c ? { background: r.c } : { visibility: 'hidden' }} />
              <span>{r.t}</span>
              <b className="num">{r.n}</b>
              {r.sub && <small className="num">{r.sub}</small>}
            </span>
          ))}
          {foot && <span className="bartip__f">{foot}</span>}
        </span>
      )}
    </Tag>
  )
}
