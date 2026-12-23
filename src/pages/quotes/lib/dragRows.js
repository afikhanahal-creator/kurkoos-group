/* Dragging the rows of the document on its preview. The preview is plain HTML in a shadow root, drawn again after every change,
   so the listeners sit on the root itself and the rows are looked up by their id.
   A heading moves with its rows, and can only land between groups. Mouse: any part of the row. Finger: the dots beside a
   heading, so that scrolling still works everywhere else. */

export const GRIP_CSS = `<style>
  .page { position: relative; }
  tr[data-line] { cursor: grab; user-select: none; -webkit-user-select: none; }
  tr[data-line] > td:first-child { position: relative; }
  .grip { position: absolute; right: -40px; top: 50%; translate: 0 -50%; width: 38px; height: 34px; padding: 0; border: 0; border-radius: 6px; background: none;
    color: var(--p); cursor: grab; display: grid; place-items: center; opacity: 0; touch-action: none; }
  .group .grip, tr[data-line]:hover .grip, .grip:focus-visible { opacity: 1; }
  .grip:hover { background: color-mix(in srgb, var(--p) 12%, white); }
  .grip:focus-visible { outline: 3px solid var(--a); }
  @media (pointer: coarse) {
    tr[data-line]:not(.group) .grip { display: none; }
    .group .grip { right: -53px; width: calc(48px / var(--k)); height: calc(44px / var(--k)); justify-items: start; padding-inline-start: 6px; z-index: 1; }
    .group .grip svg { width: 32px; height: 40px; }
  }
  @media (hover: hover) { tr[data-line]:hover > td { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--a) 6%, transparent); } }
  .dragging, .dragging * { cursor: grabbing !important; }
  .dragging tr.lifted > td { opacity: 0.35; }
  .drop { position: absolute; left: 45px; right: 45px; height: 4px; margin-top: -2px; border-radius: 2px; background: var(--a-line); pointer-events: none; z-index: 2; }
  .ghost { position: absolute; right: 53px; max-width: 420px; padding: 7px 14px; border-radius: 6px; background: var(--a-line); color: #fff; font-size: 15px; font-weight: 700; line-height: 1.4;
    direction: rtl; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 6px 18px rgb(15 26 58 / 0.3); pointer-events: none; z-index: 3; translate: 0 -50%; }
  @media (prefers-reduced-motion: no-preference) { tr.landed > td { animation: landed 1.4s ease-out; } }
  @keyframes landed { from { box-shadow: inset 0 0 0 100px color-mix(in srgb, var(--a) 28%, transparent); } }
</style>`

const DOTS = '<svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="4" r="1.9"/><circle cx="10.5" cy="4" r="1.9"/><circle cx="3.5" cy="10" r="1.9"/><circle cx="10.5" cy="10" r="1.9"/><circle cx="3.5" cy="16" r="1.9"/><circle cx="10.5" cy="16" r="1.9"/></svg>'

const rowsOf = (root) => [...root.querySelectorAll('tr[data-line]')]
/** The row itself, and for a heading everything up to the next one. */
function blockOf(rows, id) {
  const from = rows.findIndex((r) => r.dataset.line === id)
  if (from < 0) return []
  let end = from + 1
  if (rows[from].classList.contains('group')) while (end < rows.length && !rows[end].classList.contains('group')) end++
  return rows.slice(from, end)
}

/** After every drawing. moved: the row that has just been moved, to show where it is now. */
export function addGrips(root, moved) {
  const rows = rowsOf(root)
  for (const row of rows) {
    const heading = row.classList.contains('group')
    const grip = document.createElement('button')
    grip.type = 'button'
    grip.className = 'grip'
    grip.innerHTML = DOTS
    grip.title = heading ? 'גרירה עם כל השורות שמתחת' : 'גרירה'
    grip.setAttribute('aria-label', `הזזת ${heading ? 'הקבוצה' : 'השורה'} ${row.cells[0].textContent.trim()}. חץ למעלה או למטה`)
    if (!heading) grip.tabIndex = -1 // the form has arrows for every row
    row.cells[0].append(grip)
  }
  if (!moved) return
  const block = blockOf(rows, moved.id)
  for (const row of block) row.classList.add('landed')
  if (moved.focus) block[0]?.querySelector('.grip').focus()
}

function scrollerOf(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p
  }
  return document.scrollingElement
}

export function dragRows(host, { move, step }) {
  const root = host.shadowRoot
  let drag = null
  let dropped = false

  const places = () => {
    const rows = rowsOf(root)
    const heading = rows.find((r) => r.dataset.line === drag.id)?.classList.contains('group')
    const top = (row) => (row.previousElementSibling?.classList.contains('title') ? row.previousElementSibling : row).getBoundingClientRect().top
    const list = rows.filter((r) => !heading || r.classList.contains('group')).map((r) => ({ before: r.dataset.line, y: top(r) }))
    if (rows.length) list.push({ before: null, y: rows.at(-1).getBoundingClientRect().bottom })
    return list
  }

  const show = () => {
    const page = root.querySelector('.page')
    const all = places()
    if (!page || !all.length) return
    if (!page.contains(drag.line)) {
      const rows = blockOf(rowsOf(root), drag.id)
      if (!rows.length) return
      page.classList.add('dragging')
      page.style.setProperty('--a-line', getComputedStyle(root.querySelector('.sheet')).getPropertyValue('--a'))
      for (const row of rows) row.classList.add('lifted')
      drag.line = Object.assign(document.createElement('div'), { className: 'drop' })
      const text = rows[0].cells[0].textContent.trim()
      drag.ghost = Object.assign(document.createElement('div'), { className: 'ghost', textContent: rows.length > 1 ? `${text} (${rows.length === 2 ? 'עם שורה אחת' : `עם ${rows.length - 1} שורות`})` : text })
      drag.ghost.style.fontFamily = getComputedStyle(root.querySelector('.sheet')).fontFamily
      page.append(drag.line, drag.ghost)
    }
    const box = page.getBoundingClientRect()
    const scale = box.width / page.offsetWidth
    const place = all.reduce((best, p) => (Math.abs(p.y - drag.y) < Math.abs(best.y - drag.y) ? p : best))
    drag.before = place.before
    drag.line.style.top = `${(place.y - box.top) / scale}px`
    drag.ghost.style.top = `${(Math.min(Math.max(drag.y, box.top), box.bottom) - box.top) / scale}px`
  }

  // near the edge of the visible part, the page rolls by itself
  const roll = () => {
    if (!drag?.active) return
    const el = drag.scroller
    const view = el === document.scrollingElement ? { top: 64, bottom: window.innerHeight - (window.innerWidth < 1024 ? 80 : 0) } : el.getBoundingClientRect()
    const edge = 70
    const speed = drag.y < view.top + edge ? drag.y - view.top - edge : drag.y > view.bottom - edge ? drag.y - view.bottom + edge : 0
    if (speed) {
      el.scrollTop += Math.max(-edge, Math.min(edge, speed)) / 5
      show()
    }
    drag.frame = requestAnimationFrame(roll)
  }

  const end = (drop) => {
    const done = drag
    if (!done) return
    drag = null
    cancelAnimationFrame(done.frame)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey, true)
    if (!done.active) return
    // the click that comes with letting go is not a click on the row
    dropped = true
    if (drop === null) window.addEventListener('pointerup', () => setTimeout(() => { dropped = false }), { once: true })
    else setTimeout(() => { dropped = false })
    done.line?.remove()
    done.ghost?.remove()
    root.querySelector('.page')?.classList.remove('dragging')
    for (const row of root.querySelectorAll('.lifted')) row.classList.remove('lifted')
    if (drop && done.before !== undefined) move(done.id, done.before)
  }
  const onMove = (e) => {
    if (e.pointerId !== drag.pointer) return
    drag.y = e.clientY
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 5) return
      drag.active = true
      drag.frame = requestAnimationFrame(roll)
    }
    show()
  }
  const onUp = (e) => e.pointerId === drag.pointer && end(true)
  const onCancel = (e) => e.pointerId === drag.pointer && end(false)
  const onKey = (e) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    end(null) // the button is still down
  }
  const onClick = (e) => dropped && e.stopImmediatePropagation()

  const onDown = (e) => {
    const row = e.target.closest('tr[data-line]')
    if (drag || !row || e.button !== 0 || (e.pointerType !== 'mouse' && !e.target.closest('.grip'))) return
    drag = { id: row.dataset.line, pointer: e.pointerId, from: [e.clientX, e.clientY], y: e.clientY, active: false, scroller: scrollerOf(host) }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
  }
  const onArrow = (e) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    const row = e.target.closest('.grip')?.closest('tr[data-line]')
    if (!by || !row) return
    e.preventDefault()
    step(row.dataset.line, by)
  }
  root.addEventListener('click', onClick, true)
  root.addEventListener('pointerdown', onDown)
  root.addEventListener('keydown', onArrow)
  return () => {
    end(false)
    root.removeEventListener('click', onClick, true)
    root.removeEventListener('pointerdown', onDown)
    root.removeEventListener('keydown', onArrow)
  }
}
