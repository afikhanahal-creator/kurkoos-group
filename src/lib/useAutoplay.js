import { useEffect } from 'react'

/* A muted background video that has to play in every browser.
   Safari (and Chrome under some autoplay policies) only allow autoplay when "muted" and "playsinline" are real
   attributes, not just properties, which React does not set. A play() that the browser blocks is retried when the
   file has loaded and on the first gesture anywhere on the page. */
export function useAutoplay(ref, play, src) {
  useEffect(() => {
    const v = ref.current
    if (!v) return undefined
    v.muted = true
    v.defaultMuted = true
    v.playsInline = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', 'true')
    if (!play || !src) { v.pause(); return undefined }
    const tryPlay = () => {
      if (!(v.getAttribute('src') || v.querySelector('source')) || !v.paused) return
      const p = v.play()
      if (p && p.catch) p.catch(() => {})
    }
    /* iPhone in Low Power Mode, and some Android browsers, refuse autoplay until the visitor touches the page. A scroll is
       not a "user activation", so the listeners stay until the video really plays (and touchend is the one iOS counts). */
    const gestures = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown', 'scroll']
    const off = () => gestures.forEach((e) => window.removeEventListener(e, tryPlay))
    gestures.forEach((e) => window.addEventListener(e, tryPlay, { passive: true }))
    v.addEventListener('playing', off)
    v.addEventListener('loadeddata', tryPlay)
    v.addEventListener('canplay', tryPlay)
    /* sources that arrive after mount need an explicit load, or the element keeps the empty state */
    if (!v.currentSrc) { try { v.load() } catch (e) { /* ignore */ } }
    tryPlay()
    return () => {
      off()
      v.removeEventListener('playing', off)
      v.removeEventListener('loadeddata', tryPlay)
      v.removeEventListener('canplay', tryPlay)
    }
  }, [ref, play, src])
}
