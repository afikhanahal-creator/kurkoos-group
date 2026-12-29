import { useEffect, useRef } from 'react'
import { calm } from './motion.js'
import { LOT } from './lot-anims.js'
/* The player comes only when the first moment is played, and never with the first screen. With less motion the finished picture is shown, and nothing moves */
let lib = null
const load = () => (lib ||= import('lottie-web/build/player/lottie_light').then((m) => m.default || m))
/** Fetched while the student reads the question, so the answer is not late */
export const warmLot = () => { load().catch(() => { lib = null }) }
export default function Lot({ name, size = 96, speed = 1, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    let a = null, gone = false; const el = ref.current, off = calm(el), data = LOT[name]()
    load().then((l) => { if (gone || !el.isConnected) return; a = l.loadAnimation({ container: el, renderer: 'svg', loop: false, autoplay: !off, animationData: data }); a.setSpeed(speed); if (off) a.goToAndStop(data.op - 1, true) }).catch(() => { lib = null })
    return () => { gone = true; a?.destroy() }
  }, [name, speed])
  return <span ref={ref} className={`lot ${className}`} style={{ width: size, height: size }} aria-hidden="true" />
}
