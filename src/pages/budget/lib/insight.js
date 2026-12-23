import { groupBy, sum } from './calc.js'
import { addDays, addMonths } from './format.js'
export const moneyDate = (e) => (e.status === 'paid' ? e.paid_date : e.due_date) ?? e.date
export const payments = (list) =>
  [...groupBy(list, (e) => [e.split_group ?? e.id, e.project_id, e.category_id, e.supplier_id, e.status, moneyDate(e)].join('|')).values()].map((parts) => {
    const e = parts[0]
    return {
      id: e.id,
      project: e.project_id,
      category: e.category_id,
      supplier: e.supplier_id,
      net: sum(parts, (x) => x.net),
      vat: sum(parts, (x) => x.vat),
      gross: sum(parts, (x) => x.gross),
      date: moneyDate(e),
      paid: e.status === 'paid',
      parts,
    }
  })
export const noFilter = { status: 'paid', project: null, category: null, supplier: null, from: '', to: '', min: null, max: null }

/* `except` leaves one filter out, so a breakdown still shows the options beside the chosen one */
export const matches = (f, value, except) => (p) =>
  (f.status === 'all' || p.paid === (f.status === 'paid')) &&
  (except === 'project' || !f.project || p.project === f.project) &&
  (except === 'category' || !f.category || p.category === f.category) &&
  (except === 'supplier' || f.supplier === null || (p.supplier ?? '') === f.supplier) &&
  (!f.from || p.date >= f.from) &&
  (!f.to || p.date <= f.to) &&
  (f.min === null || value(p) >= f.min) &&
  (f.max === null || value(p) <= f.max)

export const breakdown = (list, key, value) => [...groupBy(list, key)].map(([id, rows]) => ({ id, total: sum(rows, value), count: rows.length })).sort((a, b) => b.total - a.total)

/* every month from the first payment to the last, the empty ones too */
export function byMonth(list, value) {
  const found = new Map(breakdown(list, (p) => p.date.slice(0, 7), value).map((m) => [m.id, m.total])),
    keys = [...found.keys()].sort(),
    out = []
  for (let m = keys[0]; m && m <= keys[keys.length - 1]; m = addMonths(`${m}-01`, 1).slice(0, 7)) out.push({ month: m, total: found.get(m) ?? 0 })
  return out
}
export const order = {
  big: (v) => (a, b) => v(b) - v(a),
  small: (v) => (a, b) => v(a) - v(b),
  new: (v) => (a, b) => b.date.localeCompare(a.date) || v(b) - v(a),
  old: (v) => (a, b) => a.date.localeCompare(b.date) || v(b) - v(a),
}
export const monthEnd = (ym) => addDays(addMonths(`${ym}-01`, 1), -1)
export const periods = (today) => {
  const ym = today.slice(0, 7),
    back = (n) => addMonths(`${ym}-01`, -n),
    year = today.slice(0, 4)
  return [
    { name: 'כל הזמן', from: '', to: '' },
    { name: 'החודש', from: back(0), to: monthEnd(ym) },
    { name: 'חודש שעבר', from: back(1), to: addDays(back(0), -1) },
    { name: '3 חודשים', from: back(2), to: monthEnd(ym) },
    { name: 'השנה', from: `${year}-01-01`, to: `${year}-12-31` },
  ]
}
