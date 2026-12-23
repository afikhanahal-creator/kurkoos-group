// A receipt that arrived by email but has no date printed on it (owner, 2026-12-20: Meta's receipt said "Billing period
// Dec 14-17, 2026" and nothing else, and the document waited with "required field missing"): its date comes from the
// email itself. First a date written in the email's body or the reading's notes (the latest one that is not after the
// email was sent, e.g. the end of the billing period), else the day the email was sent, in Israel time. Pure, tested in
// scripts/finance-emaildate-tests.mjs. Never in the future, never more than 400 days before the email.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  'ינואר': 1, 'פברואר': 2, 'מרץ': 3, 'מרס': 3, 'אפריל': 4, 'מאי': 5, 'יוני': 6, 'יולי': 7, 'אוגוסט': 8, 'ספטמבר': 9, 'אוקטובר': 10, 'נובמבר': 11, 'דצמבר': 12 }
const IL_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' })
const iso = (y, m, d) => {
  if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : null
}

/** the day an email was sent, in Israel: "2026-12-18" (from an ISO string, an RFC 2822 date or a Date), else null */
export function emailDay(emailDate) {
  if (!emailDate) return null
  const t = emailDate instanceof Date ? emailDate : new Date(emailDate)
  return Number.isNaN(t.getTime()) ? null : IL_DAY.format(t)
}

/** every date written in a text → ["2026-12-14", "2026-12-17", …] (Dec 14-17, 2026 · 17 Dec 2026 · 17/12/2026 · 2026-12-17 · 17 בדצמבר 2026) */
export function datesIn(text) {
  const s = String(text || '')
  const out = []
  const mon = (w) => MONTHS[String(w || '').toLowerCase().replace(/\.$/, '')] || MONTHS[String(w || '').toLowerCase().slice(0, 3)]
  // 2026-12-17
  for (const m of s.matchAll(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g)) out.push(iso(+m[1], +m[2], +m[3]))
  // 17/12/2026, 17.12.2026, 17.12.26 (Israeli order: day first)
  for (const m of s.matchAll(/\b(\d{1,2})[./](\d{1,2})[./](20\d\d|\d\d)\b/g)) out.push(iso(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]))
  // Dec 14-17, 2026 · Dec 17, 2026 · December 17 2026
  for (const m of s.matchAll(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?,?\s+(20\d\d)\b/g)) {
    const mm = mon(m[1]); if (!mm) continue
    out.push(iso(+m[4], mm, +m[2])); if (m[3]) out.push(iso(+m[4], mm, +m[3]))
  }
  // 17 Dec 2026 · 17 בדצמבר 2026
  for (const m of s.matchAll(/(?:^|[^\d])(\d{1,2})\s+ב?([A-Za-z]{3,9}|[\u05d0-\u05ea]{3,8})\.?,?\s+(20\d\d)\b/g)) {
    const mm = mon(m[2]); if (mm) out.push(iso(+m[3], mm, +m[1]))
  }
  return [...new Set(out.filter(Boolean))].sort()
}

/**
 * The date for a document that has none printed → { date, source: 'email_body' | 'email_sent', reason } | null.
 *   text      — the email's body and the reading's notes
 *   emailDate — when the email was sent
 */
export function dateFromEmail({ text = '', emailDate = null } = {}) {
  const sent = emailDay(emailDate)
  const floor = sent ? new Date(Date.parse(sent) - 400 * 86400_000).toISOString().slice(0, 10) : '2000-01-01'
  const inBody = datesIn(text).filter((d) => (!sent || d <= sent) && d >= floor)
  if (inBody.length) {
    const date = inBody[inBody.length - 1]
    return { date, source: 'email_body', reason: `התאריך לא מודפס על המסמך; נלקח מגוף המייל (${date.split('-').reverse().join('.')})` }
  }
  if (sent) return { date: sent, source: 'email_sent', reason: `התאריך לא מודפס על המסמך; נלקח מהיום שבו המייל נשלח (${sent.split('-').reverse().join('.')})` }
  return null
}
