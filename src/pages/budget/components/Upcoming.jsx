import { Bell, Pencil } from 'lucide-react'
import { useState } from 'react'
import { isLive } from '../lib/calc.js'
import { addDays, relativeDay, showDate } from '../lib/format.js'
import { useStore } from '../lib/store.jsx'
import { ExpenseForm } from './ExpenseForm.jsx'
import { StatusButton } from './ExpenseTable.jsx'
import { DueDate } from './Inline.jsx'
import { Money } from './Ui.jsx'

/* what is late and what leaves the bank in the coming days, closest first */
export function Upcoming({ expenses, days = 30, showProject }) {
  const { db, today } = useStore(),
    [editing, setEditing] = useState(null),
    [all, setAll] = useState(false)
  const live = expenses.filter(isLive)
  const list = live.filter((e) => e.status === 'pending' && e.due_date && e.due_date <= addDays(today, days)).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
  const undated = live.filter((e) => e.status === 'pending' && !e.due_date).length
  const name = (t, id) => db[t].find((x) => x.id === id)?.name
  return (
    <>
      {list.length ? (
        <ul className="list">
          {(all ? list : list.slice(0, 8)).map((e) => (
            <li key={e.id}>
              <div className="grow">
                <div>
                  <button className="linkish" onClick={() => setEditing(e)}>
                    {name('bud_suppliers', e.supplier_id) ?? name('bud_categories', e.category_id)}
                  </button>
                </div>
                <div className="small muted">
                  {[e.supplier_id && name('bud_categories', e.category_id), showProject && name('bud_projects', e.project_id)].filter(Boolean).join(', ')}
                </div>
                <div className={`small ${e.due_date < today ? 'red strong' : 'muted'}`}>
                  <DueDate e={e} show={showDate(e.due_date)} />, {relativeDay(e.due_date, today)} {e.wa_remind && <Bell size={14} aria-label="עם תזכורת בוואטסאפ" />}
                </div>
              </div>
              <div style={{ display: 'grid', justifyItems: 'end', gap: 4 }}>
                <b>
                  <Money n={e.gross} />
                </b>
                {e.vat !== 0 && <span className="small muted">כולל מע״מ</span>}
                <StatusButton e={e} />
              </div>
              <button className="icon" title="עריכה" aria-label="עריכת ההוצאה" onClick={() => setEditing(e)}>
                <Pencil size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sheet__body muted">אין תשלומים מתוכננים ב-{days} הימים הקרובים.</p>
      )}
      {list.length > 8 && !all && (
        <div className="sheet__body">
          <button className="btn btn--s" onClick={() => setAll(true)}>
            הצגת כל {list.length} התשלומים
          </button>
        </div>
      )}
      {undated > 0 && <p className="sheet__body muted small">עוד {undated} הוצאות ממתינות בלי תאריך תשלום, ולכן לא מופיעות כאן.</p>}
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
