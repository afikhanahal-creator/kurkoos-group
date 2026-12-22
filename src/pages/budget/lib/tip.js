import { money, pct } from './format.js'

/* the colour of a part that is drawn in stripes on its bar */
export const stripes = (c) => `repeating-linear-gradient(135deg, ${c} 0 3px, color-mix(in srgb, ${c}, #fff 55%) 3px 6px)`
/* the rows of the card over a money bar: paid, committed, what is left or over, and the budget they are part of */
export const moneyRows = ({ paid, pending, budget, c = ['var(--navy)', '#8fb6c8'] }) => {
  const left = budget - paid - pending,
    of = (n) => (budget > 0 ? pct((n / budget) * 100) : '')
  return [
    { k: 'paid', t: 'שולם', n: money(paid), sub: of(paid), c: c[0] },
    Math.abs(pending) > 0.5 && { k: 'open', t: 'מחויב, עוד לא שולם', n: money(pending), sub: of(pending), c: c[1] },
    budget > 0 && (left < -0.5 ? { k: 'over', t: 'חריגה מהתקציב', n: money(-left), sub: of(-left), c: 'var(--red)' } : { k: 'free', t: 'נשאר', n: money(left), sub: of(left), c: '#e2e6ec' }),
    budget > 0 && { k: 'sum', t: 'תקציב', n: money(budget), sum: true },
  ]
}
