/* ============================================================
   סרטונים לסושיאל: כללי התזמון, בלי מסך ובלי רשת.

   הפרסום עצמו הוא של פונקציית השרת social, אותו תור שבו משתמש מנוע התוכן (supabase/functions/social/index.ts).
   סרטון הוא עד שתי שורות בתור:
     sv-<id>-<זמן>      הרילס: פייסבוק, אינסטגרם, טיקטוק ויוטיוב
     sv-<id>-<זמן>-g    גוגל עסקים. גוגל לא מקבלת סרטון בפוסט, ולכן יוצאים תמונת הקאבר, הכיתוב והקישור לכתבה
   post_id הוא sv:<id>, וכך השורות נמצאות שוב.
   ============================================================ */
import { NETS } from './core.js'

export const REELS = ['fb', 'ig', 'tt', 'yt']
export const PUB_NETS = { ...NETS, gmb: { name: 'גוגל עסקים', icon: 'location' } }
export const PUB_IDS = Object.keys(PUB_NETS)
const MIN = 60000

export const isFile = (u) => /^https:\/\/res\.cloudinary\.com\/hb7875r8\/video\/upload\/v\d+\/[\w./-]+\.mp4$/.test(u || '')
/** הפריים הראשון של הסרטון הוא הקאבר. לגוגל הוא יוצא ברוחב 4:3, כי שם תמונה לאורך נחתכת */
export const googleImage = (file) => file.replace('/video/upload/', '/video/upload/so_0,c_pad,w_1200,h_900,b_rgb:07293a,q_85/').replace(/\.mp4$/, '.jpg')

/** מה לא מתאים לריל בכל הרשתות, או '' */
export function reelProblem({ width, height, duration }) {
  if (!width || !height || !duration) return 'הקובץ לא נקרא כסרטון. צריך קובץ MP4'
  if (Math.abs(width / height - 9 / 16) > 0.02) return 'הסרטון לא לאורך (9:16), ולכן לא יעלה כריל'
  if (duration < 3 || duration > 90) return 'ריל בפייסבוק הוא בין 3 ל-90 שניות'
  return ''
}

/** אילו ערוצים מחוברים, לפי התשובה של social {a:'status'}: { fb: true, ... } */
export function connected(st) {
  const acc = (n) => (st?.accounts || []).some((a) => a.network === n && a.brand === 'kurkoos')
  const mc = (n) => !!st?.mc?.networks?.[n]
  return { fb: acc('facebook'), ig: acc('instagram') || mc('instagram'), tt: acc('tiktok') || mc('tiktok'), yt: mc('youtube'), gmb: acc('google') || mc('gmb') }
}
/** טיקטוק בחיבור ישיר לפני אישור: הסרטון מחכה כטיוטה באפליקציה */
export const tiktokDraft = (st) => (st?.accounts || []).some((a) => a.network === 'tiktok' && a.brand === 'kurkoos') && st.tiktokMode !== 'direct'

/** השורות לתור. base: מזהה של תזמון קיים שמשנים, או חדש */
export function queueItems(id, v, { nets, at, base }) {
  const key = base || `sv-${id}-${Date.now().toString(36)}`
  const row = { post_id: `sv:${id}`, label: v.title, title: v.title, at, brand: 'kurkoos', text_fb: v.caption, text_ig: v.caption, link: v.article || null }
  const reels = REELS.filter((n) => nets.includes(n))
  return [
    ...(reels.length ? [{ ...row, item_id: key, nets: reels, media_kind: 'video', media_url: v.file }] : []),
    ...(nets.includes('gmb') ? [{ ...row, item_id: `${key}-g`, nets: ['gmb'], media_kind: 'image', media_url: googleImage(v.file) }] : []),
  ]
}

const sent = (r, n) => !!r.results?.[n]?.id
/** מצב של ערוץ אחד בשורה: wait · handed (נמסר ל-Metricool ויעלה בזמן) · done · error */
export function netState(r, n, now = Date.now()) {
  const x = r.results?.[n]
  if (sent(r, n)) return x.via === 'metricool' && Date.parse(x.at) > now ? 'handed' : 'done'
  if (x?.error) return 'error'
  return r.status === 'error' || r.status === 'partial' ? 'error' : 'wait'
}
/** אפשר לשנות או לבטל רק כל עוד שום ערוץ לא יצא ולא נמסר. שמירה חוזרת של שורה שיצאה בחלקה הייתה מפרסמת פעמיים */
export const canEdit = (rows) => rows.length > 0 && rows.every((r) => ['queued', 'error'].includes(r.status) && !r.nets.some((n) => sent(r, n)))

/** התזמון האחרון של כל סרטון: { videoId: { base, at, rows, nets: [{ net, state, error }], edit, failed } }.
    תזמון שבוטל לא מוצג */
export function plans(items, now = Date.now()) {
  const by = {}
  for (const r of items || []) {
    if (!String(r.post_id || '').startsWith('sv:') || r.status === 'cancelled') continue
    const id = r.post_id.slice(3), base = r.item_id.replace(/-g$/, '')
    const g = ((by[id] = by[id] || {})[base] = by[id][base] || { base, at: r.at, rows: [] })
    g.rows.push(r)
    if (r.at > g.at) g.at = r.at
  }
  const out = {}
  for (const [id, groups] of Object.entries(by)) {
    const g = Object.values(groups).sort((a, b) => (a.at < b.at ? 1 : -1))[0]
    const nets = PUB_IDS.flatMap((n) => g.rows.filter((r) => r.nets.includes(n)).map((r) => ({ net: n, state: netState(r, n, now), error: r.results?.[n]?.error || (netState(r, n, now) === 'error' ? r.last_error : '') || '' })))
    out[id] = { ...g, nets, edit: canEdit(g.rows), failed: nets.filter((x) => x.state === 'error') }
  }
  return out
}
/** תזמון שעוד לא הסתיים: משהו מחכה, נמסר ועוד לא עלה, או נכשל */
export const pending = (p) => !!p && p.nets.some((x) => x.state !== 'done')

/** מה חסר לפני שמתזמנים, או '' */
export function scheduleProblem({ nets, at, caption, now = Date.now() }) {
  if (!nets.length) return 'בוחרים לפחות ערוץ אחד'
  if (!at) return 'חסרים תאריך ושעה'
  if (Date.parse(at) < now - 2 * MIN) return 'השעה הזאת כבר עברה'
  if (!String(caption || '').trim()) return 'חסר כיתוב. כותבים אותו בחלון "כיתוב"'
  if (caption.length > 2200 && nets.some((n) => n !== 'fb')) return 'הכיתוב ארוך מ-2,200 תווים, ואינסטגרם לא תקבל אותו'
  return ''
}
