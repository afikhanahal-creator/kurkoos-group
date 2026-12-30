import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { he } from '../he'
import Icon from '../Icon'

type Props = {
  pid: string; frame: number; frames: number; fps: number; width: number; height: number; bust: number
  previewUrl: string | null; onFrame: (f: number) => void; onRoi: (box: number[]) => void
}

export default function Preview(p: Props) {
  const [mode, setMode] = useState<'proc' | 'orig' | 'split'>('split')
  const [split, setSplit] = useState(.5)
  const [overlay, setOverlay] = useState(false)
  const [roi, setRoi] = useState(false)
  const [box, setBox] = useState<number[] | null>(null)
  const [player, setPlayer] = useState<'frame' | 'preview' | 'original'>('frame')
  const [rate, setRate] = useState(1)
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState('')
  const img = useRef<HTMLImageElement>(null)
  const vid = useRef<HTMLVideoElement>(null)

  // debounce frame requests while scrubbing
  useEffect(() => {
    if (player !== 'frame') return
    let alive = true; let made = ''
    const t = setTimeout(async () => {
      try {
        const r = await fetch(api.frameUrl(p.pid, p.frame, mode, 900, overlay, split, p.bust))
        if (!r.ok || !alive) return
        made = URL.createObjectURL(await r.blob())
        if (!alive) { URL.revokeObjectURL(made); return }
        setUrl(old => { if (old) URL.revokeObjectURL(old); return made })
        setStatus(r.headers.get('X-Status') ?? '')
      } catch { /* server busy */ }
    }, 40)
    return () => { alive = false; clearTimeout(t) }
  }, [p.pid, p.frame, mode, overlay, split, p.bust, player])

  useEffect(() => { if (vid.current) vid.current.playbackRate = rate }, [rate, player])

  const toFrame = (e: React.MouseEvent) => {
    const r = img.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width * p.width, (e.clientY - r.top) / r.height * p.height]
  }
  const src = player === 'preview' ? p.previewUrl : player === 'original' ? api.mediaUrl(p.pid, 'proxy.mp4') : null

  return (
    <div className="preview">
      <div className="pv-bar">
        <div className="seg">
          {(['frame', 'preview', 'original'] as const).map(m =>
            <button key={m} className={player === m ? 'on' : ''} disabled={m === 'preview' && !p.previewUrl}
              title={m === 'preview' && !p.previewUrl ? 'קודם לוחצים על תצוגה מקדימה למעלה' : ''}
              onClick={() => setPlayer(m)}>{m === 'frame' ? 'פריים אחר פריים' : m === 'preview' ? 'מסונכרן' : 'מקור עם הקול'}</button>)}
        </div>
        {player === 'frame' ? <>
          <div className="seg">
            {(['orig', 'split', 'proc'] as const).map(m =>
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'orig' ? 'לפני' : m === 'proc' ? 'אחרי' : 'לפני ואחרי'}</button>)}
          </div>
          {mode === 'split' && <input type="range" dir="ltr" aria-label="קו ההשוואה" min={0} max={1} step={.01} value={split} onChange={e => setSplit(+e.target.value)} />}
          <label><input type="checkbox" checked={overlay} onChange={e => setOverlay(e.target.checked)} /> הצגת הזיהוי</label>
          <label title="כשהפנים לא מזוהות, מציירים מסגרת סביב הפה"><input type="checkbox" checked={roi} onChange={e => { setRoi(e.target.checked); setBox(null) }} /> סימון הפה ביד</label>
        </> : <label>מהירות <select value={rate} onChange={e => setRate(+e.target.value)}>
          {[.25, .5, .75, 1, 1.5, 2].map(r => <option key={r} value={r}>{r}x</option>)}</select></label>}
      </div>
      <div className="stage">
        {player === 'frame' ?
          <div className="imgwrap" dir="ltr" style={{ cursor: roi ? 'crosshair' : undefined }}
            onMouseDown={e => { if (!roi) return; const [x, y] = toFrame(e); setBox([x, y, x, y]) }}
            onMouseMove={e => { if (!roi || !box || e.buttons !== 1) return; const [x, y] = toFrame(e); setBox([box[0], box[1], x, y]) }}>
            <img ref={img} src={url} draggable={false} alt="" />
            {box && img.current && (() => {
              const r = img.current.getBoundingClientRect(); const k = r.width / p.width
              const [x0, y0, x1, y1] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
              return <div className="roi" style={{ left: x0 * k, top: y0 * k, width: (x1 - x0) * k, height: (y1 - y0) * k }} />
            })()}
          </div> :
          <video ref={vid} key={src ?? ''} src={src ?? ''} controls playsInline
            onTimeUpdate={e => p.onFrame(Math.min(p.frames - 1, Math.floor((e.target as HTMLVideoElement).currentTime * p.fps)))} />}
      </div>
      <div className="pv-foot" dir="ltr">
        <button onClick={() => p.onFrame(Math.max(0, p.frame - 1))} aria-label="פריים אחורה"><Icon n="prev" /></button>
        <input type="range" aria-label="מיקום בסרטון" min={0} max={p.frames - 1} value={p.frame} onChange={e => p.onFrame(+e.target.value)} />
        <button onClick={() => p.onFrame(Math.min(p.frames - 1, p.frame + 1))} aria-label="פריים קדימה"><Icon n="next" /></button>
        <span className="mono">{(p.frame / p.fps).toFixed(2)}s · {p.frame}/{p.frames - 1}</span>
        {player === 'frame' && <span className="muted small" dir="rtl">{status.startsWith('kept') ? he(status) : ''}</span>}
        {roi && box && <button className="primary" onClick={() => {
          const b = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
          p.onRoi(b); setRoi(false); setBox(null)
        }}>מעקב אחרי המסגרת</button>}
      </div>
    </div>
  )
}
