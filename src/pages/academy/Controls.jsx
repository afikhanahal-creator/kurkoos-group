import { lazy, Suspense } from 'react'

/* Switches and choosers. Astryx draws them; until it arrives, or when there is no connection, the phone's own control stands there and does the same */
const Own = ({ as, label, note, value, on, list, disabled }) => (as === 'switch' ? <label className="lv-check"><input type="checkbox" checked={value} disabled={disabled} onChange={(e) => on(e.target.checked)} /> <span>{label}{note && <small>{note}</small>}</span></label>
  : <div className="lk-seg" role="radiogroup" aria-label={label}>{list.map(([k, t]) => <button type="button" key={String(k)} role="radio" aria-checked={value === k} className={value === k ? 'is-on' : ''} onClick={() => on(k)}>{t}</button>)}</div>)
const Drawn = lazy(() => import('../../components/astryx/Student.jsx').catch(() => ({ default: Own })))
const Control = (p) => <Suspense fallback={<Own {...p} />}><Drawn {...p} /></Suspense>

export const Toggle = (p) => <Control as="switch" {...p} />
export const Choose = (p) => <Control as="choose" {...p} />
