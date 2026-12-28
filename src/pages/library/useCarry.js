import { useEffect, useRef, useState } from 'react'
/* Carrying a card. With a mouse it starts after a small move; with a finger after a short hold, so a swipe still scrolls the page.
   The picture that follows the hand is written straight to the element. Where it can be put: anything with data-to (a folder, the bin) or data-id (another card) */
const HOLD = 320, still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const scroller = (el) => { for (let x = el; x; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)) return x; return document.scrollingElement }
export function useCarry(onDrop) {
  const s = useRef(null), quiet = useRef(false), drop = useRef(onDrop), [carry, setCarry] = useState(null); drop.current = onDrop
  const clear = () => document.querySelectorAll('.is-aim, .is-before, .is-after').forEach((x) => x.classList.remove('is-aim', 'is-before', 'is-after'))
  const end = (put) => {
    const c = s.current; s.current = null; if (!c) return; clearTimeout(c.hold); cancelAnimationFrame(c.roll)
    window.removeEventListener('pointermove', c.move); window.removeEventListener('pointerup', c.up); window.removeEventListener('pointercancel', c.off); window.removeEventListener('keydown', c.key)
    if (!c.ghost) return
    clear(); setCarry(null); c.el.classList.remove('is-lifted'); quiet.current = true; setTimeout(() => { quiet.current = false }, 60)
    const g = c.ghost, to = put && c.aim, r = c.el.getBoundingClientRect()
    if (to) { g.remove(); drop.current(c.id, to) } else if (still()) g.remove(); else g.animate([{ transform: g.style.transform }, { transform: `translate(${r.left}px, ${r.top}px)` }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }).onfinish = () => g.remove()
  }
  const look = (c) => {
    /* all that is under the hand, so a message that lies over the bar does not hide it */
    const all = document.elementsFromPoint(c.x, c.y), to = all.map((x) => x.closest('[data-to]')).find(Boolean), card = !to && all.map((x) => x.closest('[data-id]')).find(Boolean), bar = all.some((x) => x.classList.contains('ly-dock')); clear(); c.aim = null; c.small = bar || !!to
    if (to) { to.classList.add('is-aim'); c.aim = { to: to.dataset.to } } else if (card && !bar && card.dataset.id !== c.id) { const r = card.getBoundingClientRect(), first = c.x > r.left + r.width / 2; card.classList.add(first ? 'is-before' : 'is-after'); c.aim = { card: card.dataset.id, first } }
  }
  const lift = (c) => {
    const r = c.el.getBoundingClientRect(), g = c.el.cloneNode(true); c.dx = c.x - r.left; c.dy = c.y - r.top; g.removeAttribute('data-id'); g.classList.add('is-ghost'); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.style.width = `${r.width}px`; g.style.setProperty('--at', `${c.dx}px ${c.dy}px`); g.style.transform = `translate(${r.left}px, ${r.top}px)`
    const air = document.querySelector('.ly-air') || c.el.parentElement; air.append(g); c.ghost = g; c.el.classList.add('is-lifted'); c.box = scroller(c.el); setCarry(c.id); try { navigator.vibrate?.(12) } catch { /* not allowed */ }
    const roll = () => { const e = c.y < 90 ? c.y - 90 : c.y > window.innerHeight - 130 ? c.y - window.innerHeight + 130 : 0; if (e && !c.aim?.to) { c.box.scrollBy(0, e / 7); look(c) } c.roll = requestAnimationFrame(roll) }; c.roll = requestAnimationFrame(roll)
  }
  /* once a card is held, the finger moves the card and not the page. It has to be listened to from the start, or the browser takes the gesture */
  useEffect(() => { const f = (e) => { if (s.current?.ghost && e.cancelable) e.preventDefault() }; document.addEventListener('touchmove', f, { passive: false }); return () => { document.removeEventListener('touchmove', f); end(false) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const bind = (id) => ({
    'data-id': id,
    onPointerDown: (e) => {
      if (s.current || e.button !== 0 || !e.isPrimary || e.target.closest('.ly-acts, input, a')) return
      const c = { id, el: e.currentTarget, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse' }
      c.move = (m) => { c.x = m.clientX; c.y = m.clientY; const far = Math.hypot(c.x - c.x0, c.y - c.y0); if (!c.ghost) { if (c.touch) { if (far > 9) end(false) } else if (far > 6) lift(c); if (!c.ghost) return } look(c); c.ghost.style.transform = `translate(${c.x - c.dx}px, ${c.y - c.dy}px)`; c.ghost.classList.toggle('is-small', c.small) }
      c.up = () => end(true); c.off = () => end(false); c.key = (k) => { if (k.key === 'Escape') end(false) }; if (c.touch) c.hold = setTimeout(() => lift(c), HOLD)
      s.current = c; window.addEventListener('pointermove', c.move); window.addEventListener('pointerup', c.up); window.addEventListener('pointercancel', c.off); window.addEventListener('keydown', c.key)
    },
    onClickCapture: (e) => { if (quiet.current) { e.preventDefault(); e.stopPropagation() } },
    onContextMenu: (e) => { if (s.current?.touch) e.preventDefault() },
    onDragStart: (e) => e.preventDefault(),
  })
  return { bind, carry }
}
