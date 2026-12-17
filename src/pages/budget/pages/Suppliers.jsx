import { Merge, Pencil, Phone, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useOptions } from '../components/ExpenseForm.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { SupplierForm } from '../components/ListForms.jsx'
import { MergeDialog } from '../components/MergeDialog.jsx'
import { Empty } from '../components/Ui.jsx'
import { Link } from '../lib/nav.jsx'
import { SupplierSync } from '../components/SupplierSync.jsx'
import { financeSuppliers } from '../lib/backend.js'
import { isLive, isOpen, sum } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { remember, remembered } from '../lib/remember.js'
import { useStore } from '../lib/store.jsx'
import { doubles, pairKey, planSync, supplierKey } from '../lib/suppliers.js'

export default function Suppliers() {
  const { db, del, confirm, toast } = useStore(),
    quick = useQuick(),
    options = useOptions(),
    [q, setQ] = useState(''),
    [form, setForm] = useState(null),
    [merging, setMerging] = useState(null),
    [syncing, setSyncing] = useState(false),
    [books, setBooks] = useState([]),
    [answers, setAnswers] = useState(remembered)
  /* who was added to the finance system since the last import. Without access to it there is simply nothing to say */
  useEffect(() => {
    financeSuppliers().then(setBooks, () => {})
  }, [])
  const waiting = useMemo(() => {
    const p = planSync(books, db.bud_suppliers, { skip: answers })
    return p.fresh.filter((f) => !answers.has(f.id)).length + p.ask.length
  }, [books, db.bud_suppliers, answers])
  const pairs = useMemo(() => doubles(db.bud_suppliers, answers), [db.bud_suppliers, answers])
  const note = (ids) => {
    remember(ids)
    setAnswers(remembered())
  }
  const rename = (s, name) => {
    const twin = db.bud_suppliers.find((x) => x.id !== s.id && supplierKey(x.name) === supplierKey(name))
    if (twin) toast(`הספק ״${twin.name}״ כבר ברשימה. אפשר לאחד ביניהם.`, { bad: true })
    else void quick('bud_suppliers', s, { name }, 'השם עודכן')
  }
  const rows = useMemo(
    () =>
      db.bud_suppliers
        .map((s) => {
          const es = db.bud_expenses.filter((e) => e.supplier_id === s.id && isLive(e))
          return {
            s,
            count: es.length,
            lines: db.bud_lines.filter((l) => l.supplier_id === s.id).length,
            net: sum(es, (e) => e.net),
            vat: sum(es, (e) => e.vat),
            gross: sum(es, (e) => e.gross),
            pending: sum(
              es.filter(isOpen),
              (e) => e.gross,
            ),
          }
        })
        .sort((a, b) => b.net - a.net || a.s.name.localeCompare(b.s.name, 'he')),
    [db],
  )
  const uses = (s) => rows.filter((r) => r.s.id === s.id).reduce((n, r) => n + r.count + r.lines, 0)
  const t = q.trim(),
    shown = rows.filter(({ s }) => !t || [s.name, s.phone, s.vat_id, s.notes, s.trade].some((x) => x?.includes(t)))
  const erase = async (s, n) => {
    if (!n || (await confirm({ title: `מחיקת ${s.name}`, body: `הספק מופיע ב-${n} רשומות. הן יישארו, בלי שם ספק.`, action: 'מחיקה' })))
      if ((await del('bud_suppliers', [s.id], 'הספק נמחק')) && s.fin_supplier_id) note([s.fin_supplier_id]) // it stays in the finance system, and is not offered again
  }
  return (
    <>
      <header className="head">
        <div>
          <h1>ספקים</h1>
          <p className="muted">{rows.length} ספקים. הסכומים מכל הפרויקטים. לחיצה על שם, טלפון או הערה פותחת עריכה.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setSyncing(true)}>
            <RefreshCw size={18} aria-hidden />
            ייבוא ספקים
          </button>
          <button className="btn btn--main" onClick={() => setForm('new')}>
            <Plus size={18} aria-hidden />
            ספק חדש
          </button>
        </div>
      </header>
      {waiting > 0 && (
        <div className="notice row row--between">
          <span>{waiting === 1 ? 'ספק אחד בהנהלת החשבונות עוד לא נמצא כאן.' : `${waiting} ספקים בהנהלת החשבונות עוד לא נמצאים כאן.`}</span>
          <button className="btn btn--s" onClick={() => setSyncing(true)}>
            בדיקה והוספה
          </button>
        </div>
      )}
      {pairs.length > 0 && (
        <details className="sheet doubles">
          <summary>{pairs.length === 1 ? 'זוג ספקים אחד שאולי כפול' : `${pairs.length} זוגות ספקים שאולי כפולים`}</summary>
          <ul className="pickrows">
            {pairs.map(([a, b]) => {
              const [keep, drop] = [a, b].sort((x, y) => uses(y) - uses(x))
              return (
                <li key={pairKey(a, b)}>
                  <span className="grow">
                    <b>{a.name}</b> ו<b>{b.name}</b>
                  </span>
                  <button className="btn btn--s" onClick={() => setMerging({ ...drop, start: keep.id })}>
                    איחוד
                  </button>
                  <button className="btn btn--s" onClick={() => note([pairKey(a, b)])}>
                    לא אותו ספק
                  </button>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      <section className="sheet">
        <div className="sheet__head filters">
          <input type="search" className="input" aria-label="חיפוש ספק" placeholder="חיפוש ספק" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!shown.length ? (
          <Empty title={rows.length ? 'לא נמצא ספק כזה' : 'עוד אין ספקים'}>
            <p>אפשר להוסיף ספק כאן, או תוך כדי הוספת הוצאה.</p>
          </Empty>
        ) : (
          <div className="scroll">
            <table className="table cards suppliers">
              <thead>
                <tr>
                  <th>ספק</th>
                  <th>טלפון</th>
                  <th className="n">הוצאות</th>
                  <th className="n">לפני מע״מ</th>
                  <th className="n">מע״מ</th>
                  <th className="n">סה״כ</th>
                  <th className="n">עוד לא שולם</th>
                  <th>
                    <span className="sr">פעולות</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ s, count, lines, net, vat, gross, pending }) => (
                  <tr key={s.id}>
                    <td>
                      <Inline kind="text" required className="strong" label="שם הספק" value={s.name} onSave={(name) => rename(s, name)} />
                      {s.trade && <div className="muted small">{s.trade}</div>}
                      {s.notes && (
                        <div>
                          <Inline kind="text" className="muted small" label="הערות" value={s.notes} onSave={(notes) => void quick('bud_suppliers', s, { notes }, 'ההערה עודכנה')} />
                        </div>
                      )}
                    </td>
                    <td className="end">
                      <div className="row" style={{ flexWrap: 'nowrap', gap: 0 }}>
                        <Inline
                          kind="text"
                          label="טלפון"
                          empty="הוספת טלפון"
                          value={s.phone}
                          show={(s.phone && <span dir="ltr">{s.phone}</span>) || undefined}
                          onSave={(phone) => void quick('bud_suppliers', s, { phone }, 'הטלפון עודכן')}
                        />
                        {s.phone && (
                          <a className="icon" href={`tel:${s.phone}`} aria-label={`חיוג אל ${s.name}`} title="חיוג">
                            <Phone size={16} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="n" data-l="הוצאות">
                      <Link href={`/suppliers/${s.id}`} className="num" aria-label={`${count} הוצאות של ${s.name}, לכל הפעילות`}>
                        {count} לפירוט
                      </Link>
                    </td>
                    <td className="n num end" data-l="לפני מע״מ">
                      {money(net)}
                    </td>
                    <td className="n num" data-l="מע״מ">
                      {money(vat)}
                    </td>
                    <td className="n num strong end" data-l="סה״כ">
                      {money(gross)}
                    </td>
                    <td className="n num" data-l="עוד לא שולם">
                      {money(pending)}
                    </td>
                    <td className="end">
                      <div className="row row--end" style={{ flexWrap: 'nowrap', gap: 0 }}>
                        <button className="icon" title="איחוד עם ספק אחר" aria-label={`איחוד ${s.name} עם ספק אחר`} onClick={() => setMerging(s)}>
                          <Merge size={18} />
                        </button>
                        <button className="icon" title="עריכה" aria-label={`עריכת ${s.name}`} onClick={() => setForm(s)}>
                          <Pencil size={18} />
                        </button>
                        <button className="icon" title="מחיקה" aria-label={`מחיקת ${s.name}`} onClick={() => void erase(s, count + lines)}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {form && <SupplierForm supplier={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {syncing && (
        <SupplierSync
          onClose={() => {
            setSyncing(false)
            setAnswers(remembered())
          }}
        />
      )}
      {merging && (
        <MergeDialog
          table="bud_suppliers"
          from={merging}
          start={merging.start}
          onDone={(id) => {
            const gone = db.bud_suppliers.find((s) => s.id === id)
            if (gone?.fin_supplier_id) note([gone.fin_supplier_id])
          }}
          options={options.suppliers}
          onClose={() => setMerging(null)}
        />
      )}
    </>
  )
}
