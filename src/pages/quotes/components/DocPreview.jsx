import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { screenHtml } from '../lib/documentHtml.js'
import { addGrips, dragRows, GRIP_CSS } from '../lib/dragRows.js'
import { EDIT_CSS, editInPlace } from '../lib/editInPlace.js'

const PAGE_WIDTH = 794

/** The document exactly as the customer gets it, scaled to the space available. Isolated from the app's own styles.
 *  With edit, it is also where the document is changed: typing on it (lib/editInPlace.js) and dragging rows (lib/dragRows.js).
 *  edit: { get, set, active, addAfter, brand, tap } of editInPlace, and move(id, beforeId), step(id, ±1). owner: the number can be changed too.
 *  activeId: the row to mark. control: a ref that gets open(line, field, at, center). */
export function DocPreview({ view, edit, activeId = null, control }) {
  const outer = useRef(null)
  const host = useRef(null)
  const paper = useRef(null)
  const editor = useRef(null)
  const [size, setSize] = useState({ scale: 0, height: 1123 })
  const editable = !!edit
  const html = screenHtml(view, editable && { brand: !!edit.brand, owner: edit.owner }) + (editable ? GRIP_CSS + EDIT_CSS : '')
  const actions = useRef(null)
  const moved = useRef(null)
  useLayoutEffect(() => {
    actions.current = edit
  })

  useLayoutEffect(() => {
    const el = host.current
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    // the paper is drawn again and again; the box being typed in lies beside it and stays
    paper.current ??= root.appendChild(document.createElement('div'))
    paper.current.innerHTML = html
    if (editable) addGrips(root, moved.current)
    moved.current = null
    editor.current?.drawn()
  }, [html, editable])

  useLayoutEffect(() => {
    if (!editable) return
    for (const row of host.current.shadowRoot.querySelectorAll('tr[data-line]')) row.classList.toggle('on', row.dataset.line === activeId)
  }, [html, editable, activeId])

  useLayoutEffect(() => {
    if (!editable) return
    const stopDrag = dragRows(host.current, {
      move: (id, beforeId) => {
        moved.current = { id }
        if (!actions.current.move(id, beforeId)) moved.current = null
      },
      step: (id, by) => {
        moved.current = { id, focus: true }
        if (!actions.current.step(id, by)) moved.current = null
      },
    })
    const call = (name) => (...args) => actions.current[name]?.(...args)
    editor.current = editInPlace(host.current, Object.fromEntries(['get', 'set', 'active', 'addAfter', 'brand', 'tap'].map((name) => [name, call(name)])))
    return () => {
      stopDrag()
      editor.current.end()
      editor.current = null
    }
  }, [editable])
  useImperativeHandle(control, () => ({ open: (...args) => editor.current?.open(...args) }), [])

  const most = editable ? 1.25 : 1
  useLayoutEffect(() => {
    const measure = () => {
      if (outer.current && host.current) {
        setSize({ scale: Math.min(most, outer.current.clientWidth / PAGE_WIDTH), height: host.current.offsetHeight })
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (outer.current) observer.observe(outer.current)
    if (host.current) observer.observe(host.current)
    return () => observer.disconnect()
  }, [most])
  useLayoutEffect(() => editor.current?.place(), [size.scale])

  return (
    <div ref={outer} dir="ltr" className="w-full">
      <div
        className="mx-auto overflow-clip bg-white shadow-[0_1px_3px_rgb(15_26_58/0.12),0_8px_28px_rgb(15_26_58/0.10)]"
        style={{ width: PAGE_WIDTH * size.scale, height: size.height * size.scale, visibility: size.scale ? 'visible' : 'hidden' }}
      >
        <div ref={host} style={{ '--k': size.scale || 1, width: PAGE_WIDTH, transform: `scale(${size.scale})`, transformOrigin: 'top left' }} />
      </div>
    </div>
  )
}
