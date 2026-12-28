import { MARKS } from '../../lib/academy/marks.js'
import './mark.css'
/** A sign of the academy (the drawings are in src/lib/academy/marks.js). `live` draws it once: first the lines, then the solid part is built */
export default function Mark({ k, size = 24, live, className = '' }) { const m = MARKS[k] || MARKS.checks; return <svg className={`mk${live ? ' is-live' : ''} ${className}`} width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true"><path className="mk-l" d={m.l} pathLength={live ? 1 : undefined} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" /><path className="mk-s" d={m.s} fill="currentColor" /></svg> }
