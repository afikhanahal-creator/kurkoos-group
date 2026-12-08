import { useLayoutEffect, useRef, useState } from 'react'
import { screenHtml } from '../lib/document-html.js'

const PAGE_WIDTH = 794

/** The document exactly as the customer gets it, scaled to the space available. Isolated from the app's own styles. */
export function DocPreview({ view }) {
  const outer = useRef(null)
  const host = useRef(null)
  const [size, setSize] = useState({ scale: 0, height: 1123 })
  const html = screenHtml(view)

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' })
    root.innerHTML = html
  }, [html])

  useLayoutEffect(() => {
    const measure = () => {
      if (outer.current && host.current) {
        setSize({ scale: Math.min(1, outer.current.clientWidth / PAGE_WIDTH), height: host.current.offsetHeight })
      }
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (outer.current) observer.observe(outer.current)
    if (host.current) observer.observe(host.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={outer} dir="ltr" className="w-full">
      <div
        className="mx-auto overflow-hidden bg-white shadow-[0_1px_3px_rgb(15_26_58/0.12),0_8px_28px_rgb(15_26_58/0.10)]"
        style={{ width: PAGE_WIDTH * size.scale, height: size.height * size.scale, visibility: size.scale ? 'visible' : 'hidden' }}
      >
        <div ref={host} style={{ width: PAGE_WIDTH, transform: `scale(${size.scale})`, transformOrigin: 'top left' }} />
      </div>
    </div>
  )
}
