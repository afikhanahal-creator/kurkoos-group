import { UNITS } from './core.js'
/* Where a student stands, said with the same words on every screen (owner, 2026-12-28: "a student must never have to guess").
   The words come only from what really happened: a part that was finished, a question that was answered */
export const SHORT = ['לומדים', 'בשטח', 'מתרגלים', 'בודקים']
export const CLOSED_WHY = 'צוות התוכנית עוד לא פתח אותו'
/** One chapter: its state, the word for it, and what is missing. `at` is the part they are in, when this is the chapter of now */
export function stateOf(ch, at = null) {
  if (!ch) return { k: 'shut', t: 'סגור', why: CLOSED_WHY }
  /* finished, and the test says that it does not sit yet. It is still finished: nothing is taken back */
  if (ch.complete && ch.score !== null && ch.score !== undefined && ch.score < 60) return { k: 'again', t: 'הושלם, כדאי לחזור', why: `במבחן: ${ch.score}%` }
  if (ch.complete) return { k: 'done', t: 'הושלם', why: '' }
  const left = Math.max(0, (ch.questions || 0) - (ch.answered || 0)), quiz = left === 1 ? 'נשארה שאלה אחת במבחן' : `נשארו ${left} שאלות במבחן`
  if (ch.done === UNITS.length) return { k: at === null ? 'mid' : 'now', t: at === null ? 'באמצע' : 'אתם כאן', why: quiz }
  if (at !== null) return { k: 'now', t: 'אתם כאן', why: `חלק ${at + 1} מתוך ${UNITS.length}: ${UNITS[at][0]}` }
  return ch.done > 0 ? { k: 'mid', t: 'באמצע', why: `${ch.done} מתוך ${UNITS.length} חלקים הושלמו` } : { k: 'new', t: 'עוד לא התחיל', why: '' }
}
/** The four parts of a chapter: finished, the one of now, or still ahead */
export const partsState = (progress, n, at = null) => UNITS.map(([t, min], u) => ({ u, t, short: SHORT[u], min, k: progress?.units?.[`${n}-${u}`]?.d ? 'done' : at === u ? 'now' : 'new' }))
/** The last chapter that was finished, the one of now, and the one after it. For the home page */
export function around(order, sum, now) {
  const i = order.indexOf(now), done = order.filter((n) => sum.chapters.find((x) => x.n === n)?.complete)
  return { before: done.filter((n) => i < 0 || order.indexOf(n) < i).at(-1) ?? null, now: i < 0 ? null : now, after: i < 0 ? null : order[i + 1] ?? null }
}
