import { isOpen, sum } from './calc.js'
import { addDays } from './format.js'

/* This week's money, Sunday to Saturday, VAT included: what already left the bank, and what still has to leave by Saturday.
   A payment that is late still has to leave, so it counts here whatever week it belonged to. */
export function weekOf(expenses, today) {
  const from = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay()),
    to = addDays(from, 6),
    gross = (e) => e.gross,
    toPay = expenses.filter((e) => isOpen(e) && e.due_date && e.due_date <= to).sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : b.gross - a.gross)),
    late = toPay.filter((e) => e.due_date < today),
    paid = expenses.filter((e) => e.status === 'paid' && e.approval !== 'cancelled' && (e.paid_date ?? e.date) >= from && (e.paid_date ?? e.date) <= to)
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i)
    return { day, now: day === today, past: day < today, due: sum(toPay.filter((e) => e.due_date === day), gross), paid: sum(paid.filter((e) => (e.paid_date ?? e.date) === day), gross) }
  })
  const next = toPay.length ? null : (expenses.filter((e) => isOpen(e) && e.due_date > to).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0] ?? null)
  return { from, to, days, toPay, due: sum(toPay, gross), late: sum(late, gross), lateCount: late.length, paid: sum(paid, gross), next }
}
