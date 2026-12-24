import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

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
              title={m === 'preview' && !p.previewUrl ? 'Render a preview first' : ''}
              onClick={() => setPlayer(m)}>{m === 'frame' ? 'Frame by frame' : m === 'preview' ? 'Preview (synced)' : 'Original + voice'}</button>)}
        </div>
        {player === 'frame' ? <>
          <div className="seg">
            {(['orig', 'split', 'proc'] as const).map(m =>
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'orig' ? 'Before' : m === 'proc' ? 'After' : 'Before | After'}</button>)}
          </div>
          {mode === 'split' && <input type="range" min={0} max={1} step={.01} value={split} onChange={e => setSplit(+e.target.value)} />}
          <label><input type="checkbox" checked={overlay} onChange={e => setOverlay(e.target.checked)} /> tracking</label>
          <label title="Draw a box around the mouth when the face is not detected"><input type="checkbox" checked={roi} onChange={e => { setRoi(e.target.checked); setBox(null) }} /> draw mouth box</label>
        </> : <label>Speed <select value={rate} onChange={e => setRate(+e.target.value)}>
          {[.25, .5, .75, 1, 1.5, 2].map(r => <option key={r} value={r}>{r}x</option>)}</select></label>}
      </div>
      <div className="stage">
        {player === 'frame' ?
          <div className="imgwrap"
            onMouseDown={e => { if (!roi) return; const [x, y] = toFrame(e); setBox([x, y, x, y]) }}
            onMouseMove={e => { if (!roi || !box || e.buttons !== 1) return; const [x, y] = toFrame(e); setBox([box[0], box[1], x, y]) }}>
            <img ref={img} src={url} draggable={false} alt="frame" />
            {box && img.current && (() => {
              const r = img.current.getBoundingClientRect(); const k = r.width / p.width
              const [x0, y0, x1, y1] = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
              return <div className="roi" style={{ left: x0 * k, top: y0 * k, width: (x1 - x0) * k, height: (y1 - y0) * k }} />
            })()}
          </div> :
          <video ref={vid} key={src ?? ''} src={src ?? ''} controls playsInline
            onTimeUpdate={e => p.onFrame(Math.min(p.frames - 1, Math.floor((e.target as HTMLVideoElement).currentTime * p.fps)))} />}
      </div>
      <div className="pv-foot">
        <button onClick={() => p.onFrame(Math.max(0, p.frame - 1))}>◀ 1</button>
        <input type="range" min={0} max={p.frames - 1} value={p.frame} onChange={e => p.onFrame(+e.target.value)} />
        <button onClick={() => p.onFrame(Math.min(p.frames - 1, p.frame + 1))}>1 ▶</button>
        <span className="mono">frame {p.frame} / {p.frames - 1} · {(p.frame / p.fps).toFixed(2)} s</span>
        {player === 'frame' && <span className="muted small">{status}</span>}
        {roi && box && <button className="primary" onClick={() => {
          const b = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
          p.onRoi(b); setRoi(false); setBox(null)
        }}>Track this box</button>}
      </div>
    </div>
  )
}
