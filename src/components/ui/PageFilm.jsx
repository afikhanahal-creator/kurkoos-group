import { useEffect, useRef, useState } from 'react'
import './PageFilm.css'

/* סרטון קצר בלי קול בתוך עמוד: נטען רק כשמתקרבים אליו, מתנגן פעם אחת כשרואים אותו, ואפשר לעצור או להריץ שוב.
   מי שביקש פחות תנועה, או גולש בחיסכון בנתונים, רואה תמונה ומפעיל לבד */
export default function PageFilm({ src, poster, label }) {
  const ref = useRef(null), byHand = useRef(false)
  const [near, setNear] = useState(false), [state, setState] = useState('idle')
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return undefined
    const quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if (quiet) return undefined
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); soon.disconnect() } }, { rootMargin: '400px' })
    const seen = new IntersectionObserver(([e]) => {
      if (byHand.current || el.ended) return
      if (e.isIntersecting) el.play().catch(() => {}); else el.pause()
    }, { threshold: 0.45 })
    soon.observe(el); seen.observe(el)
    return () => { soon.disconnect(); seen.disconnect() }
  }, [])
  const press = () => {
    const el = ref.current
    byHand.current = true
    if (el.paused || el.ended) { setNear(true); if (el.ended) el.currentTime = 0; el.play().catch(() => {}) } else el.pause()
  }
  return (
    <figure className="page-film">
      <video
        ref={ref} src={src} poster={poster} preload={near ? 'auto' : 'none'} muted playsInline disablePictureInPicture
        width="1920" height="1080" aria-label={label}
        onPlay={() => setState('play')} onPause={() => setState('stop')} onEnded={() => setState('end')}
      />
      <button type="button" className="page-film__btn" onClick={press} aria-label={state === 'play' ? 'עצירת הסרטון' : state === 'end' ? 'הפעלת הסרטון שוב' : 'הפעלת הסרטון'}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {state === 'play' ? <path d="M8 5v14M16 5v14" /> : state === 'end' ? <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" /> : <path d="M8 5.5v13l10-6.5z" fill="currentColor" />}
        </svg>
      </button>
    </figure>
  )
}
