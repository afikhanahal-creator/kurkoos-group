import { useEffect, useRef } from 'react'

/**
 * Undo and redo for the document. change(update, key): changes with the same key that follow each other quickly (typing in
 * one cell) are one step. A document that was replaced from outside, such as an older version, starts over.
 */
export function useHistory(onChange) {
  const past = useRef([])
  const future = useRef([])
  const known = useRef(null)
  const last = useRef({ key: null, at: 0 })

  const change = (update, key = null) =>
    onChange((was) => {
      const next = update(was)
      if (next === was) return was
      const now = Date.now()
      if (was !== known.current) past.current = []
      if (!past.current.length || key === null || key !== last.current.key || now - last.current.at > 1200) past.current = [...past.current.slice(-99), was]
      future.current = []
      last.current = { key, at: now }
      known.current = next
      return next
    })
  const go = (from, to) => {
    if (!from.current.length) return
    onChange((was) => {
      if (was !== known.current) {
        past.current = []
        future.current = []
        return was
      }
      to.current = [...to.current, was]
      known.current = from.current.at(-1)
      from.current = from.current.slice(0, -1)
      last.current = { key: null, at: 0 }
      return known.current
    })
  }
  const undo = () => go(past, future)
  const redo = () => go(future, past)

  const keys = useRef(null)
  useEffect(() => {
    keys.current = { undo, redo }
  })
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      // by the place of the key, so that it works with a Hebrew keyboard too
      const run = e.code === 'KeyZ' ? (e.shiftKey ? 'redo' : 'undo') : e.code === 'KeyY' ? 'redo' : null
      // inside a box the browser undoes the typing itself
      if (!run || e.composedPath()[0].matches?.('input, textarea, select') || document.querySelector('dialog[open]')) return
      e.preventDefault()
      keys.current[run]()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return { change, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 }
}
