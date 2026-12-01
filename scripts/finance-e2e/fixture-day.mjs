// Israel's today. The recent fixtures stay inside the current month: dated "a few days back" from the 1st, they used to
// land in the month before, and every scenario that reads "this month" failed in the first days of a month. The 150-day
// old one is old on purpose. Never in the future either. (finance-calendar-tests checks this for every day of the year.)
export const fixtureDay = (daysAgo, now = new Date(), { clamp = true } = {}) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now)
  const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - daysAgo)
  const day = d.toISOString().slice(0, 10)
  return clamp && daysAgo < 30 && day < `${today.slice(0, 7)}-01` ? `${today.slice(0, 7)}-01` : day
}
