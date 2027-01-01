/* "התצוגה שלי": the font, the size and the feel each person chose, in the admin and in Kurkoos Academy.
   Almoni is a small font: at the same number the others look bigger and wider, so each has its own scale and the text keeps the same visual size */
export const FONTS = [
  { id: 'almoni', name: 'Almoni', note: 'פונט המותג', stack: "'Almoni', 'Assistant', Arial, sans-serif", scale: 1 },
  { id: 'rubik', name: 'Rubik', note: 'עגול ונעים', stack: "'UI Rubik', 'Almoni', Arial, sans-serif", scale: 0.88 },
  { id: 'heebo', name: 'Heebo', note: 'נקי ומודרני', stack: "'UI Heebo', 'Almoni', Arial, sans-serif", scale: 0.9 },
  /* NBM Panda came with one weight, Black. Titles, buttons and bold words are in it, and running text stays in Almoni (ui-fonts.css) until the lighter files arrive. `bold`: the sample shows the weight that exists */
  { id: 'panda', name: 'Panda', note: 'כותרות עבות וצרות, והטקסט ב-Almoni', stack: "'UI Panda', 'Almoni', Arial, sans-serif", scale: 1, bold: true },
  { id: 'arial', name: 'Arial', note: 'מוכר ופשוט', stack: 'Arial, "Arial Hebrew", "Helvetica Neue", sans-serif', scale: 0.9 },
]
export const SIZES = [['s', 'קטן', 0.92], ['m', 'רגיל', 1], ['l', 'גדול', 1.12], ['xl', 'גדול מאוד', 1.25]]
export const THEMES = [['light', 'בהיר'], ['dark', 'כהה'], ['auto', 'לפי המכשיר']]
export const PLAIN = { font: 'almoni', size: 'm', space: 'normal', theme: 'light', calm: false }
/** Only known choices pass, whatever was saved. Missing ones stay missing, so a default can fill them */
export function cleanLook(v) {
  const o = v && typeof v === 'object' ? v : {}, out = {}
  if (FONTS.some((f) => f.id === o.font)) out.font = o.font
  if (SIZES.some((s) => s[0] === o.size)) out.size = o.size
  if (['normal', 'wide'].includes(o.space)) out.space = o.space
  if (THEMES.some((t) => t[0] === o.theme)) out.theme = o.theme
  if (typeof o.calm === 'boolean') out.calm = o.calm
  return out
}
export const fontOf = (id) => FONTS.find((f) => f.id === id) || FONTS[0]
export const scaleOf = (look) => fontOf(look.font).scale * (SIZES.find((s) => s[0] === look.size)?.[2] || 1)
const KEY = 'kc-look-'
export const readLook = (who) => { try { return cleanLook(JSON.parse(localStorage.getItem(KEY + who))) } catch { return {} } }
export const keepLook = (who, look) => { try { localStorage.setItem(KEY + who, JSON.stringify(look)) } catch { /* private window */ } }
/** Sizes are in rem, so one number on the page scales everything. Returns the way back */
export function scalePage(look) { const el = document.documentElement, was = el.style.fontSize; el.style.fontSize = `${Math.round(scaleOf(look) * 1000) / 10}%`; return () => { el.style.fontSize = was } }
