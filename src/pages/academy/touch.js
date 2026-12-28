import { useRef } from 'react'
/* What a finger expects: the thing under it moves with it, a short flick is enough, and the end of the road gives way a little instead of stopping.
   The position is written straight to the element, so React does not render on every move */
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.ac[data-calm="1"]')
const back = (el, from, axis) => { el.style.transform = ''; el.style.opacity = ''; if (!still()) el.animate([{ transform: `translate${axis}(${from}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }) }
/** Cards: `can(dir)` says if there is a card there, `go(dir)` moves. dir 1 is the next one, which in Hebrew comes from the left */
export function useSwipe({ can, go, blocked }) {
  const s = useRef(null)
  return {
    onTouchStart: (e) => { const t = e.touches[0]; s.current = e.touches.length > 1 || t.clientX < 28 || t.clientX > window.innerWidth - 28 || blocked(e.target) ? null : { x: t.clientX, y: t.clientY, at: Date.now(), el: e.currentTarget, dx: 0, way: '' } },
    onTouchMove: (e) => { const c = s.current; if (!c) return; if (e.touches.length > 1) { if (c.dx) back(c.el, c.dx, 'X'); s.current = null; return } const t = e.touches[0], x = t.clientX - c.x, y = t.clientY - c.y; if (!c.way) { if (Math.hypot(x, y) < 9) return; c.way = Math.abs(x) > 1.4 * Math.abs(y) ? 'x' : 'y' } if (c.way !== 'x') return; c.dx = can(x > 0 ? 1 : -1) ? x : Math.sign(x) * 14 * Math.log1p(Math.abs(x) / 14); c.el.style.transform = `translateX(${c.dx}px)`; c.el.style.opacity = String(1 - Math.min(0.4, Math.abs(c.dx) / 700)) },
    onTouchEnd: (e) => { const c = s.current; s.current = null; if (!c || c.way === 'y') return; const t = e.changedTouches[0], x = t.clientX - c.x, y = t.clientY - c.y, dir = x > 0 ? 1 : -1, fast = Math.abs(x) / Math.max(1, Date.now() - c.at) > 0.4 && Math.abs(x) > 24
      if (can(dir) && Math.abs(x) > 1.4 * Math.abs(y) && (fast || Math.abs(x) > 74)) { if (still()) { c.el.style.transform = ''; go(dir); return } c.el.animate([{ transform: `translateX(${c.dx}px)` }, { transform: `translateX(${dir * window.innerWidth * 0.6}px)`, opacity: 0 }], { duration: 130, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = () => go(dir) } else if (c.dx) back(c.el, c.dx, 'X') },
    onTouchCancel: () => { const c = s.current; s.current = null; if (c?.dx) back(c.el, c.dx, 'X') },
  }
}
/** A sheet from the bottom of a phone: pulled down by its head, it closes. On a computer it is a normal window */
export function useSheet(ref) {
  /* while the finger holds it there is no transition, so the sheet is exactly under the finger */
  const s = useRef(null), free = (el) => requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = '' })), drop = () => { const c = s.current, el = ref.current; s.current = null; if (c?.dy) { back(el, c.dy, 'Y'); free(el) } }
  return {
    onTouchStart: (e) => { s.current = window.innerWidth <= 820 && !e.target.closest('button') ? { y: e.touches[0].clientY, at: Date.now(), dy: 0 } : null },
    onTouchMove: (e) => { const c = s.current; if (!c) return; const y = e.touches[0].clientY - c.y; c.dy = y > 0 ? y : -6 * Math.log1p(-y / 6); ref.current.style.transition = 'none'; ref.current.style.transform = `translateY(${c.dy}px)` },
    onTouchCancel: drop,
    onTouchEnd: () => { const c = s.current, el = ref.current; s.current = null; if (!c || !c.dy) return; if (c.dy > 110 || (c.dy > 24 && c.dy / Math.max(1, Date.now() - c.at) > 0.4)) { const end = () => { el.style.transform = ''; el.close(); free(el) }; if (still()) end(); else el.animate([{ transform: `translateY(${c.dy}px)` }, { transform: 'translateY(100%)' }], { duration: 180, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }).onfinish = end } else { back(el, c.dy, 'Y'); free(el) } },
  }
}
