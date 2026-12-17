import { addDays } from './format.js'

/* a date typed by a person: 5.3.26, 05/03/2026, 5-3 (this year) or 05032026. null = not a date */
export const parseDay = (s, today) => {
  const t = s.trim(),
    m = /^(\d{1,2})[./\-\s](\d{1,2})(?:[./\-\s](\d{4}|\d{2}))?$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(t)
  if (!m) return null
  const y = !m[3] ? today.slice(0, 4) : m[3].length === 2 ? `20${m[3]}` : m[3],
    d = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`,
    at = new Date(`${d}T00:00:00Z`)
  return +y >= 1990 && !Number.isNaN(+at) && at.toISOString().slice(0, 10) === d ? d : null
}
/* six weeks from the Sunday on or before the 1st: a month never changes the height of its window */
export const sixWeeks = (ym) => {
  const first = `${ym}-01`,
    start = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay())
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)))
}
