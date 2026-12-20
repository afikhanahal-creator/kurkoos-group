import { Merge, Pencil, Plus, Trash2 } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { useOptions } from '../components/ExpenseForm.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { CategoryForm } from '../components/ListForms.jsx'
import { MergeDialog } from '../components/MergeDialog.jsx'
import { SortHead, SpendCharts, SpendExcel, SpendFilters, SpendHero, SpendItems, Used, useSpend } from '../components/Spend.jsx'
import { Empty } from '../components/Ui.jsx'
import { groupBy, sum } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { useStore } from '../lib/store.jsx'

export default function Categories() {
  const { db, del } = useStore(),
    quick = useQuick(),
    options = useOptions(),
    x = useSpend('category'),
    [form, setForm] = useState(null),
    [merging, setMerging] = useState(null)
  const uses = useMemo(() => {
    const m = new Map()
    for (const r of [...db.bud_lines, ...db.bud_expenses]) m.set(r.category_id, (m.get(r.category_id) ?? 0) + 1)
    return m
  }, [db])
  const order = new Map(options.categories.map((c, i) => [c.id, i])),
    grouped = x.f.sort === 'group',
    { rows } = x.board,
    parts = grouped ? [...groupBy([...rows].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9)), (r) => r.group)] : [['', rows]],
    total = db.bud_categories.length
  return (
    <>
      <header className="head">
        <div>
          <h1>קטגוריות</h1>
          <p className="muted">{total} קטגוריות, משותפות לכל הפרויקטים. לחיצה על שם פותחת עריכה.</p>
        </div>
        <button className="btn btn--main" onClick={() => setForm('new')}>
          <Plus size={18} aria-hidden />
          קטגוריה חדשה
        </button>
      </header>
      <div className="spend">
        <SpendHero x={x} />
        <SpendFilters x={x} placeholder="שם קטגוריה או קבוצה" />
        <SpendCharts x={x} />
        <SpendItems x={x} />
      </div>
      <section className="sheet">
        <div className="sheet__head row row--between">
          <h2>
            רשימת הקטגוריות <span className="badge">{rows.length}</span>
          </h2>
          <SpendExcel x={x} title="קטגוריות והוצאות" />
        </div>
        {!rows.length ? (
          <Empty title="אין קטגוריות שמתאימות לסינון">
            <button className="btn" onClick={x.clear}>
              ניקוי הסינון
            </button>
          </Empty>
        ) : (
          <div className="scroll">
            <table className="table cards catlist">
              <thead>
                <tr>
                  <SortHead x={x} k="name">קטגוריה</SortHead>
                  <SortHead x={x} k="total" className="n">הוצאות</SortHead>
                  <SortHead x={x} k="planned" className="n">תקציב</SortHead>
                  <SortHead x={x} k="pct">ניצול התקציב</SortHead>
                  <SortHead x={x} k="open" className="n">עוד לא שולם</SortHead>
                  <SortHead x={x} k="count" className="n">כמות</SortHead>
                  <th>
                    <span className="sr">פעולות</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {parts.map(([g, list]) => (
                  <Fragment key={g}>
                    {grouped && (
                      <tr className="group">
                        <td className="full" colSpan={7}>
                          <div className="row row--between">
                            <span>{g}</span>
                            <span className="small num">
                              {[list.some((r) => r.count) && `הוצאות ${money(sum(list, (r) => r.total))}`, list.some((r) => r.planned) && `תקציב ${money(sum(list, (r) => r.planned))}`].filter(Boolean).join(', ')}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {list.map((r) => {
                      const c = r.item,
                        n = uses.get(r.id) ?? 0
                      return (
                        <tr key={r.id}>
                          <td>
                            <Inline kind="text" required className="strong" label="שם הקטגוריה" value={c.name} onSave={(name) => void quick('bud_categories', c, { name }, 'השם עודכן')} />
                            {!grouped && <div className="muted small">{r.group}</div>}
                          </td>
                          <td className="n num strong end">{r.count > 0 && money(r.total)}</td>
                          <td className="n num" data-l={r.planned > 0 ? 'תקציב' : undefined}>
                            {r.planned > 0 && money(r.planned)}
                          </td>
                          <td className="bar end">
                            <Used r={r} />
                          </td>
                          <td className="n num" data-l={r.open ? 'עוד לא שולם' : undefined}>
                            {r.open !== 0 && money(r.open)}
                          </td>
                          <td className="n end catlist__n">
                            {r.count > 0 ? (
                              <Link href={`/suppliers?category=${r.id}`} className="num" aria-label={`${r.count} הוצאות בקטגוריה ${c.name}, לספקים שלה`} title="לספקים של הקטגוריה">
                                {r.count === 1 ? 'הוצאה אחת' : `${r.count} הוצאות`}
                              </Link>
                            ) : (
                              <span className="muted small">{n ? 'בלי הוצאות' : 'עוד לא בשימוש'}</span>
                            )}
                          </td>
                          <td className="end full" style={{ whiteSpace: 'nowrap' }}>
                            <button className="icon" title="עריכה" aria-label={`עריכת ${c.name}`} onClick={() => setForm(c)}>
                              <Pencil size={18} />
                            </button>
                            <button
                              className="icon"
                              title={n ? 'איחוד עם קטגוריה אחרת, ומחיקה' : 'מחיקה'}
                              aria-label={n ? `איחוד ${c.name} עם קטגוריה אחרת` : `מחיקת ${c.name}`}
                              onClick={() => (n ? setMerging(c) : void del('bud_categories', [c.id], 'הקטגוריה נמחקה'))}
                            >
                              {n ? <Merge size={18} /> : <Trash2 size={18} />}
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {form && <CategoryForm category={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {merging && <MergeDialog table="bud_categories" from={merging} options={options.categories} onClose={() => setMerging(null)} />}
    </>
  )
}
