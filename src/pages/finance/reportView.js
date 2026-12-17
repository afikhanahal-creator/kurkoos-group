/* How the accountant report's list is read (pure, tested in scripts/finance-reportview-tests.mjs). Owner, 2026-12-13:
   "the date should be much clearer, and more filters like the suppliers screen, easy and accessible to pick". */
import { HE_MONTHS } from './format.js'

export const ORDERS = {
  'date-desc': 'תאריך: מהחדש לישן',
  'date-asc': 'תאריך: מהישן לחדש',
  'total-desc': 'סכום: מהגבוה לנמוך',
  'total-asc': 'סכום: מהנמוך לגבוה',
  'supplier-asc': 'ספק: א עד ת',
}
const dayOf = (l) => l.date || (l.period ? `${l.period}-01` : '')
const collator = typeof Intl !== 'undefined' ? new Intl.Collator('he', { sensitivity: 'base', numeric: true }) : null
const bySupplier = (a, b) => (collator ? collator.compare(String(a.supplier || ''), String(b.supplier || '')) : String(a.supplier || '').localeCompare(String(b.supplier || '')))
// a sum in shekels for ordering: a foreign-currency or missing sum sorts last whichever way
const ilsOf = (l) => (l.total === null || l.total === undefined || (l.cur && l.cur !== 'ILS') ? null : Number(l.total))

export function orderLines(lines, order = 'date-desc') {
  const [key, dir] = String(order).split('-'); const d = dir === 'asc' ? 1 : -1
  return [...lines].sort((a, b) => {
    if (key === 'supplier') return bySupplier(a, b) || String(dayOf(b)).localeCompare(String(dayOf(a)))
    if (key === 'total') {
      const x = ilsOf(a); const y = ilsOf(b)
      if (x === null || y === null) return (x === null) - (y === null) || bySupplier(a, b)
      return (x - y) * d || bySupplier(a, b)
    }
    const x = dayOf(a); const y = dayOf(b)
    if (!x || !y) return (!x) - (!y) || bySupplier(a, b)   // a document with no date goes last
    return x.localeCompare(y) * d || bySupplier(a, b)
  })
}

/* the list in months, for the date orders: { key: 'YYYY-MM' | '', label, count, total (shekels, counted only), lines } */
export function monthGroups(lines) {
  const out = []
  for (const l of lines) {
    const k = dayOf(l).slice(0, 7)
    let g = out[out.length - 1]
    if (!g || g.key !== k) { g = { key: k, label: k ? `${HE_MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}` : 'בלי תאריך', count: 0, total: 0, lines: [] }; out.push(g) }
    g.lines.push(l); g.count++
    if (l.counted !== false && (!l.cur || l.cur === 'ILS') && l.total !== null && l.total !== undefined) g.total += Number(l.total) || 0
  }
  return out
}

/* the date tile: the day large, the month and the year under it, the weekday for the screen reader */
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export function dateParts(d) {
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(String(d))) return null
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number)
  const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay()
  return { day: String(day), month: HE_MONTHS[m - 1], short: `${HE_MONTHS[m - 1].slice(0, 3)}׳`, year: String(y), weekday: `יום ${DAYS[wd]}`, full: `יום ${DAYS[wd]}, ${day} ב${HE_MONTHS[m - 1]} ${y}` }
}

/* how many of each, for the chips: counts over the lines before that filter */
export function countBy(lines, key) {
  const m = new Map()
  for (const l of lines) m.set(l[key], (m.get(l[key]) || 0) + 1)
  return m
}
