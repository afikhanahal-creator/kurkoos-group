import { Check, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lineTotal, splitVat, vatRateFor } from '../lib/calc.js'
import { money } from '../lib/format.js'
import { REMIND_DAYS } from '../lib/notify.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { parseAmount } from './Ui.jsx'

/* one small change to one row, with a way back */
export function useQuick() {
  const { edit, toast } = useStore()
  return async (t, row, change, said) => {
    const keys = Object.keys(change)
    if (keys.every((k) => change[k] === row[k])) return
    const back = Object.fromEntries(keys.map((k) => [k, row[k]]))
    if (await edit(t, [row.id], change)) toast(said, { undo: () => void edit(t, [row.id], back, 'הוחזר') })
  }
}

/* a value that turns into its own field when it is clicked. Enter or leaving saves, Escape cancels */
export function Inline(p) {
  const { toast } = useStore(),
    [v, setV] = useState(null),
    box = useRef(null),
    open = useRef(false),
    back = useRef(false)
  useEffect(() => {
    if (v === null && back.current) {
      back.current = false
      box.current?.focus()
    }
  }, [v])
  const start = () => {
    open.current = true
    setV(p.kind === 'amount' ? (p.value ? String(p.value) : '') : (p.value ?? ''))
  }
  const end = (save, now = v) => {
    if (!open.current) return
    open.current = false
    setV(null)
    if (!save || now === null) return
    if (p.kind === 'amount') {
      const n = parseAmount(now.trim() || '0')
      if (n === null || n < (p.min ?? -Infinity) || n > (p.max ?? Infinity)) toast(`״${now}״ לא מתאים כאן, והערך לא השתנה.`, { bad: true })
      else if (n !== p.value) p.onSave(n)
      return
    }
    const t = now.trim()
    if (t === (p.value ?? '')) return
    if (!t && 'required' in p && p.required) toast('השדה הזה לא יכול להישאר ריק.', { bad: true })
    else p.onSave(t)
  }
  if (v === null)
    return (
      <button
        ref={box}
        type="button"
        className={`edit${p.kind === 'date' ? ' edit--date' : ''}${p.className ? ` ${p.className}` : ''}`}
        title={`עריכה: ${p.label}`}
        onClick={start}
      >
        <span>{p.show ?? (p.value || <span className="muted">{p.empty ?? 'הוספה'}</span>)}</span>
        <Pencil size={13} aria-hidden />
        <span className="sr"> עריכת {p.label}</span>
      </button>
    )
  const keys = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      back.current = true
      end(true)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      back.current = true
      end(false)
    }
  }
  const pop = (e) => {
    try {
      e.currentTarget.showPicker()
    } catch {
      /* the field itself is enough */
    }
  }
  if (p.kind === 'select') {
    const groups = [...new Set(p.options.map((o) => o.group ?? ''))],
      item = (o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      )
    return (
      <select
        className="input input--s inline"
        autoFocus
        aria-label={p.label}
        value={v}
        onFocus={pop}
        onKeyDown={(e) => {
          if (e.key === 'Escape') keys(e)
        }}
        onBlur={() => end(false)}
        onChange={(e) => {
          back.current = true
          end(true, e.target.value)
        }}
      >
        {p.none && <option value="">{p.none}</option>}
        {groups.map((g) =>
          g ? (
            <optgroup key={g} label={g}>
              {p.options.filter((o) => o.group === g).map(item)}
            </optgroup>
          ) : (
            p.options.filter((o) => !o.group).map(item)
          ),
        )}
      </select>
    )
  }
  return (
    <span className="inline__box">
      <input
        className={`input input--s inline${p.kind === 'amount' ? ' input--num' : ''}`}
        autoFocus
        type={p.kind === 'date' ? 'date' : 'text'}
        inputMode={p.kind === 'amount' ? 'decimal' : undefined}
        autoComplete="off"
        aria-label={p.label}
        value={v}
        onFocus={(e) => (p.kind === 'date' ? pop(e) : e.target.select())}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => end(true)}
        onKeyDown={keys}
      />
      {p.kind === 'date' && (
        <button type="button" className="icon" aria-label="שמירה" title="שמירה" onClick={() => end(true)}>
          <Check size={18} />
        </button>
      )}
    </span>
  )
}

/* ---------- an expense: each of the three amounts can be typed, and the other two follow ---------- */
export const withNet = (e, n) => splitVat(n, e.vat_rate ? 'excl' : 'exempt', e.vat_rate)
export const withGross = (e, n) => splitVat(n, e.vat_rate ? 'incl' : 'exempt', e.vat_rate)
export const withVat = (e, n) => ({ vat: n, gross: Math.round((e.net + n) * 100) / 100, vat_rate: e.net ? Math.round((n / e.net) * 10000) / 100 : 0 })
/* another year can mean another VAT rate */
export const withDate = (e, date) => ({ date, ...(e.vat_rate === vatRateFor(e.date) && vatRateFor(date) !== e.vat_rate ? splitVat(e.net, 'excl', vatRateFor(date)) : {}) })

export function ExpenseAmount({ e, of, show }) {
  const quick = useQuick(),
    label = of === 'net' ? 'סכום לפני מע״מ' : of === 'vat' ? 'מע״מ' : 'סה״כ כולל מע״מ',
    lim = Math.abs(e.net)
  return (
    <Inline
      kind="amount"
      className="num"
      label={label}
      value={e[of]}
      show={show}
      {...(of === 'vat' ? { min: e.net < 0 ? -lim : 0, max: e.net < 0 ? 0 : lim } : {})}
      onSave={(n) => void quick('bud_expenses', e, of === 'net' ? withNet(e, n) : of === 'vat' ? withVat(e, n) : withGross(e, n), 'הסכום עודכן')}
    />
  )
}
export function DueDate({ e, show }) {
  const quick = useQuick(),
    paid = e.status === 'paid'
  return paid ? (
    <Inline
      kind="date"
      label="תאריך התשלום"
      required
      value={e.paid_date ?? e.date}
      show={show}
      onSave={(d) => void quick('bud_expenses', e, { paid_date: d }, 'תאריך התשלום עודכן')}
    />
  ) : (
    <Inline
      kind="date"
      label="מתי יורד הכסף"
      empty="בלי תאריך"
      value={e.due_date}
      show={show}
      onSave={(d) =>
        void quick(
          'bud_expenses',
          e,
          d ? { due_date: d, ...(e.due_date ? {} : { wa_remind: true, remind_days: REMIND_DAYS }) } : { due_date: null, wa_remind: false },
          'מועד התשלום עודכן',
        )
      }
    />
  )
}

/* a category's budget. One plain line is edited in place; one that is built from several lines opens them */
export function PlanAmount({ project, r, onMany }) {
  const { db, add, del } = useStore(),
    quick = useQuick(),
    l = r.lines[0],
    show = r.planned ? money(r.planned) : 'הוספת תקציב'
  if (r.lines.length > 1 || l?.unit_id) {
    const units = new Map(db.bud_units.map((u) => [u.id, u]))
    return (
      <button type="button" className="edit num" title={`מורכב מ-${r.lines.length} סעיפים`} onClick={onMany}>
        <span>{money(r.lines.reduce((s, x) => s + lineTotal(x, units), 0))}</span>
        <Pencil size={13} aria-hidden />
        <span className="sr"> עריכת הסעיפים של {r.name}</span>
      </button>
    )
  }
  return (
    <Inline
      kind="amount"
      className="num"
      min={0}
      label={`התקציב של ${r.name}`}
      value={r.planned}
      show={show}
      onSave={(n) => {
        if (!l)
          void add(
            'bud_lines',
            [{ id: newId(), project_id: project.id, category_id: r.id, unit_id: null, supplier_id: null, amount: n, planned_date: null, notes: '', created_at: stamp() }],
            `התקציב של ${r.name} נשמר`,
          )
        else if (!n && !l.notes) void del('bud_lines', [l.id], `התקציב של ${r.name} הוסר`)
        else void quick('bud_lines', l, { amount: n }, `התקציב של ${r.name} עודכן`)
      }}
    />
  )
}
