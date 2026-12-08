import { useEffect, useRef, useState } from 'react'
import { Button, Modal } from './ui.jsx'

export function SignaturePad({ onDone, onClose }) {
  const canvas = useRef(null)
  const [empty, setEmpty] = useState(true)

  const clear = () => {
    const el = canvas.current
    el.width = el.clientWidth * 2
    el.height = el.clientHeight * 2
    const c = el.getContext('2d')
    c.fillStyle = '#fff'
    c.fillRect(0, 0, el.width, el.height)
    c.strokeStyle = '#12205a'
    c.lineWidth = 6
    c.lineCap = 'round'
    c.lineJoin = 'round'
    setEmpty(true)
  }
  useEffect(clear, [])

  const draw = (e, start) => {
    if (!start && !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const box = e.currentTarget.getBoundingClientRect()
    const c = e.currentTarget.getContext('2d')
    const x = ((e.clientX - box.left) / box.width) * e.currentTarget.width
    const y = ((e.clientY - box.top) / box.height) * e.currentTarget.height
    if (start) {
      e.currentTarget.setPointerCapture(e.pointerId)
      c.beginPath()
      c.moveTo(x, y)
    } else {
      c.lineTo(x, y)
      c.stroke()
      setEmpty(false)
    }
  }

  return (
    <Modal title="ציור חתימה" onClose={onClose}>
      <canvas
        ref={canvas}
        aria-label="אזור לציור החתימה"
        className="h-52 w-full touch-none rounded-lg border-2 border-dashed border-[#bcc4d1]"
        onPointerDown={(e) => draw(e, true)}
        onPointerMove={(e) => draw(e, false)}
      />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button disabled={empty} onClick={() => canvas.current.toBlob((blob) => blob && onDone(blob), 'image/png')}>
          שימוש בחתימה
        </Button>
        <Button variant="secondary" onClick={clear}>
          ניקוי
        </Button>
      </div>
    </Modal>
  )
}
