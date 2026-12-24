import { ChevronDown } from 'lucide-react'
import { hasVatColumn, toggleVatColumn } from '../lib/model.js'
import { computeTotals, finalLabel, formatMoney } from '../lib/money.js'
import { LineEditor } from './LineEditor.jsx'
import { Field, GrowingTextarea, NumberInput } from './ui.jsx'

export const VAT_OPTIONS = [
  { value: 'add', label: 'להוסיף מע״מ', hint: 'המע״מ מחושב ומתווסף לסכום' },
  { value: 'before', label: 'לפני מע״מ', hint: 'הסכום מוצג בלי מע״מ, והמסמך מציין זאת' },
  { value: 'none', label: 'ללא מע״מ', hint: 'המסמך לא מזכיר מע״מ' },
]

export function VatPicker({ mode, rate, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">מע״מ</legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-ground p-1">
        {VAT_OPTIONS.map((o) => (
          <label
            key={o.value}
            className={`flex min-h-12 items-center justify-center rounded-lg px-1 text-center font-semibold has-focus-visible:outline-3 has-focus-visible:outline-steel ${mode === o.value ? 'bg-navy text-white' : 'hover:bg-white'}`}
          >
            <input type="radio" className="sr-only" name="vat" checked={mode === o.value} onChange={() => onChange({ vatMode: o.value })} />
            {o.label}
          </label>
        ))}
      </div>
      <p className="mt-1 text-[0.9375rem] text-soft">{VAT_OPTIONS.find((o) => o.value === mode)?.hint}</p>
      {mode === 'add' && (
        <label className="mt-3 flex items-center gap-3">
          <span className="font-semibold">שיעור המע״מ באחוזים</span>
          <span className="w-24">
            <NumberInput value={rate} onChange={(n) => onChange({ vatRate: Math.min(100, n ?? 0) })} />
          </span>
        </label>
      )}
    </fieldset>
  )
}

const AUDIENCE = [
  { internal: false, label: 'חיצוני', hint: 'מסמך מלא: לוגו, פרטי השולח, הנמען, הפרויקט, תנאי תשלום וחתימות.' },
  { internal: true, label: 'פנימי', hint: 'רק הצעת המחיר: העבודות, הסכומים וההערות. בלי לוגו, שולח, נמען, פרויקט, תנאי תשלום וחתימות.' },
]

function AudiencePicker({ internal, onChange }) {
  return (
    <fieldset data-audience className="panel p-4 @3xl:px-5 @3xl:py-3.5">
      <legend className="sr-only">סוג המסמך</legend>
      <div className="@3xl:flex @3xl:items-center @3xl:gap-5">
      <div className="grid shrink-0 grid-cols-2 @3xl:w-80 gap-1 rounded-xl bg-ground p-1">
        {AUDIENCE.map((o) => (
          <label
            key={o.label}
            className={`flex min-h-12 items-center justify-center rounded-lg text-lg font-semibold has-focus-visible:outline-3 has-focus-visible:outline-steel ${internal === o.internal ? 'bg-navy text-white' : 'hover:bg-white'}`}
          >
            <input type="radio" className="sr-only" name="audience" checked={internal === o.internal} onChange={() => onChange({ internal: o.internal })} />
            {o.label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-[0.9375rem] text-soft @3xl:mt-0">{AUDIENCE.find((o) => o.internal === internal).hint}</p>
      </div>
    </fieldset>
  )
}

/** number: the running number, null before the first save; undefined when the number may not be changed. */
export function DocForm({ data, number, onChange }) {
  const set = (change) => onChange((d) => ({ ...d, ...change }))
  const totals = computeTotals(data)
  const internal = data.internal === true
  const parties = (
    <>
        <Field label="שם הלקוח">
          <input className="input" autoComplete="off" maxLength={160} value={data.clientName} onChange={(e) => set({ clientName: e.target.value })} />
        </Field>
        <Field label="טלפון הלקוח">
          <input className="input text-left" dir="ltr" type="tel" autoComplete="off" maxLength={40} value={data.clientPhone} onChange={(e) => set({ clientPhone: e.target.value })} />
        </Field>
        <Field label="נושא העבודה">
          <input className="input" maxLength={240} value={data.subject} onChange={(e) => set({ subject: e.target.value })} />
        </Field>
        <Field label="כתובת הפרויקט">
          <input className="input" autoComplete="off" maxLength={240} value={data.projectAddress} onChange={(e) => set({ projectAddress: e.target.value })} />
        </Field>
    </>
  )
  return (
    <div className="@container space-y-5">
      <AudiencePicker internal={internal} onChange={set} />
      <section className={`panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 ${internal ? '' : '@3xl:grid-cols-3'}`} aria-label="פרטי המסמך">
        {!internal && parties}
        <Field label="כותרת המסמך">
          <input className="input" maxLength={120} value={data.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        {number !== undefined && (
          <Field label="מספר או שם ההצעה" hint={data.ref && number ? `אם מוחקים, חוזר המספר ${number}` : null}>
            <input className="input" autoComplete="off" maxLength={40} placeholder={number ? String(number) : 'לפי הסדר'} value={data.ref ?? ''} onChange={(e) => set({ ref: e.target.value })} />
          </Field>
        )}
        <Field label="תאריך">
          <input className="input" type="date" required value={data.date} onChange={(e) => e.target.value && set({ date: e.target.value })} />
        </Field>
        {internal && (
          <details className="group sm:col-span-2">
            <summary className="inline-flex min-h-11 items-center font-semibold text-steel">
              לקוח ופרויקט, לא מופיעים במסמך
              <ChevronDown className="ms-1 size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">{parties}</div>
          </details>
        )}
      </section>

      <section aria-label="פירוט עבודות">
        <h2 className="mb-2 text-xl font-bold text-navy">פירוט העבודות</h2>
        <LineEditor lines={data.lines} onChange={(update) => onChange((d) => ({ ...d, lines: update(d.lines) }))} />
      </section>

      <section className="panel space-y-4 p-4 sm:p-5 @3xl:grid @3xl:grid-cols-2 @3xl:items-center @3xl:gap-8 @3xl:space-y-0" aria-label="סיכום כספי">
        <div>
          <VatPicker mode={data.vatMode} rate={data.vatRate} onChange={(c) => set(c.vatMode ? { ...c, vatColumn: null } : c)} />
          <label className="mt-3 flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" className="size-6 shrink-0 accent-navy" checked={hasVatColumn(data)} onChange={() => onChange(toggleVatColumn)} />
            עמודות מע״מ: סכום המע״מ והמחיר כולל מע״מ בכל שורה
          </label>
        </div>
        <dl className="space-y-1 border-t border-rule pt-4 @3xl:border-0 @3xl:pt-0">
          {data.vatMode === 'add' && (
            <>
              <div className="flex justify-between">
                <dt>סה&quot;כ לפני מע&quot;מ</dt>
                <dd className="num">{formatMoney(totals.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  מע&quot;מ <span className="num">{data.vatRate}%</span>
                </dt>
                <dd className="num">{formatMoney(totals.vat)}</dd>
              </div>
            </>
          )}
          <div className="flex items-baseline justify-between text-xl font-bold text-navy">
            <dt>{finalLabel(data.vatMode)}</dt>
            <dd className="num text-2xl">{formatMoney(totals.total)}</dd>
          </div>
        </dl>
      </section>

      <section className="panel space-y-4 p-4 sm:p-5" aria-label="הערות ותנאים">
        <Field label="הערות">
          <GrowingTextarea className="min-h-20" maxLength={4000} value={data.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
        {!internal && (
          <>
        <Field label="תנאי תשלום">
          <GrowingTextarea className="min-h-20" maxLength={4000} value={data.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} />
        </Field>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input type="checkbox" className="size-6 accent-navy" checked={data.showSignature} onChange={(e) => set({ showSignature: e.target.checked })} />
          להציג מקום לחתימות בסוף המסמך
        </label>
          </>
        )}
      </section>
    </div>
  )
}
