import { Merge, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useOptions } from '../components/ExpenseForm.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { SupplierForm } from '../components/ListForms.jsx'
import { MergeDialog } from '../components/MergeDialog.jsx'
import { Empty } from '../components/Ui.jsx'
import { explain, financeSuppliers } from '../lib/backend.js'
import { sum } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'

export default function Suppliers() {
  const { db, add, del, confirm, toast } = useStore(),
    quick = useQuick(),
    options = useOptions(),
    [q, setQ] = useState(''),
    [form, setForm] = useState(null),
    [merging, setMerging] = useState(null)
  const rows = useMemo(
    () =>
      db.bud_suppliers
        .map((s) => {
          const es = db.bud_expenses.filter((e) => e.supplier_id === s.id)
          return {
            s,
            count: es.length,
            lines: db.bud_lines.filter((l) => l.supplier_id === s.id).length,
            net: sum(es, (e) => e.net),
            vat: sum(es, (e) => e.vat),
            gross: sum(es, (e) => e.gross),
            pending: sum(
              es.filter((e) => e.status === 'pending'),
              (e) => e.gross,
            ),
          }
        })
        .sort((a, b) => b.net - a.net || a.s.name.localeCompare(b.s.name, 'he')),
    [db],
  )
  const t = q.trim(),
    shown = rows.filter(({ s }) => !t || [s.name, s.phone, s.vat_id, s.notes].some((x) => x.includes(t)))
  const erase = async (s, n) => {
    if (!n || (await confirm({ title: `מחיקת ${s.name}`, body: `הספק מופיע ב-${n} רשומות. הן יישארו, בלי שם ספק.`, action: 'מחיקה' })))
      void del('bud_suppliers', [s.id], 'הספק נמחק')
  }
  const pull = async () => {
    try {
      const names = new Set(db.bud_suppliers.map((s) => s.name)),
        seen = new Set()
      const fresh = (await financeSuppliers()).filter((f) => f.name && !names.has(f.name) && !seen.has(f.name) && seen.add(f.name))
      if (!fresh.length) {
        toast('אין ספקים חדשים במערכת הכספים, או שאין לכם גישה אליה.')
        return
      }
      if (await confirm({ title: 'ספקים ממערכת הכספים', body: `יתווספו ${fresh.length} ספקים שעוד לא ברשימה.`, action: 'הוספה' }))
        void add(
          'bud_suppliers',
          fresh.map((f) => ({ id: newId(), name: f.name, phone: '', email: '', vat_id: f.vat_id ?? '', notes: '', fin_supplier_id: f.id, created_at: stamp() })),
          `נוספו ${fresh.length} ספקים`,
        )
    } catch (e) {
      toast(explain(e), { bad: true })
    }
  }
  return (
    <>
      <header className="head">
        <div>
          <h1>ספקים</h1>
          <p className="muted">{rows.length} ספקים. הסכומים מכל הפרויקטים. לחיצה על שם, טלפון או הערה פותחת עריכה.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => void pull()}>
            ייבוא ממערכת הכספים
          </button>
          <button className="btn btn--main" onClick={() => setForm('new')}>
            <Plus size={18} aria-hidden />
            ספק חדש
          </button>
        </div>
      </header>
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
            <table className="table cards">
              <thead>
                <tr>
                  <th>ספק</th>
                  <th>טלפון</th>
                  <th className="n">הוצאות</th>
                  <th className="n">לפני מע״מ</th>
                  <th className="n">מע״מ</th>
                  <th className="n">סה״כ</th>
                  <th className="n">מזה ממתין</th>
                  <th>
                    <span className="sr">פעולות</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ s, count, lines, net, vat, gross, pending }) => (
                  <tr key={s.id}>
                    <td>
                      <Inline kind="text" required className="strong" label="שם הספק" value={s.name} onSave={(name) => void quick('bud_suppliers', s, { name }, 'השם עודכן')} />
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
                    <td className="n num" data-l="הוצאות">
                      {count}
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
                    <td className="n num" data-l="מזה ממתין">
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
      {merging && (
        <MergeDialog
          table="bud_suppliers"
          from={merging}
          uses={rows.filter((r) => r.s.id === merging.id).reduce((n, r) => n + r.count + r.lines, 0)}
          options={options.suppliers}
          onClose={() => setMerging(null)}
        />
      )}
    </>
  )
}
