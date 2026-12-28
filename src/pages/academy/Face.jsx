import { useEffect, useRef, useState } from 'react'
import { FACES } from '../../lib/academy/cast.js'
import { calm } from './motion.js'
import './face.css'
/** `big`: the mentor waving, 800 px, for the wide picture at the end of a part on a computer. */
/** One of the people of the academy, alive for a few seconds. The still picture is always there, so a phone that refuses to play shows a face and never a play button.
    It moves only while it is on the screen, stops after `turns` rounds, and stays a picture with less motion */
export default function Face({ k = 'hi', size = 96, turns = 3, className = '', big = false }) {
  const who = big ? 'ok-big' : FACES.includes(k) ? k : 'hi', ref = useRef(null), n = useRef(0), [on, setOn] = useState(false), [go, setGo] = useState(false)
  useEffect(() => { n.current = 0; setOn(false); const el = ref.current; if (calm(el) || navigator.connection?.saveData) return undefined; const o = new IntersectionObserver(([e]) => setGo(e.isIntersecting), { threshold: 0.4 }); o.observe(el); return () => o.disconnect() }, [who])
  return <span ref={ref} className={big ? `fc-big ${className}` : `fc ${className}`} style={{ '--s': `${size}px` }} aria-hidden="true"><img src={`/academy-cast/${who}.webp`} alt="" width={big ? 800 : size} height={big ? 752 : size} decoding="async" />{go && n.current < turns && <video key={who} src={`/academy-cast/${who}.mp4`} muted playsInline autoPlay disablePictureInPicture disableRemotePlayback tabIndex={-1} className={on ? 'is-on' : ''} onPlaying={() => setOn(true)} onError={() => setGo(false)} onEnded={(e) => { n.current += 1; if (n.current < turns) e.currentTarget.play().catch(() => {}); else setOn(false) }} />}</span>
}
