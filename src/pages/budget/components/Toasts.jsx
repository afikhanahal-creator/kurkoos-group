import { AlertTriangle, Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

/* The player is fetched once, quietly, after the data is on the screen; until it is here there is a still icon.
   With "reduce motion" the finished picture is shown and nothing moves. */
let kit = null
export const loadArt = () => (kit ||= Promise.all([import('lottie-web/build/player/lottie_light'), import('../lib/anims.js')]).catch((e) => ((kit = null), Promise.reject(e))))
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function Art({ name }) {
  const box = useRef(null)
  useEffect(() => {
    let anim,
      gone = false
    loadArt().then(
      ([m, { ANIMS }]) => {
        if (gone || !ANIMS[name]) return
        const data = ANIMS[name](),
          still = calm()
        anim = (m.default ?? m).loadAnimation({ container: box.current, renderer: 'svg', loop: false, autoplay: !still, animationData: data })
        if (still) anim.goToAndStop(data.op - 1, true)
      },
      () => {},
    )
    return () => {
      gone = true
      anim?.destroy()
    }
  }, [name])
  const Icon = name === 'fail' ? AlertTriangle : name === 'undo' ? RotateCcw : Check
  return (
    <span className="toast__art" aria-hidden>
      <i ref={box} />
      <Icon />
    </span>
  )
}

/* The tray covers the screen and lets every touch through. Only the cards are real, each as tall as its own text:
   Safari on the iPhone gives a popover all the height it can have, so the height of the tray must never matter. */
export function Toasts({ tray, list, over, drop }) {
  return (
    <div ref={tray} popover="manual" className={`toasts${over ? ' toasts--over' : ''}`} role="status" aria-live="polite">
      {list.map((t) => (
        <div key={`${t.id}${t.big ? 'b' : ''}`} className={`toast${t.big ? ' toast--big' : ''}${t.bad ? ' toast--bad' : ''}${t.leaving ? ' is-leaving' : ''}`} style={{ '--ms': `${t.ms}ms` }}>
          <Art name={t.art} />
          <span className="toast__text">{t.text}</span>
          {!t.big && t.undo && (
            <button
              className="toast__undo"
              aria-label="ביטול הפעולה"
              onClick={() => {
                drop(t.id)
                t.undo()
              }}
            >
              ביטול
            </button>
          )}
          {!t.big && (
            <button className="toast__x" aria-label="סגירת ההודעה" onClick={() => drop(t.id)}>
              <X size={18} aria-hidden />
            </button>
          )}
          {!t.big && t.undo && <span className="toast__time" aria-hidden />}
        </div>
      ))}
    </div>
  )
}
