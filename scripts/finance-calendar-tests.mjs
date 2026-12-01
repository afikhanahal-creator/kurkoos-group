// The calendar: every date rule of the finance system, at every hour around every month change of a year, the year change
// and both daylight-saving changes. Run: node scripts/finance-calendar-tests.mjs
// Why: on 2026-12-01 a nightly mail said that suppliers who issue on the 10th "had not arrived this month", the e2e suite
// failed because its documents were dated "a few days back" (last month), and "today" was UTC in ~20 places (between
// midnight and 2–3 am Israel time, yesterday; on the 1st, last month). The clock here is faked, so the rules are asked at
// those hours directly.
import assert from 'node:assert/strict'

const RealDate = Date
let NOW = RealDate.now()
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(NOW) }
  static now() { return NOW }
}
globalThis.Date = FakeDate

const F = await import('../src/pages/finance/format.js')
const R = await import('../src/pages/finance/recurring.js')
const { Q } = await import('../src/pages/finance/queues.js')
const { fixtureDay } = await import('./finance-e2e/fixture-day.mjs')

const truth = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new RealDate(ms))
const nextDay = (iso) => { const d = new RealDate(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) }

// every hour from 30 hours before to 30 hours after each month change of 2027 (and Jan 1 2027), plus both DST days
const instants = []
for (let y = 2026; y <= 2027; y++) for (let m = 0; m < 12; m++) {
  if (y === 2026 && m < 11) continue
  const edge = RealDate.UTC(y, m + 1, 1) // the change, in UTC
  for (let h = -30; h <= 30; h++) instants.push(edge + h * 3600_000)
}
for (const day of ['2027-03-26', '2027-10-31']) for (let h = -6; h <= 30; h++) instants.push(RealDate.parse(`${day}T00:00:00Z`) + h * 3600_000)

let checks = 0
const fail = []
const check = (cond, what) => { checks++; if (!cond && fail.length < 15) fail.push(what) }
for (const t of instants) {
  NOW = t
  const at = new RealDate(t).toISOString().slice(0, 16)
  const today = truth(t); const month = today.slice(0, 7)
  check(F.israelToday() === today, `${at}: today ${F.israelToday()} ≠ ${today}`)
  check(F.thisMonth() === month, `${at}: this month ${F.thisMonth()} ≠ ${month}`)
  for (const kind of ['monthly', 'bimonthly']) {
    const cur = F.reportPeriod(kind, 0); const prev = F.reportPeriod(kind, -1)
    check(cur.from <= today && today <= cur.to, `${at}: ${kind} period ${cur.from}..${cur.to} misses ${today}`)
    check(nextDay(prev.to) === cur.from, `${at}: ${kind} periods not back to back (${prev.to} / ${cur.from})`)
  }
  check(F.shiftMonth(F.shiftMonth(month, 1), -1) === month, `${at}: shiftMonth round trip`)
  // a supplier that issues on day D every month is never late before D + 3, and late after (when nothing came)
  const dd = Number(today.slice(8, 10))
  for (const D of [1, 10, 28]) {
    const dates = [1, 2, 3, 4].map((n) => `${F.shiftMonth(month, -n)}-${String(D).padStart(2, '0')}`)
    const st = R.monthState(R.firstsOf(dates), R.israelDay()).state
    check(dd <= D + 3 ? st === 'waiting' : st === 'late', `${at}: supplier of the ${D}th on ${today} is ${st}`)
    check(R.monthState(R.firstsOf([...dates, `${month}-${String(Math.min(D, dd)).padStart(2, '0')}`]), R.israelDay()).state === 'arrived', `${at}: arrived this month not seen`)
  }
  // the e2e fixtures: inside this month and never in the future
  for (const n of [0, 1, 3, 6]) { const f = fixtureDay(n); check(f.slice(0, 7) === month && f <= today, `${at}: fixture ${n} days back = ${f}`) }
  check(F.israelToday(new RealDate(t - 3600_000).toISOString()) === truth(t - 3600_000), `${at}: a stored timestamp read in Israel time`)
  // a document without a printed date belongs to the Israel day its mail arrived
  check(F.docDate({ email_date: new RealDate(t).toISOString() }) === today, `${at}: a mail that arrived now is dated ${F.docDate({ email_date: new RealDate(t).toISOString() })}, not ${today}`)
  check(Q.fresh({ status: 'review', created_at: new RealDate(t - 3600_000).toISOString() }), `${at}: an hour-old document is new`)
}
globalThis.Date = RealDate
if (fail.length) { console.error(fail.join('\n')); console.error(`${fail.length} failed of ${checks}`); process.exit(1) }
console.log(`ok ${checks} checks at ${instants.length} hours (every month change, the year change, both DST days)`)
