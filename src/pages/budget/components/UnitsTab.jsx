import { Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { basis, round2, sum } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { LineForm } from './BudgetTab.jsx'
import { Inline, useQuick } from './Inline.jsx'
import { Dialog, Empty, Field, Money } from './Ui.jsx'

export function UnitsTab({ project, stats: s }) {
  const { db, add, del, confirm } = useStore(),
    quick = useQuick(),
    [editing, setEditing] = useState(null),
    [line, setLine] = useState(null)
  const cat = new Map(db.bud_categories.map((c) => [c.id, c.name]))
  const copy = async (u) => {
    const id = newId()
    let name = `${u.name} (עותק)`
    for (let i = 2; s.units.some((x) => x.name === name); i++) name = `${u.name} (עותק ${i})`
    const lines = s.lines.filter((l) => l.unit_id === u.id).map((l) => ({ ...l, id: newId(), unit_id: id, created_at: stamp() }))
    if ((await add('bud_units', [{ ...u, id, name, created_at: stamp() }], 'היחידה שוכפלה')) && lines.length) await add('bud_lines', lines)
  }
  const erase = async (u) => {
    const n = s.lines.filter((l) => l.unit_id === u.id).length
    if (!n || (await confirm({ title: `מחיקת ${u.name}`, body: `${n} הוצאות מתוכננות של היחידה יימחקו איתה. ההוצאות יישארו בפרויקט.`, action: 'מחיקה' })))
      void del('bud_units', [u.id], 'היחידה נמחקה')
  }
  return (
    <div className="stack">
      <div className="row row--between">
        <p className="muted">סוג יחידה שחוזר כמה פעמים, למשל דירת גן × 2. תקציב של יחידה מוכפל בכמות שלה.</p>
        <button className="btn btn--main" onClick={() => setEditing('new')}>
          <Plus size={18} aria-hidden />
          יחידה חדשה
        </button>
      </div>
      {!s.units.length && (
        <section className="sheet">
          <Empty title="אין יחידות בפרויקט הזה">
            <p>אם בונים כמה דירות או בתים, אפשר להגדיר אותם כאן ולראות כמה עולה כל אחד.</p>
          </Empty>
        </section>
      )}
      {s.units.map((u) => {
        const lines = s.lines.filter((l) => l.unit_id === u.id),
          one = sum(lines, (l) => l.amount),
          used = sum(
            s.expenses.filter((e) => e.unit_id === u.id),
            basis(project),
          ),
          all = round2(one * u.quantity)
        return (
          <section key={u.id} className="sheet">
            <div className="sheet__head">
              <div>
                <h2>
                  <Inline kind="text" required label="שם היחידה" value={u.name} onSave={(name) => void quick('bud_units', u, { name }, 'השם עודכן')} />
                </h2>
                <p className="muted">
                  {u.quantity === 1 ? 'יחידה אחת' : `${u.quantity} יחידות`}
                  {u.notes && `, ${u.notes}`}
                </p>
              </div>
              <div>
                <button className="icon" aria-label={`עריכת ${u.name}`} title="עריכה" onClick={() => setEditing(u)}>
                  <Pencil size={18} />
                </button>
                <button className="icon" aria-label={`שכפול ${u.name}`} title="שכפול" onClick={() => void copy(u)}>
                  <Copy size={18} />
                </button>
                <button className="icon" aria-label={`מחיקת ${u.name}`} title="מחיקה" onClick={() => void erase(u)}>
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
            <div className="sheet__body stack stack--s">
              <dl className="facts">
                <div>
                  <dt>תקציב ליחידה אחת</dt>
                  <dd>
                    <Money n={one} />
                  </dd>
                </div>
                <div>
                  <dt>לכל היחידות</dt>
                  <dd>
                    <Money n={all} />
                  </dd>
                </div>
                <div>
                  <dt>הוצאות ששויכו</dt>
                  <dd>
                    <Money n={used} />
                  </dd>
                </div>
                <div>
                  <dt>נשאר</dt>
                  <dd>
                    <Money n={all - used} sign />
                  </dd>
                </div>
              </dl>
              <details>
                <summary className="linkish" style={{ cursor: 'pointer' }}>
                  {lines.length} הוצאות מתוכננות
                </summary>
                <ul>
                  {lines.map((l) => (
                    <li key={l.id} className="row row--between" style={{ borderBottom: '1px solid var(--line)' }}>
                      <span className="grow">
                        {cat.get(l.category_id)}
                        {l.notes && <span className="muted small"> {l.notes}</span>}
                      </span>
                      <Inline
                        kind="amount"
                        min={0}
                        className="num"
                        label={`הסכום של ${cat.get(l.category_id)}`}
                        value={l.amount}
                        show={money(l.amount)}
                        onSave={(amount) => void quick('bud_lines', l, { amount }, 'הסכום עודכן')}
                      />
                      <button className="icon" aria-label={`עריכת ${cat.get(l.category_id)}`} onClick={() => setLine({ unit: u.id, line: l })}>
                        <Pencil size={18} />
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
              <div>
                <button className="btn btn--s" onClick={() => setLine({ unit: u.id })}>
                  <Plus size={16} aria-hidden />
                  הוצאה מתוכננת ליחידה
                </button>
              </div>
            </div>
          </section>
        )
      })}
      {editing && <UnitForm project={project} unit={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {line && <LineForm project={project} line={line.line} unitId={line.unit} onClose={() => setLine(null)} />}
    </div>
  )
}

function UnitForm({ project, unit: u, onClose }) {
  const { add, edit } = useStore(),
    [name, setName] = useState(u?.name ?? ''),
    [many, setMany] = useState(String(u?.quantity ?? 1)),
    [notes, setNotes] = useState(u?.notes ?? ''),
    [tried, setTried] = useState(false)
  const n = /^\d+$/.test(many) ? Number(many) : 0
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (!name.trim() || n < 1) return
    const row = { name: name.trim(), quantity: n, notes: notes.trim() }
    if (
      u
        ? await edit('bud_units', [u.id], changed(u, row), 'היחידה עודכנה')
        : await add('bud_units', [{ ...row, id: newId(), project_id: project.id, created_at: stamp() }], 'היחידה נוספה')
    )
      onClose()
  }
  return (
    <Dialog title={u ? 'עריכת יחידה' : 'יחידה חדשה'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="שם" error={tried && !name.trim() ? 'תנו שם ליחידה' : ''}>
              <input className="input" data-focus placeholder="למשל דירת גן" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="כמה כאלה יש" error={tried && n < 1 ? 'מספר שלם, 1 ומעלה' : ''}>
              <input className="input input--num" inputMode="numeric" value={many} onChange={(e) => setMany(e.target.value)} />
            </Field>
            <Field label="הערות" wide>
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main">{u ? 'שמירת השינויים' : 'הוספת היחידה'}</button>
        </div>
      </form>
    </Dialog>
  )
}
