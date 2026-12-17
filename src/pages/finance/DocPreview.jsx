import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api.js'
import Viewer from './Viewer.jsx'
import { Icon } from './ui.jsx'
import { printHtml } from './print.js'

/* an email body, readable on a phone (owner, 2026-12-16: "let me zoom, open and close, I can't read the whole document").
   The frame runs no scripts (sandbox without allow-scripts); allow-same-origin only lets this page measure the email and
   scale it. It opens fitted to the width (a 600px email on a 360px phone is no longer cut), − / + zoom, the percent
   returns to the fit, ⤢ covers the screen and "סגירה" (or Escape) closes it. */
const ZOOMS = [0.4, 0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 2, 2.5]
export function HtmlPreview({ html }) {
  const frame = useRef(null)
  const [fit, setFit] = useState(1)       // the scale at which the email's width fills the frame
  const [scale, setScale] = useState(() => { try { const raw = localStorage.getItem('fin.mail.zoom'); const v = raw ? Number(raw) : NaN; return ZOOMS.includes(v) ? v : null } catch { return null } }) // null: follow the fit
  useEffect(() => { try { if (scale === null) localStorage.removeItem('fin.mail.zoom'); else localStorage.setItem('fin.mail.zoom', String(scale)) } catch { /* private mode */ } }, [scale])
  const scaleRef = useRef(null); scaleRef.current = scale
  const [max, setMax] = useState(false)
  const z = scale ?? fit
  const zRef = useRef(z); zRef.current = z
  const measure = useCallback(() => {
    const f = frame.current; const d = f?.contentDocument
    if (!f || !d?.documentElement) return
    d.documentElement.style.zoom = ''
    const w = Math.max(d.documentElement.scrollWidth, d.body?.scrollWidth || 0)
    const room = f.clientWidth
    const next = w > 0 && room > 0 ? (w <= room ? 1 : Math.max(0.3, Math.min(1, (room - 4) / w))) : null
    d.documentElement.style.zoom = String(next !== null && scaleRef.current === null ? next : zRef.current)
    if (next !== null) setFit(next)
  }, [])
  // the zoom lives inside the email, so its own text re-flows and the frame scrolls both ways
  useEffect(() => { const d = frame.current?.contentDocument; if (d?.documentElement) d.documentElement.style.zoom = String(z) }, [z, html])
  useEffect(() => {
    const f = frame.current; if (!f || typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(() => measure()); ro.observe(f); return () => ro.disconnect()
  }, [measure, max])
  useEffect(() => {
    if (!max) return undefined
    const key = (e) => { if (e.key === 'Escape') setMax(false) }
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [max])
  // two fingers or a double tap on the email itself (the frame runs no scripts; these listeners are this page's)
  const gestures = useCallback(() => {
    const d = frame.current?.contentDocument
    if (!d || d.__finGestures) return
    d.__finGestures = true
    d.documentElement.style.touchAction = 'pan-x pan-y'
    let pinch = null; let lastTap = null
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const near = (v) => ZOOMS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), ZOOMS[0])
    d.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { pinch = { d: dist(e.touches), z: zRef.current, k: 1 }; lastTap = null } }, { passive: true })
    d.addEventListener('touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      pinch.k = dist(e.touches) / pinch.d
      d.documentElement.style.zoom = String(Math.max(ZOOMS[0], Math.min(ZOOMS[ZOOMS.length - 1], pinch.z * pinch.k)))
    }, { passive: false })
    const end = (e) => {
      if (pinch && e.touches.length < 2) { const p = pinch; pinch = null; setScale(near(p.z * p.k)); return }
      if (e.changedTouches.length !== 1 || e.touches.length) return
      const t = e.changedTouches[0]; const now = Date.now()
      if (lastTap && now - lastTap.at < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
        e.preventDefault(); lastTap = null
        setScale((cur) => (cur !== null && cur > fitRef.current * 1.4 ? null : near(Math.min(2.5, fitRef.current * 2))))
      } else lastTap = { at: now, x: t.clientX, y: t.clientY }
    }
    d.addEventListener('touchend', end, { passive: false }); d.addEventListener('touchcancel', end, { passive: false })
  }, [])
  const fitRef = useRef(fit); fitRef.current = fit
  useEffect(() => {
    const on = (e) => { const m = e.detail?.mode; if (m === 'width' || m === 'page') setScale(null); else if (m === 'close') setScale(ZOOMS.reduce((a, b) => (Math.abs(b - fitRef.current * 2) < Math.abs(a - fitRef.current * 2) ? b : a), ZOOMS[0])) }
    window.addEventListener('fin-view', on); return () => window.removeEventListener('fin-view', on)
  }, [])
  useEffect(() => { window.dispatchEvent(new CustomEvent('fin-view-state', { detail: { mode: scale === null ? 'width' : scale >= fit * 1.8 ? 'close' : '' } })) }, [scale, fit])
  const step = (d) => {
    const cur = z
    const next = d > 0 ? ZOOMS.find((x) => x > cur + 0.001) : [...ZOOMS].reverse().find((x) => x < cur - 0.001)
    if (next) setScale(next)
  }
  const pct = Math.round(z * 100)
  return (
    <div className={`fin-htmlprev ${max ? 'is-max' : ''}`} {...(max ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'המייל במסך מלא' } : {})}>
      <div className="fin-viewer__bar fin-preview__bar" role="toolbar" aria-label="תצוגת המסמך">
        <button type="button" className="fin-icon-btn" onClick={() => step(-1)} disabled={z <= ZOOMS[0] + 0.001} aria-label="הקטנה" title="הקטנה"><Icon name="minus" size={17} /></button>
        <button type="button" className="fin-viewer__pct" onClick={() => setScale(null)} aria-label="התאמה לרוחב" title="התאמה לרוחב">{pct}%</button>
        <button type="button" className="fin-icon-btn" onClick={() => step(1)} disabled={z >= ZOOMS[ZOOMS.length - 1] - 0.001} aria-label="הגדלה" title="הגדלה"><Icon name="plus" size={17} /></button>
        <span className="fin-viewer__sep" aria-hidden="true" />
        <button type="button" className={`fin-icon-btn ${max ? 'is-on' : ''}`} onClick={() => setMax((v) => !v)} aria-pressed={max} aria-label={max ? 'יציאה ממסך מלא' : 'מסך מלא'} title={max ? 'יציאה ממסך מלא' : 'מסך מלא'}><Icon name={max ? 'shrink' : 'expand'} size={17} /></button>
        <button type="button" className="fin-icon-btn fin-viewer__print" onClick={() => printHtml(html)} aria-label="הדפסה" title="הדפסה"><Icon name="print" size={17} /></button>
      </div>
      <iframe ref={frame} className="fin-preview__frame" title="המייל המקורי" sandbox="allow-same-origin" srcDoc={html} onLoad={() => { measure(); gestures() }} />
      {!max && <button type="button" className="fin-btn fin-htmlprev__open" onClick={() => setMax(true)}><Icon name="expand" size={16} /> פתיחה במסך מלא</button>}
      {max && <button type="button" className="fin-btn fin-viewer__close" onClick={() => setMax(false)}><Icon name="shrink" size={17} /> סגירת המסך המלא</button>}
    </div>
  )
}

/* the original file of a document, as large as its container: a PDF or an image in the viewer, an email body in a sandboxed frame */
export default function DocPreview({ doc }) {
  const [src, setSrc] = useState(null)
  const [html, setHtml] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let alive = true
    let url = null
    setSrc(null); setHtml(null); setErr('')
    if (!doc.file_path) return undefined
    ;(async () => {
      try {
        const b = await api.fileBlob(doc)
        if ((doc.file_mime || '').startsWith('text/')) { if (alive) setHtml(await b.text()) } else { url = URL.createObjectURL(b); if (alive) setSrc(url) }
      } catch (e) { if (alive) setErr(e.message) }
    })()
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [doc.id, doc.file_path, doc.file_mime])
  if (!doc.file_path) return <p className="fin-muted">למסמך הזה אין קובץ מקור.</p>
  if (err) return <p className="fin-error fin-error--block" role="alert">הקובץ לא נטען: {err}</p>
  if (html !== null) return <HtmlPreview html={html} />
  if (!src) return <div className="fin-viewer"><div className="fin-viewer__scroll"><div className="fin-viewer__page fin-viewer__page--skel" aria-busy="true" aria-label="טוען את המסמך" /></div></div>
  return <Viewer blobUrl={src} mime={doc.file_mime} name={doc.file_name} doc={doc} />
}
