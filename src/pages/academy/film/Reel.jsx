import { useEffect, useRef, useState } from 'react'
/* A filmed story, shown beat by beat like the drawn one: the piece of this beat plays once and rests on its last frame while the line is read.
   No connection, an old browser or a refusal to play: the drawn film takes its place, so a lesson never waits for a video */
export default function Reel({ v, b, label, still, onFail }) {
  const ref = useRef(null), [ready, setReady] = useState(false), from = v.cuts[b] ?? 0, to = (v.cuts[b + 1] ?? from + 3) - 0.09
  useEffect(() => { const t = setTimeout(() => { if ((ref.current?.readyState || 0) < 2) onFail() }, 9000); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current; if (!el || !ready) return undefined
    if (still) { el.pause(); el.currentTime = (from + to) / 2; return undefined }
    let f = 0; if (Math.abs(el.currentTime - from) > 0.25) el.currentTime = from + 0.02; el.playbackRate = 0.85
    const watch = () => { if (el.currentTime >= to) { el.pause(); return } f = requestAnimationFrame(watch) }
    el.play().then(() => { f = requestAnimationFrame(watch) }).catch(() => {}); return () => cancelAnimationFrame(f)
  }, [b, ready, still]) // eslint-disable-line react-hooks/exhaustive-deps
  return <video ref={ref} src={v.src} muted playsInline preload="auto" disablePictureInPicture disableRemotePlayback role="img" aria-label={label} className={ready ? 'is-ready' : ''} onLoadedData={() => setReady(true)} onError={onFail} />
}
