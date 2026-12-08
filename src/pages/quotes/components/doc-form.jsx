import { legalVatRate } from '../lib/model.js'
import { computeTotals, finalLabel, formatMoney } from '../lib/money.js'
import { LineEditor } from './line-editor.jsx'
import { Field, GrowingTextarea, NumberInput } from './ui.jsx'

export const VAT_OPTIONS = [
  { value: 'add', label: 'להוסיף מע״מ', hint: 'המע״מ מחושב ומתווסף לסכום' },
  { value: 'before', label: 'לפני מע״מ', hint: 'הסכום מוצג בלי מע״מ, והמסמך מציין זאת' },
  { value: 'none', label: 'ללא מע״מ', hint: 'המסמך לא מזכיר מע״מ' },
]

/**
 * VAT. The rate in force on the document's date comes from the tax rules table (legalVatRate). A document can carry
 * another rate (an old document, a special case), and then the form says so plainly, with a way back.
 */
export function VatPicker({ mode, rate, onChange, legal = null, fixedRate = false }) {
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
      {mode === 'add' &&
        (fixedRate ? (
          <p className="mt-3">
            שיעור המע״מ: <span className="num font-semibold">{rate}%</span>. נקבע לפי תאריך המסמך, מטבלת כללי המס של מערכת הכספים.
          </p>
        ) : (
          <>
            <label className="mt-3 flex items-center gap-3">
              <span className="font-semibold">שיעור המע״מ באחוזים</span>
              <span className="w-24">
                <NumberInput value={rate} onChange={(n) => onChange({ vatRate: Math.min(100, n ?? 0) })} />
              </span>
            </label>
            {legal !== null && rate !== legal && (
              <div role="alert" className="mt-3 rounded-lg border border-check-rule bg-check-bg px-4 py-3 text-check">
                <p className="font-semibold">
                  בתאריך המסמך שיעור המע״מ הוא <span className="num">{legal}%</span>, ובמסמך כתוב <span className="num">{rate}%</span>.
                </p>
                <button
                  type="button"
                  className="mt-1 min-h-11 font-bold underline underline-offset-4"
                  onClick={() => onChange({ vatRate: legal })}
                >
                  עדכון ל-<span className="num">{legal}%</span>
                </button>
              </div>
            )}
          </>
        ))}
    </fieldset>
  )
}

export function DocForm({ data, onChange }) {
  const set = (change) => onChange((d) => ({ ...d, ...change }))
  const totals = computeTotals(data)
  return (
    <div className="space-y-5">
      <section className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5" aria-label="פרטי המסמך">
        <Field label="שם הלקוח">
          <input
            className="input"
            autoComplete="off"
            maxLength={160}
            value={data.clientName}
            onChange={(e) => set({ clientName: e.target.value })}
          />
        </Field>
        <Field label="טלפון הלקוח">
          <input
            className="input text-left"
            dir="ltr"
            type="tel"
            autoComplete="off"
            maxLength={40}
            value={data.clientPhone}
            onChange={(e) => set({ clientPhone: e.target.value })}
          />
        </Field>
        <Field label="נושא העבודה">
          <input className="input" maxLength={240} value={data.subject} onChange={(e) => set({ subject: e.target.value })} />
        </Field>
        <Field label="כתובת הפרויקט">
          <input
            className="input"
            autoComplete="off"
            maxLength={240}
            value={data.projectAddress}
            onChange={(e) => set({ projectAddress: e.target.value })}
          />
        </Field>
        <Field label="כותרת המסמך">
          <input className="input" maxLength={120} value={data.title} onChange={(e) => set({ title: e.target.value })} />
        </Field>
        <Field label="תאריך">
          <input
            className="input"
            type="date"
            required
            value={data.date}
            onChange={(e) => e.target.value && set({ date: e.target.value })}
          />
        </Field>
      </section>

      <section aria-label="פירוט עבודות">
        <h2 className="mb-2 text-xl font-bold">פירוט העבודות</h2>
        <LineEditor lines={data.lines} onChange={(update) => onChange((d) => ({ ...d, lines: update(d.lines) }))} />
      </section>

      <section className="panel space-y-4 p-4 sm:p-5" aria-label="סיכום כספי">
        <VatPicker mode={data.vatMode} rate={data.vatRate} legal={legalVatRate(data.date)} onChange={set} />
        <dl className="space-y-1 border-t border-rule pt-4">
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
        <Field label="תנאי תשלום">
          <GrowingTextarea
            className="min-h-20"
            maxLength={4000}
            value={data.paymentTerms}
            onChange={(e) => set({ paymentTerms: e.target.value })}
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="size-6 accent-navy"
            checked={data.showSignature}
            onChange={(e) => set({ showSignature: e.target.checked })}
          />
          להציג מקום לחתימות בסוף המסמך
        </label>
      </section>
    </div>
  )
}
