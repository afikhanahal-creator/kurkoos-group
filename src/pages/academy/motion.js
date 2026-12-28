import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './zoom.css'
/* The one motion language of the academy, for whatever is moved by code. In CSS the same values are --out and the durations in academy.css.
   press 90 · answer 200 · sheet 260 · explain 500 to 700 ms. In and out: ease-out. A thing that moves on the screen: ease-in-out. Nothing loops for decoration */
export const EASE = { out: 'cubic-bezier(0.23, 1, 0.32, 1)', move: 'cubic-bezier(0.77, 0, 0.175, 1)' }, MS = { press: 90, answer: 200, sheet: 260, explain: 600 }
/** The student asked for less motion, on the phone or in the academy's own settings */
export const calm = (el) => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!(el ? el.closest?.('[data-calm="1"]') : document.querySelector('.ac[data-calm="1"]'))
/** Numbers that walk to their new place, so the eye sees what changed. Takes and returns an object of numbers; can be turned around in the middle */
export function useWalk(to, ms = MS.explain) {
  const [now, setNow] = useState(to), at = useRef(to), key = JSON.stringify(to)
  useEffect(() => { const from = at.current; if (key === JSON.stringify(from)) return undefined; if (calm()) { at.current = to; setNow(to); return undefined } let f = 0; const t0 = performance.now(), go = (t) => { const p = Math.min(1, (t - t0) / ms), e = 1 - (1 - p) ** 3, v = Object.fromEntries(Object.keys(to).map((k) => [k, from[k] + (to[k] - from[k]) * e])); at.current = p < 1 ? v : to; setNow(at.current); if (p < 1) f = requestAnimationFrame(go) }; f = requestAnimationFrame(go); return () => cancelAnimationFrame(f) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return now
}
/** A change of page. `change` puts the new page and its place on the screen; `on` is the academy itself. In the office's preview, with less motion, or where the browser cannot, the page just changes */
export function goPage(on, back, change) {
  const root = document.documentElement, ac = on?.closest?.('.ac'); if (!document.startViewTransition || !ac || on.closest('dialog') || calm(on) || document.visibilityState === 'hidden') { change(); return }
  root.style.setProperty('--zoom-bg', getComputedStyle(ac).backgroundColor); root.dataset.zoom = back ? 'out' : 'in'
  const mine = document.startViewTransition(() => flushSync(change)); goPage.now = mine; mine.ready.catch(() => {}); mine.finished.catch(() => {}).then(() => { if (goPage.now === mine) delete root.dataset.zoom })
}
