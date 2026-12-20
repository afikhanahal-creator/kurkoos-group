import { ArrowDown, ArrowUp, Ban, Bell, Check, CircleDashed, Clock, Info, Layers, Pencil, Split, Trash2, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { divideExpense, isLive, isOpen, isWaiting, splitVat, sum } from '../lib/calc.js'
import { invoiceParts } from '../lib/control.js'
import { moneyDate } from '../lib/insight.js'
import { money, moneyExact, monthName, relativeDay, showDate } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { patch } from '../lib/backend.js'
import { MergeExpenses, MoveExpenses, PartialPayment, useMany, useUnmerge } from './Actions.jsx'
import { DocButton, ExpenseCard, hasDoc } from './DocView.jsx'
import { ExpenseForm, useOptions } from './ExpenseForm.jsx'
import { DueDate, ExpenseAmount, Inline, useQuick, withDate } from './Inline.jsx'
import { Empty, Select } from './Ui.jsx'
const SIZES = [['', 'כל הסכומים'], ['0-1000', 'עד 1,000 ₪'], ['1000-10000', '1,000 עד 10,000 ₪'], ['10000-50000', '10,000 עד 50,000 ₪'], ['50000-', 'מעל 50,000 ₪']]
const inSize = (n, size) => {
  const [from, to] = size.split('-')
  return !size || (Math.abs(n) >= from && (!to || Math.abs(n) < to))
}
const ORDERS = [
  ['-date', 'מהחדש לישן'],
  ['date', 'מהישן לחדש'],
  ['-gross', 'סכום, גבוה לנמוך'],
  ['gross', 'סכום, נמוך לגבוה'],
  ['supplier', 'ספקים, א׳ עד ת׳'],
  ['-supplier', 'ספקים, ת׳ עד א׳'],
  ['category', 'קטגוריות, א׳ עד ת׳'],
  ['-category', 'קטגוריות, ת׳ עד א׳'],
  ['due', 'מועד תשלום, מהקרוב'],
  ['-due', 'מועד תשלום, מהרחוק'],
]

export function StatusButton({ e }) {
  const { today } = useStore(),
    quick = useQuick(),
    paid = e.status === 'paid',
    late = !paid && e.due_date && e.due_date < today
  if (!isLive(e))
    return (
      <button className="tag tag--idle" title="להחזיר את ההוצאה" onClick={() => void quick('bud_expenses', e, { approval: 'approved' }, 'ההוצאה חזרה')}>
        <Ban size={15} aria-hidden />
        בוטל<span className="sr">, לחיצה תחזיר את ההוצאה</span>
      </button>
    )
  if (isWaiting(e))
    return (
      <button className="tag tag--idle" title="לאשר לתשלום" onClick={() => void quick('bud_expenses', e, { approval: 'approved' }, 'אושר לתשלום')}>
        <CircleDashed size={15} aria-hidden />
        לאישור<span className="sr">, לחיצה תאשר לתשלום</span>
      </button>
    )
  return (
    <button
      className={`tag ${paid ? 'tag--paid' : late ? 'tag--over' : 'tag--near'}`}
      title={paid ? 'לסמן שעוד לא שולם' : 'לסמן ששולם'}
      onClick={() =>
        void quick(
          'bud_expenses',
          e,
          paid ? { status: 'pending', paid_date: null, ...(e.due_date ? { wa_remind: true } : {}) } : { status: 'paid', paid_date: today },
          paid ? 'סומן כממתין' : 'סומן כשולם',
        )
      }
    >
      {paid ? <Check size={15} aria-hidden /> : <Clock size={15} aria-hidden />}
      {paid ? 'שולם' : late ? 'באיחור' : 'ממתין'}
      <span className="sr">{paid ? ', לחיצה תסמן שעוד לא שולם' : ', לחיצה תסמן ששולם'}</span>
    </button>
  )
}

export function ExpenseTable({ project, expenses, onAdd }) {
  const { db, today, del, replace, confirm, toast, work } = useStore(),
    quick = useQuick(),
    options = useOptions()
  const [search] = useSearchParams(),
    from = (k) => search.get(k) ?? ''
  const many = useMany(),
    takeApart = useUnmerge(),
    parts = useMemo(() => invoiceParts(expenses), [expenses])
  const [act, setAct] = useState(null), // { what: 'merge' | 'move' | 'part', list }
    [limit, setLimit] = useState(100)
  const [q, setQ] = useState(''),
    [status, setStatus] = useState(from('status') || 'all'),
    [cat, setCat] = useState(from('cat')),
    [month, setMonth] = useState(from('month')),
    [sup, setSup] = useState(from('sup')),
    [unit, setUnit] = useState(''),
    [size, setSize] = useState('')
  const [sort, setSort] = useState('date'),
    [up, setUp] = useState(false),
    [picked, setPicked] = useState(new Set()),
    [editing, setEditing] = useState(null),
    [card, setCard] = useState(null)
  const names = useMemo(
    () => ({ c: new Map(db.bud_categories.map((c) => [c.id, c.name])), s: new Map(db.bud_suppliers.map((s) => [s.id, s.name])), u: new Map(db.bud_units.map((u) => [u.id, u])) }),
    [db],
  )
  const units = db.bud_units.filter((u) => u.project_id === project.id)
  const shown = useMemo(() => {
    const t = q.trim()
    const key = (e) => (sort === 'date' ? e.date : sort === 'due' ? (e.due_date ?? '') : sort === 'gross' ? e.gross : sort === 'supplier' ? (names.s.get(e.supplier_id ?? '') ?? '') : (names.c.get(e.category_id) ?? ''))
    return expenses
      .filter(
        (e) =>
          (!t || [names.c.get(e.category_id), names.s.get(e.supplier_id ?? ''), e.notes, e.invoice_no, String(e.net), String(e.gross)].some((x) => x?.includes(t))) &&
          (!cat || e.category_id === cat) &&
          (!sup || e.supplier_id === sup) &&
          (!unit || e.unit_id === unit) &&
          inSize(e.gross, size) &&
          (!month || moneyDate(e).slice(0, 7) === month) &&
          (status === 'all'
            ? isLive(e)
            : status === 'late'
              ? isOpen(e) && !!e.due_date && e.due_date < today
              : status === 'waiting'
                ? isWaiting(e)
                : status === 'cancelled'
                  ? !isLive(e)
                  : status === 'partial'
                    ? parts.has(e.split_group)
                    : status === 'pending'
                      ? isOpen(e)
                      : e.status === status && isLive(e)),
      )
      .sort((a, b) => {
        const x = key(a),
          y = key(b)
        if (!x !== !y) return !x - !y // without a supplier or a date: at the end, whatever the direction
        return ((typeof x === 'string' && sort !== 'date' && sort !== 'due' ? x.localeCompare(y, 'he') : x < y ? -1 : x > y ? 1 : 0) || (a.created_at < b.created_at ? -1 : 1)) * (up ? 1 : -1)
      })
  }, [expenses, q, status, cat, month, sup, unit, size, sort, up, names, today, parts])
  const chosen = shown.filter((e) => picked.has(e.id)),
    live = shown.filter(isLive)
  const used = new Set(expenses.map((e) => e.category_id)),
    usedSup = new Set(expenses.map((e) => e.supplier_id))
  const split = async (e) => {
    const each = units.length,
      weights = units.map((u) => u.quantity)
    if (
      !(await confirm({
        title: 'חלוקה בין היחידות',
        body: `${money(e.net)} לפני מע״מ יחולקו בין ${each} סוגי יחידות, לפי הכמות של כל אחד: ${units.map((u) => `${u.name} (${u.quantity})`).join(', ')}.`,
        action: 'לחלק',
      }))
    )
      return
    const group = newId()
    void replace(
      [e],
      divideExpense(e, weights).map((p, i) => ({
        ...e,
        ...p,
        id: newId(),
        unit_id: units[i].id,
        split_group: group,
        created_at: stamp(),
        legacy_id: i ? null : e.legacy_id,
        fin_document_id: e.fin_document_id,
      })),
      'ההוצאה חולקה',
    )
  }
  const join = async (e) => {
    const all = db.bud_expenses.filter((x) => x.split_group === e.split_group)
    const alike = ['status', 'project_id', 'category_id', 'supplier_id', 'date', 'due_date', 'paid_date', 'vat_rate'].every((k) => all.every((x) => x[k] === e[k]))
    if (!alike) {
      toast('החלקים כבר שונים זה מזה, למשל חלק שולם וחלק לא. השוו אותם ואז אחדו.', { bad: true })
      return
    }
    if (!(await confirm({ title: 'איחוד בחזרה', body: `${all.length} החלקים יהפכו להוצאה אחת של ${money(sum(all, (x) => x.net))} לפני מע״מ.`, action: 'לאחד' }))) return
    const doc = all.find((x) => x.doc_path || x.doc_url) ?? e
    void replace(
      all,
      [
        {
          ...e,
          notes: [...new Set(all.map((x) => x.notes).filter(Boolean))].join('. '),
          doc_path: doc.doc_path,
          doc_url: doc.doc_url,
          legacy_id: all.find((x) => x.legacy_id)?.legacy_id ?? null,
          id: newId(),
          unit_id: null,
          split_group: null,
          gross: sum(all, (x) => x.gross),
          net: sum(all, (x) => x.net),
          vat: sum(all, (x) => x.vat),
        },
      ],
      'ההוצאה אוחדה',
    )
  }
  /* for an amount that was typed as "before VAT" when the VAT was already inside it */
  const hadVat = async (list) => {
    const was = sum(list, (e) => e.net)
    if (
      !(await confirm({
        title: 'הסכום כבר כלל מע״מ',
        body: `${list.length === 1 ? 'ההוצאה' : `${list.length} ההוצאות`} בסך ${money(was)} יירשמו כסכום כולל מע״מ: ${money(sum(list, (e) => splitVat(e.net, 'incl', e.vat_rate).net))} לפני מע״מ, ועוד ${money(sum(list, (e) => splitVat(e.net, 'incl', e.vat_rate).vat))} מע״מ.`,
        action: 'לעדכן',
      }))
    )
      return
    const each = (f) => async () => {
      for (const e of list) await patch('bud_expenses', [e.id], f(e))
    }
    if (
      await work(
        each((e) => splitVat(e.net, 'incl', e.vat_rate)),
        'הסכומים עודכנו',
        each(({ net, vat, gross, vat_rate }) => ({ net, vat, gross, vat_rate })),
      )
    )
      setPicked(new Set())
  }
  const erase = async (list) => {
    if (list.length > 1 && !(await confirm({ title: `מחיקת ${list.length} הוצאות`, body: `בסך ${money(sum(list, (e) => e.gross))} כולל מע״מ.`, action: 'מחיקה' }))) return
    if (
      await del(
        'bud_expenses',
        list.map((e) => e.id),
        list.length > 1 ? `${list.length} הוצאות נמחקו` : 'ההוצאה נמחקה',
      )
    )
      setPicked(new Set())
  }
  const th = (k, text, cls = '') => (
    <th className={cls} aria-sort={sort === k ? (up ? 'ascending' : 'descending') : undefined}>
      <button
        onClick={() => {
          if (sort === k) setUp(!up)
          else {
            setSort(k)
            setUp(k === 'category' || k === 'supplier')
          }
        }}
      >
        {text}
        {sort === k && (up ? <ArrowUp size={15} aria-hidden /> : <ArrowDown size={15} aria-hidden />)}
      </button>
    </th>
  )
  return (
    <section className="sheet">
      <div className="sheet__head filters">
        <input type="search" className="input" placeholder="חיפוש קטגוריה, ספק, הערה או סכום" aria-label="חיפוש הוצאות" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="picker--fit" label="מצב" value={status} onChange={setStatus} options={[['all', 'כל המצבים'], ['waiting', 'ממתין לאישור'], ['pending', 'מאושר, עוד לא שולם'], ['late', 'באיחור'], ['partial', 'שולם חלקית'], ['paid', 'שולם'], ['cancelled', 'בוטל']]} />
        <Select className="picker--fit" label="קטגוריה" value={cat} onChange={setCat} options={[{ id: '', name: 'כל הקטגוריות' }, ...options.categories.filter((c) => used.has(c.id))]} />
        <Select className="picker--fit" label="ספק" value={sup} onChange={setSup} options={[{ id: '', name: 'כל הספקים' }, ...options.suppliers.filter((s) => usedSup.has(s.id))]} />
        <Select className="picker--fit" label="חודש" value={month} onChange={setMonth} options={[['', 'כל החודשים'], ...[...new Set([...expenses.map((e) => moneyDate(e).slice(0, 7)), ...(month ? [month] : [])])].sort().reverse().map((m) => [m, monthName(m, true)])]} />
        <Select className="picker--fit" label="סכום" value={size} onChange={setSize} options={SIZES} />
        {units.length > 0 && (
          <Select className="picker--fit" label="יחידה" value={unit} onChange={setUnit} options={[{ id: '', name: 'כל היחידות' }, ...units.map((u) => ({ id: u.id, name: u.name }))]} />
        )}
        <Select
          className="picker--fit"
          label="מיון"
          value={`${up ? '' : '-'}${sort}`}
          onChange={(v) => {
            setUp(v[0] !== '-')
            setSort(v.replace('-', ''))
          }}
          options={ORDERS}
        />
      </div>
      {expenses.length > 0 && <p className="tiphint">לחיצה על כל ערך פותחת אותו לעריכה. סמנו כמה שורות כדי למזג אותן, לשייך לקטגוריה אחרת או לסמן ששולמו.</p>}
      {!expenses.length ? (
        <Empty title="עוד אין הוצאות בפרויקט">
          <p>הוסיפו את ההוצאה הראשונה, והמערכת תראה כמה נשאר בכל קטגוריה.</p>
          <button className="btn btn--main" onClick={onAdd}>
            הוצאה חדשה
          </button>
        </Empty>
      ) : !shown.length ? (
        <Empty title="אין הוצאות שמתאימות לסינון">
          <button
            className="btn"
            onClick={() => {
              setQ('')
              setStatus('all')
              setCat('')
              setMonth('')
              setSup('')
              setUnit('')
              setSize('')
            }}
          >
            ניקוי הסינון
          </button>
        </Empty>
      ) : (
        <div className="scroll">
          <table className="table cards exp">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="בחירת הכל"
                    checked={chosen.length === shown.length}
                    onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((x) => x.id)) : new Set())}
                  />
                </th>
                {th('date', 'תאריך')}
                {th('category', 'על מה')}
                {th('supplier', 'ספק')}
                <th className="n">לפני מע״מ</th>
                <th className="n">מע״מ</th>
                {th('gross', 'סה״כ', 'n')}
                {th('due', 'תשלום')}
                <th>חשבונית<span className="sr"> ופעולות</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((e) => (
                <tr key={e.id} className={isLive(e) ? '' : 'is-off'}>
                  <td className="tick">
                    <input
                      type="checkbox"
                      aria-label={`בחירת ${names.c.get(e.category_id)}, ${money(e.gross)}`}
                      checked={picked.has(e.id)}
                      onChange={() =>
                        setPicked((s) => {
                          const n = new Set(s)
                          if (!n.delete(e.id)) n.add(e.id)
                          return n
                        })
                      }
                    />
                  </td>
                  <td className="num" style={{ order: 5 }}>
                    <Inline
                      kind="date"
                      required
                      label="תאריך ההוצאה"
                      value={e.date}
                      show={showDate(e.date)}
                      onSave={(d) => void quick('bud_expenses', e, withDate(e, d), 'התאריך עודכן')}
                    />
                  </td>
                  <td style={{ order: 1 }}>
                    <Inline
                      kind="select"
                      className="strong"
                      label="קטגוריה"
                      value={e.category_id}
                      options={options.categories}
                      show={names.c.get(e.category_id)}
                      onSave={(id) => void quick('bud_expenses', e, { category_id: id, line_id: null }, 'הקטגוריה עודכנה')}
                    />
                    {e.invoice_no && (
                      <div className="muted small">
                        חשבונית <bdi>{e.invoice_no}</bdi>
                      </div>
                    )}
                    {e.line_id && <div className="muted small">{db.bud_lines.find((l) => l.id === e.line_id)?.title}</div>}
                    {e.merged_from?.length > 0 && <div className="muted small">מוזג מ-{e.merged_from.length} הוצאות</div>}
                    {parts.has(e.split_group) && (
                      <div className="muted small">
                        שולם חלקית: נשארו {money(parts.get(e.split_group).left)} מתוך {money(parts.get(e.split_group).total)}
                      </div>
                    )}
                    {e.unit_id && <div className="muted small">{names.u.get(e.unit_id)?.name}</div>}
                    {e.notes && (
                      <div>
                        <Inline kind="text" className="muted small" label="הערה" value={e.notes} onSave={(notes) => void quick('bud_expenses', e, { notes }, 'ההערה עודכנה')} />
                      </div>
                    )}
                  </td>
                  <td style={{ order: 3 }}>
                    <Inline
                      kind="select"
                      label="ספק"
                      none="בלי ספק"
                      empty="בלי ספק"
                      value={e.supplier_id}
                      options={options.suppliers}
                      show={names.s.get(e.supplier_id ?? '')}
                      onSave={(id) => void quick('bud_expenses', e, { supplier_id: id || null }, 'הספק עודכן')}
                    />
                  </td>
                  <td className="n end" data-l="לפני מע״מ" style={{ order: 2 }}>
                    <ExpenseAmount e={e} of="net" show={moneyExact(e.net)} />
                  </td>
                  <td className="n end" data-l="מע״מ" style={{ order: 4 }}>
                    <ExpenseAmount e={e} of="vat" show={e.vat_rate ? moneyExact(e.vat) : 'פטור'} />
                  </td>
                  <td className="n strong end" data-l="סה״כ" style={{ order: 6 }}>
                    <ExpenseAmount e={e} of="gross" show={moneyExact(e.gross)} />
                  </td>
                  <td style={{ order: 7 }}>
                    <StatusButton e={e} />
                    <div className="small muted">
                      <DueDate e={e} show={e.status === 'paid' ? showDate(e.paid_date ?? e.date) : e.due_date ? showDate(e.due_date) : undefined} />
                      {e.status === 'pending' && e.due_date && <div>{relativeDay(e.due_date, today)}</div>}{' '}
                      {e.status === 'pending' && e.wa_remind && <Bell size={14} aria-label="עם תזכורת בוואטסאפ" />}
                    </div>
                  </td>
                  <td className="end papers" style={{ order: 8 }}>
                    {hasDoc(e) ? (
                      <DocButton e={e} text onEdit={setEditing} />
                    ) : (
                      <button className="linkish small" onClick={() => setEditing(e)}>
                        צירוף חשבונית
                      </button>
                    )}
                    <div className="row row--end" style={{ flexWrap: 'nowrap', gap: 0 }}>
                      {!hasDoc(e) && (
                        <button className="icon" onClick={() => setCard(e)} aria-label="כרטיס ההוצאה" title="כל הפרטים וההיסטוריה">
                          <Info size={18} />
                        </button>
                      )}
                      {e.merged_from?.length > 0 && (
                        <button className="icon" onClick={() => void takeApart(e)} aria-label="פירוק המיזוג" title="פירוק המיזוג">
                          <Layers size={18} />
                        </button>
                      )}
                      {isOpen(e) && e.gross > 0 && (
                        <button className="icon" onClick={() => setAct({ what: 'part', list: [e] })} aria-label="תשלום חלקי" title="תשלום חלקי">
                          <CircleDashed size={18} />
                        </button>
                      )}
                      {e.split_group ? (
                        <button className="icon" onClick={() => void join(e)} aria-label="איחוד בחזרה להוצאה אחת" title="איחוד בחזרה">
                          <Undo2 size={18} />
                        </button>
                      ) : (
                        units.length > 1 &&
                        !e.unit_id && (
                          <button className="icon" onClick={() => void split(e)} aria-label="חלוקה בין היחידות" title="חלוקה בין היחידות">
                            <Split size={18} />
                          </button>
                        )
                      )}
                      <button className="icon" onClick={() => setEditing(e)} aria-label="עריכה" title="עריכה">
                        <Pencil size={18} />
                      </button>
                      <button className="icon" onClick={() => void erase([e])} aria-label="מחיקה" title="מחיקה">
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="hide" />
                <td className="full" colSpan={3}>
                  {shown.length === expenses.length ? 'סה״כ' : 'סה״כ בסינון'}, {live.length} הוצאות
                </td>
                <td className="n num" data-l="לפני מע״מ">
                  {money(sum(live, (e) => e.net))}
                </td>
                <td className="n num" data-l="מע״מ">
                  {money(sum(live, (e) => e.vat))}
                </td>
                <td className="n num" data-l="סה״כ">
                  {money(sum(live, (e) => e.gross))}
                </td>
                <td className="hide" colSpan={2} />
              </tr>
            </tfoot>
          </table>
          {shown.length > limit && (
            <p className="sheet__body" style={{ paddingTop: 16 }}>
              <button className="btn" onClick={() => setLimit(limit + 300)}>
                הצגת עוד ({shown.length - limit})
              </button>
            </p>
          )}
        </div>
      )}
      {chosen.length > 0 && (
        <div className="bulk">
          <span>
            {chosen.length} נבחרו, <span className="num">{money(sum(chosen.filter(isLive), (e) => e.net))}</span> לפני מע״מ
          </span>
          <span className="grow" />
          {chosen.length > 1 && (
            <button className="btn btn--light btn--s" onClick={() => setAct({ what: 'merge', list: chosen })}>
              מיזוג להוצאה אחת
            </button>
          )}
          <button className="btn btn--light btn--s" onClick={() => setAct({ what: 'move', list: chosen })}>
            שיוך לקטגוריה
          </button>
          {chosen.some(isWaiting) && (
            <button className="btn btn--light btn--s" onClick={() => void many('bud_expenses', chosen.filter(isWaiting), { approval: 'approved' }, 'אושרו לתשלום').then((ok) => ok && setPicked(new Set()))}>
              אישור לתשלום
            </button>
          )}
          {chosen.some(isOpen) && (
            <button
              className="btn btn--light btn--s"
              onClick={() => {
                void many('bud_expenses', chosen.filter(isOpen), { status: 'paid', paid_date: today }, 'סומנו כשולמו')
                setPicked(new Set())
              }}
            >
              סימון כשולם
            </button>
          )}
          {chosen.some((e) => e.vat_rate > 0) && (
            <button className="btn btn--light btn--s" onClick={() => void hadVat(chosen.filter((e) => e.vat_rate > 0))}>
              הסכום כבר כלל מע״מ
            </button>
          )}
          <button className="btn btn--light btn--s" onClick={() => void erase(chosen)}>
            מחיקה
          </button>
        </div>
      )}
      {act?.what === 'merge' && (
        <MergeExpenses
          project={project}
          list={act.list}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            setPicked(new Set())
          }}
        />
      )}
      {act?.what === 'move' && (
        <MoveExpenses
          project={project}
          list={act.list}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            setPicked(new Set())
          }}
        />
      )}
      {act?.what === 'part' && <PartialPayment e={act.list[0]} onClose={() => setAct(null)} />}
      {card && <ExpenseCard e={card} onClose={() => setCard(null)} onEdit={setEditing} />}
      {editing && <ExpenseForm key={editing.id} expense={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}
