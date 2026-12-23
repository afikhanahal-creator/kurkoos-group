import { useCallback, useEffect, useRef, useState } from 'react'
import { RequestError } from './client.js'

/**
 * Saves a moment after typing stops. One save runs at a time, failed saves are retried,
 * and leaving the page with unsaved work asks first.
 */
export function useAutosave(initial, save, startSaved) {
  const [value, setValue] = useState(initial)
  const [state, setState] = useState(startSaved ? 'saved' : 'idle')
  const latest = useRef(initial)
  const dirty = useRef(false)
  const running = useRef(null)
  const timer = useRef(undefined)
  const blocked = useRef(false)
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    if (running.current) await running.current.catch(() => {})
    if (!dirty.current) return
    if (blocked.current) throw new Error('המסמך עודכן ממכשיר אחר. צריך לטעון אותו מחדש.')
    dirty.current = false
    setState('saving')
    const job = saveRef.current(latest.current)
    running.current = job
    try {
      await job
      setState(dirty.current ? 'saving' : 'saved')
    } catch (error) {
      dirty.current = true
      if (error instanceof RequestError && error.status === 409) {
        blocked.current = true
        setState('conflict')
      } else {
        setState('error')
        // A problem with the connection passes; a refused value needs the person to change it first.
        if (!(error instanceof RequestError) || error.status === 0 || error.status >= 500) {
          timer.current = setTimeout(() => void flush().catch(() => {}), 5000)
        }
      }
      throw error
    } finally {
      running.current = null
    }
  }, [])

  const change = useCallback(
    (update) => {
      const next = typeof update === 'function' ? update(latest.current) : update
      latest.current = next
      setValue(next)
      dirty.current = true
      if (blocked.current) return
      setState('saving')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush().catch(() => {}), 800)
    },
    [flush],
  )

  /** Shows a value that came from the server, without saving it again. */
  const replace = useCallback((next) => {
    clearTimeout(timer.current)
    latest.current = next
    dirty.current = false
    blocked.current = false
    setValue(next)
    setState('saved')
  }, [])

  useEffect(() => {
    const warn = (e) => {
      if (dirty.current || running.current) e.preventDefault()
    }
    const hide = () => {
      if (document.visibilityState === 'hidden') void flush().catch(() => {})
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', hide)
      // Moving to another screen inside the app: finish the save in the background.
      void flush().catch(() => {})
    }
  }, [flush])

  return { value, change, replace, flush, state }
}
