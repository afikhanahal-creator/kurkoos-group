import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAlerts } from '../components/Alerts.jsx'
import { Insight } from '../components/Pulse.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { Empty, Select } from '../components/Ui.jsx'
import { useStore } from '../lib/store.jsx'

export default function Alerts() {
  const { db } = useStore(),
    quick = useQuick(),
    [search] = useSearchParams(),
    active = db.bud_projects.filter((p) => p.status === 'active'),
    [project, setProject] = useState(search.get('project') ?? ''),
    list = useAlerts(active.filter((p) => !project || p.id === project)),
    set = db.bud_settings[0]
  const parts = [
    ['bad', 'דחוף'],
    ['warn', 'לבדיקה'],
    ['info', 'לידיעה'],
    ['good', 'הזדמנויות'],
  ].map(([k, t]) => [t, list.filter((a) => a.level === k)])
  return (
    <>
      <header className="head">
        <div>
          <h1>התראות</h1>
          <p className="muted">
            {list.length === 0 ? 'אין התראות פתוחות.' : 'התראה נעלמת לבד כשהסיבה שלה נפתרת.'} קטגוריה מקבלת התראה כשנוצלו{' '}
            {set ? <Inline kind="amount" min={50} max={100} className="num strong" label="סף ההתראה הכללי" value={set.near_pct} show={`${set.near_pct}%`} onSave={(near_pct) => void quick('bud_settings', set, { near_pct }, 'הסף עודכן')} /> : '85%'} מהתקציב שלה.
          </p>
        </div>
        {active.length > 1 && <Select className="picker--fit" label="פרויקט" value={project} onChange={setProject} options={[['', 'כל הפרויקטים הפעילים'], ...active.map((p) => [p.id, p.name])]} />}
      </header>
      <div className="stack">
        {parts.map(
          ([t, a]) =>
            a.length > 0 && (
              <section key={t} className="block">
                <div className="block__head block__head--start">
                  <h2>{t}</h2>
                  <span className="badge">{a.length}</span>
                </div>
                <ul className="insg">
                  {a.map((x) => (
                    <Insight key={x.id} a={x} grouped showProject={!project && active.length > 1} />
                  ))}
                </ul>
              </section>
            ),
        )}
        {!list.length && (
          <section className="sheet">
            <Empty title="הכול בתוך התקציב ובזמן" />
          </section>
        )}
      </div>
    </>
  )
}
