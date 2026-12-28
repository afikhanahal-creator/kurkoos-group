import { useEffect, useRef, useState } from 'react'
import { FACES } from '../../lib/academy/cast.js'
import { calm } from './motion.js'
import './face.css'
/* films are not kept in the site (CLAUDE.md). The still picture is, so a face is there before its film and without a connection */
const FILM = (p) => `https://res.cloudinary.com/hb7875r8/video/upload/${p}.mp4`, K = 'kurkoos/academy/cast/'
export const MOVES = { 'ok-big': `v1798464500/${K}zcxwnrpymvalgaenqzuw`, ok: `v1798464580/${K}rp4ynlimacrv7mvjxb0x`, maya: `v1798464581/${K}ftqlvpufqjl7uler0oi7`, baruch: `v1798464581/${K}dqcov7ojwmb4dsdseb7d`, hi: `v1798464581/${K}oppp0yn3eq0sfzqjeayf`, trainee: `v1798464580/${K}pgakl02uujwerrnm2dnr`, seller: `v1798464581/${K}b5mb0jaqqy7wgfuptra8`, think: `v1798464581/${K}ejlsyi4t1x7jj4kgf6jz` }
/** `big`: the mentor waving, 800 px, for the wide picture at the end of a part on a computer. */
/** One of the people of the academy, alive for a few seconds. The still picture is always there, so a phone that refuses to play shows a face and never a play button.
    It moves only while it is on the screen, stops after `turns` rounds, and stays a picture with less motion */
export default function Face({ k = 'hi', size = 96, turns = 3, className = '', big = false }) {
  const who = big ? 'ok-big' : FACES.includes(k) ? k : 'hi', ref = useRef(null), n = useRef(0), [on, setOn] = useState(false), [go, setGo] = useState(false)
  useEffect(() => { n.current = 0; setOn(false); const el = ref.current; if (calm(el) || navigator.connection?.saveData) return undefined; const o = new IntersectionObserver(([e]) => setGo(e.isIntersecting), { threshold: 0.4 }); o.observe(el); return () => o.disconnect() }, [who])
  return <span ref={ref} className={big ? `fc-big ${className}` : `fc ${className}`} style={{ '--s': `${size}px` }} aria-hidden="true"><img src={`/academy-cast/${who}.webp`} alt="" width={big ? 800 : size} height={big ? 752 : size} decoding="async" />{go && n.current < turns && <video key={who} src={FILM(MOVES[who])} muted playsInline autoPlay disablePictureInPicture disableRemotePlayback tabIndex={-1} className={on ? 'is-on' : ''} onPlaying={() => setOn(true)} onError={() => setGo(false)} onEnded={(e) => { n.current += 1; if (n.current < turns) e.currentTarget.play().catch(() => {}); else setOn(false) }} />}</span>
}
