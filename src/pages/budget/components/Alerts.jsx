import { AlertOctagon, AlertTriangle, Info, Lightbulb } from 'lucide-react'
import { useState } from 'react'
import { basis } from '../lib/calc.js'
import { control } from '../lib/control.js'
import { Link } from '../lib/nav.jsx'
import { insightsOf } from '../lib/pulse.js'
import { useStore } from '../lib/store.jsx'
import { FixButton, LockDialog } from './Actions.jsx'

const ICON = { bad: AlertOctagon, warn: AlertTriangle, info: Info, good: Lightbulb },
  WORD = { bad: 'דחוף', warn: 'לבדיקה', info: 'לידיעה', good: 'הזדמנות' }

export const useAlerts = (projects) => {
  const { db, today } = useStore()
  const rank = { bad: 0, warn: 1, info: 2, good: 3 }
  return projects.flatMap((p) => insightsOf(db, p, control(db, p, today), today, basis(p))).sort((a, b) => rank[a.level] - rank[b.level] || b.n - a.n)
}
export function AlertList({ list, showProject }) {
  const { db, today } = useStore(),
    [lock, setLock] = useState(null)
  return (
    <>
      <ul className="alerts">
        {list.map((a) => {
          const I = ICON[a.level]
          return (
            <li key={a.id} className={`alert alert--${a.level}`}>
              <I size={20} aria-label={WORD[a.level]} />
              <div className="grow">
                <b>{a.title}</b>
                <p className="muted small">
                  {showProject && <span className="strong">{a.project.name}. </span>}
                  {a.why}
                </p>
              </div>
              <div className="row row--end">
                {a.row && a.kind !== 'near' && <FixButton project={a.project} row={a.row} label={a.kind === 'unplanned' ? 'שיוך או תקציב' : 'טיפול'} />}
                {a.lock ? (
                  <button className="btn btn--s" onClick={() => setLock(a.project)}>
                    נעילה
                  </button>
                ) : (
                  <Link className="btn btn--s" href={a.href}>
                    פירוט
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {lock && <LockDialog project={lock} c={control(db, lock, today)} onClose={() => setLock(null)} />}
    </>
  )
}
