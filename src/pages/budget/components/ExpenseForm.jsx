import { useMemo, useState } from 'react'
import { ChevronDown, FileText, Paperclip } from 'lucide-react'
import { docLink, explain, uploadDoc } from '../lib/backend.js'
import { basis, divideExpense, projectStats, splitVat, vatRateFor } from '../lib/calc.js'
import { OTHER_GROUP } from '../lib/categories.js'
import { sameSupplier } from '../lib/suppliers.js'
import { REMIND_DAYS } from '../lib/notify.js'
import { addMonths, money, moneyExact } from '../lib/format.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { AmountInput, Dialog, Field, FilePick, parseAmount, Picker, Segments, Select } from './Ui.jsx'

const MODE_KEY = 'kurkoos-budget-vat'
const lastMode = () => {
  try {
    const v = localStorage.getItem(MODE_KEY)
    return v === 'incl' || v === 'exempt' ? v : 'excl'
  } catch {
    return 'excl'
  }
}
const DAYS = [
  [0, 'ביום התשלום'],
  [1, 'יום לפני'],
  [3, '3 ימים לפני'],
  [7, 'שבוע לפני'],
]

/* new lists, created from inside any picker */
export function useCreate() {
  const { db, add, toast } = useStore()
  return {
    category: async (name) => {
      const id = newId()
      return (await add('bud_categories', [{ id, name, group_name: OTHER_GROUP, sort: 9000, created_at: stamp() }], `הקטגוריה ״${name}״ נוספה`)) ? id : null
    },
    supplier: async (name) => {
      const same = db.bud_suppliers.find((s) => sameSupplier(s, { name }))
      if (same) {
        toast(`״${same.name}״ כבר ברשימה, ובחרנו אותו`)
        return same.id
      }
      const id = newId()
      return (await add('bud_suppliers', [{ id, name, phone: '', email: '', vat_id: '', notes: '', fin_supplier_id: null, created_at: stamp() }], `הספק ״${name}״ נוסף`))
        ? id
        : null
    },
  }
}
export function useOptions() {
  const { db } = useStore()
  return useMemo(
    () => ({
      categories: [...db.bud_categories]
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'he'))
        .map((c) => ({ id: c.id, name: c.name, group: c.group_name }))
        .sort((a, b) => groupOrder(db.bud_categories, a.group) - groupOrder(db.bud_categories, b.group)),
      suppliers: [...db.bud_suppliers].sort((a, b) => a.name.localeCompare(b.name, 'he')).map((s) => ({ id: s.id, name: s.name })),
    }),
    [db.bud_categories, db.bud_suppliers],
  )
}
const groupOrder = (cs, g) => Math.min(...cs.filter((c) => c.group_name === g).map((c) => c.sort))

export function ExpenseForm({ expense: e, projectId, categoryId, supplierId, dueDate, onClose }) {
  const { db, today, add, edit, toast } = useStore(),
    create = useCreate(),
    options = useOptions()
  const active = db.bud_projects.filter((p) => p.status === 'active' || p.id === (e?.project_id ?? projectId))
  const [project, setProject] = useState(e?.project_id ?? projectId ?? (active.length === 1 ? active[0].id : ''))
  const [category, setCategory] = useState(e?.category_id ?? categoryId ?? null),
    [supplier, setSupplier] = useState(e?.supplier_id ?? supplierId ?? null)
  const firstMode = e ? (e.vat_rate === 0 ? 'exempt' : 'excl') : lastMode()
  const [mode, setMode] = useState(firstMode),
    [amount, setAmount] = useState(e ? String(e.net) : '')
  const [date, setDate] = useState(e?.date ?? today),
    [due, setDue] = useState(e?.due_date ?? dueDate ?? ''),
    [state, setState] = useState(!e ? 'pending' : e.approval === 'cancelled' ? 'cancelled' : e.status === 'paid' ? 'paid' : e.approval === 'waiting' ? 'waiting' : 'pending'),
    paid = state === 'paid',
    [paidDate, setPaidDate] = useState(e?.paid_date ?? today)
  const [unit, setUnit] = useState(e?.unit_id ?? ''),
    [parts, setParts] = useState(1),
    [notes, setNotes] = useState(e?.notes ?? ''),
    [invoice, setInvoice] = useState(e?.invoice_no ?? ''),
    [method, setMethod] = useState(e?.pay_method ?? ''),
    [line, setLine] = useState(e?.line_id ?? ''),
    [url, setUrl] = useState(e?.doc_url ?? '')
  const [remind, setRemind] = useState(e?.due_date && e.status === 'pending' ? e.wa_remind : true),
    [days, setDays] = useState(e?.wa_remind ? e.remind_days : REMIND_DAYS)
  const [file, setFile] = useState(null),
    [busy, setBusy] = useState(false),
    [tried, setTried] = useState(false),
    [more, setMore] = useState(!!e)
  const n = parseAmount(amount),
    same = !!e && n === e.net && mode === firstMode && vatRateFor(date || today) === vatRateFor(e.date)
  const rate = e && mode !== 'exempt' && e.vat_rate && date === e.date ? e.vat_rate : vatRateFor(date || today)
  const v = same ? { net: e.net, vat: e.vat, gross: e.gross, vat_rate: e.vat_rate } : splitVat(n ?? 0, mode, rate)
  const errors = {
    project: project ? '' : 'בחרו פרויקט',
    category: category ? '' : 'בחרו קטגוריה',
    amount: n === null || n === 0 ? 'הקלידו סכום' : '',
    date: date ? '' : 'בחרו תאריך',
    due: !paid && parts > 1 && !due ? 'צריך תאריך תשלום כדי לפרוס' : '',
    url: url && !/^https?:\/\//i.test(url) ? 'קישור מתחיל ב-https://' : '',
    days: remind && due && !paid && !days.length ? 'בחרו מתי לשלוח' : '',
  }
  const p = db.bud_projects.find((x) => x.id === project),
    units = db.bud_units.filter((u) => u.project_id === project),
    lines = db.bud_lines.filter((l) => l.project_id === project && l.category_id === category)
  const twin = invoice.trim() && supplier && db.bud_expenses.find((x) => x.id !== e?.id && x.supplier_id === supplier && x.invoice_no === invoice.trim() && (!e?.split_group || x.split_group !== e.split_group) && x.approval !== 'cancelled')
  /* what this expense does to the category, before it is saved */
  const effect = useMemo(() => {
    if (!p || !category) return null
    const rest = { ...db, bud_expenses: db.bud_expenses.filter((x) => x.id !== e?.id) }
    const row = projectStats(rest, p, today).rows.find((r) => r.id === category)
    return { planned: row?.planned ?? 0, left: row?.left ?? 0 }
  }, [db, p, category, e?.id, today])
  const after = effect && p ? effect.left - basis(p)(v) : 0
  const submit = async (ev) => {
    ev.preventDefault()
    setTried(true)
    if (Object.values(errors).some(Boolean) || busy) return
    setBusy(true)
    let doc_path = e?.doc_path ?? ''
    if (file) {
      try {
        doc_path = await uploadDoc(file)
      } catch (x) {
        setBusy(false)
        toast(x instanceof Error && x.message === 'too big' ? 'הקובץ גדול מ-4MB. צמצמו אותו ונסו שוב.' : `המסמך לא עלה. ${explain(x)}`, { bad: true })
        return
      }
    }
    const base = {
      project_id: project,
      category_id: category,
      unit_id: unit || null,
      supplier_id: supplier,
      date,
      notes: notes.trim(),
      doc_path,
      doc_url: url.trim(),
      status: paid ? 'paid' : 'pending',
      paid_date: paid ? paidDate || date : null,
      approval: state === 'waiting' ? 'waiting' : state === 'cancelled' ? 'cancelled' : 'approved',
      invoice_no: invoice.trim(),
      pay_method: method,
      line_id: lines.some((l) => l.id === line) ? line : null,
      wa_remind: !paid && state !== 'cancelled' && remind && !!due,
      remind_days: days.length ? days : [0],
    }
    let done
    if (e) done = await edit('bud_expenses', [e.id], changed(e, { ...base, ...v, due_date: due || null }), 'ההוצאה עודכנה')
    else {
      const count = paid ? 1 : parts,
        series = count > 1 ? newId() : null,
        created_at = stamp()
      const rows = divideExpense(v, Array(count).fill(1)).map((x, i) => ({
        ...base,
        ...x,
        vat_rate: v.vat_rate,
        id: newId(),
        due_date: due ? addMonths(due, i) : null,
        split_group: null,
        series_group: series,
        fin_document_id: null,
        legacy_id: null,
        created_at,
        notes: count > 1 ? `תשלום ${i + 1} מתוך ${count}${base.notes ? `. ${base.notes}` : ''}` : base.notes,
      }))
      done = await add('bud_expenses', rows, count > 1 ? `נוספו ${count} תשלומים` : 'ההוצאה נוספה')
      try {
        localStorage.setItem(MODE_KEY, mode)
      } catch {
        /* private window */
      }
    }
    setBusy(false)
    if (done) onClose()
  }
  const err = (k) => (tried ? errors[k] : '')
  return (
    <Dialog title={e ? 'עריכת הוצאה' : 'הוצאה חדשה'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2 amountbox">
            <Field label="כמה" error={err('amount')}>
              <AmountInput value={amount} onChange={setAmount} data-focus={e ? undefined : true} />
            </Field>
            <div className="field">
              <span>מע״מ {vatRateFor(date || today)}%</span>
              <Segments
                label="הסכום שהקלדתם"
                value={mode}
                onChange={setMode}
                options={[
                  ['excl', 'לפני מע״מ'],
                  ['incl', 'כולל'],
                  ['exempt', 'פטור'],
                ]}
              />
            </div>
            {!!n && (
              <p className="wide" aria-live="polite">
                לפני מע״מ <b className="num">{moneyExact(v.net)}</b>, מע״מ <b className="num">{moneyExact(v.vat)}</b>, לתשלום <b className="num">{moneyExact(v.gross)}</b>
              </p>
            )}
            {!!n && effect && p && (
              <p className={`wide${effect.planned && after < 0 ? ' red strong' : ' muted'}`} aria-live="polite">
                {!effect.planned
                  ? 'לקטגוריה הזו עוד לא הוגדר תקציב בפרויקט.'
                  : after < 0
                    ? `הקטגוריה תחרוג ב-${money(-after)} מהתקציב שלה.`
                    : `אחרי ההוצאה יישארו בקטגוריה ${money(after)} מתוך ${money(effect.planned)}.`}
              </p>
            )}
          </div>

          <div className="grid2">
            {(!projectId || e) && (
              <Field label="פרויקט" error={err('project')}>
                <Select
                  label="פרויקט"
                  value={project}
                  onChange={(x) => {
                    setProject(x)
                    setUnit('')
                  }}
                  options={active.map((x) => ({ id: x.id, name: x.name }))}
                />
              </Field>
            )}
            <div className="field">
              <span>קטגוריה</span>
              <Picker label="קטגוריה" value={category} options={options.categories} onPick={setCategory} onCreate={create.category} />
              {err('category') && (
                <small className="err" role="alert">
                  {errors.category}
                </small>
              )}
            </div>
            <div className="field">
              <span>ספק</span>
              <Picker label="ספק" value={supplier} options={options.suppliers} onPick={setSupplier} onCreate={create.supplier} clearable placeholder="לא חובה" />
            </div>
          </div>

          <div className="grid2">
            <div className="field">
              <span>מצב</span>
              <Segments
                label="מצב התשלום"
                value={state}
                onChange={setState}
                options={[
                  ['waiting', 'לאישור'],
                  ['pending', 'לתשלום'],
                  ['paid', 'שולם'],
                  ...(e ? [['cancelled', 'בוטל']] : []),
                ]}
              />
            </div>
            {paid ? (
              <Field label="תאריך התשלום">
                <input type="date" className="input" value={paidDate ?? ''} onChange={(x) => setPaidDate(x.target.value)} />
              </Field>
            ) : (
              <Field label="מתי יורד הכסף" error={err('due')}>
                <input type="date" className="input" value={due} onChange={(x) => setDue(x.target.value)} />
              </Field>
            )}
            {!e && !paid && (
              <Field label="פריסה לתשלומים" hint={parts > 1 && n ? `${parts} תשלומים חודשיים, בערך ${money(v.gross / parts)} כל אחד` : undefined}>
                <Select label="פריסה לתשלומים" value={parts} onChange={setParts} options={[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24, 36].map((x) => [x, x === 1 ? 'תשלום אחד' : `${x} תשלומים`])} />
              </Field>
            )}
          </div>

          <details className="fold fold--in" open={more || (tried && !!(errors.date || errors.url || errors.days))} onToggle={(x) => setMore(x.currentTarget.open)}>
            <summary>
              <span className="grow">
                <b>פרטים נוספים</b>
                <small>חשבונית, תזכורת, תאריך, אמצעי תשלום והערות</small>
              </span>
              <ChevronDown size={22} aria-hidden />
            </summary>
            <div className="fold__body stack">
          <div className="grid2">
            <Field label="תאריך החשבונית" error={err('date')}>
              <input type="date" className="input" value={date} onChange={(x) => setDate(x.target.value)} />
            </Field>
            <Field label="מספר חשבונית" hint={twin ? `כבר קיימת חשבונית כזו של הספק, בסך ${money(twin.gross)}` : undefined}>
              <input className="input" value={invoice} placeholder="לא חובה" onChange={(x) => setInvoice(x.target.value)} />
            </Field>
            {lines.length > 1 && (
              <Field label="סעיף בתקציב">
                <Select label="סעיף בתקציב" value={line} onChange={setLine} options={[{ id: '', name: 'כל הקטגוריה' }, ...lines.map((l) => ({ id: l.id, name: l.title || l.notes || 'סעיף', note: money(l.amount) }))]} />
              </Field>
            )}
            {units.length > 0 && (
              <Field label="יחידה">
                <Select label="יחידה" value={unit} onChange={setUnit} options={[{ id: '', name: 'כל הפרויקט' }, ...units.map((u) => ({ id: u.id, name: u.name }))]} />
              </Field>
            )}
            <Field label="אמצעי תשלום">
              <Select label="אמצעי תשלום" value={method} onChange={setMethod} options={['', 'העברה בנקאית', 'צ׳ק', 'כרטיס אשראי', 'הוראת קבע', 'מזומן', 'אחר'].map((m) => [m, m || 'לא צוין'])} />
            </Field>
          </div>
          {!paid && (
            <div>
              <label className="check">
                <input type="checkbox" checked={remind} onChange={(x) => setRemind(x.target.checked)} /> תזכורת בוואטסאפ עם הסכום, לפני שהכסף יורד
              </label>
              {remind && !due && <small className="muted">בחרו למעלה מתי יורד הכסף, והתזכורת תישלח לבד. </small>}
              {remind && due && (
                <div className="row" role="group" aria-label="מתי לשלוח">
                  {DAYS.map(([d, t]) => (
                    <label key={d} className="check">
                      <input type="checkbox" checked={days.includes(d)} onChange={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} /> {t}
                    </label>
                  ))}
                </div>
              )}
              {err('days') && (
                <small className="red" role="alert">
                  {errors.days}
                </small>
              )}
              {remind && !db.bud_settings[0]?.wa_enabled && <small className="muted">ההודעות יישלחו אחרי שתפעילו וואטסאפ במסך ההגדרות.</small>}
            </div>
          )}

          <div className="grid2">
            <Field label="הערות" wide>
              <textarea className="input" rows={2} value={notes} onChange={(x) => setNotes(x.target.value)} />
            </Field>
          </div>
          <div className="grid2">
            <Field label="חשבונית או קבלה" hint={e?.doc_path ? 'מצורף מסמך. קובץ חדש יחליף אותו.' : 'PDF או תמונה, עד 4MB'}>
              <FilePick label="חשבונית או קבלה" accept="application/pdf,image/jpeg,image/png,image/webp" file={file} onPick={setFile} />
            </Field>
            <Field label="או קישור למסמך" error={err('url')}>
              <input type="url" dir="ltr" className="input" placeholder="https://drive.google.com/…" value={url} onChange={(x) => setUrl(x.target.value)} />
            </Field>
          </div>
            </div>
          </details>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main" disabled={busy}>
            {busy ? 'שומר…' : e ? 'שמירת השינויים' : parts > 1 && !paid ? `הוספת ${parts} תשלומים` : 'הוספת ההוצאה'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function DocButton({ e }) {
  const { toast } = useStore()
  if (e.doc_url && !e.doc_path)
    return (
      <a className="icon" href={e.doc_url} target="_blank" rel="noopener noreferrer" aria-label="פתיחת המסמך">
        <FileText size={18} />
      </a>
    )
  if (!e.doc_path) return null
  const open = async () => {
    const w = window.open('', '_blank')
    if (w) w.opener = null
    try {
      const link = await docLink(e.doc_path)
      if (w) w.location.href = link
    } catch (x) {
      w?.close()
      toast(explain(x), { bad: true })
    }
  }
  return (
    <button className="icon" onClick={() => void open()} aria-label="פתיחת המסמך">
      <Paperclip size={18} />
    </button>
  )
}
