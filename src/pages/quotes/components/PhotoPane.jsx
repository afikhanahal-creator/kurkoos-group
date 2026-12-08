import { Contrast, Maximize2, MoveHorizontal, RectangleVertical, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFiles } from '../lib/files.js'
import { IconButton } from './ui.jsx'

const MAX_ZOOM = 6

/**
 * The photographed page. It opens whole, with nothing cut, and goes closer to the row being checked, so the handwriting is
 * always beside the typed text. Clicking a row on the photo picks it in the list (onPick, in thousandths of the height).
 * Zoom: the buttons, a double click, Ctrl and the wheel, or two fingers. Drag to move around. The point under the
 * pointer (or the middle of the picture) stays where it is.
 */
export function PhotoPane({ pageNo, originalId, enhancedId, position = null, onPick, onClose }) {
  const box = useRef(null)
  const files = useFiles([originalId, enhancedId])
  // 1 = the page fills the width. 'auto' = the whole page until a row is picked, then the full width; 'page' = always the whole page.
  const [mode, setMode] = useState('auto')
  const [size, setSize] = useState({ width: 0, height: 0, ratio: 0 })
  const [clean, setClean] = useState(false)
  const [loaded, setLoaded] = useState(0)
  const [full, setFull] = useState(false)
  const pick = useRef(onPick)
  pick.current = onPick
  const whole = size.ratio && size.width ? Math.min(1, size.height / (size.width * size.ratio)) : 1
  // a phone shows the photo in a low strip, where a whole page would be too small to read
  const zoom = typeof mode === 'number' ? Math.max(whole, mode) : mode === 'page' || (position === null && size.width > 480) ? whole : 1
  const current = useRef(1)
  current.current = zoom
  const least = useRef(1)
  least.current = whole
  const anchor = useRef(null)

  const zoomTo = useCallback((next, x, y) => {
    const el = box.current
    const target = Math.min(MAX_ZOOM, Math.max(least.current, next))
    if (!el || target === current.current) return
    const px = x ?? el.clientWidth / 2
    const py = y ?? el.clientHeight / 2
    anchor.current = { fx: (el.scrollLeft + px) / el.scrollWidth, fy: (el.scrollTop + py) / el.scrollHeight, px, py }
    setMode(target)
  }, [])

  useLayoutEffect(() => {
    const el = box.current
    const a = anchor.current
    if (!el || !a) return
    anchor.current = null
    el.scrollLeft = a.fx * el.scrollWidth - a.px
    el.scrollTop = a.fy * el.scrollHeight - a.py
  }, [zoom])

  useEffect(() => {
    const el = box.current
    if (el && position !== null) el.scrollTo({ top: (el.scrollHeight * position) / 1000 - el.clientHeight / 2, behavior: 'smooth' })
  }, [position, loaded, pageNo])
  // another page starts from its top
  useEffect(() => {
    if (box.current) box.current.scrollTop = 0
  }, [pageNo])
  useEffect(() => {
    const el = box.current
    const observer = new ResizeObserver(() => setSize((was) => ({ ...was, width: el.clientWidth, height: el.clientHeight })))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The browser's own page zoom must not answer the same gesture, and only non-passive listeners can stop it.
  useEffect(() => {
    const el = box.current
    const at = (x, y) => {
      const r = el.getBoundingClientRect()
      return [x - r.left, y - r.top]
    }
    const wheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      zoomTo(current.current * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 250), ...at(e.clientX, e.clientY))
    }
    let pinch = null
    const fingers = (e) => {
      const [p, q] = e.touches
      return { gap: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), mid: at((p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2) }
    }
    const touchStart = (e) => {
      pinch = e.touches.length === 2 ? { gap: fingers(e).gap, zoom: current.current } : null
    }
    const touchMove = (e) => {
      if (!pinch || e.touches.length !== 2) return
      e.preventDefault()
      const { gap, mid } = fingers(e)
      zoomTo((pinch.zoom * gap) / pinch.gap, ...mid)
    }
    let drag = null
    let moved = false
    const down = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      drag = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop, from: [e.clientX, e.clientY] }
      moved = false
    }
    const move = (e) => {
      if (!drag) return
      if (!(e.buttons & 1)) drag = null
      else {
        if (Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) > 5) moved = true
        el.scrollLeft = drag.x - e.clientX
        el.scrollTop = drag.y - e.clientY
      }
    }
    const up = () => { drag = null }
    const click = (e) => {
      const page = el.querySelector('[data-page]').getBoundingClientRect()
      if (!moved && e.detail < 2) pick.current?.(((e.clientY - page.top) / page.height) * 1000)
      moved = false
    }
    el.addEventListener('click', click)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('touchstart', touchStart, { passive: true })
    el.addEventListener('touchmove', touchMove, { passive: false })
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('click', click)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('touchstart', touchStart)
      el.removeEventListener('touchmove', touchMove)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [zoomTo])

  const src = files[clean ? enhancedId : originalId]
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-rule bg-[#e4e8ef]">
      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-rule bg-white px-2">
        <span className="me-auto hidden truncate ps-1 font-semibold sm:block">עמוד {pageNo}</span>
        <IconButton label="הקטנת הצילום" disabled={zoom <= whole} onClick={() => zoomTo(zoom / 1.4)}>
          <ZoomOut className="size-6" aria-hidden />
        </IconButton>
        <span className="num min-w-12 text-center font-semibold" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <IconButton label="הגדלת הצילום" disabled={zoom >= MAX_ZOOM} onClick={() => zoomTo(zoom * 1.4)}>
          <ZoomIn className="size-6" aria-hidden />
        </IconButton>
        {whole < 1 && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-semibold whitespace-nowrap text-navy hover:bg-navy/8"
            onClick={() => setMode(zoom > whole ? 'page' : 1)}
          >
            {zoom > whole ? <RectangleVertical className="size-5" aria-hidden /> : <MoveHorizontal className="size-5" aria-hidden />}
            {zoom > whole ? 'כל הדף' : 'לכל הרוחב'}
          </button>
        )}
        <IconButton label={clean ? 'הצילום המקורי' : 'שחור על לבן, בלי צללים'} aria-pressed={clean} className={clean ? 'bg-navy/10 text-navy' : ''} onClick={() => setClean(!clean)}>
          <Contrast className="size-5" aria-hidden />
        </IconButton>
        {onClose ? (
          <IconButton label="סגירה" onClick={onClose}>
            <X className="size-6" aria-hidden />
          </IconButton>
        ) : (
          <IconButton label="הצילום על כל המסך" onClick={() => setFull(true)}>
            <Maximize2 className="size-5" aria-hidden />
          </IconButton>
        )}
      </div>
      {/* left to right, so that the sideways scroll counts from the left edge in every browser */}
      <div
        ref={box}
        dir="ltr"
        className="min-h-0 flex-1 cursor-grab touch-pan-x touch-pan-y overflow-auto overscroll-contain active:cursor-grabbing"
        tabIndex={0}
        role="group"
        aria-label={`צילום עמוד ${pageNo}`}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          zoomTo(zoom >= 2 ? 1 : 2.5, e.clientX - r.left, e.clientY - r.top)
        }}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey) return
          if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.4)
          if (e.key === '-') zoomTo(zoom / 1.4)
        }}
      >
        <div data-page className="relative mx-auto" style={{ width: `${zoom * 100}%` }}>
          {src && <img src={src} alt={`צילום עמוד ${pageNo}`} draggable={false} className="block w-full select-none" onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget
                setSize((was) => ({ ...was, ratio: naturalHeight / naturalWidth }))
                setLoaded((n) => n + 1)
              }} />}
          {position !== null && !clean && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0 h-[4.2%] -translate-y-1/2 border-y-3 border-check-rule bg-check-rule/10" style={{ top: `${position / 10}%` }} />
          )}
        </div>
      </div>
      {full && (
        <FullScreen label={`צילום עמוד ${pageNo}`} onClose={() => setFull(false)}>
          <PhotoPane pageNo={pageNo} originalId={originalId} enhancedId={enhancedId} position={position} onClose={() => setFull(false)} />
        </FullScreen>
      )}
    </div>
  )
}

function FullScreen({ label, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // what happens in here must not reach the screen behind
      onClick={(e) => e.stopPropagation()}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-ground p-2 sm:p-4"
    >
      {children}
    </dialog>
  )
}
