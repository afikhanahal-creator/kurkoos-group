/* ============================================================
   סרטונים לסושיאל: הכללים, בלי מסך ובלי רשת (משמש את הדפדפן, את server/social-videos.js ואת הבדיקות).

   שני סוגי רשומות ב-engine_docs:
     social_videos  סרטון: { title, drive, file, cover, caption, article, made, dur, series, hidden }
                    file  הסרטון עצמו ב-Cloudinary (mp4), ממנו הרשתות מושכות אותו בפרסום
     social_posts   פוסט שעלה לרשת: { net, at, url, text, thumb, video, how }
                    at    שעת הפרסום המדויקת כפי שהרשת מדווחת, ב-UTC
                    video ה-id של הסרטון ברשימה, או null
                    how   'auto' שויך לבד · 'hand' נקבע ביד, גם "לא הסרטון הזה" (הסנכרון לא נוגע) · 'skip' לא להציג
   סרטונים ופוסטים ידועים נמצאים ב-seed.js. רשומה במסד גוברת עליהם.
   ============================================================ */

export const NETS = {
  fb: { name: 'פייסבוק', icon: 'facebook' },
  ig: { name: 'אינסטגרם', icon: 'instagram' },
  tt: { name: 'טיקטוק', icon: 'tiktok' },
  yt: { name: 'יוטיוב', icon: 'youtube' },
}
export const NET_IDS = Object.keys(NETS)

// ---------- זמן ישראל ----------
const TZ = 'Asia/Jerusalem'
const parts = (d) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((p) => [p.type, p.value]))

/** "14.12.2026, 09:20" בשעון ישראל. dateOnly: בלי שעה */
export function israelDate(iso, { dateOnly = false } = {}) {
  const d = new Date(iso)
  if (!iso || isNaN(d)) return ''
  const p = parts(d)
  return `${+p.day}.${+p.month}.${p.year}` + (dateOnly ? '' : `, ${p.hour}:${p.minute}`)
}
/** ערך של שדה datetime-local ("2026-12-14T09:20") שנכתב בשעון ישראל, כ-ISO ב-UTC (נכון גם בשעון קיץ) */
export function israelToIso(local) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(String(local || ''))
  if (!m) return ''
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  let t = want
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t))
    t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)
  }
  return new Date(t).toISOString()
}

/** ההפך: ISO כערך של שדה datetime-local, בשעון ישראל */
export function isoToIsrael(iso) {
  const d = new Date(iso)
  if (!iso || isNaN(d)) return ''
  const p = parts(d)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** תאריך כפי שהרשתות מחזירות: ISO, "2026-12-14T07:20:42+0000", מספר שניות, או { dateTime, timezone } של Metricool */
export function toIso(v) {
  if (!v) return ''
  if (typeof v === 'object') {
    const s = String(v.dateTime || '')
    if (!s) return ''
    if (/Z$|[+-]\d\d:?\d\d$/.test(s)) return toIso(s)
    return zonedToIso(s, v.timezone || TZ)
  }
  if (typeof v === 'number' || /^\d{9,13}$/.test(v)) { const n = +v; return new Date(n < 1e11 ? n * 1000 : n).toISOString() }
  let s = String(v).trim().replace(/([+-]\d\d)(\d\d)$/, '$1:$2')
  if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?(\.\d+)?$/.test(s)) s = s.replace(' ', 'T') + 'Z'
  const d = new Date(s)
  return isNaN(d) ? '' : d.toISOString()
}
function zonedToIso(s, timeZone) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d))?/.exec(s)
  if (!m) return ''
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))
  let fmt
  try { fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) } catch { return '' }
  let t = want
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  }
  return new Date(t).toISOString()
}

// ---------- קישורים ----------
/** קישור צפייה אחיד בדרייב, או '' אם זה לא קישור לקובץ או לתיקייה בדרייב */
export function driveView(url) {
  let u
  try { u = new URL(String(url || '').trim()) } catch { return '' }
  if (u.protocol !== 'https:' || u.hostname !== 'drive.google.com') return ''
  const file = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/.exec(u.pathname)
  const id = (file && file[1]) || (/^\/(open|uc)$/.test(u.pathname) && /^[\w-]{10,}$/.test(u.searchParams.get('id') || '') ? u.searchParams.get('id') : '')
  if (id) return `https://drive.google.com/file/d/${id}/view`
  const dir = /\/folders\/([\w-]{10,})/.exec(u.pathname)
  return dir ? `https://drive.google.com/drive/folders/${dir[1]}` : ''
}

/* הקבצים להורדת הקאבר, לפי סדר הניסיון: לסרטון מהרשימה יש קובץ מלא (1080×1920) ב-full/, שנטען רק בלחיצה.
   קאבר שהוחלף ביד יורד כמו שהוא. */
export function coverFiles(cover) {
  const own = /^\/social-videos\/([\w-]+\.webp)$/.exec(cover || '')
  return own ? [`/social-videos/full/${own[1]}`, cover] : cover ? [cover] : []
}
export const coverName = (title) => `${String(title || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'סרטון'} – קאבר.jpg`

const HOSTS = { fb: /(^|\.)(facebook\.com|fb\.watch)$/, ig: /(^|\.)instagram\.com$/, tt: /(^|\.)tiktok\.com$/, yt: /(^|\.)(youtube\.com|youtu\.be)$/ }
/** הרשת של כתובת פוסט ('' אם זו לא אחת מהארבע) */
export function netOfUrl(url) {
  let u
  try { u = new URL(String(url || '').trim()) } catch { return '' }
  if (!/^https?:$/.test(u.protocol)) return ''
  return NET_IDS.find((n) => HOSTS[n].test(u.hostname)) || ''
}
/** מפתח קבוע לפוסט לפי הכתובת שלו, כך שאותו פוסט שמגיע בשתי דרכים נרשם פעם אחת */
export function postKey(net, url, id) {
  const s = String(url || '')
  const m = net === 'fb' ? /\/(?:reel|videos)\/(?:[^/]+\/)?(\d+)/.exec(s) || /[?&]v=(\d+)/.exec(s)
    : net === 'ig' ? /\/(?:reel|reels|p|tv)\/([\w-]+)/.exec(s)
      : net === 'tt' ? /\/video\/(\d+)/.exec(s)
        : /(?:shorts\/|[?&]v=|youtu\.be\/|embed\/)([\w-]{6,})/.exec(s)
  const k = (m && m[1]) || String(id || '')
  return k ? `${net}:${k}` : ''
}
export const cleanUrl = (net, url) => (net === 'yt' ? String(url || '') : String(url || '').split('?')[0])

// ---------- התאמת פוסט לסרטון ----------
const STOP = new Set('של את על עם זה זו לא כל גם או אם הם הוא היא אבל רק יש אין מה מי איך למה כי עד בין אחרי לפני שלכם אתם אנחנו שלנו הזה הזאת יותר כמה'.split(' '))
/** מילים משמעותיות: בלי קישורים, האשטגים, טלפון ושורת החתימה הקבועה */
export function words(text) {
  const t = String(text || '').split('\n').filter((l) => !/קבוצת קורקוס[.,: |]|מסירת מפתח|055-?981/.test(l)).join('\n')
    .replace(/https?:\/\/\S+|(?:www\.)?kurkoos-group\.co\.il\S*|#\S+|055-?981-?1814/g, ' ')
    .replace(/[\u0591-\u05C7]/g, '').replace(/["'׳״”“’]/g, '')
  return new Set((t.match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.toLowerCase()))
}
/** כמה מהמילים של הטקסט הקצר מופיעות בארוך, 0 עד 1. טקסט של פחות מ-6 מילים לא מספיק כדי להחליט */
export function similar(a, b) {
  const A = a instanceof Set ? a : words(a), B = b instanceof Set ? b : words(b)
  const [s, l] = A.size <= B.size ? [A, B] : [B, A]
  if (s.size < 6) return 0
  let n = 0
  for (const w of s) if (l.has(w)) n++
  return n / s.size
}
// עמודים כלליים שהרבה פוסטים מקשרים אליהם לא מזהים סרטון
const GENERIC = /^\/(divisions(\/.*)?|execution|management|villas-sharon|real-estate-guide|real-estate-calculators|projects(\/.*)?)?$/
/** הכתבות באתר שהטקסט מקשר אליהן */
export function articles(text) {
  const out = new Set()
  for (const m of String(text || '').matchAll(/kurkoos-group\.co\.il(\/[^\s"'<>]*)?/g)) {
    const p = (m[1] || '/').split(/[?#]/)[0].replace(/[).,!:]+$/, '').replace(/\/$/, '')
    if (p && !GENERIC.test(p)) out.add(p)
  }
  return out
}

const DAY = 86400000
const SURE = 0.6
/** רישום ביד בלי קישור: מישהו אמר "עלה לרשת הזו בשעה הזו", ועוד אין את הפוסט עצמו */
const isNote = (p) => p.how === 'hand' && !p.url && !!p.video
/** משייך פוסטים לסרטונים. מקבל { id: video } ו-{ key: post }, מחזיר { key: videoId } רק לפוסטים ששויכו עכשיו.
    פוסט שכבר משויך או שנקבע ביד לא משתנה. סרטון לא יכול להתפרסם לפני שהוכן. */
export function matchPosts(videos, posts) {
  const out = {}
  const V = Object.entries(videos).filter(([, v]) => !v.hidden).map(([id, v]) => ({ id, made: v.made ? Date.parse(v.made) - 1.5 * DAY : 0, w: words(`${v.title}\n${v.caption || ''}`), a: articles(`${v.article || ''} ${v.caption || ''}`) }))
  const P = Object.entries(posts).map(([key, p]) => ({ key, p, t: Date.parse(p.at), w: words(p.text), a: articles(p.text) }))
  const free = P.filter(({ p }) => !p.video && p.how !== 'hand' && p.how !== 'skip')
  for (const x of free) {
    let best = null
    for (const v of V) {
      if (x.t < v.made) continue
      const link = [...v.a].some((a) => x.a.has(a))
      const score = (link ? 1 : 0) + similar(v.w, x.w)
      if (score >= SURE && (!best || score > best.score || (score === best.score && v.made > best.made))) best = { id: v.id, score, made: v.made }
    }
    if (best) out[x.key] = best.id
  }
  // פורסם ביד עם טקסט אחר, ונרשם אצלנו ביד: הפוסט היחיד באותה רשת בהפרש של עד שעתיים מהרישום
  for (const n of P.filter(({ p }) => isNote(p) && videos[p.video] && !videos[p.video].hidden)) {
    const near = free.filter((x) => x.p.net === n.p.net && Math.abs(x.t - n.t) <= DAY / 12)
    if (near.length === 1 && !out[near[0].key]) out[near[0].key] = n.p.video
  }
  // אותו סרטון ברשת אחרת: טקסט דומה לפוסט שכבר משויך, בהפרש של עד שלושה ימים
  const known = P.map((x) => ({ ...x, video: x.p.video || out[x.key] })).filter((x) => x.video && videos[x.video] && !videos[x.video].hidden)
  for (const x of free) {
    if (out[x.key]) continue
    const k = known.map((y) => ({ y, s: Math.abs(y.t - x.t) <= 3 * DAY ? Math.max(similar(y.w, x.w), [...y.a].some((a) => x.a.has(a)) ? 1 : 0) : 0 })).sort((a, b) => b.s - a.s)[0]
    if (k && k.s >= SURE) out[x.key] = k.y.video
  }
  return out
}

/** הפרסומים של כל סרטון, מהראשון לאחרון: { videoId: [{ key, ...post }] }.
    רישום ביד בלי קישור יורד ברגע שהפוסט עצמו נקרא מאותה רשת, כדי שאותו פרסום לא יופיע פעמיים */
export function published(posts) {
  const by = {}
  for (const [key, p] of Object.entries(posts)) if (p.video) (by[p.video] = by[p.video] || []).push({ key, ...p })
  for (const id of Object.keys(by)) {
    by[id] = by[id].filter((p) => !isNote(p) || !by[id].some((q) => q.net === p.net && q.url && Math.abs(Date.parse(q.at) - Date.parse(p.at)) <= 3 * DAY))
      .sort((a, b) => (Date.parse(a.at) - Date.parse(b.at)))
  }
  return by
}

/** פוסטים שאינם ברשימה, מקובצים: אותו סרטון שעלה לכמה רשתות הוא שורה אחת */
export function groupPosts(posts) {
  const list = Object.entries(posts).filter(([, p]) => !p.video && p.how !== 'skip').map(([key, p]) => ({ key, ...p, t: Date.parse(p.at), w: words(p.text), a: articles(p.text) })).sort((a, b) => a.t - b.t)
  const groups = []
  for (const x of list) {
    const g = groups.find((h) => h.items.some((y) => Math.abs(y.t - x.t) <= 3 * DAY && (similar(y.w, x.w) >= SURE || [...y.a].some((a) => x.a.has(a)))))
    if (g) g.items.push(x); else groups.push({ items: [x] })
  }
  return groups.map(({ items }) => {
    const text = items.map((x) => x.text || '').sort((a, b) => b.length - a.length)[0]
    return { keys: items.map((x) => x.key), posts: items.map(({ w, a, t, ...p }) => p), at: items[0].at, text, title: firstLine(text) || 'סרטון בלי טקסט' }
  }).sort((a, b) => (a.at < b.at ? 1 : -1))
}
export function firstLine(text) {
  const l = String(text || '').split('\n').map((s) => s.trim()).find((s) => s && !/^https?:/.test(s)) || ''
  if (l.length <= 80) return l
  const cut = l.slice(0, 80)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).replace(/[\s,.:]+$/, '') + '…'
}

/** רשומות ידועות מהקוד + מה שבמסד. המסד גובר */
export const merged = (seed, rows) => ({ ...seed, ...Object.fromEntries((rows || []).map((r) => [r.id, r.data])) })

/** כמו merged, ועם הקובץ לפרסום: רשומה שנשמרה לפני שהיה קובץ לא מסתירה את הקובץ שבקוד */
export const mergedVideos = (seed, rows) => Object.fromEntries(Object.entries(merged(seed, rows)).map(([id, v]) => [id, !v.file && seed[id]?.file ? { ...v, file: seed[id].file } : v]))

// ---------- שינוי כיתוב לפי סגנון ----------
export const STYLES = [
  { id: 'pro', label: 'מקצועי', how: 'מקצועי ובטוח, כמו קבלן ותיק שמסביר ללקוח. משפטים ברורים, בלי סופרלטיבים.' },
  { id: 'warm', label: 'אישי וחם', how: 'אישי וחם, בגובה העיניים, כאילו מדברים עם משפחה שעומדת לבנות בית.' },
  { id: 'short', label: 'קצר וקולע', how: 'קצר מאוד: משפט פתיחה חזק, עד שלוש שורות תוכן, והקישור.' },
  { id: 'story', label: 'סיפור', how: 'סיפור קטן מהשטח: מצב, טעות או הפתעה, ומה עושים אחרת. בלי להמציא לקוח או מקרה אמיתי.' },
  { id: 'fun', label: 'קליל', how: 'קליל, עם חיוך אחד במקום הנכון, בלי בדיחות על חשבון הלקוח.' },
  { id: 'lead', label: 'מניע לפנייה', how: 'מניע לפעולה: מה הלקוח מרוויח מהבדיקה, ולמה כדאי לפנות עכשיו. בלי לחץ ובלי הבטחות.' },
]
export function rewritePrompt({ title, caption, style, ask }) {
  const s = STYLES.find((x) => x.id === style)
  return [
    'אתה כותב את הכיתובים לסרטונים של קבוצת קורקוס, חברת בנייה מהשרון, לפייסבוק, אינסטגרם וטיקטוק.',
    'כתוב מחדש את הכיתוב שלמטה.',
    s ? `הסגנון: ${s.how}` : 'שמור על הסגנון הקיים, חוץ ממה שהתבקש.',
    ask ? `בקשה נוספת: ${ask}` : '',
    '',
    'כללים:',
    '- עברית תקנית וטבעית. בלי מקפים ארוכים כסימן פיסוק.',
    '- כל עובדה, מספר, תאריך וסכום נשארים בדיוק כמו במקור. לא מוסיפים עובדה, מספר, מחיר, הבטחה או לקוח שלא כתובים שם.',
    '- כל קישור נשאר מילה במילה. הערה שהמידע כללי ואינו ייעוץ נשארת.',
    '- השורה הראשונה עוצרת את הגלילה. בסוף 4 עד 6 האשטגים, והראשון #קבוצתקורקוס.',
    '- מחזירים רק את הכיתוב המוכן, בלי הסבר, בלי כותרת ובלי מירכאות מסביב.',
    '',
    `שם הסרטון: ${title}`,
    'הכיתוב הנוכחי:',
    caption,
  ].filter((l) => l !== null && l !== undefined).join('\n')
}
/** מה השתנה בעובדות: מספרים שלא היו במקור, קישורים שנעלמו, והערת "אינו ייעוץ" שנעלמה */
export function factCheck(before, after) {
  const nums = (t) => new Set((String(t).replace(/https?:\/\/\S+/g, ' ').match(/\d+(?:[.,]\d+)*/g) || []))
  const links = (t) => (String(t).match(/https?:\/\/[^\s]+/g) || []).map((u) => u.replace(/[).,]+$/, ''))
  const had = nums(before), out = []
  const fresh = [...nums(after)].filter((n) => !had.has(n))
  if (fresh.length) out.push(`נוסף מספר שלא היה בנוסח הקודם: ${fresh.join(', ')}`)
  const lost = links(before).filter((u) => !String(after).includes(u))
  if (lost.length) out.push('הקישור לכתבה ירד מהנוסח')
  if (/ייעוץ/.test(before) && !/ייעוץ/.test(after)) out.push('ההערה שהמידע אינו ייעוץ ירדה מהנוסח')
  return out
}
