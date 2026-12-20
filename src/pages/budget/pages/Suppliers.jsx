import { Merge, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useOptions } from '../components/ExpenseForm.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { SupplierForm } from '../components/ListForms.jsx'
import { MergeDialog } from '../components/MergeDialog.jsx'
import { Empty } from '../components/Ui.jsx'
import { Link } from '../lib/nav.jsx'
import { SupplierSync } from '../components/SupplierSync.jsx'
import { PhoneCheck, Reach, useBooks } from '../components/Books.jsx'
import { SortHead, SpendCharts, SpendExcel, SpendFilters, SpendHero, SpendItems, Used, useSpend } from '../components/Spend.jsx'
import { groupBy, isLive } from '../lib/calc.js'
import { financeIds } from '../lib/control.js'
import { matchDocs } from '../lib/docs.js'
import { money, showDate } from '../lib/format.js'
import { remember, remembered } from '../lib/remember.js'
import { useStore } from '../lib/store.jsx'
import { importable } from '../lib/contacts.js'
import { doubles, pairKey, planSync, sameSupplier, supplierKey } from '../lib/suppliers.js'

export default function Suppliers() {
  const { db, del, confirm, toast } = useStore(),
    quick = useQuick(),
    options = useOptions(),
    x = useSpend('supplier'),
    known = useBooks(),
    books = useMemo(() => known && importable(known.dir), [known]),
    [form, setForm] = useState(null),
    [merging, setMerging] = useState(null),
    [syncing, setSyncing] = useState(false),
    [answers, setAnswers] = useState(remembered)
  /* who was added to the finance system since the last import. Without access to it there is simply nothing to say */
  const waiting = useMemo(() => {
    if (!books) return 0
    const p = planSync(books, db.bud_suppliers, { skip: answers })
    return p.fresh.filter((f) => !answers.has(f.id)).length + p.ask.length
  }, [books, db.bud_suppliers, answers])
  const tags = useMemo(() => (known ? matchDocs(known.docs, db.bud_expenses, db.bud_suppliers, financeIds(db.bud_expenses), answers).length : 0), [known, db.bud_expenses, db.bud_suppliers, answers])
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
  const uses = useMemo(() => {
    const n = groupBy([...db.bud_expenses.filter(isLive), ...db.bud_lines], (r) => r.supplier_id)
    return (s) => n.get(s.id)?.length ?? 0
  }, [db])
  const rows = x.board.rows,
    planned = rows.some((r) => r.planned > 0),
    total = db.bud_suppliers.length,
    silent = useMemo(() => db.bud_suppliers.filter((s) => !s.phone).length, [db.bud_suppliers])
  const erase = async (s, n) => {
    if (!n || (await confirm({ title: `מחיקת ${s.name}`, body: `הספק מופיע ב-${n} רשומות. הן יישארו, בלי שם ספק.`, action: 'מחיקה' })))
      if ((await del('bud_suppliers', [s.id], 'הספק נמחק')) && s.fin_supplier_id) note([s.fin_supplier_id]) // it stays in the finance system, and is not offered again
  }
  return (
    <>
      <header className="head">
        <div>
          <h1>ספקים</h1>
          <p className="muted">
            {total} ספקים, ל-{total - silent} יש טלפון.
            {silent > 0 && x.f.show !== 'nophone' && (
              <>
                {' '}
                <button type="button" className="asklink" onClick={() => x.set({ show: 'nophone' })}>
                  {silent === 1 ? 'ספק אחד בלי טלפון' : `${silent} בלי טלפון`}
                </button>
              </>
            )}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setSyncing(true)}>
            <RefreshCw size={18} aria-hidden />
            ייבוא וסנכרון
          </button>
          <button className="btn btn--main" onClick={() => setForm('new')}>
            <Plus size={18} aria-hidden />
            ספק חדש
          </button>
        </div>
      </header>
      {total > 0 && (
        <div className="spend">
          <SpendHero x={x} />
          <SpendFilters x={x} placeholder="שם, טלפון, ח״פ או תחום" />
          <SpendCharts x={x} />
          <SpendItems x={x} />
        </div>
      )}
      {waiting + tags > 0 && (
        <div className="notice row row--between">
          <span>
            {[
              waiting && (waiting === 1 ? 'ספק אחד בהנהלת החשבונות עוד לא נמצא כאן.' : `${waiting} ספקים בהנהלת החשבונות עוד לא נמצאים כאן.`),
              tags && (tags === 1 ? 'חשבונית אחת מתאימה להוצאה שכבר רשומה כאן.' : `${tags} חשבוניות מתאימות להוצאות שכבר רשומות כאן.`),
            ]
              .filter(Boolean)
              .join(' ')}
          </span>
          <button className="btn btn--s" onClick={() => setSyncing(true)}>
            בדיקה וסנכרון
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
        <div className="sheet__head row row--between">
          <h2>
            רשימת הספקים <span className="badge">{rows.filter((r) => r.id).length}</span>
          </h2>
          <SpendExcel x={x} title="ספקים והוצאות" />
        </div>
        {!rows.length ? (
          <Empty title={total ? 'אין ספקים שמתאימים לסינון' : 'עוד אין ספקים'}>
            {total ? (
              <button className="btn" onClick={x.clear}>
                ניקוי הסינון
              </button>
            ) : (
              <p>אפשר להוסיף ספק כאן, או תוך כדי הוספת הוצאה.</p>
            )}
          </Empty>
        ) : (
          <div className="scroll">
            <table className="table cards suppliers">
              <thead>
                <tr>
                  <SortHead x={x} k="name">ספק</SortHead>
                  <th>יצירת קשר</th>
                  <SortHead x={x} k="count" className="n">הוצאות</SortHead>
                  <th className="n">לפני מע״מ</th>
                  <th className="n">מע״מ</th>
                  <SortHead x={x} k="total" className="n">סה״כ</SortHead>
                  <SortHead x={x} k="open" className="n">עוד לא שולם, כולל מע״מ</SortHead>
                  {planned && <SortHead x={x} k="planned" className="n">תקציב</SortHead>}
                  <th>
                    <span className="sr">פעולות</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const { id, item: s, count, net, vat, gross, owed, last } = r
                  if (!s)
                    return (
                      <tr key="none">
                        <td>
                          <span className="muted">בלי ספק</span>
                        </td>
                        <td className="end">
                          <Link href="/spending?supplier=" className="small">
                            לפירוט
                          </Link>
                        </td>
                        <td className="n num" data-l="הוצאות">
                          {count}
                        </td>
                        <td className="n num">{money(net)}</td>
                        <td className="n num">{money(vat)}</td>
                        <td className={`n num strong end${gross ? "" : " zero"}`} data-l="סה״כ">
                          {money(gross)}
                        </td>
                        <td className={`n num${owed ? "" : " zero"}`} data-l="עוד לא שולם">
                          {money(owed)}
                        </td>
                        {planned && <td className="hide" />}
                        <td className="hide" />
                      </tr>
                    )
                  return (
                  <tr key={id}>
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
                      <div className="row" style={{ gap: 0 }}>
                        <Inline
                          kind="text"
                          label="טלפון"
                          empty="הוספת טלפון"
                          value={s.phone}
                          show={(s.phone && <span dir="ltr">{s.phone}</span>) || undefined}
                          onSave={(phone) => void quick('bud_suppliers', s, { phone }, 'הטלפון עודכן')}
                        />
                        <PhoneCheck s={s} onUse={(phone) => void quick('bud_suppliers', s, { phone }, 'הטלפון עודכן')} />
                        <Reach name={s.name} phone={s.phone} />
                      </div>
                      <Inline
                        kind="text"
                        className="muted small"
                        label="ח״פ"
                        empty="הוספת ח״פ"
                        value={s.vat_id}
                        show={(s.vat_id && `ח״פ ${s.vat_id}`) || undefined}
                        onSave={(vat_id) => {
                          const twin = vat_id && db.bud_suppliers.find((x) => x.id !== s.id && sameSupplier(x, { name: '', vat_id }))
                          if (twin) toast(`הח״פ הזה כבר רשום אצל ״${twin.name}״. אפשר לאחד ביניהם.`, { bad: true })
                          else void quick('bud_suppliers', s, { vat_id }, 'הח״פ עודכן')
                        }}
                      />
                    </td>
                    <td className="n" data-l="הוצאות">
                      <Link href={`/suppliers/${s.id}`} className="num" aria-label={`${count} הוצאות של ${s.name}, לכל הפעילות`}>
                        {count ? `${count} לפירוט` : 'לכרטיס'}
                      </Link>
                      {last && <div className="muted small num" title="תשלום אחרון">{showDate(last)}</div>}
                    </td>
                    <td className={`n num end${net ? "" : " zero"}`} data-l="לפני מע״מ">
                      {money(net)}
                    </td>
                    <td className={`n num${vat ? "" : " zero"}`} data-l="מע״מ">
                      {money(vat)}
                    </td>
                    <td className={`n num strong end${gross ? "" : " zero"}`} data-l="סה״כ">
                      {money(gross)}
                    </td>
                    <td className={`n num${owed ? "" : " zero"}`} data-l="עוד לא שולם">
                      {money(owed)}
                    </td>
                    {planned && (
                      <td className={r.planned > 0 ? 'n num' : 'n hide'} data-l="תקציב">
                        {r.planned > 0 && money(r.planned)}
                        <Used r={r} />
                      </td>
                    )}
                    <td className="end">
                      <div className="row row--end" style={{ flexWrap: 'nowrap', gap: 0 }}>
                        <button className="icon" title="איחוד עם ספק אחר" aria-label={`איחוד ${s.name} עם ספק אחר`} onClick={() => setMerging(s)}>
                          <Merge size={18} />
                        </button>
                        <button className="icon" title="עריכה" aria-label={`עריכת ${s.name}`} onClick={() => setForm(s)}>
                          <Pencil size={18} />
                        </button>
                        <button className="icon" title="מחיקה" aria-label={`מחיקת ${s.name}`} onClick={() => void erase(s, uses(s))}>
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>סה״כ</td>
                  <td className="hide" />
                  <td className="n num" data-l="הוצאות">
                    {x.board.sum.count}
                  </td>
                  <td className="n num">{money(x.board.sum.net)}</td>
                  <td className="n num">{money(x.board.sum.vat)}</td>
                  <td className="n num end" data-l="סה״כ">
                    {money(x.board.sum.gross)}
                  </td>
                  <td className="n num" data-l="עוד לא שולם">
                    {money(x.board.sum.owed)}
                  </td>
                  {planned && (
                    <td className="n num" data-l="תקציב">
                      {money(x.board.sum.planned)}
                    </td>
                  )}
                  <td className="hide" />
                </tr>
              </tfoot>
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
