import { CircleAlert, CircleCheck, Image as ImageIcon } from 'lucide-react'
import { formatMoney, formatNumber, lineTotal, sameMoney, sumLines } from '../lib/money.js'
import { Button } from './ui.jsx'

/** What changed in the numbers since the rows were approved against the photo. */
export function changesSince(approved, lines) {
  const now = new Map(lines.map((l) => [l.id, l]))
  const before = new Set(approved.map((l) => l.id))
  const price = (n) => (n === null ? 'בלי מחיר' : formatMoney(n))
  const qty = (n) => (n === null ? 'בלי כמות' : formatNumber(n, 3))
  return [
    ...approved.flatMap((was) => {
      const is = now.get(was.id)
      if (!is || (is.kind !== 'item' && was.price !== null)) return was.price === null ? [] : [{ id: was.id, text: was.text, change: `השורה הוסרה (${price(was.price)})` }]
      const parts = []
      if (is.price !== was.price) parts.push(`מחיר ${price(is.price)}, בכתב היד ${price(was.price)}`)
      if (is.qty !== was.qty) parts.push(`כמות ${qty(is.qty)}, בכתב היד ${qty(was.qty)}`)
      return parts.length ? [{ id: was.id, text: is.text, change: parts.join('. ') }] : []
    }),
    ...lines.filter((l) => !before.has(l.id) && lineTotal(l) !== null).map((l) => ({ id: l.id, text: l.text, change: `שורה שלא הייתה בכתב היד (${price(lineTotal(l))})` })),
  ]
}

/** Stays at the top of the editor of a document that came from handwriting, and compares on every key press. */
export function HandwritingCheck({ scan, lines, onPhotos, sticky = true }) {
  const checked = scan.pages.map((p) => p.review?.checked).find(Boolean)
  const written = checked ? checked.written : (scan.pages.map((p) => p.review?.documentTotal).find((t) => t !== null && t !== undefined) ?? null)
  const sum = sumLines(lines)
  const changes = checked ? changesSince(checked.lines, lines) : []
  const same = (written === null || sameMoney(sum, written)) && !changes.length
  return (
    <div data-check className={`${sticky ? 'sticky top-[4.25rem] z-10 mb-4 p-3 shadow-sm' : 'mb-3 shrink-0 px-3 py-2'} rounded-xl border-2 ${same ? 'border-good/40 bg-[#f2f8f5]' : 'border-check-rule bg-check-bg'}`}>
      <div className="flex items-center gap-2">
        {same ? <CircleCheck className="size-6 shrink-0 text-good" aria-hidden /> : <CircleAlert className="size-6 shrink-0 text-check" aria-hidden />}
        <p role="status" className={`min-w-0 flex-1 font-semibold ${same ? 'text-good' : 'text-check'}`}>
          {written !== null && !sameMoney(sum, written) ? (
            <>
              הסכום במסמך <span className="num">{formatMoney(sum)}</span>, ובכתב היד <span className="num">{formatMoney(written)}</span>
            </>
          ) : changes.length ? (
            'יש מספרים ששונו מאז הבדיקה מול הצילום'
          ) : written !== null ? (
            <>
              זהה לכתב היד: <span className="num">{formatMoney(written)}</span>
            </>
          ) : (
            'המספרים כפי שנבדקו מול הצילום'
          )}
        </p>
        {onPhotos && (
          <Button variant="quiet" onClick={onPhotos}>
            <ImageIcon className="size-5" aria-hidden />
            הצילום
          </Button>
        )}
      </div>
      {changes.length > 0 && (
        <details className="text-[0.9375rem]">
          <summary className="inline-flex min-h-11 items-center font-semibold text-check underline underline-offset-4">{changes.length === 1 ? 'מה השתנה' : `${changes.length} שינויים`}</summary>
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {changes.map((c) => (
              <li key={c.id}>
                <b>{c.text || 'שורה בלי תיאור'}</b>: {c.change}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
