/* ============================================================
   סרטונים לסושיאל: כללי התזמון, בלי מסך ובלי רשת.

   הפרסום עצמו הוא של פונקציית השרת social, אותו תור שבו משתמש מנוע התוכן (supabase/functions/social/index.ts).
   סרטון הוא עד שתי שורות בתור:
     sv-<id>-<זמן>      הרילס: פייסבוק, אינסטגרם, טיקטוק ויוטיוב
     sv-<id>-<זמן>-g    גוגל עסקים. גוגל לא מקבלת סרטון בפוסט, ולכן יוצאים תמונת הקאבר, הכיתוב והקישור לכתבה
   post_id הוא sv:<id>, וכך השורות נמצאות שוב.
   ============================================================ */
import { NETS, isoToIsrael, israelToIso } from './core.js'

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

/* ---------- טיקטוק ויוטיוב בלי מפתח API ----------
   כשאין בשרת מפתח של Metricool, משימה מתוזמנת של Claude מוסרת את הסרטונים ל-Metricool דרך החיבור החינמי שלו, פעמיים ביום
   (docs/engine/tiktok-bridge.md). היא רושמת בשורה results.tt או results.yt עם via: 'metricool', ולכן פונקציית השרת לא שולחת אותו שוב */
export const BRIDGE_RUNS = ['08:07', '18:07']       // שעון ישראל
const BRIDGE_SPARE = 60 * MIN                       // המשימה יכולה להתחיל באיחור, והמסירה עצמה לוקחת זמן
/** הערוצים שיוצאים במסלול הזה: ['tt', 'yt'], או רשימה ריקה כשיש להם דרך ישירה */
export const bridged = (st) => (!st ? [] : [['tt', 'tiktok'], ['yt', 'youtube']]
  .filter(([, n]) => !st.mc?.networks?.[n] && !(st.accounts || []).some((a) => a.network === n && a.brand === 'kurkoos')).map(([id]) => id))
/** המסירה הקרובה אחרי now */
export function nextBridge(now = Date.now()) {
  const today = isoToIsrael(new Date(now).toISOString()).slice(0, 10)
  return [today, addDays(today, 1)].flatMap((d) => BRIDGE_RUNS.map((t) => Date.parse(israelToIso(`${d}T${t}`)))).find((t) => t > now)
}
/** למה המועד מוקדם מדי למסירה, או '' */
export function bridgeProblem(nets, at, now = Date.now()) {
  const names = nets.map((n) => `ל${NETS[n].name}`).join(' ו')
  const run = nextBridge(now)
  if (Date.parse(at) >= run + BRIDGE_SPARE) return ''
  const t = isoToIsrael(new Date(run + BRIDGE_SPARE).toISOString())
  return `${names} המועד המוקדם ביותר הוא ${t.slice(8, 10)}.${t.slice(5, 7)} בשעה ${t.slice(11)}. בוחרים מועד מאוחר יותר, או מורידים את הסימון`
}

/** אילו ערוצים מחוברים, לפי התשובה של social {a:'status'}: { fb: true, ... } */
export function connected(st) {
  const acc = (n) => (st?.accounts || []).some((a) => a.network === n && a.brand === 'kurkoos')
  const mc = (n) => !!st?.mc?.networks?.[n]
  return { fb: acc('facebook'), ig: acc('instagram') || mc('instagram'), tt: acc('tiktok') || mc('tiktok') || bridged(st).includes('tt'), yt: mc('youtube') || bridged(st).includes('yt'), gmb: acc('google') || mc('gmb') }
}
/** למה ערוץ לא מחובר. טיקטוק ויוטיוב יוצאים רק דרך מפתח ה-API של Metricool ששמור בשרת; החיבור בתוך Metricool עצמו לא מספיק */
export function mcProblem(st) {
  if (!st) return ''
  if (!st.mc?.set) return 'השרת שלנו עוד לא מחובר ל-Metricool: חסר בו מפתח ה-API.'
  return st.mc.error ? `Metricool לא ענה: ${st.mc.error}` : 'הערוץ לא מחובר בחשבון Metricool.'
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

/** השרת כותב "לא מחובר" כשהגיע המועד והמשימה לא מסרה את הסרטון. החיבור עצמו תקין, ולכן אומרים מה קרה */
const whyNot = (n, e) => ((n === 'tt' || n === 'yt') && /לא מחובר ב-Metricool/.test(e) ? 'לא נמסר ל-Metricool לפני המועד' : e)
/** כל מה שנכשל יוצא רק דרך המשימה, ולכן "ניסיון נוסף" לא יעלה אותו */
export const onlyBridge = (p, st) => !!p?.failed.length && p.failed.every((x) => bridged(st).includes(x.net))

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
    const nets = PUB_IDS.flatMap((n) => g.rows.filter((r) => r.nets.includes(n)).map((r) => ({ net: n, state: netState(r, n, now), error: whyNot(n, r.results?.[n]?.error || (netState(r, n, now) === 'error' ? r.last_error : '') || '') })))
    out[id] = { ...g, nets, edit: canEdit(g.rows), failed: nets.filter((x) => x.state === 'error') }
  }
  return out
}
/** תזמון שעוד לא הסתיים: משהו מחכה, נמסר ועוד לא עלה, או נכשל */
export const pending = (p) => !!p && p.nets.some((x) => x.state !== 'done')

/** מה חסר לפני שמתזמנים, או '' */
export function scheduleProblem({ nets, at, caption, bridge = [], now = Date.now() }) {
  if (!nets.length) return 'בוחרים לפחות ערוץ אחד'
  if (!at) return 'חסרים תאריך ושעה'
  if (Date.parse(at) < now - 2 * MIN) return 'השעה הזאת כבר עברה'
  if (!String(caption || '').trim()) return 'חסר כיתוב. כותבים אותו בחלון "כיתוב"'
  if (caption.length > 2200 && nets.some((n) => n !== 'fb')) return 'הכיתוב ארוך מ-2,200 תווים, ואינסטגרם לא תקבל אותו'
  const late = bridge.filter((n) => nets.includes(n))
  if (late.length) return bridgeProblem(late, at, now)
  return ''
}

/* ---------- הלוח של חלון התזמון (SchedulePicker.jsx) ---------- */
/** השעות המומלצות לכל יום, 0 = ראשון. המקור הוא HOURS שבמנוע התוכן (docs/engine/posting-hours.md), והבדיקות נכשלות כשהשניים לא זהים */
export const REC_HOURS = { 0: [10, 12], 1: [12, 20], 2: [12, 18], 3: [12, 18], 4: [9, 12], 5: [10, 12] }
const utc = (ds) => new Date(`${ds}T00:00:00Z`)
export const dayOf = (ds) => utc(ds).getUTCDay()
export const addDays = (ds, n) => new Date(utc(ds).getTime() + n * 86400000).toISOString().slice(0, 10)
/** 42 הימים שמוצגים בחודש "2026-12", מתחילים ביום ראשון */
export const monthGrid = (month) => { const first = `${month}-01`, start = addDays(first, -dayOf(first)); return Array.from({ length: 42 }, (_, i) => addDays(start, i)) }
/** "9", "930", "9:30", "14.35" → [שעה, דקה], או null */
export function parseTime(s) {
  const t = String(s || '').trim().replace(/[.,;\s]+/g, ':')
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(t) || /^(\d{1,2})(\d\d)$/.exec(t) || /^(\d{1,2})$/.exec(t)
  if (!m) return null
  const h = +m[1], min = +(m[2] || 0)
  return h < 24 && min < 60 ? [h, min] : null
}
/** מה כבר בתור (של הסרטונים ושל מנוע התוכן), לפי יום בשעון ישראל: { "2026-12-30": [{ id, time, label, nets }] }.
    שתי השורות של סרטון אחד הן פרסום אחד. skip: ה-base של התזמון שמשנים עכשיו */
export function busyDays(items, skip) {
  const by = {}
  for (const r of items || []) {
    const id = String(r.item_id).replace(/^(sv-.+)-g$/, '$1')
    if (r.status === 'cancelled' || (r.brand && r.brand !== 'kurkoos') || id === skip) continue
    const at = isoToIsrael(r.at)
    if (!at) continue
    const day = (by[at.slice(0, 10)] = by[at.slice(0, 10)] || []), was = day.find((x) => x.id === id)
    const nets = (r.nets || []).filter((n) => PUB_NETS[n])
    if (was) was.nets.push(...nets); else day.push({ id, time: at.slice(11), label: r.label || 'פוסט', nets })
  }
  for (const l of Object.values(by)) l.sort((a, b) => (a.time < b.time ? -1 : 1))
  return by
}
