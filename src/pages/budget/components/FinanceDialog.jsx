import { useEffect, useState } from 'react'
import { explain, financeDocs } from '../lib/backend.js'
import { round2 } from '../lib/calc.js'
import { financeIds } from '../lib/control.js'
import { moneyExact, showDate } from '../lib/format.js'
import { REMIND_DAYS } from '../lib/notify.js'
import { docOf, matchDocs, supplierOfDoc, tagChange } from '../lib/docs.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { useCreate, useOptions } from './ExpenseForm.jsx'
import { ExpenseLine } from './DocRead.jsx'
import { Dialog, Picker } from './Ui.jsx'

/* approved invoices of the Kurkoos finance system become expenses here, each one once */
export function FinanceDialog({ project, onClose }) {
  const { db, today, add, edit } = useStore(),
    options = useOptions(),
    create = useCreate()
  const [docs, setDocs] = useState(null),
    [problem, setProblem] = useState(''),
    [pick, setPick] = useState({}),
    [q, setQ] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    financeDocs().then(setDocs, (e) => setProblem(explain(e)))
  }, [])
  const used = financeIds(db.bud_expenses),
    here = matchDocs(docs ?? [], db.bud_expenses, db.bud_suppliers, used), // already an expense: to be connected, not added again
    taken = new Set(here.map((m) => m.d.id)),
    open = (docs ?? []).filter((d) => d.status !== 'review' && !d.duplicate_of && !used.has(d.id) && !taken.has(d.id)),
    t = q.trim()
  const shown = open.filter((d) => !t || [d.supplier_name, d.doc_number, d.description].some((x) => x?.includes(t))),
    ready = open.filter((d) => pick[d.id])
  const save = async () => {
    setBusy(true)
    const known = [...db.bud_suppliers],
      fresh = []
    const supplier = (d) => {
      const name = d.supplier_name?.trim()
      if (!name) return null
      let s = supplierOfDoc(docOf(d), known)
      if (!s) {
        s = { id: newId(), name, phone: '', email: '', vat_id: d.supplier_vat_id ?? '', notes: '', fin_supplier_id: null, created_at: stamp() }
        known.push(s)
        fresh.push(s)
      }
      return s.id
    }
    const rows = ready.map((d) => {
      const sign = d.doc_type === 'credit' ? -1 : 1 // a credit note gives money back
      const gross = sign * Math.abs(round2(d.total_amount)),
        vat = sign * Math.abs(round2(d.vat_amount ?? (d.amount_before_vat === null ? 0 : Math.abs(gross) - Math.abs(d.amount_before_vat)))),
        net = round2(gross - vat),
        date = d.issue_date ?? d.payment_date ?? today
      return {
        id: newId(),
        project_id: project.id,
        category_id: pick[d.id],
        unit_id: null,
        supplier_id: supplier(d),
        gross,
        vat,
        net,
        vat_rate: vat && net ? Math.round((vat / net) * 100) : 0,
        date,
        due_date: d.due_date,
        status: d.paid ? 'paid' : 'pending',
        paid_date: d.paid ? (d.payment_date ?? date) : null,
        notes: d.description ?? '',
        invoice_no: d.doc_number ?? '',
        approval: 'approved',
        doc_path: '',
        doc_url: '',
        wa_remind: !d.paid && !!d.due_date,
        remind_days: REMIND_DAYS,
        split_group: null,
        series_group: null,
        fin_document_id: d.id,
        legacy_id: null,
        created_at: stamp(),
      }
    })
    const ok = (!fresh.length || (await add('bud_suppliers', fresh))) && (await add('bud_expenses', rows, `נוספו ${rows.length} הוצאות ממערכת הכספים`))
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title="חשבוניות ממערכת הכספים" wide onClose={onClose}>
      <div className="dialog__body">
        <p className="muted">בחרו קטגוריה לכל חשבונית ששייכת ל{project.name}. חשבונית שכבר נוספה לא תופיע שוב.</p>
        {problem ? (
          <p className="red" role="alert">
            {problem}
          </p>
        ) : !docs ? (
          <p role="status">טוען חשבוניות…</p>
        ) : !open.length && !here.length ? (
          <p>אין חשבוניות מאושרות חדשות, או שלחשבון שלכם אין גישה למערכת הכספים.</p>
        ) : (
          <>
            {here.length > 0 && (
              <section className="stack stack--s">
                <h3>כבר רשומות כהוצאה</h3>
                <p className="muted small">אותו ספק ואותו סכום. התיוג מצרף את המסמך להוצאה הקיימת, בלי להוסיף הוצאה חדשה.</p>
                <ul className="pickrows">
                  {here.map((m) => (
                    <li key={m.d.id}>
                      <div className="grow">
                        <b>{m.s.name}</b>
                        <div className="muted small">
                          <ExpenseLine e={m.e} />
                        </div>
                      </div>
                      <button className="btn btn--s" onClick={() => void edit('bud_expenses', [m.e.id], tagChange(m, today), 'המסמך צורף להוצאה')}>
                        תיוג המסמך
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <input type="search" className="input" aria-label="חיפוש חשבונית" placeholder="חיפוש ספק או מספר מסמך" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul>
              {shown.slice(0, 100).map((d) => (
                <li key={d.id} className="grid2" style={{ alignItems: 'center', borderBottom: '1px solid var(--line)', padding: '8px 0' }}>
                  <div>
                    <b>{d.supplier_name ?? 'בלי שם ספק'}</b>
                    <div className="muted small">
                      {showDate(d.issue_date)} {d.doc_number} {d.description}
                    </div>
                  </div>
                  <b className="num">{moneyExact((d.doc_type === 'credit' ? -1 : 1) * Math.abs(d.total_amount))}</b>
                  <Picker
                    label={`קטגוריה ל${d.supplier_name ?? 'חשבונית'}`}
                    placeholder="לא להוסיף"
                    clearable
                    value={pick[d.id] ?? null}
                    options={options.categories}
                    onCreate={create.category}
                    onPick={(c) => setPick((o) => ({ ...o, [d.id]: c }))}
                  />
                </li>
              ))}
            </ul>
            {shown.length > 100 && <p className="muted">מוצגות 100 הראשונות. חפשו כדי למצוא אחרות.</p>}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={!ready.length || busy} onClick={() => void save()}>
          {ready.length ? `הוספת ${ready.length} הוצאות` : 'בחרו קטגוריה לחשבונית'}
        </button>
      </div>
    </Dialog>
  )
}
