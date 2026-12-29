import { useEffect, useRef, useState } from 'react'
import { ACTS } from '../../lib/academy/shlomi.js'
import { calm } from './motion.js'
import './act.css'
const played = new Set()
/** One moment of the mentor. It plays once when it is seen, and then it is a picture: nothing loops beside a text that is being read.
    `once` keeps a celebration to one time in a visit. No sound, no button, and nothing for a screen reader: it repeats what the card says */
export default function Act({ id, once, className = '' }) {
  const x = ACTS.find((a) => a[0] === id), ref = useRef(null), [go, setGo] = useState(false), [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current; setGo(false); setOn(false); if (!el || calm(el) || navigator.connection?.saveData || (once && played.has(id))) return undefined
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setGo(true); played.add(id); o.disconnect() } }, { threshold: 0.5 }); o.observe(el); return () => o.disconnect()
  }, [id, once])
  if (!x) return null
  return <span ref={ref} className={`act ${className}`} style={x[5] ? { '--x': `${x[5]}%` } : undefined} aria-hidden="true"><img src={`/academy-cast/act/${id}.webp`} alt="" width="640" height="360" decoding="async" />{go && <video src={`https://res.cloudinary.com/hb7875r8/video/upload/${x[3]}.mp4`} muted playsInline autoPlay disablePictureInPicture disableRemotePlayback tabIndex={-1} className={on ? 'is-on' : ''} onPlaying={() => setOn(true)} onError={() => setGo(false)} />}</span>
}
