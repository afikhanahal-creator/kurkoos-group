import { ArrowDownWideNarrow, ChevronDown, ChevronLeft, Download, FileSpreadsheet, ListChecks, Lock, Pencil, Plus, Scale, Shuffle, Trash2, Upload } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Fragment, useMemo, useState } from 'react'
import { insert, patch, remove } from '../lib/backend.js'
import { basis, groupBy, isWaiting, lineTotal, round2, sum } from '../lib/calc.js'
import { money, moneyExact, pct, showDate } from '../lib/format.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { FixCategory, LockDialog } from './Actions.jsx'
import { ExpenseForm, useCreate, useOptions } from './ExpenseForm.jsx'
import { StatusButton } from './ExpenseTable.jsx'
import { ImportDialog } from './ImportDialog.jsx'
import { ExpenseAmount, Inline, lineAmount, PlanAmount, useQuick } from './Inline.jsx'
import { CategoryForm } from './ListForms.jsx'
import { useAddExpense } from './Shell.jsx'
import { AmountInput, Dialog, Empty, Field, Menu, Money, parseAmount, Picker, Ruler, Select, Suggest } from './Ui.jsx'
import { DateField } from './DateField.jsx'
import { GapPanel, StateTag, useGap } from './Gap.jsx'
import { downloadBudget, downloadTemplate } from '../lib/excel.js'
import { gapRows, partsOf, stateOf } from '../lib/gap.js'
import { sortRows } from '../lib/spend.js'

const UOMS = ['יח׳', 'מ״ר', 'מ״ק', 'מ״א', 'טון', 'ק״ג', 'יום', 'שעה', 'חודש', 'קומפלט']

const FILTERS = [
  ['all', 'כל הקטגוריות', null],
  ['gap', 'מחוץ לתקציב', ['unplanned', 'over']],
  ['near', 'קרוב לתקרה', ['near']],
  ['ok', 'בתקציב', ['ok', 'full']],
  ['idle', 'טרם התחיל', ['idle']],
]

const ORDERS = [
  ['', 'לפי קבוצות'],
  ['name', 'א׳ עד ת׳'],
  ['-name', 'ת׳ עד א׳'],
  ['-planned', 'תקציב, גבוה לנמוך'],
  ['planned', 'תקציב, נמוך לגבוה'],
  ['-used', 'הוצאות, גבוה לנמוך'],
  ['used', 'הוצאות, נמוך לגבוה'],
  ['-pct', 'ניצול, גבוה לנמוך'],
  ['left', 'נשאר הכי מעט'],
  ['-left', 'נשאר הכי הרבה'],
]

const newLine = (project_id, category_id, amount) => ({
  id: newId(),
  project_id,
  category_id,
  unit_id: null,
  supplier_id: null,
  amount,
  planned_date: null,
  notes: '',
  title: '',
  created_at: stamp(),
})

export function BudgetTab({ project, stats: s }) {
  const { db, del, today, toast } = useStore(),
    quick = useQuick(),
    addExpense = useAddExpense(),
    options = useOptions(),
    gap = useGap(project, s),
    gaps = gapRows(s),
    parts = partsOf(s),
    [search, setSearch] = useSearchParams(),
    failed = () => toast('הקובץ לא נוצר. נסו שוב.', { bad: true })
  /* a new project opens its budget at once (?start=build or excel); after that the address is the plain page */
  const close = (set) => {
    set(false)
    if (search.has('start')) setSearch({ tab: 'budget' }, { replace: true })
  }
  const slices = [
    ['inside', parts.inside, 'יצא לפי התקציב', 'שולם או מחויב'],
    ['gap', parts.gap, 'מחוץ לתקציב', parts.gap ? 'צריך טיפול' : 'אין פער'],
    ['ahead', parts.ahead, 'מתוכנן, עוד לא יצא', 'נשאר בקטגוריות'],
    ['spare', parts.spare, 'עוד לא חולק', 'פנוי לקטגוריות'],
  ]
  const [q, setQ] = useState(''),
    [only, setOnly] = useState('all'),
    [sort, setSort] = useState(''),
    [open, setOpen] = useState(new Set())
  const [category, setCategory] = useState(null),
    [line, setLine] = useState(null)
  const [breaking, setBreaking] = useState(search.get('start') === 'build'),
    [importing, setImporting] = useState(search.get('start') === 'excel'),
    [expense, setExpense] = useState(null),
    [fix, setFix] = useState(null),
    [locking, setLocking] = useState(false),
    value = basis(project)
  const units = new Map(s.units.map((u) => [u.id, u])),
    suppliers = new Map(db.bud_suppliers.map((x) => [x.id, x.name])),
    incl = project.budget_vat === 'incl'
  const fits = (r) =>
    (!q.trim() || r.name.includes(q.trim()) || r.group.includes(q.trim())) &&
    (only === 'all' || FILTERS.find(([id]) => id === only)[2].includes(stateOf(r)))
  const kept = s.rows.filter((r) => (r.planned || r.registered || r.lines.length || r.expenses.length) && fits(r))
  /* by group, or one list in the order that was chosen */
  const groups = sort ? (kept.length ? [{ name: '', rows: sortRows(kept, sort) }] : []) : [...groupBy(kept, (r) => r.group)].map(([name, rows]) => ({ name, rows }))
  const toggle = (id) =>
    setOpen((o) => {
      const n = new Set(o)
      if (!n.delete(id)) n.add(id)
      return n
    })
  const opened = (id) => setOpen((o) => new Set(o).add(id))
  return (
    <div className="stack">
      <section className="plan">
        <div className="plan__head">
          <div>
            <h2>תקציב הפרויקט</h2>
            <div className="plan__n">
              <Inline
                kind="amount"
                min={0}
                className="num"
                label="תקציב הפרויקט"
                value={project.budget}
                show={money(s.budget)}
                onSave={(budget) => void quick('bud_projects', project, { budget }, 'התקציב עודכן')}
              />
              <small>{incl ? 'כולל מע״מ' : 'לפני מע״מ'}</small>
            </div>
          </div>
          <div className="plan__do noprint">
            <button className="btn btn--main" onClick={() => setBreaking(true)}>
              <ListChecks size={18} aria-hidden />
              {s.allocated ? 'עריכת התקציב' : 'בניית תקציב'}
            </button>
            <button className="btn" onClick={() => setLine({})}>
              <Plus size={18} aria-hidden />
              הוצאה מתוכננת
            </button>
            <Menu className="menu--btn">
              <summary className="btn">
                <FileSpreadsheet size={18} aria-hidden />
                אקסל
                <ChevronDown size={17} aria-hidden />
              </summary>
              <div className="menu__pop">
                <button disabled={!s.rows.length} onClick={() => void downloadBudget(db, project, s, today).catch(failed)}>
                  <Download size={18} aria-hidden />
                  הורדת התקציב
                </button>
                <button onClick={() => setImporting(true)}>
                  <Upload size={18} aria-hidden />
                  טעינת תקציב מקובץ
                </button>
                <button onClick={() => void downloadTemplate(options.categories, project).catch(failed)}>
                  <FileSpreadsheet size={18} aria-hidden />
                  תבנית ריקה למילוי
                </button>
              </div>
            </Menu>
          </div>
        </div>
        {s.allocated > 0 && (
          <>
            <div className="pbar" aria-hidden>
              {slices.map(([k, n]) => n > 0.5 && <i key={k} className={`pbar__${k}`} style={{ flexGrow: n }} />)}
            </div>
            <dl className="plan__parts">
              {slices.map(([k, n, title, text]) => (
                <div key={k} className={`part part--${k}${k === 'spare' && n < -0.5 ? ' is-bad' : ''}`}>
                  <dt>{k === 'spare' && n < -0.5 ? 'חולק יותר מהתקציב' : title}</dt>
                  <dd className="num">{money(Math.abs(n))}</dd>
                  <small>{text}</small>
                </div>
              ))}
            </dl>
          </>
        )}
        <div className="plan__lock">
          <Lock size={16} aria-hidden />
          <span>
            {s.base ? `התקציב המקורי ננעל ב-${showDate(s.base.created_at)} על ${money(s.base.total)}${Math.abs(s.budget - s.base.total) > 0.5 ? `. מאז השתנה ב-${money(s.budget - s.base.total)}` : ''}.` : 'התקציב המקורי עוד לא ננעל. אחרי נעילה תמיד תראו מה נוסף על מה שתכננתם.'}{' '}
            <button className="linkish noprint" disabled={!s.budget} onClick={() => setLocking(true)}>
              {s.base ? 'שמירת גרסה חדשה' : 'נעילה'}
            </button>
          </span>
        </div>
      </section>

      <GapPanel c={s} gap={gap} list />

      <section className="sheet">
        <div className="sheet__head filters">
          <input type="search" className="input" placeholder="חיפוש קטגוריה" aria-label="חיפוש קטגוריה" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select className="picker--fit" label="סינון" value={only} onChange={setOnly} options={FILTERS.map(([id, name, states]) => ({ id, name, note: String(states ? s.rows.filter((r) => states.includes(stateOf(r))).length : s.rows.length) }))} />
          <span className="sortby">
            <ArrowDownWideNarrow size={18} aria-hidden />
            <Select className="picker--fit" label="מיון" value={sort} onChange={setSort} options={ORDERS} />
          </span>
        </div>
        {!s.rows.length ? (
          <Empty title="בואו נבנה את התקציב">
            <p>קבעו כמה כסף מיועד לכל קטגוריה. אחר כך המערכת תראה כאן כל הוצאה שלא תוכננה.</p>
            <div className="row">
              <button className="btn btn--main" onClick={() => setBreaking(true)}>
                <ListChecks size={18} aria-hidden />
                מילוי רשימה
              </button>
              <button className="btn" onClick={() => setImporting(true)}>
                <Upload size={18} aria-hidden />
                טעינה מאקסל
              </button>
            </div>
          </Empty>
        ) : !groups.length ? (
          <Empty title="אין קטגוריות שמתאימות לסינון">
            <button
              className="btn"
              onClick={() => {
                setQ('')
                setOnly('all')
              }}
            >
              ניקוי הסינון
            </button>
          </Empty>
        ) : (
          <div className="scroll">
            <table className="table cards">
              <thead>
                <tr>
                  <th>קטגוריה</th>
                  <th className="n">תקציב</th>
                  <th className="n">שולם</th>
                  <th className="n">מחויב</th>
                  <th className="n">נשאר</th>
                  <th>ניצול</th>
                  <th>מצב</th>
                  <th className="n">מע״מ</th>
                  <th className="n">{incl ? 'לפני מע״מ' : 'כולל מע״מ'}</th>
                  <th>
                    <span className="sr">עריכה</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.name}>
                    {g.name && <tr className="group">
                      <td className="full" colSpan={10}>
                        <div className="row row--between">
                          <span>{g.name}</span>
                          <span className="small num">
                            {money(sum(g.rows, (r) => r.used))} מתוך {money(sum(g.rows, (r) => r.planned))}
                          </span>
                        </div>
                      </td>
                    </tr>}
                    {g.rows.map((r) => {
                      const is = open.has(r.id)
                      return (
                        <Fragment key={r.id}>
                          <tr className={is ? 'open' : ''}>
                            <td>
                              <button className="linkish" aria-expanded={is} onClick={() => toggle(r.id)}>
                                {is ? <ChevronDown size={18} aria-hidden /> : <ChevronLeft size={18} aria-hidden />}
                                {r.name}
                              </button>
                              {s.base && r.original === 0 && r.planned > 0 && <small className="added">לא היה בתקציב המקורי</small>}
                            </td>
                            <td className="n end" data-l="תקציב">
                              <PlanAmount project={project} r={r} onMany={() => opened(r.id)} />
                            </td>
                            <td className="n num" data-l="שולם">
                              {money(r.paid)}
                            </td>
                            <td className="n num end" data-l="מחויב">
                              {money(r.pending)}
                            </td>
                            <td className="n" data-l="נשאר">
                              {r.planned ? <Money n={r.left} sign /> : ''}
                            </td>
                            <td className="bar full" style={{ order: 8 }}>
                              {r.planned > 0 && (
                                <div title={pct(r.pct)}>
                                  <Ruler small budget={r.planned} paid={r.paid} pending={r.pending} />
                                </div>
                              )}
                            </td>
                            <td className="end">
                              <StateTag s={stateOf(r)} />
                            </td>
                            <td className="n num" data-l="מע״מ">
                              {money(r.vat)}
                            </td>
                            <td className="n num strong end" data-l={incl ? 'לפני מע״מ' : 'כולל מע״מ'}>
                              {money(incl ? r.gross - r.vat : r.gross)}
                            </td>
                            <td className="end full" style={{ order: 9, whiteSpace: 'nowrap' }}>
                              {gaps.includes(r) ? (
                                <button className="icon icon--care" title="הוספה לתקציב" aria-label={`הוספה לתקציב של ${r.name}`} onClick={() => gap.cover([r])}>
                                  <Scale size={18} aria-hidden />
                                </button>
                              ) : (
                                  <button className="icon" title="העברה לקטגוריה אחרת או הוספת תקציב" aria-label={`העברה או הוספת תקציב ל${r.name}`} onClick={() => setFix(r)}>
                                    <Shuffle size={18} />
                                  </button>
                              )}
                              <button
                                className="icon"
                                title="עריכת הקטגוריה"
                                aria-label={`עריכת הקטגוריה ${r.name}`}
                                onClick={() => setCategory(db.bud_categories.find((c) => c.id === r.id) ?? null)}
                              >
                                <Pencil size={18} />
                              </button>
                            </td>
                          </tr>
                          {is && (
                            <tr className="full">
                              <td colSpan={10} style={{ padding: 0 }}>
                                <div className="inner">
                                  {r.lines.length > 0 && (
                                    <div>
                                      <h3>הוצאות מתוכננות</h3>
                                      <ul>
                                        {r.lines.map((l) => (
                                          <li key={l.id} className="row row--between" style={{ borderBottom: '1px solid var(--line)', padding: '4px 0' }}>
                                            <span className="grow">
                                              {l.title && <b>{l.title}. </b>}
                                              {l.unit_id ? `${units.get(l.unit_id)?.name}, ${units.get(l.unit_id)?.quantity} יח׳ × ` : 'כל הפרויקט, '}
                                              <Inline
                                                kind="amount"
                                                min={0}
                                                className="num"
                                                label="סכום"
                                                value={l.amount}
                                                show={money(l.amount)}
                                                onSave={(amount) => void quick('bud_lines', l, lineAmount(l, amount), 'ההוצאה המתוכננת עודכנה')}
                                              />
                                              {l.supplier_id && `, ${suppliers.get(l.supplier_id)}`}
                                              {l.planned_date && `, ${showDate(l.planned_date)}`}
                                              {l.unit_price != null && `, ${l.qty} ${l.uom || 'יח׳'} × ${moneyExact(l.unit_price)}`}
                                              {r.expenses.some((e) => e.line_id === l.id) && (
                                                <span className="small">, נוצלו {money(sum(r.expenses.filter((e) => e.line_id === l.id && !isWaiting(e)), value))}</span>
                                              )}
                                              {l.notes && <span className="muted small"> {l.notes}</span>}
                                            </span>
                                            <b>
                                              <Money n={lineTotal(l, units)} />
                                            </b>
                                            <span>
                                              <button className="icon" aria-label="עריכת ההוצאה המתוכננת" onClick={() => setLine(l)}>
                                                <Pencil size={18} />
                                              </button>
                                              <button className="icon" aria-label="מחיקת ההוצאה המתוכננת" onClick={() => void del('bud_lines', [l.id], 'ההוצאה המתוכננת נמחקה')}>
                                                <Trash2 size={18} />
                                              </button>
                                            </span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {r.expenses.length > 0 && (
                                    <div>
                                      <h3>הוצאות בפועל</h3>
                                      <ul>
                                        {[...r.expenses]
                                          .sort((a, b) => (a.date < b.date ? 1 : -1))
                                          .map((e) => (
                                            <li key={e.id} className="row row--between" style={{ borderBottom: '1px solid var(--line)', padding: '4px 0' }}>
                                              <span className="grow">
                                                <button className="linkish" onClick={() => setExpense(e)}>
                                                  {suppliers.get(e.supplier_id ?? '') ?? (e.notes || 'בלי ספק')}
                                                </button>{' '}
                                                <span className="muted small num">{showDate(e.date)}</span>
                                              </span>
                                              <span>
                                                <ExpenseAmount e={e} of="net" show={moneyExact(e.net)} />{' '}
                                                <span className="muted small">
                                                  ועוד <ExpenseAmount e={e} of="vat" show={moneyExact(e.vat)} /> מע״מ
                                                </span>
                                              </span>
                                              <StatusButton e={e} />
                                              <button className="icon" title="עריכה" aria-label="עריכת ההוצאה" onClick={() => setExpense(e)}>
                                                <Pencil size={18} />
                                              </button>
                                            </li>
                                          ))}
                                      </ul>
                                    </div>
                                  )}
                                  <div className="row">
                                    <button className="btn btn--s" onClick={() => setLine({ category_id: r.id })}>
                                      <Plus size={16} aria-hidden />
                                      הוצאה מתוכננת
                                    </button>
                                    <button className="btn btn--s" onClick={() => addExpense({ projectId: project.id, categoryId: r.id })}>
                                      <Plus size={16} aria-hidden />
                                      הוצאה בפועל
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="full">סה״כ</td>
                  <td className="n num" data-l="תקציב">
                    {money(s.allocated)}
                  </td>
                  <td className="n num" data-l="שולם">
                    {money(s.paid)}
                  </td>
                  <td className="n num" data-l="מחויב">
                    {money(s.pending)}
                  </td>
                  <td className="n" data-l="נשאר">
                    <Money n={round2(s.allocated - s.used)} sign />
                  </td>
                  <td className="hide" colSpan={2} />
                  <td className="n num" data-l="מע״מ">
                    {money(s.vat)}
                  </td>
                  <td className="n num" data-l={incl ? 'לפני מע״מ' : 'כולל מע״מ'}>
                    {money(incl ? s.gross - s.vat : s.gross)}
                  </td>
                  <td className="hide" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
      {line && <LineForm project={project} line={'id' in line ? line : undefined} categoryId={line.category_id} onClose={() => setLine(null)} />}
      {breaking && <Breakdown project={project} stats={s} onClose={() => close(setBreaking)} />}
      {importing && <ImportDialog project={project} stats={s} onClose={() => close(setImporting)} />}
      {gap.dialogs}
      {fix && <FixCategory project={project} row={fix} onClose={() => setFix(null)} />}
      {locking && <LockDialog project={project} c={s} onClose={() => setLocking(false)} />}
      {category && <CategoryForm category={category} onClose={() => setCategory(null)} />}
      {expense && <ExpenseForm key={expense.id} expense={expense} onClose={() => setExpense(null)} />}
    </div>
  )
}

export function LineForm({ project, line: l, categoryId, unitId, onClose }) {
  const { db, add, edit } = useStore(),
    options = useOptions(),
    create = useCreate(),
    units = db.bud_units.filter((u) => u.project_id === project.id)
  const [category, setCategory] = useState(l?.category_id ?? categoryId ?? null),
    [supplier, setSupplier] = useState(l?.supplier_id ?? null),
    [unit, setUnit] = useState(l?.unit_id ?? unitId ?? '')
  const [title, setTitle] = useState(l?.title ?? ''),
    [qty, setQty] = useState(l?.qty != null ? String(l.qty) : ''),
    [uom, setUom] = useState(l?.uom ?? ''),
    [price, setPrice] = useState(l?.unit_price != null ? String(l.unit_price) : '')
  const [typed, setAmount] = useState(l ? String(l.amount) : ''),
    [date, setDate] = useState(l?.planned_date ?? ''),
    [notes, setNotes] = useState(l?.notes ?? ''),
    [tried, setTried] = useState(false),
    [busy, setBusy] = useState(false)
  const q = /^\d+(\.\d{1,3})?$/.test(qty.replace(/,/g, '').trim()) ? Number(qty.replace(/,/g, '')) : null,
    each = parseAmount(price),
    made = q !== null && each !== null && each >= 0 ? round2(q * each) : null,
    amount = made !== null ? made.toLocaleString('en-US', { maximumFractionDigits: 2 }) : typed
  const n = made ?? parseAmount(typed),
    bad = n === null || n < 0,
    many = units.find((u) => u.id === unit)?.quantity ?? 1
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (!category || bad || busy) return
    setBusy(true)
    const row = { category_id: category, supplier_id: supplier, unit_id: unit || null, amount: n, planned_date: date || null, notes: notes.trim(), title: title.trim(), qty: q, uom: uom.trim(), unit_price: made !== null ? each : null }
    const ok = l ? await edit('bud_lines', [l.id], changed(l, row), 'ההוצאה המתוכננת עודכנה') : await add('bud_lines', [{ ...newLine(project.id, category, n), ...row }], 'ההוצאה המתוכננת נוספה')
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={l ? 'עריכת הוצאה מתוכננת' : 'הוצאה מתוכננת חדשה'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="תיאור" wide>
              <input className="input" data-focus value={title} placeholder="למשל: יציקת תקרה קומה א׳" onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <div className="field">
              <span>קטגוריה</span>
              <Picker label="קטגוריה" value={category} options={options.categories} onPick={setCategory} onCreate={create.category} />
              {tried && !category && (
                <small className="err" role="alert">
                  בחרו קטגוריה
                </small>
              )}
            </div>
            {units.length > 0 && (
              <Field label="שייך ל">
                <Select label="שייך ל" value={unit} onChange={setUnit} options={[{ id: '', name: 'כל הפרויקט' }, ...units.map((u) => ({ id: u.id, name: u.name, note: `${u.quantity} יח׳` }))]} />
              </Field>
            )}
            <Field label="כמות">
              <input className="input input--num" inputMode="decimal" value={qty} placeholder="לא חובה" onChange={(e) => setQty(e.target.value)} />
            </Field>
            <Field label="יחידת מידה">
              <Suggest value={uom} placeholder="לא חובה" onChange={setUom} list={UOMS} />
            </Field>
            <Field label="מחיר ליחידה">
              <AmountInput value={price} onChange={setPrice} />
            </Field>
            <Field
              label={unit ? 'סכום ליחידה אחת' : 'סכום'}
              error={tried && bad ? 'הקלידו סכום' : ''}
              hint={unit && n && many !== 1 ? `${many} יחידות, סה״כ ${money(n * many)}` : project.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ'}
            >
              {made !== null ? (
                <output className="input input--num">{amount}</output>
              ) : (
                <AmountInput value={amount} onChange={setAmount} />
              )}
            </Field>
            <div className="field">
              <span>ספק</span>
              <Picker label="ספק" value={supplier} options={options.suppliers} onPick={setSupplier} onCreate={create.supplier} clearable placeholder="לא חובה" />
            </div>
            <Field label="תאריך מתוכנן">
              <DateField value={date} onChange={setDate} />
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
          <button className="btn btn--main" disabled={busy}>
            {l ? 'שמירת השינויים' : 'הוספה לתקציב'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/* the whole budget on one page: every category, its amount, and what is still left to divide */
function Breakdown({ project, stats: s, onClose }) {
  const { db, work } = useStore(),
    options = useOptions(),
    create = useCreate()
  const rows = useMemo(() => new Map(s.rows.map((r) => [r.id, r])), [s.rows])
  const [v, setV] = useState({}),
    [name, setName] = useState(''),
    [busy, setBusy] = useState(false)
  const locked = (id) => {
    const r = rows.get(id)
    return !!r && (r.lines.length > 1 || !!r.lines[0]?.unit_id)
  }
  const now = (id) => (id in v ? parseAmount(v[id] || '0') : (rows.get(id)?.planned ?? 0))
  const bad = Object.keys(v).filter((id) => {
    const n = now(id)
    return n === null || n < 0
  })
  const total = round2(options.categories.reduce((t, c) => t + (now(c.id) ?? 0), 0)),
    budget = project.budget || total,
    left = round2(budget - total)
  const submit = async (e) => {
    e.preventDefault()
    if (bad.length || busy) return
    const fresh = [],
      amounts = [],
      gone = []
    for (const id of Object.keys(v)) {
      const n = now(id),
        l = rows.get(id)?.lines[0]
      if (n === (rows.get(id)?.planned ?? 0)) continue
      if (n === 0 && l) gone.push(l)
      else if (l) amounts.push({ id: l.id, was: l.amount, now: n, price: l.unit_price ?? null })
      else if (n) fresh.push(newLine(project.id, id, n))
    }
    if (!fresh.length && !amounts.length && !gone.length) {
      onClose()
      return
    }
    setBusy(true)
    const apply = async (add, drop, to) => {
      if (add.length) await insert('bud_lines', add)
      for (const a of amounts) await patch('bud_lines', [a.id], { amount: a[to], unit_price: to === 'now' ? null : a.price })
      if (drop.length)
        await remove(
          'bud_lines',
          drop.map((l) => l.id),
        )
    }
    const ok = await work(
      () => apply(fresh, gone, 'now'),
      'התקציב נשמר',
      () => apply(gone, fresh, 'was'),
      { art: 'divide', big: true },
    )
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog title={s.allocated ? 'עריכת התקציב' : 'בניית תקציב'} wide onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--line)' }} aria-live="polite">
          <div className="row row--between">
            <b className={left < 0 ? 'red' : ''}>{left < 0 ? `חריגה של ${money(-left)} מהתקציב` : `נשאר לחלק ${money(left)}`}</b>
            <span className="muted">
              חולקו {money(total)} מתוך {money(budget)}
            </span>
          </div>
          <Ruler small budget={budget} paid={total} pending={0} />
        </div>
        <div className="dialog__body">
          <div className="breakdown">
            {[...groupBy(options.categories, (c) => c.group)].map(([g, cs]) => (
              <fieldset key={g} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                <legend>
                  <h3>{g}</h3>
                </legend>
                {cs.map((c) => (
                  <label key={c.id}>
                    <span>
                      {c.name}
                      {locked(c.id) && <span className="muted small"> כמה הוצאות מתוכננות</span>}
                      {rows.get(c.id)?.used > (now(c.id) ?? 0) + 0.005 && <small className="spent">נרשמו {money(rows.get(c.id).used)}</small>}
                    </span>
                    {locked(c.id) ? (
                      <span className="num">{money(rows.get(c.id).planned)}</span>
                    ) : (
                      <AmountInput
                        small
                        value={c.id in v ? v[c.id] : rows.get(c.id)?.planned ? rows.get(c.id).planned.toLocaleString('en-US') : ''}
                        onChange={(x) => setV((o) => ({ ...o, [c.id]: x }))}
                      />
                    )}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <div className="row">
            <input
              className="input"
              style={{ maxWidth: 260 }}
              placeholder="שם של קטגוריה חדשה"
              aria-label="שם של קטגוריה חדשה"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
            />
            <button
              type="button"
              className="btn"
              disabled={!name.trim() || db.bud_categories.some((c) => c.name === name.trim())}
              onClick={() => void create.category(name.trim()).then((id) => id && setName(''))}
            >
              <Plus size={18} aria-hidden />
              הוספה
            </button>
          </div>
        </div>
        <div className="dialog__foot">
          {bad.length > 0 && (
            <span className="red grow" role="alert">
              סכום לא תקין ב{db.bud_categories.find((c) => c.id === bad[0])?.name}
            </span>
          )}
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main" disabled={busy || !!bad.length}>
            {busy ? 'שומר…' : 'שמירת התקציב'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
