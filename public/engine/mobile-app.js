// V260 · phones: the parts of "feels like an app" that CSS cannot do. The page scrolls inside #appmain, while the engine
// resets window.scrollY, so a page used to open at the scroll position of the page before it. Here every page opens at its
// top, going back returns to where you were, and a second tap on the active tab scrolls to the top.
(() => {
  if (window.__v260) return
  const PH = matchMedia('(max-width:860px)')
  const main = () => document.getElementById('appmain')
  const calm = matchMedia('(prefers-reduced-motion:reduce)')
  const at = {}
  let view = '', back = false, title = ''

  // the view name: the menu marks it, and it is also what the engine keeps in the page state
  const now = () => { const b = document.querySelector('#sidenav [aria-current=page]'); return (b && b.dataset.view) || document.body.dataset.v176v || '' }
  function changed() {
    const v = now(); if (!v || v === view) return
    const first = !view; view = v; document.body.dataset.mview = v
    if (!PH.matches || first) { back = false; return }
    const m = main(), a = document.getElementById('appviews'), y = back ? at[v] || 0 : 0; back = false
    if (m) { m.scrollTop = y; if (y) setTimeout(() => { if (view === v && m.scrollTop < y) m.scrollTop = y }, 250) }
    if (a) { a.classList.remove('m-in'); void a.offsetWidth; a.classList.add('m-in'); setTimeout(() => a.classList.remove('m-in'), 260) }
  }
  new MutationObserver(changed).observe(document.body, { attributes: true, attributeFilter: ['data-v176v'] })
  const nav = document.getElementById('sidenav'); if (nav) new MutationObserver(changed).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] })
  document.addEventListener('scroll', (e) => { if (e.target && e.target.id === 'appmain' && view === now()) at[view] = e.target.scrollTop }, { capture: true, passive: true })
  addEventListener('popstate', () => { back = true; setTimeout(() => { back = false }, 700) }, true)
  document.addEventListener('click', (e) => {
    if (!PH.matches || !e.target.closest) return
    if (e.target.closest('#v102back')) { back = true; setTimeout(() => { back = false }, 700); return }
    const b = e.target.closest('#v99nav [data-v99nav]')
    if (b && b.dataset.v99nav === now()) { const m = main(); if (m && m.scrollTop > 0) { e.preventDefault(); e.stopImmediatePropagation(); m.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }) } }
  }, true)

  // a sheet that draws its own close button does not get a second, floating one
  function ownX() {
    const x = document.getElementById('v135x'); if (!x) return
    const d = [...document.querySelectorAll('[role=dialog]')].filter((n) => n.getClientRects().length).pop()
    const has = !!d && [...d.querySelectorAll('button')].some((b) => /סגירה|סגור/.test(b.getAttribute('aria-label') || b.textContent) && b.getBoundingClientRect().width > 20)
    if (document.body.classList.contains('m-ownx') !== has) document.body.classList.toggle('m-ownx', has)
  }
  let t = 0
  new MutationObserver(() => { if (!t) t = requestAnimationFrame(() => { t = 0; ownX(); changed() }) }).observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['class'] })
  changed()
  window.__v260 = { changed, at }
})()
