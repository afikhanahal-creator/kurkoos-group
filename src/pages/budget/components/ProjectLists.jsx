import { useEffect, useMemo, useState } from 'react'
import { explain, history } from '../lib/backend.js'
import { groupBy, isLive, isOpen, isWaiting, lineTotal, sum } from '../lib/calc.js'
import { money, moneyExact, showDate } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { useStore } from '../lib/store.jsx'
import { Empty } from './Ui.jsx'

/* who works on this project, what was planned for each one and what is still owed */
export function SuppliersTab({ project: p, c, expenses }) {
  const { db } = useStore()
  const rows = useMemo(() => {
    const names = new Map(db.bud_suppliers.map((s) => [s.id, s])),
      units = new Map(c.units.map((u) => [u.id, u])),
      live = expenses.filter(isLive),
      g = (e) => e.gross
    const by = groupBy(live, (e) => e.supplier_id ?? '')
    for (const l of c.lines) if (l.supplier_id && !by.has(l.supplier_id)) by.set(l.supplier_id, [])
    return [...by]
      .map(([id, es]) => ({ id, s: names.get(id), n: es.length, planned: sum(c.lines.filter((l) => id && l.supplier_id === id), (l) => lineTotal(l, units)), all: sum(es, g), paid: sum(es.filter((e) => e.status === 'paid'), g), open: sum(es.filter(isOpen), g), waiting: sum(es.filter(isWaiting), g) }))
      .sort((a, b) => b.all - a.all || b.planned - a.planned)
  }, [db, c, expenses])
  if (!rows.length)
    return (
      <section className="sheet">
        <Empty title="עוד אין ספקים בפרויקט">
          <p>ספק מופיע כאן אחרי שבוחרים אותו בהוצאה או בתקציב.</p>
        </Empty>
      </section>
    )
  const top = Math.max(1, ...rows.map((r) => r.all))
  return (
    <section className="sheet">
      <div className="sheet__head">
        <h2>{rows.length} ספקים</h2>
        <span className="muted small">כולל מע״מ. המתוכנן לפי שיטת התקציב.</span>
      </div>
      <div className="scroll">
        <table className="table cards">
          <thead>
            <tr>
              <th>ספק</th>
              <th className="n">מתוכנן</th>
              <th className="n">חשבוניות</th>
              <th className="n">סך הכול</th>
              <th className="n">שולם</th>
              <th className="n">עוד לא שולם</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="full">
                  {r.s ? <Link href={`/suppliers/${r.id}`}>{r.s.name}</Link> : <span className="muted">בלי ספק</span>}
                  {r.s?.trade && <span className="muted small"> {r.s.trade}</span>}
                  <span className="mini">
                    <i style={{ width: `${(r.all / top) * 100}%` }} />
                  </span>
                </td>
                <td className="n num" data-l="מתוכנן">
                  {r.planned ? money(r.planned) : ''}
                </td>
                <td className="n end" data-l="חשבוניות">
                  {r.id ? <Link href={`/projects/${p.id}?tab=expenses&sup=${r.id}`}>{r.n}</Link> : r.n}
                </td>
                <td className="n num strong" data-l="סך הכול">
                  {money(r.all)}
                </td>
                <td className="n num end" data-l="שולם">
                  {money(r.paid)}
                </td>
                <td className="n num" data-l="עוד לא שולם">
                  {money(r.open)}
                  {r.waiting > 0 && <div className="muted small">ועוד {money(r.waiting)} לאישור</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const WHAT = { bud_projects: 'הפרויקט', bud_lines: 'הוצאה מתוכננת', bud_expenses: 'הוצאה', bud_units: 'סוג יחידה', bud_controls: 'אומדן לקטגוריה', bud_stages: 'שלב בנייה', bud_baselines: 'תקציב בסיס' },
  DID = { insert: 'נוסף', update: 'עודכן', delete: 'נמחק', restore: 'שוחזר מגיבוי' }
const FIELD = {
  name: 'שם', budget: 'תקציב', budget_vat: 'שיטת מע״מ', contingency_pct: 'בצ״מ', start_date: 'התחלה', end_date: 'סיום', status: 'מצב', address: 'כתובת', notes: 'הערות', final_cost: 'אומדן עלות סופית', near_pct: 'סף התראה', low_pct: 'תרחיש אופטימי', high_pct: 'תרחיש שמרני',
  amount: 'סכום', qty: 'כמות', uom: 'יחידת מידה', unit_price: 'מחיר ליחידה', title: 'תיאור', planned_date: 'מועד צפוי', category_id: 'קטגוריה', supplier_id: 'ספק', unit_id: 'יחידה', line_id: 'סעיף בתקציב', quantity: 'כמות',
  net: 'לפני מע״מ', vat: 'מע״מ', gross: 'כולל מע״מ', vat_rate: 'שיעור מע״מ', date: 'תאריך', due_date: 'מועד תשלום', paid_date: 'תאריך תשלום', approval: 'אישור', invoice_no: 'מספר חשבונית', pay_method: 'אמצעי תשלום', wa_remind: 'תזכורת', project_id: 'פרויקט',
  weight: 'משקל', progress: 'ביצוע', planned_pct: 'ביצוע מתוכנן', planned_start: 'התחלה מתוכננת', planned_end: 'סיום מתוכנן', actual_start: 'התחלה בפועל', actual_end: 'סיום בפועל', total: 'סכום', reason: 'סיבה', doc_path: 'מסמך', fin_document_id: 'מסמך מהנהלת החשבונות', doc_url: 'קישור למסמך', photos: 'תמונות',
}
const VALUE = { paid: 'שולם', pending: 'לתשלום', waiting: 'ממתין לאישור', approved: 'מאושר', cancelled: 'בוטל', active: 'פעיל', completed: 'הסתיים', archived: 'בארכיון', incl: 'כולל מע״מ', excl: 'לפני מע״מ' }
const MONEY = new Set(['budget', 'final_cost', 'amount', 'unit_price', 'net', 'vat', 'gross', 'total']),
  PCT = new Set(['contingency_pct', 'near_pct', 'low_pct', 'high_pct', 'vat_rate', 'progress', 'planned_pct'])

/* of the whole project, or of one row of it */
export function HistoryTab({ project: p, row }) {
  const { db } = useStore(),
    [rows, setRows] = useState(null),
    [end, setEnd] = useState(false),
    [problem, setProblem] = useState('')
  const more = async (list = []) => {
    try {
      const got = await history(p.id, list.at(-1)?.id, row)
      setRows([...list, ...got])
      setEnd(got.length < 60)
    } catch (e) {
      setProblem(explain(e))
    }
  }
  useEffect(() => void more(), [db, p.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => new Map([...db.bud_categories, ...db.bud_suppliers, ...db.bud_units, ...db.bud_projects].map((x) => [x.id, x.name]).concat(db.bud_lines.map((l) => [l.id, l.title || 'סעיף']))), [db])
  const show = (k, v) => {
    if (v === null || v === undefined || v === '') return 'ריק'
    if (k === 'photos') return `${v.length} תמונות`
    if (k === 'doc_path' || k === 'fin_document_id') return 'קובץ'
    if (MONEY.has(k)) return moneyExact(Number(v))
    if (PCT.has(k)) return `${v}%`
    if (typeof v === 'boolean') return v ? 'כן' : 'לא'
    if (/_id$/.test(k)) return names.get(v) ?? 'נמחק'
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return showDate(v)
    return VALUE[v] ?? String(v)
  }
  const about = (r) => {
    const x = r.action === 'update' ? r.change?._row : r.change
    return [x?.name ?? x?.title, names.get(x?.category_id), r.table_name === 'bud_expenses' && x?.net !== undefined && x?.net !== null && moneyExact(Number(x.net)), r.table_name === 'bud_baselines' && `גרסה ${x?.version}, ${moneyExact(Number(x?.total))}`, r.table_name === 'bud_lines' && r.action !== 'update' && moneyExact(Number(x?.amount))].filter(Boolean).join(', ')
  }
  if (problem) return <p className="notice">{problem}</p>
  if (!rows) return <div className="skeleton" role="status" aria-label="טוען" />
  return (
    <section className={row ? '' : 'sheet'}>
      {!row && (
        <div className="sheet__head">
          <h2>היסטוריית שינויים</h2>
          <span className="muted small">נרשמת לבד, ואי אפשר לערוך או למחוק אותה</span>
        </div>
      )}
      {rows.length ? (
        <ul className="list log">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="log__when small muted">
                {new Date(r.at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                {r.actor && <div dir="ltr">{r.actor.split('@')[0]}</div>}
              </div>
              <div className="grow">
                <div>
                  <b>
                    {DID[r.action]}: {WHAT[r.table_name] ?? r.table_name}
                  </b>{' '}
                  <span className="muted">{about(r)}</span>
                </div>
                {r.action === 'update' && (
                  <ul className="small">
                    {Object.entries(r.change ?? {})
                      .filter(([k, v]) => FIELD[k] && Array.isArray(v))
                      .map(([k, [a, b]]) => (
                        <li key={k}>
                          {FIELD[k]}: מ-<span>{show(k, a)}</span> ל-<b>{show(k, b)}</b>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sheet__body muted">עוד לא נרשמו שינויים.</p>
      )}
      {!end && rows.length > 0 && (
        <div className="sheet__body">
          <button className="btn btn--s" onClick={() => void more(rows)}>
            שינויים קודמים
          </button>
        </div>
      )}
    </section>
  )
}
