import { Contrast, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { IconButton } from './ui.jsx'
import { useFileUrl } from './stored-image.jsx'

/** The photographed page. It follows the row being checked, so the handwriting is always beside the typed text. */
export function PhotoPane({ pageNo, originalId, enhancedId, position }) {
  const box = useRef(null)
  const [zoom, setZoom] = useState(1)
  const [clean, setClean] = useState(false)
  const [loaded, setLoaded] = useState(0)
  const url = useFileUrl(clean ? enhancedId : originalId)

  useEffect(() => {
    const el = box.current
    if (!el || position === null) return
    el.scrollTo({ top: (el.scrollHeight * position) / 1000 - el.clientHeight / 2, behavior: 'smooth' })
  }, [position, zoom, loaded, pageNo])

  return (
    <div className="relative h-full overflow-hidden rounded-xl border border-rule bg-[#e4e8ef]">
      <div ref={box} className="h-full overflow-auto" tabIndex={0} aria-label={`צילום עמוד ${pageNo}`}>
        <div className="relative" style={{ width: `${zoom * 100}%` }}>
          {url && <img src={url} alt={`צילום עמוד ${pageNo}`} className="block w-full" onLoad={() => setLoaded((n) => n + 1)} />}
          {position !== null && !clean && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 h-[4.2%] -translate-y-1/2 border-y-2 border-check-rule bg-check-rule/15"
              style={{ top: `${position / 10}%` }}
            />
          )}
        </div>
      </div>
      <div className="absolute bottom-2 left-2 flex rounded-lg bg-white/95 shadow">
        <IconButton label="הקטנה" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>
          <ZoomOut className="size-5" aria-hidden />
        </IconButton>
        <IconButton label="הגדלה" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>
          <ZoomIn className="size-5" aria-hidden />
        </IconButton>
        <IconButton label={clean ? 'הצילום המקורי' : 'צילום מנוקה'} aria-pressed={clean} onClick={() => setClean(!clean)}>
          <Contrast className="size-5" aria-hidden />
        </IconButton>
      </div>
    </div>
  )
}
