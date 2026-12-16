import { Check, MessageCircle, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { Link } from '../lib/nav.jsx'
import { useState } from 'react'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { DueDate, Inline, useQuick } from '../components/Inline.jsx'
import { ReminderForm } from '../components/ListForms.jsx'
import { Empty, Money } from '../components/Ui.jsx'
import { relativeDay, showDate } from '../lib/format.js'
import { message, notices } from '../lib/notify.js'
import { useStore } from '../lib/store.jsx'

export default function Reminders() {
  const { db, today, edit, del } = useStore(),
    quick = useQuick(),
    [form, setForm] = useState(null),
    [expense, setExpense] = useState(null),
    [done, setDone] = useState(false)
  const text = message(notices(db, today, new Set())),
    on = db.bud_settings[0]?.wa_enabled && db.bud_settings[0].recipients.length > 0
  const project = new Map(db.bud_projects.map((p) => [p.id, p.name])),
    cat = new Map(db.bud_categories.map((c) => [c.id, c.name])),
    sup = new Map(db.bud_suppliers.map((s) => [s.id, s.name]))
  const list = db.bud_reminders.filter((r) => r.done === done).sort((a, b) => (a.remind_on < b.remind_on ? -1 : 1))
  const watched = db.bud_expenses.filter((e) => e.wa_remind && e.status === 'pending' && e.due_date).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
  return (
    <div className="stack">
      <header className="head" style={{ margin: 0 }}>
        <div>
          <h1>תזכורות</h1>
          <p className="muted">{on ? `הודעת וואטסאפ אחת בבוקר, ל-${db.bud_settings[0].recipients.length} נמענים.` : 'התזכורות מופיעות כאן ובלוח.'}</p>
        </div>
        <button className="btn btn--main" onClick={() => setForm('new')}>
          <Plus size={18} aria-hidden />
          תזכורת חדשה
        </button>
      </header>
      {!on && (
        <p className="notice">
          שליחה אוטומטית בוואטסאפ עוד לא פעילה. <Link href="/settings">הגדרת נמענים והפעלה</Link>
        </p>
      )}
      <div className="cols">
        <div className="stack">
          <section className="sheet">
            <div className="sheet__head">
              <h2>{done ? 'תזכורות שבוצעו' : 'לזכור'}</h2>
              <button className="btn btn--s" onClick={() => setDone(!done)}>
                {done ? 'חזרה לפתוחות' : 'מה שבוצע'}
              </button>
            </div>
            {list.length ? (
              <ul className="list">
                {list.map((r) => (
                  <li key={r.id}>
                    <button
                      className="icon"
                      aria-label={r.done ? `החזרת ״${r.title}״ לפתוחות` : `סימון ״${r.title}״ כבוצעה`}
                      title={r.done ? 'החזרה' : 'בוצע'}
                      onClick={() => void edit('bud_reminders', [r.id], { done: !r.done }, r.done ? 'התזכורת חזרה' : 'סומן כבוצע')}
                    >
                      {r.done ? <Undo2 size={18} /> : <Check size={20} />}
                    </button>
                    <div className="grow">
                      <div>
                        <Inline
                          kind="text"
                          required
                          className="strong"
                          label="התזכורת"
                          value={r.title}
                          onSave={(title) => void quick('bud_reminders', r, { title }, 'התזכורת עודכנה')}
                        />
                      </div>
                      <div className={`small ${!r.done && r.remind_on < today ? 'red strong' : 'muted'}`}>
                        <Inline
                          kind="date"
                          required
                          label="מועד התזכורת"
                          value={r.remind_on}
                          show={showDate(r.remind_on)}
                          onSave={(d) => void quick('bud_reminders', r, { remind_on: d }, 'המועד עודכן')}
                        />
                        {!r.done && `, ${relativeDay(r.remind_on, today)}`}
                        {r.project_id && `, ${project.get(r.project_id)}`}
                        {r.wa && ', בוואטסאפ'}
                      </div>
                    </div>
                    <button className="icon" aria-label={`עריכת ${r.title}`} onClick={() => setForm(r)}>
                      <Pencil size={18} />
                    </button>
                    <button className="icon" aria-label={`מחיקת ${r.title}`} onClick={() => void del('bud_reminders', [r.id], 'התזכורת נמחקה')}>
                      <Trash2 size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : done ? (
              <p className="sheet__body muted">עוד לא סומנו תזכורות.</p>
            ) : (
              <Empty title="אין תזכורות פתוחות">
                <p>למשל: לחדש ביטוח אתר, לבקש הצעת מחיר, לבדוק חשבון חלקי.</p>
              </Empty>
            )}
          </section>
          <section className="sheet">
            <div className="sheet__head">
              <h2>תשלומים עם תזכורת</h2>
            </div>
            {watched.length ? (
              <ul className="list">
                {watched.map((e) => (
                  <li key={e.id}>
                    <div className="grow">
                      <button className="linkish" onClick={() => setExpense(e)}>
                        {sup.get(e.supplier_id ?? '') ?? cat.get(e.category_id)}
                      </button>
                      <div className={`small ${e.due_date < today ? 'red strong' : 'muted'}`}>
                        יורד ב-
                        <DueDate e={e} show={showDate(e.due_date)} />, {relativeDay(e.due_date, today)}. נזכיר{' '}
                        {[...e.remind_days]
                          .sort((a, b) => b - a)
                          .map((d) => (d === 0 ? 'באותו יום' : d === 1 ? 'יום לפני' : `${d} ימים לפני`))
                          .join(', ')}
                      </div>
                    </div>
                    <b>
                      <Money n={e.gross} />
                    </b>
                    <button className="icon" aria-label="עריכת ההוצאה" title="עריכה" onClick={() => setExpense(e)}>
                      <Pencil size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sheet__body muted">כל הוצאה שממתינה לתשלום ויש לה תאריך מקבלת תזכורת לבד: יום לפני וביום התשלום.</p>
            )}
          </section>
        </div>
        <section className="sheet">
          <div className="sheet__head">
            <h2>ההודעה של היום</h2>
          </div>
          <div className="sheet__body stack stack--s">
            {text ? (
              <>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', font: 'inherit', background: 'var(--green-2)', padding: 16, borderRadius: 10 }}>{text.replace(/\*/g, '')}</pre>
                <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={18} aria-hidden />
                  שליחה ידנית בוואטסאפ
                </a>
              </>
            ) : (
              <p className="muted">אין היום על מה להודיע.</p>
            )}
          </div>
        </section>
      </div>
      {form && <ReminderForm reminder={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {expense && <ExpenseForm key={expense.id} expense={expense} onClose={() => setExpense(null)} />}
    </div>
  )
}
