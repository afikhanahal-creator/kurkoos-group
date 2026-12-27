import { useEffect, useRef, useState } from 'react'
import { toast } from '../../lib/toast.js'

/* רכיבים קטנים של "ביקורות וקישורים": חלון, תפריט, כפתור העתקה ואייקונים. הסגנון ב-OffsiteTab.css */
const PATHS = {
  plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5', shuffle: 'M4 7h3.5c5 0 5 10 10 10H20M4 17h3.5c1.6 0 2.7-1 3.6-2.4M14 9.4C14.9 8 16 7 17.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5',
  pen: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4', more: 'M6 12h.01M12 12h.01M18 12h.01', close: 'M6 6l12 12M18 6 6 18', copy: 'M9 9h10v11H9zM5 15V4h10', check: 'M5 12.5 10 17.5 19.5 7', out: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5', pause: 'M9 6v12M15 6v12', play: 'M8 5.5v13l10-6.5-10-6.5Z', file: 'M7 3h7l5 5v13H7zM14 3v5h5', star: 'm12 4 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8L12 4Z', book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4ZM5 17a3 3 0 0 1 3-3h11',
}
export const Ic = ({ n, size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[n]} /></svg>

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
