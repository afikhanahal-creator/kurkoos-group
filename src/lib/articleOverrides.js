/* עריכות של כתבות מהאדמין, מעל קבצי הקוד (src/content). משותף לחמשת הטורים.
   עד 27.12.2026 "שמירה" בטאב התוכן כתבה למסד עותק מלא של כל הכתבות בטור, ומאותו רגע עדכון בקוד לא נראה באתר: העותק הישן דרס
   אותו אחרי הטעינה, וגוגל ראה טקסט אחד ב-HTML ואחר בעמוד. מאז נשמרים רק השדות ששונו באמת. */
import { OLD_COPIES } from './articleOldCopies.js'

const text = (v) => (typeof v === 'string' ? v.replace(/\r/g, '').trim() : JSON.stringify(v ?? '') || '')
/** A short fingerprint of a field's value (FNV-1a) */
export function print(v) {
  let h = 0x811c9dc5
  for (const c of text(v)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(36)
}
export function parseOverrides(raw) {
  if (!raw) return []
  try { const v = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(v) ? v : [] } catch { return [] }
}
/** The articles of the code with the admin's edits on top. A field that is only an old copy of the code's text is not an edit */
export function mergeOverrides(seed, raw) {
  const map = new Map(seed.map((a) => [a.slug, { ...a }]))
  for (const a of parseOverrides(raw)) {
    if (!a || !a.slug) continue
    const base = map.get(a.slug), old = base && OLD_COPIES[a.slug]
    map.set(a.slug, { ...base, ...(old ? Object.fromEntries(Object.entries(a).filter(([, v]) => !old.includes(print(v)))) : a), slug: a.slug })
  }
  return [...map.values()]
}
/** What to save: an article of the code keeps only the fields that differ from it; an article written in the admin is kept whole */
export function onlyChanges(list, seed) {
  const base = new Map(seed.map((a) => [a.slug, a]))
  return list.map((a) => {
    const b = base.get(a.slug)
    if (!b) return a
    const diff = Object.entries(a).filter(([k, v]) => k !== 'slug' && text(v) !== text(b[k]))
    return diff.length ? { slug: a.slug, ...Object.fromEntries(diff) } : null
  }).filter(Boolean)
}
