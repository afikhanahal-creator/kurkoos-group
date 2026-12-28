import { MARKS } from '../../lib/icons/icons.js'
import './mark.css'
/** A sign that says what a thing is: a line and a pale layer (docs/academy/ICONS.md). `live` builds it once: first the layer, then the line */
export default function Mark({ k, size = 24, live, className = '' }) { const m = MARKS[k] || MARKS.checks; return <svg className={`mk${live ? ' is-live' : ''} ${className}`} width={size} height={size} viewBox="0 0 256 256" aria-hidden="true"><g transform={m.flip ? 'matrix(-1 0 0 1 256 0)' : undefined}><path className="mk-s" d={m.s} /><path className="mk-l" d={m.l} fill="currentColor" />{m.f && <path className="mk-f" d={m.f} fill="currentColor" />}</g></svg> }
