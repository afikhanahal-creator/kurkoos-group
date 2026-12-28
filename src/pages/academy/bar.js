/* The bottom bar and the keyboard of an iPhone. The bar used to come back the moment a field was left, while the keyboard was still
   closing, and the phone kept it at that height: in the middle of the screen (owner, 2026-12-28). Now it comes back only when the
   height of the screen has stopped changing, and then it is checked against the real bottom. */
const FIELD = 'textarea, select, [contenteditable="true"], input:not([type="range"], [type="checkbox"], [type="radio"], [type="time"], [type="date"], [type="button"], [type="submit"])'
const typing = () => !!document.activeElement?.matches?.(FIELD)
const height = () => `${window.innerHeight}/${Math.round(window.visualViewport?.height || 0)}`
/** How far the bar is above the bottom of what is seen, and moves it there. Never while somebody zooms */
export function placeBar(root) {
  const bar = root.querySelector('.ac-tabs'), v = window.visualViewport; if (!bar || !v || v.scale > 1.01) return 0
  bar.style.translate = ''; const gap = Math.round(v.offsetTop + v.height - bar.getBoundingClientRect().bottom)
  if (gap > 2) bar.style.translate = `0 ${gap}px`
  return gap
}
export function keepBar(root) {
  let timer = 0
  const settle = () => { clearInterval(timer); root.dataset.typing = ''; let last = height(), still = 0, turns = 0
    timer = setInterval(() => { if (typing()) { clearInterval(timer); return } const h = height(); still = h === last ? still + 1 : 0; last = h; if (still < 3 && ++turns < 15) return; clearInterval(timer); delete root.dataset.typing; window.scrollBy(0, 1); window.scrollBy(0, -1); requestAnimationFrame(() => placeBar(root)) }, 90) }
  const into = (e) => { if (e.target.matches?.(FIELD)) { clearInterval(timer); root.dataset.typing = '' } }, out = (e) => { if (e.target.matches?.(FIELD)) settle() }
  /* a page that is left while its field is open takes the field away, and then the phone never says that the field was left */
  const leave = (e) => { if (e.target.closest?.('a[href]') && typing()) document.activeElement.blur() }, moved = () => { if ('typing' in root.dataset && !typing()) settle() }
  const sized = () => { if (!('typing' in root.dataset)) requestAnimationFrame(() => placeBar(root)) }
  root.addEventListener('focusin', into); root.addEventListener('focusout', out); root.addEventListener('click', leave, true); window.addEventListener('hashchange', moved); window.visualViewport?.addEventListener('resize', sized)
  return () => { clearInterval(timer); root.removeEventListener('focusin', into); root.removeEventListener('focusout', out); root.removeEventListener('click', leave, true); window.removeEventListener('hashchange', moved); window.visualViewport?.removeEventListener('resize', sized) }
}
