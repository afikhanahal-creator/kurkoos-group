import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { printImages, printPdf } from './print.js'
import { useFinance } from './FinanceApp.jsx'
import * as api from './api.js'
import ShareDialog from './ShareDialog.jsx'
import { loadPdf, tiffPreview } from './Thumbnail.jsx'
import { Icon } from './ui.jsx'
import { moments } from './moments.js'
const CropEditor = lazy(() => import('./CropEditor.jsx'))

const MAX_PAGES = 12
const STEPS = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4]

/* The original document, readable on any screen: PDF pages are drawn with pdf.js (an iframe shows only the first page
   on iPhone and nothing in some browsers), images and PDFs both zoom with the buttons, and the page scrolls inside the
   preview pane. */
const readPref = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const writePref = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
export default function Viewer({ blobUrl, mime, name, doc, onSaved }) {
  const box = useRef(null)
  const [pages, setPages] = useState(null)
  const [err, setErr] = useState('')
  // the size people chose is kept for the next document (a view setting only, never document data)
  const [zoom, setZoom] = useState(() => { const raw = readPref('fin.view.zoom'); const v = raw === null || raw === '' ? NaN : Number(raw); return Number.isInteger(v) && v >= 0 && v < STEPS.length ? v : 2 })
  const [fitPage, setFitPage] = useState(false)   // "the whole page" is a one-time look, not kept
  useEffect(() => { writePref('fin.view.zoom', String(zoom)) }, [zoom])
  // the full-screen view's ways to look at the page ("fin-view": width · page · close); it hears back which one is on
  useEffect(() => {
    const on = (e) => { const m = e.detail?.mode; if (m === 'width') { setFitPage(false); setZoom(2) } else if (m === 'page') setFitPage(true); else if (m === 'close') { setFitPage(false); setZoom(5) } }
    window.addEventListener('fin-view', on); return () => window.removeEventListener('fin-view', on)
  }, [])
  useEffect(() => { window.dispatchEvent(new CustomEvent('fin-view-state', { detail: { mode: fitPage ? 'page' : zoom === 2 ? 'width' : zoom === 5 ? 'close' : '' } })) }, [zoom, fitPage])
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(0)
  const [imgRatio, setImgRatio] = useState(1.414)
  // a TIFF is shown as a PNG of its first page (download and "open" still give the original file); Word and Excel
  // cannot be shown in a browser, so they get a clear way to open or download the original
  const [tiffSrc, setTiffSrc] = useState(null)
  const office = String(mime || '').includes('wordprocessing') ? 'Word' : String(mime || '').includes('spreadsheet') ? 'Excel' : ''
  useEffect(() => {
    if (mime !== 'image/tiff' || !blobUrl) return undefined
    let alive = true
    fetch(blobUrl).then((r) => r.arrayBuffer()).then((b) => tiffPreview(b)).then((u) => { if (alive) setTiffSrc(u) }).catch(() => { if (alive) setErr('לא הצלחנו להציג את קובץ ה-TIFF') })
    return () => { alive = false }
  }, [blobUrl, mime])
  const [share, setShare] = useState(false)
  const [full, setFull] = useState(false)
  // a phone has no real full screen for a page (iOS gives it to videos only): there the viewer itself covers the screen
  const [max, setMax] = useState(false)
  const [crop, setCrop] = useState(false)
  const [turn, setTurn] = useState(0)            // 0 / 90 / 180 / 270, the view only: the file is never changed
  const [page, setPage] = useState(1)
  const [drive, setDrive] = useState({ busy: false, link: '', msg: '', err: '' })
  const scroller = useRef(null)
  const fin = useFinance()
  const canSave = !!doc && !!fin?.can?.('operate')
  const pdf = mime === 'application/pdf'
  // a photo can be cropped and straightened by hand: admins and finance managers on any document, an employee on their own unapproved one
  const role = fin?.role
  const cropOk = !!doc?.id && ['image/jpeg', 'image/png', 'image/webp'].includes(mime) && (fin?.can?.('edit') || (role === 'employee' && doc.created_by === (fin?.me?.user_id || fin?.me?.id) && !['approved', 'sent'].includes(doc.status)))

  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const ro = new ResizeObserver(([e]) => { setWidth(Math.floor(e.contentRect.width)); setHeight(Math.floor(e.contentRect.height)) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [max])
  useEffect(() => {
    if (!max) return undefined
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setMax(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [max])

  useEffect(() => {
    if (!pdf || !blobUrl) return undefined
    let alive = true; let doc = null
    ;(async () => {
      try {
        const lib = await loadPdf()
        doc = await lib.getDocument({ url: blobUrl, isEvalSupported: false }).promise
        const out = []
        for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES); i++) {
          const page = await doc.getPage(i)
          const vp = page.getViewport({ scale: 1 })
          const scale = Math.min(2.4, (1400 / vp.width))
          const v = page.getViewport({ scale })
          const c = document.createElement('canvas')
          c.width = v.width; c.height = v.height
          await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise
          out.push({ src: c.toDataURL('image/png'), ratio: v.height / v.width })
          if (!alive) return
        }
        if (alive) setPages({ list: out, total: doc.numPages })
      } catch (e) { if (alive) setErr(String(e.message || e)) }
    })()
    return () => { alive = false; doc?.destroy?.() }
  }, [blobUrl, pdf])

  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  // the page in view, for "page 2 of 5"
  useEffect(() => {
    const el = scroller.current
    if (!el || !pages?.list?.length) return undefined
    const io = new IntersectionObserver((list) => { const vis = list.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]; if (vis) setPage(Number(vis.target.dataset.page)) }, { root: el, threshold: [0.25, 0.5, 0.75] })
    el.querySelectorAll('[data-page]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [pages, turn])
  const goPage = (n) => { const t = scroller.current?.querySelector(`[data-page="${n}"]`); if (t) { t.scrollIntoView({ block: 'start', behavior: 'smooth' }); setPage(n) } }
  const saveDrive = async () => {
    setDrive({ busy: true, link: '', msg: '', err: '' })
    try {
      const r = await api.saveToCloud([doc.id])
      const x = r.results[0]
      if (!x?.ok) throw new Error(x?.error || 'השמירה לא הצליחה')
      if (!x.already) moments.save({ title: `נשמר ב-${r.provider === 'gdrive' ? 'Google Drive' : 'Dropbox'}`, sub: x.path || '' })
      setDrive({ busy: false, link: x.link || '', msg: x.already ? 'המסמך כבר שמור בענן' : `נשמר ב-${r.provider === 'gdrive' ? 'Google Drive' : 'Dropbox'}`, err: '' })
    } catch (e) { setDrive({ busy: false, link: '', msg: '', err: e.message }) }
  }
  const fit = Math.max(200, width - 32)
  const ratio = pdf ? (pages?.list?.[0]?.ratio || 1.414) : imgRatio
  // "fit page": the whole first page visible inside the pane
  const pageW = Math.max(160, Math.min(fit, Math.floor((height - 84) / ratio)))
  const side = turn % 180 !== 0
  const w = fitPage ? (side ? Math.max(160, Math.min(fit, Math.floor((height - 84) * ratio))) : pageW) : Math.round(fit * STEPS[zoom])
  // a turned page keeps the chosen width on screen: the image is drawn at w/ratio and rotated inside a w-wide frame
  const pageBox = (r) => (side ? { width: w, height: Math.round(w / r) } : { width: w, height: Math.round(w * r) })
  const imgStyle = (r) => (side ? { width: Math.round(w / r), height: w, transform: `translate(-50%, -50%) rotate(${turn}deg)` } : { width: w, height: Math.round(w * r), transform: turn ? `translate(-50%, -50%) rotate(${turn}deg)` : 'translate(-50%, -50%)' })
  const total = pdf ? pages?.list?.length || 0 : 1
  const pct = Math.round((w / fit) * 100)
  /* two fingers zoom, a double tap goes from the whole width to 200% and back (owner, 2026-12-16: "professional").
     While the fingers move the pages only scale on screen; when they lift, the nearest size is drawn sharp and the
     spot between the fingers stays where it was. */
  const geo = useRef({}); geo.current = { w, fit, fitPage }
  useEffect(() => {
    const el = scroller.current
    if (!el) return undefined
    let pinch = null; let lastTap = null
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const commit = (target, cx, cy) => {
      const { w: w0, fit: f } = geo.current
      const want = target / f
      let best = 0
      STEPS.forEach((v, i) => { if (Math.abs(v - want) < Math.abs(STEPS[best] - want)) best = i })
      const ratio = (f * STEPS[best]) / Math.max(1, w0)
      const r = el.getBoundingClientRect()
      const ox = cx - r.left; const oy = cy - r.top
      const sx = el.scrollLeft; const sy = el.scrollTop
      setFitPage(false); setZoom(best)
      requestAnimationFrame(() => requestAnimationFrame(() => { el.scrollLeft = (sx + ox) * ratio - ox; el.scrollTop = (sy + oy) * ratio - oy }))
    }
    const start = (e) => {
      if (e.touches.length === 2) { pinch = { d: dist(e.touches), k: 1, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2 }; lastTap = null }
    }
    const move = (e) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      const { w: w0, fit: f } = geo.current
      const k = Math.max((f * STEPS[0]) / w0, Math.min((f * STEPS[STEPS.length - 1]) / w0, dist(e.touches) / pinch.d))
      pinch.k = k
      el.style.setProperty('--pinch', String(k))
      el.dataset.pinch = '1'
    }
    const end = (e) => {
      if (pinch && e.touches.length < 2) {
        const p = pinch; pinch = null
        delete el.dataset.pinch; el.style.removeProperty('--pinch')
        if (Math.abs(p.k - 1) > 0.04) commit(geo.current.w * p.k, p.cx, p.cy)
        return
      }
      if (e.changedTouches.length !== 1 || e.touches.length) return
      const t = e.changedTouches[0]; const now = Date.now()
      if (lastTap && now - lastTap.at < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) {
        e.preventDefault(); lastTap = null
        const { w: w0, fit: f } = geo.current
        commit(w0 / f < 1.4 ? f * 2 : f, t.clientX, t.clientY)
      } else lastTap = { at: now, x: t.clientX, y: t.clientY }
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end, { passive: false })
    el.addEventListener('touchcancel', end, { passive: false })
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  }, [max, pdf, office])
  const zoomBy = (d) => { setFitPage(false); setZoom((z) => Math.max(0, Math.min(STEPS.length - 1, z + d))) }
  const fullscreen = () => {
    if (max) { setMax(false); return }
    if (document.fullscreenElement) { document.exitFullscreen?.(); return }
    const small = typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches
    if (small || typeof box.current?.requestFullscreen !== 'function') setMax(true)
    else box.current.requestFullscreen().catch(() => setMax(true))
  }
  // pages that are already drawn print as images (this also works on a phone); a long PDF that is only partly drawn prints whole
  const print = () => {
    if (!pdf) return printImages([blobUrl], () => window.open(blobUrl, '_blank', 'noopener'))
    if (pages?.list?.length && pages.total <= pages.list.length) return printImages(pages.list.map((p) => p.src), () => printPdf(blobUrl))
    return printPdf(blobUrl)
  }
  const controls = (
    <div className="fin-viewer__bar" role="toolbar" aria-label="תצוגת המסמך">
      <button type="button" className="fin-icon-btn" onClick={() => zoomBy(-1)} disabled={!fitPage && zoom === 0} aria-label="הקטנה" title="הקטנה"><Icon name="minus" size={17} /></button>
      <button type="button" className="fin-viewer__pct" onClick={() => { setFitPage(false); setZoom(2) }} aria-label="התאמה לרוחב" title="התאמה לרוחב">{pct}%</button>
      <button type="button" className="fin-icon-btn" onClick={() => zoomBy(1)} disabled={!fitPage && zoom === STEPS.length - 1} aria-label="הגדלה" title="הגדלה"><Icon name="plus" size={17} /></button>
      <span className="fin-viewer__sep" aria-hidden="true" />
      <button type="button" className={`fin-icon-btn fin-viewer__wide ${fitPage ? 'is-on' : ''}`} onClick={() => setFitPage((v) => !v)} aria-pressed={fitPage} aria-label="התאמה למסך" title="התאמה למסך"><Icon name="fitpage" size={17} /></button>
      <button type="button" className={`fin-icon-btn fin-viewer__full ${max ? 'is-on' : ''}`} onClick={fullscreen} aria-pressed={full || max} aria-label={full || max ? 'יציאה ממסך מלא' : 'מסך מלא'} title={full || max ? 'יציאה ממסך מלא' : 'מסך מלא'}><Icon name={full || max ? 'shrink' : 'expand'} size={17} /></button>
      <button type="button" className="fin-icon-btn" onClick={() => setTurn((t) => (t + 90) % 360)} aria-label="סיבוב" title="סיבוב ב-90°"><Icon name="rotate" size={17} /></button>
      {cropOk && <button type="button" className="fin-icon-btn fin-viewer__crop" onClick={() => setCrop(true)} aria-label="חיתוך ויישור" title="חיתוך ויישור, כמו סורק"><Icon name="crop" size={17} /></button>}
      {total > 1 && (
        <span className="fin-viewer__pages" role="group" aria-label="עמודים">
          <button type="button" className="fin-icon-btn" onClick={() => goPage(Math.max(1, page - 1))} disabled={page <= 1} aria-label="העמוד הקודם"><Icon name="chev" size={16} style={{ transform: 'rotate(180deg)' }} /></button>
          <span className="fin-viewer__pageno" aria-live="polite">{page}/{pages?.total || total}</span>
          <button type="button" className="fin-icon-btn" onClick={() => goPage(Math.min(total, page + 1))} disabled={page >= total} aria-label="העמוד הבא"><Icon name="chev" size={16} /></button>
        </span>
      )}
      <span className="fin-viewer__sep" aria-hidden="true" />
      <a className="fin-icon-btn fin-viewer__wide" href={blobUrl} target="_blank" rel="noopener noreferrer" aria-label="פתיחה בחלון חדש" title="פתיחה בחלון חדש של הדפדפן"><Icon name="external" size={17} /></a>
      <a className="fin-icon-btn fin-viewer__dl" href={blobUrl} download={name || 'document'} onClick={(e) => moments.download({ from: e.currentTarget, name: name || 'document' })} aria-label="הורדה" title="הורדת הקובץ המקורי"><Icon name="download" size={17} /></a>
      <button type="button" className="fin-icon-btn fin-viewer__print" onClick={print} aria-label="הדפסה" title="הדפסה"><Icon name="print" size={17} /></button>
      {canSave && <button type="button" className="fin-icon-btn" onClick={saveDrive} disabled={drive.busy} aria-label="שמירה בדרייב" title="שמירה ב-Google Drive"><Icon name={drive.busy ? 'sync' : 'cloud'} size={17} /></button>}
      {doc && <button type="button" className="fin-icon-btn" onClick={() => setShare(true)} aria-label="שיתוף" title="שיתוף בוואטסאפ או במייל"><Icon name="share" size={17} /></button>}
    </div>
  )

  const view = (
    <div className={`fin-viewer ${max ? 'is-max' : ''}`} ref={box} {...(max ? { role: 'dialog', 'aria-modal': true, 'aria-label': `${name || 'המסמך'} במסך מלא` } : {})}>
      {controls}
      {max && <button type="button" className="fin-btn fin-viewer__close" onClick={() => setMax(false)}><Icon name="shrink" size={17} /> סגירת המסך המלא</button>}
      {(drive.msg || drive.err) && (
        <p className={`fin-viewer__toast ${drive.err ? 'is-err' : ''}`} role={drive.err ? 'alert' : 'status'}>
          <Icon name={drive.err ? 'alert' : 'check'} size={15} /> {drive.err || drive.msg}
          {drive.link && <a href={drive.link} target="_blank" rel="noopener noreferrer">פתיחה בדרייב</a>}
          <button type="button" className="fin-icon-btn" onClick={() => setDrive({ busy: false, link: '', msg: '', err: '' })} aria-label="סגירה"><Icon name="close" size={14} /></button>
        </p>
      )}
      <div className="fin-viewer__scroll" tabIndex={0} aria-label={name || 'המסמך'} ref={scroller}>
        {pdf ? (
          err ? <p className="fin-error fin-error--block" role="alert">לא הצלחנו להציג את ה-PDF: {err}. <a href={blobUrl} target="_blank" rel="noopener noreferrer">פתיחה בחלון חדש</a></p>
            : !pages ? <div className="fin-viewer__page fin-viewer__page--skel" style={{ width: w, height: Math.round(w * 1.414) }} aria-busy="true" aria-label="טוען את המסמך" />
            : <>
              {pages.list.map((p, i) => <span key={i} className="fin-viewer__frame" data-page={i + 1} style={pageBox(p.ratio)}><img className="fin-viewer__page" src={p.src} alt={`${name || 'המסמך'}, עמוד ${i + 1}`} style={imgStyle(p.ratio)} /></span>)}
              {pages.total > MAX_PAGES && <p className="fin-muted">מוצגים {MAX_PAGES} עמודים מתוך {pages.total}. <a href={blobUrl} target="_blank" rel="noopener noreferrer">לכל המסמך</a></p>}
            </>
        ) : office ? (
          <div className="fin-viewer__office"><Icon name="docs" size={34} /><strong>קובץ {office}</strong><p className="fin-muted">דפדפן לא מציג קבצי {office}. הנתונים נקראו מתוך הקובץ; את המקור אפשר להוריד.</p><a className="fin-btn fin-btn--primary" href={blobUrl} download={name || 'document'}><Icon name="download" size={16} /> הורדת הקובץ</a></div>
        ) : mime === 'image/tiff' && !tiffSrc ? (
          err ? <p className="fin-error fin-error--block" role="alert">{err}. <a href={blobUrl} download={name || 'document'}>הורדת הקובץ</a></p> : <span className="fin-viewer__frame fin-viewer__page--skel" style={pageBox(1.414)} aria-busy="true" />
        ) : <span className="fin-viewer__frame" data-page={1} style={pageBox(imgRatio)}><img className="fin-viewer__page" src={tiffSrc || blobUrl} alt={name || 'המסמך'} style={imgStyle(imgRatio)} onLoad={(e) => setImgRatio(e.currentTarget.naturalHeight / Math.max(1, e.currentTarget.naturalWidth))} /></span>}
      </div>
      {share && <ShareDialog doc={doc} blobUrl={blobUrl} onClose={() => setShare(false)} />}
      {crop && <Suspense fallback={null}><CropEditor doc={doc} onClose={() => setCrop(false)} onSaved={onSaved} /></Suspense>}
    </div>
  )
  // over everything, from the app's root (the panel it sits in is animated, and would hold a fixed box inside itself)
  return max ? <><div className="fin-viewer fin-viewer--away" aria-hidden="true" />{createPortal(view, document.querySelector('.fin') || document.body)}</> : view
}
