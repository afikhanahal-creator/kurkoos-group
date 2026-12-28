import { useRef, useState } from 'react'
import Face from './Face.jsx'
import { useWalk } from './motion.js'
import { plotOf } from '../../lib/academy/plot.js'
import './plot.css'
/* A plot that is built in front of the student: the land, the building lines, what is left to build on, the floors. Every number is counted from what they set.
   Simpler than life on purpose, and it says so. The counting is in plotOf(), which is tested */
const N = (x) => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 }).format(x), START = { w: 20, d: 30, front: 5, side: 3, back: 6, cover: 40, floors: 3 }
const STEPS = [['המגרש', [['w', 'רוחב', 12, 30, 'מ׳'], ['d', 'עומק', 18, 40, 'מ׳']]], ['קווי הבניין', [['front', 'מהרחוב', 0, 8, 'מ׳'], ['side', 'מהצדדים', 0, 6, 'מ׳'], ['back', 'מאחור', 0, 10, 'מ׳']]], ['כמה מותר לכסות', [['cover', 'מתוך המגרש', 20, 70, '%']]], ['קומות', [['floors', 'קומות', 1, 5, '']]]]
export default function Plot() {
  const [v, setV] = useState(START), [at, setAt] = useState(0), top = useRef(null), r = plotOf(v), a = useWalk({ ...v, lines: at >= 1 ? 1 : 0, base: at >= 2 ? 1 : 0, up: at >= 3 ? v.floors : 0 }), g = plotOf(a)
  const say = [`${N(v.w)} על ${N(v.d)} מטר. זה ${N(r.area)} מ"ר של קרקע. עוד לא יודעים כמה מזה אפשר לבנות.`, r.inside > 0 ? `מכל צד חייבים להתרחק. בתוך הקווים נשארו ${N(r.inside)} מ"ר, ${N((r.inside / r.area) * 100)}% מהמגרש.` : 'הקווים נפגשים. במגרש הזה, עם הקווים האלה, לא נשאר איפה לבנות.', r.stop === 'cover' ? `מותר לכסות ${v.cover}% מהמגרש: ${N(r.allowed)} מ"ר. זה פחות ממה שיש בתוך הקווים, ולכן זה מה שקובע.` : `מותר לכסות ${N(r.allowed)} מ"ר, אבל בתוך הקווים יש רק ${N(r.inside)}. כאן הקווים קובעים.`, `${N(r.foot)} מ"ר, כפול ${v.floors === 1 ? 'קומה אחת' : `${v.floors} קומות`}: ${N(r.total)} מ"ר. שנו מספר אחד בשלבים הקודמים, ותראו מה קורה כאן.`][at]
  /* seen from the corner of the street */
  const S = Math.min(9, 400 / (a.w + a.d)), P = (x, y, z = 0) => [(x - y) * 0.866 * S, (x + y) * 0.5 * S - z * S], path = (...p) => `M${p.map((q) => q.map((n) => n.toFixed(1)).join(' ')).join('L')}Z`, X = -a.w / 2, Y = -a.d / 2, flat = (x, y, w, d, z = 0) => path(P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z))
  const fx = X + a.side, fy = Y + a.d - a.front - g.footD, H = 3.1, up = Array.from({ length: Math.ceil(a.up) }, (_, i) => Math.min(1, a.up - i)), mid = (x, y, z = 0) => { const [l, t] = P(x, y, z); return { x: l, y: t } }
  return <section className="pl3" ref={top}><header><Face k={at === 3 ? 'ok' : 'think'} size={64} turns={1} /><div><h2>המגרש נבנה מולכם</h2><p>ארבעה שלבים. בכל אחד מזיזים, ורואים.</p></div></header>
    <ol className="pl3-s">{STEPS.map(([t], i) => <li key={t}><button type="button" aria-current={i === at ? 'step' : undefined} className={i < at ? 'is-past' : ''} onClick={() => setAt(i)}><i>{i + 1}</i><span>{t}</span></button></li>)}</ol>
    <svg viewBox="-205 -195 410 350" role="img" aria-label={`${STEPS[at][0]}. ${say}`}>
      <path d={flat(X - 3, Y + a.d + 1, a.w + 6, 6)} className="road" /><path d={path(P(X, Y + a.d), P(X + a.w, Y + a.d), P(X + a.w, Y + a.d, -1.2), P(X, Y + a.d, -1.2))} className="edge" /><path d={path(P(X + a.w, Y), P(X + a.w, Y + a.d), P(X + a.w, Y + a.d, -1.2), P(X + a.w, Y, -1.2))} className="edge b" /><path d={flat(X, Y, a.w, a.d)} className="land" />
      <g opacity={a.lines}>{g.inside > 0 && <path d={flat(X + a.side, Y + a.back, g.inW, g.inD)} className="lines" />}</g>
      {g.foot > 0 && <g><path d={flat(fx, fy, g.inW, g.footD)} className="foot" opacity={a.base} />{up.map((h, i) => { const z = i * H, t = z + h * H - 0.25; return <g key={i} opacity={Math.min(1, h * 2)}><path d={path(P(fx, fy + g.footD, z), P(fx + g.inW, fy + g.footD, z), P(fx + g.inW, fy + g.footD, t), P(fx, fy + g.footD, t))} className="wall" /><path d={path(P(fx + g.inW, fy, z), P(fx + g.inW, fy + g.footD, z), P(fx + g.inW, fy + g.footD, t), P(fx + g.inW, fy, t))} className="wall b" />{h > 0.9 && g.inW > 4 && [0.12, 0.42, 0.72].map((q) => <path key={q} d={path(P(fx + g.inW * q, fy + g.footD, z + 0.8), P(fx + g.inW * (q + 0.18), fy + g.footD, z + 0.8), P(fx + g.inW * (q + 0.18), fy + g.footD, z + 2.3), P(fx + g.inW * q, fy + g.footD, z + 2.3))} className="win" />)}<path d={flat(fx, fy, g.inW, g.footD, t)} className="roof" /><path d={flat(fx, fy, g.inW, g.footD, t + 0.25)} className="roof top" /></g> })}</g>}
      <text {...mid(X + a.w / 2, Y + a.d + 5.4)}>רחוב</text>{at === 0 && <><text {...mid(X + a.w / 2 - 1, Y + a.d - 1.6)} className="n">{N(a.w)} מ׳</text><text {...mid(X + a.w - 2.2, Y + a.d / 2)} className="n">{N(a.d)} מ׳</text></>}
    </svg>
    <p className="pl3-say" aria-live="polite">{say}</p>
    <div className="pl3-in">{STEPS[at][1].map(([k, t, lo, hi, u]) => <label key={k}><span>{t} <b><bdi>{v[k]}</bdi> {u}</b></span><input type="range" min={lo} max={hi} value={v[k]} onChange={(e) => setV({ ...v, [k]: +e.target.value })} /></label>)}</div>
    <div className="pl3-go">{at < 3 ? <button type="button" className="ac-btn is-main" onClick={() => { setAt(at + 1); top.current?.scrollIntoView({ block: 'start' }) }}>לשלב הבא: {STEPS[at + 1][0]}</button> : <button type="button" className="ac-btn" onClick={() => { setV(START); setAt(0) }}>מתחילים מגרש חדש</button>}</div>
    <p className="ac-dim">המחשה בלבד, עם מגרש ומספרים בדויים. במציאות התוכנית קובעת עוד דברים: גובה, חניה, מרתף, שטחי שירות ועוד.</p></section>
}
