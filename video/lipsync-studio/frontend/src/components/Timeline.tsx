import { useEffect, useRef, useState } from 'react'
import type { AudioInfo, Key, Track } from '../api'
import { shapeColor, shapeLabel } from '../he'

type Props = {
  frames: number; fps: number; frame: number; keys: Key[]; audio: AudioInfo | null; track: Track | null
  onSeek: (f: number) => void; onSelectKey: (f: number | null) => void; selectedKey: number | null
}

const ROW = { wave: [0, 90], shape: [96, 132], speech: [138, 146], track: [150, 158] }

export default function Timeline(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)          // 1 = whole clip fits
  const [scroll, setScroll] = useState(0)      // first visible frame
  const [width, setWidth] = useState(1000)
  const visible = Math.max(10, p.frames / zoom)
  const pxPerFrame = width / visible

  useEffect(() => {
    const ro = new ResizeObserver(() => setWidth(wrap.current?.clientWidth ?? 1000))
    if (wrap.current) ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  // keep the playhead in view
  useEffect(() => {
    if (p.frame < scroll || p.frame > scroll + visible) setScroll(Math.max(0, Math.min(p.frames - visible, p.frame - visible / 3)))
  }, [p.frame, visible])

  useEffect(() => {
    const c = ref.current; if (!c) return
    const dpr = window.devicePixelRatio || 1; const H = 162
    c.width = width * dpr; c.height = H * dpr; c.style.width = `${width}px`; c.style.height = `${H}px`
    const g = c.getContext('2d')!; g.scale(dpr, dpr); g.clearRect(0, 0, width, H)
    const x = (f: number) => (f - scroll) * pxPerFrame
    // waveform
    g.fillStyle = '#eef2f4'; g.fillRect(0, ROW.wave[0], width, ROW.wave[1])
    if (p.audio) {
      const pk = p.audio.peaks; const perFrame = pk.length / Math.max(1, p.audio.duration * p.fps)
      g.strokeStyle = '#105572'; g.beginPath()
      for (let px = 0; px < width; px++) {
        const f = scroll + px / pxPerFrame; const i = Math.floor(f * perFrame)
        if (i < 0 || i >= pk.length) continue
        const [lo, hi] = pk[i]; const mid = 45
        g.moveTo(px + .5, mid - hi * 42); g.lineTo(px + .5, mid - lo * 42)
      }
      g.stroke()
    }
    // shapes
    const sorted = [...p.keys].sort((a, b) => a.f - b.f)
    sorted.forEach((k, i) => {
      const end = i + 1 < sorted.length ? sorted[i + 1].f : p.frames
      const x0 = x(k.f), x1 = x(end); if (x1 < 0 || x0 > width) return
      g.fillStyle = shapeColor(k.v)
      g.globalAlpha = k.f === p.selectedKey ? 1 : .82
      g.fillRect(x0, ROW.shape[0], Math.max(1, x1 - x0 - 1), ROW.shape[1] - ROW.shape[0])
      g.globalAlpha = 1
      if (x1 - x0 > 22) { g.fillStyle = '#fff'; g.font = '700 13px Almoni, Heebo, sans-serif'; g.fillText(shapeLabel(k.v), x0 + 4, ROW.shape[0] + 22) }
      g.fillStyle = '#fff'; g.fillRect(x0, ROW.shape[0], 1.5, ROW.shape[1] - ROW.shape[0])
    })
    // speech and tracking lanes
    for (let px = 0; px < width; px += 1) {
      const f = Math.floor(scroll + px / pxPerFrame); if (f >= p.frames) break
      if (p.audio?.speech[f]) { g.fillStyle = '#2e9e6b'; g.fillRect(px, ROW.speech[0], 1, 6) }
      const t = p.track?.[f]; if (t) { g.fillStyle = t[0] ? '#b9c4ca' : '#a90b0c'; g.fillRect(px, ROW.track[0], 1, 6) }
    }
    // frame ticks when zoomed in
    if (pxPerFrame > 6) {
      g.fillStyle = '#b9c4ca'
      for (let f = Math.ceil(scroll); f < scroll + visible; f++) g.fillRect(x(f), ROW.wave[1] - 4, 1, 4)
    }
    // playhead
    g.fillStyle = '#a90b0c'; g.fillRect(x(p.frame) - 1, 0, 2, H)
  }, [p.frame, p.keys, p.audio, p.track, width, zoom, scroll, p.selectedKey, p.frames])

  const frameAt = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.max(0, Math.min(p.frames - 1, Math.floor(scroll + (e.clientX - r.left) / pxPerFrame)))
  }
  const [drag, setDrag] = useState(false)
  return (
    <div className="timeline" ref={wrap}>
      <div className="tl-bar">
        <span>הגדלה</span>
        <input type="range" dir="ltr" aria-label="הגדלת ציר הזמן" min={1} max={40} step={.5} value={zoom} onChange={e => setZoom(+e.target.value)} />
        <span className="muted">לוחצים על הציר כדי לקפוץ לרגע, ומגלגלים כדי לזוז</span>
        <span className="legend"><i style={{ background: '#2e9e6b' }} /> דיבור <i style={{ background: '#a90b0c' }} /> הפה לא זוהה</span>
      </div>
      <canvas ref={ref} dir="ltr"
        onMouseDown={e => {
          setDrag(true); const f = frameAt(e); p.onSeek(f)
          const r = ref.current!.getBoundingClientRect(); const y = e.clientY - r.top
          if (y >= ROW.shape[0] && y <= ROW.shape[1]) {
            const k = [...p.keys].sort((a, b) => a.f - b.f).filter(k => k.f <= f).pop()
            p.onSelectKey(k ? k.f : null)
          }
        }}
        onMouseMove={e => { if (drag) p.onSeek(frameAt(e)) }}
        onMouseUp={() => setDrag(false)} onMouseLeave={() => setDrag(false)}
        onWheel={e => {
          if (e.ctrlKey || e.metaKey) { setZoom(z => Math.max(1, Math.min(40, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))); return }
          setScroll(s => Math.max(0, Math.min(p.frames - visible, s + (e.deltaY + e.deltaX) / pxPerFrame)))
        }} />
    </div>
  )
}
