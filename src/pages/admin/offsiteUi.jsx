import { useEffect, useRef, useState } from 'react'
import { toast } from '../../lib/toast.js'
import { Icon } from '../library/ui.jsx'

/* רכיבים קטנים של "ביקורות וקישורים": חלון, תפריט, כפתור העתקה ואייקונים. הסגנון ב-OffsiteTab.css */
/* the signs come from the one library of icons (docs/academy/ICONS.md) */
const SAME = { search: 'find' }
export const Ic = ({ n, size = 18 }) => <Icon n={SAME[n] || n} size={size} />

/* חלון: Esc, לחיצה בחוץ או X סוגרים. הפוקוס חוזר לכפתור שפתח אותו (dialog של הדפדפן) */
export function Modal({ title, sub, onClose, wide = false, children, foot }) {
  const ref = useRef(null), down = useRef(false)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => { if (d?.open) d.close() } }, [])
  return (
    <dialog ref={ref} className={`rk-modal${wide ? ' is-wide' : ''}`} aria-labelledby="rk-modal-t" onCancel={(e) => { e.preventDefault(); onClose() }}
      onPointerDown={(e) => { down.current = e.target === ref.current }} onClick={(e) => { if (down.current && e.target === ref.current) onClose() }}>
      <div className="rk-modal__box">
        <header><div><h3 id="rk-modal-t">{title}</h3>{sub && <p>{sub}</p>}</div><button type="button" className="rk-icon" onClick={onClose} aria-label="סגירה"><Ic n="close" /></button></header>
        <div className="rk-modal__body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  )
}

/* תפריט פעולות של שורה. items: [תווית, פעולה, מסוכן?] */
export function Menu({ label, items }) {
  const [open, setOpen] = useState(false), ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const out = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }, esc = (e) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  return <div className="rk-menu" ref={ref}>
    <button type="button" className="rk-icon" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Ic n="more" /></button>
    {open && <div className="rk-menu__pop" role="menu">{items.filter(Boolean).map(([l, f, bad]) => <button key={l} type="button" role="menuitem" className={bad ? 'is-bad' : ''} onClick={() => { setOpen(false); f() }}>{l}</button>)}</div>}
  </div>
}

export const copyText = (t) => navigator.clipboard.writeText(t).then(() => true).catch(() => { toast.error('ההעתקה נחסמה בדפדפן'); return false })
/* האישור מופיע בכפתור עצמו, במקום הודעה בפינה */
export function Copy({ text, children, className = 'rk-copy', label }) {
  const [done, setDone] = useState(false), timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return <button type="button" className={`${className}${done ? ' is-done' : ''}`} aria-label={label} onClick={async () => { if (await copyText(text)) { setDone(true); clearTimeout(timer.current); timer.current = setTimeout(() => setDone(false), 1600) } }}>
    {children}<span className="rk-swap" aria-hidden="true"><span><Ic n="copy" size={16} /></span><span><Ic n="check" size={16} /></span></span><span className="rk-sr" role="status">{done ? 'הועתק' : ''}</span>
  </button>
}
export const Field = ({ label, children, hint }) => <label className="rk-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
