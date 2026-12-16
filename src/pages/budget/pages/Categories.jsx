import { Merge, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useOptions } from '../components/ExpenseForm.jsx'
import { Inline, useQuick } from '../components/Inline.jsx'
import { CategoryForm } from '../components/ListForms.jsx'
import { MergeDialog } from '../components/MergeDialog.jsx'
import { groupBy } from '../lib/calc.js'
import { useStore } from '../lib/store.jsx'

export default function Categories() {
  const { db, del } = useStore(),
    quick = useQuick(),
    options = useOptions(),
    [q, setQ] = useState(''),
    [form, setForm] = useState(null),
    [merging, setMerging] = useState(null)
  const uses = useMemo(() => {
    const m = new Map()
    for (const r of [...db.bud_lines, ...db.bud_expenses]) m.set(r.category_id, (m.get(r.category_id) ?? 0) + 1)
    return m
  }, [db])
  const byId = new Map(db.bud_categories.map((c) => [c.id, c])),
    t = q.trim(),
    groups = groupBy(
      options.categories.filter((c) => !t || c.name.includes(t) || c.group.includes(t)),
      (c) => c.group,
    )
  return (
    <>
      <header className="head">
        <div>
          <h1>קטגוריות</h1>
          <p className="muted">{db.bud_categories.length} קטגוריות, משותפות לכל הפרויקטים. לחיצה על שם פותחת עריכה.</p>
        </div>
        <button className="btn btn--main" onClick={() => setForm('new')}>
          <Plus size={18} aria-hidden />
          קטגוריה חדשה
        </button>
      </header>
      <div className="stack">
        <input type="search" className="input" aria-label="חיפוש קטגוריה" placeholder="חיפוש קטגוריה" value={q} onChange={(e) => setQ(e.target.value)} />
        {!groups.size && <p className="muted">לא נמצאה קטגוריה כזו.</p>}
        {[...groups].map(([g, cs]) => (
          <section key={g} className="sheet">
            <div className="sheet__head">
              <h2>{g}</h2>
              <span className="badge">{cs.length}</span>
            </div>
            <ul className="list">
              {cs.map(({ id }) => {
                const c = byId.get(id),
                  n = uses.get(id) ?? 0
                return (
                  <li key={id} style={{ paddingBlock: 4 }}>
                    <div className="grow">
                      <div>
                        <Inline
                          kind="text"
                          required
                          className="strong"
                          label="שם הקטגוריה"
                          value={c.name}
                          onSave={(name) => void quick('bud_categories', c, { name }, 'השם עודכן')}
                        />{' '}
                        <span className="muted small">{n ? (n === 1 ? 'רשומה אחת' : `${n} רשומות`) : 'עוד לא בשימוש'}</span>
                      </div>
                    </div>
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
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      {form && <CategoryForm category={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {merging && <MergeDialog table="bud_categories" from={merging} uses={uses.get(merging.id) ?? 0} options={options.categories} onClose={() => setMerging(null)} />}
    </>
  )
}
