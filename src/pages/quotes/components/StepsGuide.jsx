import { Check, X } from 'lucide-react'
import { lineTotal } from '../lib/money.js'

/** What is still missing before the document is ready to send, in the words the person sees on the screen. */
export function missingOf(data) {
  const missing = []
  if (!data.internal && !(data.clientName ?? "").trim()) missing.push('שם הלקוח')
  if (!data.lines.some((l) => l.kind === 'item' && (l.text ?? "").trim() && lineTotal(l))) missing.push('עבודה עם מחיר')
  return missing
}

function Step({ n, state, title, children }) {
  return (
    <li className={`flex min-w-0 flex-1 gap-3 rounded-xl p-3 ${state === 'now' ? 'q-step-on bg-white' : ''}`} aria-current={state === 'now' ? 'step' : undefined}>
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${state === 'done' ? 'q-done-pop bg-good text-white' : state === 'now' ? 'bg-navy text-white' : 'border border-rule bg-white text-soft'}`}
      >
        {state === 'done' ? <Check className="size-4" strokeWidth={3} aria-label="הושלם" /> : n}
      </span>
      <span className="min-w-0">
        <span className={`block font-semibold ${state === 'later' ? 'text-soft' : 'text-navy'}`}>{title}</span>
        <span className="block text-[0.9375rem] text-soft">{children}</span>
      </span>
    </li>
  )
}

/** Three steps from an empty page to a document in the customer's hands. Shown while a new document is being built. */
export function StepsGuide({ data, sent, onFlip, onClose, action }) {
  const missing = missingOf(data)
  const filled = missing.length === 0
  const kind = data.internal ? 'פנימי' : 'חיצוני'
  return (
    <section aria-label="השלבים" data-guide className="q-fade @container mb-4 rounded-2xl border border-[#cfdde5] bg-[#eef4f7] p-2">
      <div className="flex items-start gap-1">
        <ol className="flex min-w-0 flex-1 flex-col gap-1 @2xl:flex-row">
          <Step n={1} state="done" title={`מסמך ${kind}`}>
            <button type="button" className="inline-flex min-h-8 items-center font-semibold text-steel hover:underline" onClick={onFlip}>
              להחליף ל{data.internal ? 'חיצוני' : 'פנימי'}
            </button>
          </Step>
          <Step n={2} state={filled ? 'done' : 'now'} title="עבודות ומחירים">
            {filled ? 'הכול מוכן.' : `לוחצים על המסמך וממלאים. חסר: ${missing.join(' ו')}.`}
          </Step>
          <Step n={3} state={sent ? 'done' : filled ? 'now' : 'later'} title={data.internal ? 'הורדה' : 'שליחה ללקוח'}>
            {sent ? 'נשלח.' : filled ? 'PDF, Word או קישור.' : 'אחרי שממלאים.'}
          </Step>
        </ol>
        <button type="button" onClick={onClose} aria-label="הסתרת השלבים" className="grid size-10 shrink-0 place-items-center rounded-lg text-soft hover:bg-white hover:text-ink">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {filled && !sent && <div className="q-fade px-3 pt-1 pb-2 [&_button]:w-full">{action}</div>}
    </section>
  )
}
