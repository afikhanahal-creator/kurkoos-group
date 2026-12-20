const nis = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 })
const nis2 = new Intl.NumberFormat('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/* the minus and the shekel sign stay glued to the number inside right-to-left text */
const wrap = (n, s) => `⁦${n < 0 ? '-' : ''}₪${s}⁩`
export const money = (n) => {
  const r = Math.round(n)
  return wrap(r, nis.format(Math.abs(r)))
}
export const moneyExact = (n) => wrap(n, (Number.isInteger(n) ? nis : nis2).format(Math.abs(n)))
export const pct = (n) => `${Math.round(n)}%`

/* business dates are Israel's, at every hour, as YYYY-MM-DD text */
export const israelToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
const utc = (d) => {
  const [y, m, dd] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, dd)
}
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 864e5)
export const addDays = (d, n) => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10)
/* same day next month; the 31st becomes the last day of a shorter month */
export const addMonths = (d, n) => {
  const [y, m, dd] = d.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(dd, last))).toISOString().slice(0, 10)
}
export const showDate = (d) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '')
export const monthName = (ym, long = false) =>
  new Intl.DateTimeFormat('he-IL', { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`))
export const relativeDay = (d, today) => {
  const n = daysBetween(today, d)
  if (n === 0) return 'היום'
  if (n === 1) return 'מחר'
  if (n === -1) return 'באיחור של יום'
  return n > 0 ? `בעוד ${n} ימים` : `באיחור של ${-n} ימים`
}
export const normalizePhone = (raw) => {
  const d = raw.replace(/\D/g, '')
  const full = d.startsWith('972') ? d : d.startsWith('0') ? `972${d.slice(1)}` : d
  return /^\d{11,15}$/.test(full) ? full : ''
}
