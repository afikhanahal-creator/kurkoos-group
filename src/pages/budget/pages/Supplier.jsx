import { Mail, Pencil, Phone, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { StatusButton } from '../components/ExpenseTable.jsx'
import { SupplierForm } from '../components/ListForms.jsx'
import { useAddExpense } from '../components/Shell.jsx'
import { Empty, Money } from '../components/Ui.jsx'
import { groupBy, isLive, isOpen, isWaiting, lineTotal, sum } from '../lib/calc.js'
import { money, showDate } from '../lib/format.js'
import { moneyDate } from '../lib/insight.js'
import { Link } from '../lib/nav.jsx'
import { useStore } from '../lib/store.jsx'

export default function Supplier() {
  const { id } = useParams(),
    { db } = useStore(),
    addExpense = useAddExpense(),
    s = db.bud_suppliers.find((x) => x.id === id),
    [form, setForm] = useState(false),
    [editing, setEditing] = useState(null),
    [limit, setLimit] = useState(50)
  const es = useMemo(() => db.bud_expenses.filter((e) => e.supplier_id === id && isLive(e)).sort((a, b) => (moneyDate(a) < moneyDate(b) ? 1 : -1)), [db, id])
  if (!s)
    return (
      <Empty title="הספק לא נמצא">
        <Link href="/suppliers" className="btn">
          לכל הספקים
        </Link>
      </Empty>
    )
  const gross = (e) => e.gross,
    projects = new Map(db.bud_projects.map((p) => [p.id, p])),
    cats = new Map(db.bud_categories.map((c) => [c.id, c.name])),
    units = new Map(db.bud_units.map((u) => [u.id, u])),
    lines = db.bud_lines.filter((l) => l.supplier_id === id),
    by = [...groupBy([...es, ...lines], (x) => x.project_id).keys()].map((pid) => {
      const mine = es.filter((e) => e.project_id === pid)
      return { p: projects.get(pid), n: mine.length, planned: sum(lines.filter((l) => l.project_id === pid), (l) => lineTotal(l, units)), all: sum(mine, gross), paid: sum(mine.filter((e) => e.status === 'paid'), gross), open: sum(mine.filter(isOpen), gross) }
    })
  const facts = [
    ['חשבוניות', null, es.length],
    ['סך הכול', sum(es, gross)],
    ['שולם', sum(es.filter((e) => e.status === 'paid'), gross)],
    ['עוד לא שולם', sum(es.filter(isOpen), gross)],
    ...(es.some(isWaiting) ? [['ממתין לאישור', sum(es.filter(isWaiting), gross)]] : []),
  ]
  return (
    <div className="stack">
      <header className="head" style={{ margin: 0 }}>
        <div>
          <Link href="/suppliers" className="small">
            כל הספקים
          </Link>
          <h1>{s.name}</h1>
          <p className="row muted">
            {s.trade && <span className="tag">{s.trade}</span>}
            {s.vat_id && <span>ח״פ {s.vat_id}</span>}
            {s.phone && (
              <a href={`tel:${s.phone}`} dir="ltr">
                <Phone size={15} aria-hidden /> {s.phone}
              </a>
            )}
            {s.email && (
              <a href={`mailto:${s.email}`} dir="ltr">
                <Mail size={15} aria-hidden /> {s.email}
              </a>
            )}
          </p>
          {s.notes && <p className="muted">{s.notes}</p>}
        </div>
        <div className="row">
          <button className="btn" onClick={() => setForm(true)}>
            <Pencil size={18} aria-hidden />
            עריכה
          </button>
          <button className="btn btn--main" onClick={() => addExpense({ supplierId: s.id })}>
            <Plus size={18} aria-hidden />
            הוצאה לספק
          </button>
        </div>
      </header>
      <section className="hero">
        <dl className="kpis">
          {facts.map(([t, n, k]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{n === null ? k : <Money n={n} />}</dd>
            </div>
          ))}
        </dl>
        <p className="muted small">הסכומים כוללים מע״מ.</p>
      </section>
      <section className="sheet">
        <div className="sheet__head">
          <h2>לפי פרויקט</h2>
        </div>
        {by.length ? (
          <div className="scroll">
            <table className="table cards">
              <thead>
                <tr>
                  <th>פרויקט</th>
                  <th className="n">מתוכנן בתקציב</th>
                  <th className="n">חשבוניות</th>
                  <th className="n">סך הכול</th>
                  <th className="n">שולם</th>
                  <th className="n">עוד לא שולם</th>
                </tr>
              </thead>
              <tbody>
                {by.map((x) => (
                  <tr key={x.p?.id}>
                    <td className="strong">
                      <Link href={`/projects/${x.p?.id}?tab=expenses&sup=${s.id}`}>{x.p?.name}</Link>
                    </td>
                    <td className="n num end" data-l="מתוכנן בתקציב">
                      {money(x.planned)}
                    </td>
                    <td className="n num" data-l="חשבוניות">
                      {x.n}
                    </td>
                    <td className="n num end" data-l="סך הכול">
                      {money(x.all)}
                    </td>
                    <td className="n num" data-l="שולם">
                      {money(x.paid)}
                    </td>
                    <td className="n num end" data-l="עוד לא שולם">
                      {money(x.open)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sheet__body muted">הספק עוד לא מופיע באף פרויקט.</p>
        )}
      </section>
      {es.length > 0 && (
        <section className="sheet">
          <div className="sheet__head">
            <h2>חשבוניות ותשלומים</h2>
          </div>
          <ul className="list">
            {es.slice(0, limit).map((e) => (
              <li key={e.id}>
                <div className="grow">
                  <div>
                    <button className="linkish" onClick={() => setEditing(e)}>
                      {cats.get(e.category_id) ?? 'הוצאה'}
                    </button>
                  </div>
                  <div className="small muted">{[projects.get(e.project_id)?.name, showDate(moneyDate(e)), e.invoice_no && `חשבונית ${e.invoice_no}`, e.notes].filter(Boolean).join(', ')}</div>
                </div>
                <b>
                  <Money n={e.gross} />
                </b>
                <StatusButton e={e} />
              </li>
            ))}
          </ul>
          {es.length > limit && (
            <div className="sheet__body">
              <button className="btn btn--s" onClick={() => setLimit(limit + 100)}>
                עוד {es.length - limit}
              </button>
            </div>
          )}
        </section>
      )}
      {form && <SupplierForm supplier={s} onClose={() => setForm(false)} />}
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
