import { FileSpreadsheet } from 'lucide-react'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PrintButton } from '../components/PrintButton.jsx'
import { Select } from '../components/Ui.jsx'
import { downloadReport } from '../lib/excel.js'
import { sum } from '../lib/calc.js'
import { money, pct, showDate } from '../lib/format.js'
import { buildReport, REPORTS } from '../lib/reports.js'
import { useStore } from '../lib/store.jsx'

const show = (v, f) => (v === null || v === undefined || v === '' ? '' : f === 'money' ? money(v) : f === 'pct' ? pct(v * 100) : v)

export default function Reports() {
  const { db, today, toast } = useStore(),
    [search, setSearch] = useSearchParams()
  const kind = REPORTS.find(([k]) => k === search.get('kind'))?.[0] ?? 'status',
    pid = search.get('project') ?? '',
    title = REPORTS.find(([k]) => k === kind)[1],
    set = (x) => setSearch(Object.fromEntries(Object.entries({ kind, project: pid, ...x }).filter(([, v]) => v)), { replace: true })
  const projects = useMemo(() => {
    const one = db.bud_projects.filter((p) => p.id === pid)
    return one.length ? one : db.bud_projects.filter((p) => p.status === 'active')
  }, [db, pid])
  const report = useMemo(() => buildReport(kind, db, projects, today), [kind, db, projects, today]),
    name = projects.length === 1 ? projects[0].name : 'כל הפרויקטים הפעילים'
  return (
    <>
      <header className="head noprint">
        <h1>דוחות</h1>
        <div className="row">
          <PrintButton />
          <button className="btn btn--main" onClick={() => void downloadReport(`${title}, ${name}`, report).catch(() => toast('הקובץ לא נוצר. נסו שוב.', { bad: true }))}>
            <FileSpreadsheet size={18} aria-hidden />
            אקסל
          </button>
        </div>
      </header>
      <div className="repbar noprint">
        <div className="pills" role="group" aria-label="סוג הדוח">
          {REPORTS.map(([k, t]) => (
            <button key={k} aria-pressed={k === kind} onClick={() => set({ kind: k })}>
              {t}
            </button>
          ))}
        </div>
        <Select className="picker--fit" label="פרויקט" value={pid} onChange={(project) => set({ project })} options={[['', 'כל הפרויקטים הפעילים'], ...db.bud_projects.map((p) => [p.id, p.name])]} />
      </div>
      <article className="paper">
        <header>
          <img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" />
          <div>
            <h2>{title}</h2>
            <p>
              {name}, {showDate(today)}
            </p>
          </div>
        </header>
        <p className="muted small">{report.note}</p>
        {report.tables.map((t, i) => (
          <section key={i}>
            {(report.tables.length > 1 || t.title !== title) && <h3>{t.title}</h3>}
            {t.rows.length ? (
              <div className="scroll">
                <table className="table">
                  <thead>
                    <tr>
                      {t.cols.map((c) => (
                        <th key={c.h} className={c.f ? 'n' : ''}>
                          {c.h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((v, k) => (
                          <td key={k} className={`${t.cols[k].f ? 'n num' : ''}${t.cols[k].f === 'money' && v < -0.5 && /יתרה|פנוי/.test(t.cols[k].h + r[0]) ? ' red' : ''}`}>
                            {show(v, t.cols[k].f)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  {t.total.length > 0 && t.rows.length > 1 && (
                    <tfoot>
                      <tr>
                        {t.cols.map((c, k) => (
                          <td key={k} className={c.f ? 'n num' : ''}>
                            {t.total.includes(k) ? show(sum(t.rows, (r) => r[k] ?? 0), c.f) : k ? '' : 'סה״כ'}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              <p className="muted">{report.empty ?? 'אין נתונים לדוח הזה.'}</p>
            )}
          </section>
        ))}
      </article>
    </>
  )
}
