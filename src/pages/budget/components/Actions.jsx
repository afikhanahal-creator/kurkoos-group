import { Lock, Shuffle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { insert, patch, remove } from '../lib/backend.js'
import { basis, divideExpense, groupBy, isLive, round2, sum } from '../lib/calc.js'
import { cannotMerge, control, mergeExpenses, unmerge } from '../lib/control.js'
import { money, moneyExact, showDate } from '../lib/format.js'
import { moment } from '../lib/moments.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useCreate, useOptions } from './ExpenseForm.jsx'
import { AmountInput, Dialog, Field, parseAmount, Picker, Segments } from './Ui.jsx'

/* one change to many rows, with a way back to what each of them held */
export function useMany() {
  const { work } = useStore()
  return (table, list, change, said) => {
    const back = groupBy(list, (r) => JSON.stringify(Object.keys(change).map((k) => r[k] ?? null)))
    return work(
      () => patch(table, list.map((r) => r.id), change),
      said,
      async () => {
        for (const rows of back.values()) await patch(table, rows.map((r) => r.id), Object.fromEntries(Object.keys(change).map((k) => [k, rows[0][k] ?? null])))
      },
      moment('edit', table, change),
    )
  }
}

/* categories with what is left in each, so the choice is an informed one */
export function useRoom(project) {
  const { db, today } = useStore(),
    options = useOptions()
  return useMemo(() => {
    const rows = new Map(project ? control(db, project, today).rows.map((r) => [r.id, r]) : [])
    return {
      rows,
      options: options.categories.map((c) => {
        const r = rows.get(c.id)
        return { ...c, note: r?.planned ? (r.left < 0 ? `חריגה ${money(-r.left)}` : `נשארו ${money(r.left)}`) : '' }
      }),
    }
  }, [db, project, today, options.categories])
}

/* a category with money but no budget, or over it: move what does not belong here, or give it a budget */
export function FixCategory({ project, row, start, onClose }) {
  const { db, work } = useStore(),
    create = useCreate(),
    many = useMany(),
    room = useRoom(project),
    value = basis(project),
    suppliers = new Map(db.bud_suppliers.map((s) => [s.id, s.name]))
  const expenses = db.bud_expenses.filter((e) => e.project_id === project.id && e.category_id === row.id && isLive(e)).sort((a, b) => (a.date < b.date ? 1 : -1))
  const [mode, setMode] = useState(start ?? (expenses.length ? 'move' : 'budget')),
    [into, setInto] = useState(null),
    [out, setOut] = useState(new Set()),
    [lines, setLines] = useState(true),
    [busy, setBusy] = useState(false)
  const need = Math.max(0, round2(row.used + (row.waiting ?? 0) - row.planned)),
    [amount, setAmount] = useState(need ? need.toLocaleString('en-US') : '')
  const moving = expenses.filter((e) => !out.has(e.id)),
    total = sum(moving, value),
    all = !out.size,
    target = room.rows.get(into),
    n = parseAmount(amount)
  const name = room.options.find((o) => o.id === into)?.name
  const go = async () => {
    if (busy) return
    setBusy(true)
    let ok
    if (mode === 'budget') {
      const line = { id: newId(), project_id: project.id, category_id: row.id, unit_id: null, supplier_id: null, amount: n, planned_date: null, notes: '', title: '', created_at: stamp() }
      ok = n > 0 && (await work(() => insert('bud_lines', [line]), `נוסף תקציב של ${money(n)} ל${row.name}`, () => remove('bud_lines', [line.id]), { art: 'add' }))
    } else if (all && lines && row.lines.length) {
      const ids = moving.map((e) => e.id),
        ls = row.lines.map((l) => l.id),
        tied = groupBy(moving.filter((e) => e.line_id), (e) => e.line_id)
      const shift = (to) => async () => {
        await patch('bud_lines', ls, { category_id: to })
        if (ids.length) await patch('bud_expenses', ids, { category_id: to })
        for (const [line, es] of tied) await patch('bud_expenses', es.map((e) => e.id), { line_id: line })
      }
      ok = await work(shift(into), `${row.name} מוזגה לתוך ${name}, עם התקציב שלה`, shift(row.id), moment('merge'))
    } else ok = await many('bud_expenses', moving, { category_id: into, line_id: null }, `${moving.length === 1 ? 'ההוצאה עברה' : `${moving.length} הוצאות עברו`} ל${name}`)
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={row.name} onClose={onClose}>
      <div className="dialog__body">
        <p className="muted">
          {row.planned ? `נוצלו ${money(row.used)} מתוך ${money(row.planned)}.` : `נרשמו כאן ${money(row.used)}, ואין לקטגוריה תקציב.`}
        </p>
        <Segments
          label="מה לעשות"
          value={mode}
          onChange={setMode}
          options={[
            ['move', 'העברה לקטגוריה אחרת'],
            ['budget', 'הוספת תקציב'],
          ]}
        />
        {mode === 'budget' ? (
          <Field label="כמה להוסיף" hint={need ? `חסרים ${money(need)} כדי לכסות את מה שנרשם` : project.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ'}>
            <AmountInput data-focus value={amount} onChange={setAmount} />
          </Field>
        ) : (
          <>
            <div className="field">
              <span>לאיזו קטגוריה</span>
              <Picker label="קטגוריה" placeholder="בחירת קטגוריה" value={into} options={room.options.filter((o) => o.id !== row.id)} onPick={setInto} onCreate={create.category} />
              {into && (
                <small className={target?.planned && target.left - total < 0 ? 'err' : ''}>
                  {!target?.planned ? 'לקטגוריה הזו עוד אין תקציב.' : target.left - total < 0 ? `אחרי ההעברה ${name} תחרוג ב-${money(total - target.left)}.` : `אחרי ההעברה יישארו ב${name} ${money(target.left - total)}.`}
                </small>
              )}
            </div>
            <ul className="pickrows">
              {expenses.map((e) => (
                <li key={e.id}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!out.has(e.id)}
                      onChange={() =>
                        setOut((s) => {
                          const x = new Set(s)
                          if (!x.delete(e.id)) x.add(e.id)
                          return x
                        })
                      }
                    />
                    <span className="grow">
                      {suppliers.get(e.supplier_id) ?? (e.notes || 'בלי ספק')} <span className="muted small num">{showDate(e.date)}</span>
                    </span>
                    <b className="num">{money(value(e))}</b>
                  </label>
                </li>
              ))}
            </ul>
            {all && row.lines.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} /> להעביר גם את התקציב שלה ({money(row.planned)})
              </label>
            )}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={busy || (mode === 'budget' ? !(n > 0) : !into || (!moving.length && !(lines && row.lines.length)))} onClick={() => void go()}>
          {mode === 'budget' ? 'הוספת התקציב' : `העברה${total ? ` של ${money(total)}` : ''}`}
        </button>
      </div>
    </Dialog>
  )
}
export function FixButton({ project, row, label = 'שיוך או תקציב' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn btn--s" onClick={() => setOpen(true)}>
        <Shuffle size={16} aria-hidden />
        {label}
        <span className="sr"> של {row.name}</span>
      </button>
      {open && <FixCategory project={project} row={row} onClose={() => setOpen(false)} />}
    </>
  )
}

/* several chosen expenses to another category */
export function MoveExpenses({ project, list, onClose, onDone }) {
  const create = useCreate(),
    many = useMany(),
    room = useRoom(project),
    [into, setInto] = useState(null),
    [busy, setBusy] = useState(false)
  const total = sum(list.filter((e) => e.category_id !== into && isLive(e)), basis(project)),
    r = room.rows.get(into),
    name = room.options.find((o) => o.id === into)?.name
  const go = async () => {
    setBusy(true)
    const ok = await many('bud_expenses', list, { category_id: into, line_id: null }, `${list.length === 1 ? 'ההוצאה עברה' : `${list.length} הוצאות עברו`} ל${name}`)
    setBusy(false)
    if (ok) onDone()
  }
  return (
    <Dialog title={list.length === 1 ? 'שיוך לקטגוריה אחרת' : `שיוך של ${list.length} הוצאות`} onClose={onClose}>
      <div className="dialog__body">
        <div className="field">
          <span>לאיזו קטגוריה</span>
          <Picker label="קטגוריה" placeholder="בחירת קטגוריה" value={into} options={room.options} onPick={setInto} onCreate={create.category} />
          {into && <small className={r?.planned && r.left < total ? 'err' : ''}>{!r?.planned ? 'לקטגוריה הזו עוד אין תקציב.' : r.left < total ? `היא תחרוג ב-${money(total - r.left)}.` : `יישארו בה ${money(r.left - total)}.`}</small>}
        </div>
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={!into || busy} onClick={() => void go()}>
          שיוך
        </button>
      </div>
    </Dialog>
  )
}

/* several expenses become one. The originals are kept inside it, so it can be taken apart at any time */
export function MergeExpenses({ project, list, onClose, onDone }) {
  const { replace } = useStore(),
    create = useCreate(),
    options = useOptions(),
    room = useRoom(project)
  const top = (k) => [...groupBy(list.filter((e) => e[k]), (e) => e[k])].map(([id, es]) => [id, sum(es, (e) => Math.abs(e.gross))]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const why = cannotMerge(list)
  const [category, setCategory] = useState(top('category_id')),
    [supplier, setSupplier] = useState(top('supplier_id')),
    [date, setDate] = useState(list.map((e) => e.date).sort()[0]),
    [notes, setNotes] = useState([...new Set(list.map((e) => e.notes).filter(Boolean))].join('. ')),
    [busy, setBusy] = useState(false)
  const cats = new Set(list.map((e) => e.category_id)).size,
    docs = list.filter((e) => e.doc_path || e.doc_url).length
  const go = async () => {
    setBusy(true)
    const ok = await replace(list, [mergeExpenses(list, { category_id: category, supplier_id: supplier, date, notes: notes.trim() }, newId(), stamp())], `${list.length} הוצאות מוזגו לאחת`)
    setBusy(false)
    if (ok) onDone()
  }
  return (
    <Dialog title="מיזוג הוצאות" onClose={onClose}>
      <div className="dialog__body">
        {why ? (
          <p role="alert">{why}</p>
        ) : (
          <>
            <p>
              {list.length} הוצאות יהפכו לאחת: <b className="num">{moneyExact(sum(list, (e) => e.net))}</b> לפני מע״מ, <b className="num">{moneyExact(sum(list, (e) => e.gross))}</b> כולל. המקור נשמר, ואפשר לפרק בחזרה בכל זמן.
            </p>
            <div className="grid2">
              <div className="field">
                <span>קטגוריה</span>
                <Picker label="קטגוריה" value={category} options={room.options} onPick={setCategory} onCreate={create.category} />
                {cats > 1 && <small>ההוצאות היו ב-{cats} קטגוריות. כולן יעברו לזו.</small>}
              </div>
              <div className="field">
                <span>ספק</span>
                <Picker label="ספק" value={supplier} options={options.suppliers} onPick={setSupplier} onCreate={create.supplier} clearable placeholder="בלי ספק" />
              </div>
              <Field label="תאריך ההוצאה">
                <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              </Field>
              <Field label="הערות" wide>
                <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
            {docs > 1 && <p className="muted small">מצורפים {docs} מסמכים. הראשון יוצג על ההוצאה, והשאר נשמרים במקור ויחזרו בפירוק.</p>}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          {why ? 'סגירה' : 'ביטול'}
        </button>
        {!why && (
          <button className="btn btn--main" disabled={busy || !category} onClick={() => void go()}>
            {busy ? 'ממזג…' : 'מיזוג'}
          </button>
        )}
      </div>
    </Dialog>
  )
}
export function useUnmerge() {
  const { db, replace, confirm, toast } = useStore()
  return async (e) => {
    const parts = unmerge(db, e)
    if (!parts) return toast('הסכום השתנה אחרי המיזוג, ולכן החלקים כבר לא מסתכמים אליו. החזירו את הסכום ונסו שוב.', { bad: true })
    if (await confirm({ title: 'פירוק המיזוג', body: `יחזרו ${parts.length} ההוצאות המקוריות, בסך ${money(e.gross)} כולל מע״מ.`, action: 'לפרק' })) void replace([e], parts, 'המיזוג פורק')
  }
}

/* part of an invoice was paid: the paid part and the balance become two linked rows, each with its own date */
export function PartialPayment({ e, onClose }) {
  const { today, replace } = useStore(),
    [amount, setAmount] = useState(''),
    [date, setDate] = useState(today),
    [due, setDue] = useState(e.due_date ?? ''),
    [busy, setBusy] = useState(false),
    n = parseAmount(amount),
    bad = n === null || n <= 0 || n >= e.gross
  const go = async () => {
    setBusy(true)
    const [paid, rest] = divideExpense(e, [n, round2(e.gross - n)]),
      group = e.split_group ?? newId()
    const ok = await replace(
      [e],
      [
        { ...e, ...paid, id: newId(), split_group: group, status: 'paid', paid_date: date, approval: 'approved', wa_remind: false },
        { ...e, ...rest, id: newId(), split_group: group, due_date: due || null, approval: 'approved', legacy_id: null, merged_from: null },
      ],
      `נרשם תשלום של ${money(n)}, נשארו ${money(e.gross - n)}`,
    )
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title="תשלום חלקי" onClose={onClose}>
      <div className="dialog__body">
        <p className="muted">החשבונית בסך {moneyExact(e.gross)} כולל מע״מ.</p>
        <div className="grid2">
          <Field label="כמה שולם, כולל מע״מ" error={amount && bad ? `סכום בין 0 ל-${moneyExact(e.gross)}` : ''} hint={!bad ? `יישארו לתשלום ${moneyExact(e.gross - n)}` : ''}>
            <AmountInput data-focus value={amount} onChange={setAmount} />
          </Field>
          <Field label="מתי שולם">
            <input type="date" className="input" value={date} onChange={(x) => x.target.value && setDate(x.target.value)} />
          </Field>
          <Field label="מתי תשולם היתרה">
            <input type="date" className="input" value={due} onChange={(x) => setDue(x.target.value)} />
          </Field>
        </div>
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={bad || busy} onClick={() => void go()}>
          רישום התשלום
        </button>
      </div>
    </Dialog>
  )
}

/* the budget of today becomes the one everything is compared with */
export function LockDialog({ project: p, c, onClose }) {
  const { add } = useStore(),
    [reason, setReason] = useState(''),
    [tried, setTried] = useState(false),
    [busy, setBusy] = useState(false),
    version = (c.versions[0]?.version ?? 0) + 1,
    need = version > 1 && !reason.trim()
  const go = async () => {
    setTried(true)
    if (need || busy) return
    setBusy(true)
    const row = {
      id: newId(), project_id: p.id, version, total: c.budget, budget_vat: p.budget_vat, contingency_pct: p.contingency_pct,
      rows: c.rows.filter((r) => r.planned > 0).map((r) => ({ category_id: r.id, name: r.name, amount: r.planned })), reason: reason.trim(), created_at: stamp(),
    }
    const ok = await add('bud_baselines', [row], version === 1 ? 'תקציב הבסיס ננעל' : `נשמרה גרסה ${version} של תקציב הבסיס`)
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={version === 1 ? 'נעילת תקציב הבסיס' : `גרסה ${version} של תקציב הבסיס`} onClose={onClose}>
      <div className="dialog__body">
        <p>
          <b className="num">{money(c.budget)}</b> {p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ'}, ב-{c.rows.filter((r) => r.planned > 0).length} קטגוריות, יהיו נקודת ההשוואה של הפרויקט. שינויים בתקציב אחרי הנעילה יוצגו כשינויים, ולא יזיזו אותה.
        </p>
        {c.base && (
          <p className="muted">
            הגרסה הנוכחית: {money(c.base.total)}, מ-{showDate(c.base.created_at)}. השינוי: {money(round2(c.budget - c.base.total))}.
          </p>
        )}
        {c.unallocated > 0.5 && c.allocated > 0 && <p className="notice">עוד {money(c.unallocated)} לא חולקו לקטגוריות. אפשר לנעול גם כך.</p>}
        <Field label={version === 1 ? 'הערה' : 'סיבת השינוי'} error={tried && need ? 'כתבו למה התקציב המאושר משתנה' : ''}>
          <textarea className="input" rows={2} value={reason} placeholder={version === 1 ? 'לא חובה' : ''} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {c.versions.length > 0 && (
          <ul className="small">
            {c.versions.map((b) => (
              <li key={b.id}>
                גרסה {b.version}, {showDate(b.created_at)}: <span className="num">{money(b.total)}</span> {b.reason && `(${b.reason})`}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={busy || !c.budget} onClick={() => void go()}>
          <Lock size={17} aria-hidden />
          {version === 1 ? 'נעילה' : 'שמירת הגרסה'}
        </button>
      </div>
    </Dialog>
  )
}
