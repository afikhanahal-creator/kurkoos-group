import { useState, useEffect } from 'react'
import { ATTR_MAX } from './attribution.js'
import { trimUniformBorders } from './imageTrim.js'
import { supabase } from './supabase.js'
import { srcOfResponsive } from './responsiveImage.js'

/* ============================================================
   שכבת גישה לנתונים (CMS) מול Supabase.
   ציבורי קורא רק שורות מפורסמות (RLS); אדמין מחובר קורא/כותב הכול.
   ============================================================ */

const BUCKET = 'media'

/* ---------- מטמון קצר-מועד בזיכרון (TTL) ----------
   בעת טעינת עמוד, כמה רכיבים מבקשים את אותם נתונים (הגדרות, פרויקטים,
   לוגואים) בו-זמנית. המטמון משתף בקשה אחת בתעופה (in-flight) ושומר את
   התוצאה לזמן קצר — פחות בקשות רשת, טעינה מהירה יותר, והנתונים נשארים
   טריים (TTL קצר + פינוי מיידי אחרי כל כתיבה מהאדמין). */
const _cache = new Map()

/* התמדה ל-localStorage (stale-while-revalidate): שומרים תוצאה אחרונה כדי
   שטעינה חוזרת/רענון תרנדר *מיד* מהמטמון, ואז תתרענן ברקע. גם פחות המתנה
   לרשת וגם פחות בקשות חוזרות ל-Supabase. */
const LS_PREFIX = 'kc_cache_'

/* כמה זמן עותק מקומי נחשב טרי (בלי לשאול את Supabase). היה 10 דקות, ולכן שינוי מהאדמין
   לא הגיע למבקר שכבר היה באתר. דקה אחת: הטעינה עדיין מיידית, והתוכן מתעדכן תוך דקה. */
export const FRESH_MS = 60_000

/* העותקים המקומיים שייכים לגרסה של האתר. כל פריסה חדשה בונה את הקובץ הזה עם hash אחר
   בשם, ולכן כתובת המודול משתנה: כשהיא שונה מזו שנשמרה, מוחקים את כל העותקים הישנים,
   כדי שמבקר לא יקבל נתונים ישנים עם קוד חדש. */
try {
  const build = String(import.meta.url || '').split('/').pop()
  if (build && localStorage.getItem(LS_PREFIX + '__build') !== build) {
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith(LS_PREFIX)) localStorage.removeItem(k) }
    localStorage.setItem(LS_PREFIX + '__build', build)
  }
} catch { /* בלי localStorage (מצב פרטי, SSR): אין עותקים ואין מה לנקות */ }

function lsGet(key) {
  try { const raw = localStorage.getItem(LS_PREFIX + key); return raw ? JSON.parse(raw) : null } catch { return null }
}
function lsSet(key, data) {
  try { localStorage.setItem(LS_PREFIX + key, JSON.stringify({ t: Date.now(), data })) } catch { /* SSR/quota — מתעלמים */ }
}
/* תמונת-מצב סינכרונית אחרונה (לזריעת state התחלתי).
   ברירת המחדל: ללא תפוגה — "התמונה האחרונה הידועה" עדיפה על עמוד ריק
   כשה-CMS לא זמין (מכסה/תקלה). רענון מוצלח תמיד דורס אותה מיד. */
export function cachedSnapshot(key, maxAgeMs = Infinity) {
  const hit = lsGet(key)
  if (hit && (maxAgeMs === Infinity || Date.now() - hit.t < maxAgeMs)) return hit.data
  return null
}

export function cached(key, ttlMs, fetcher) {
  const hit = _cache.get(key)
  if (hit && Date.now() - hit.t < ttlMs) return hit.p
  // תמונת-מצב מקומית טרייה (מרענון/ניווט קודם) — מגישים בלי בקשת רשת בכלל.
  // חיסכון ישיר במכסת ה-Egress: ביקור חוזר בתוך חלון ה-TTL לא פונה ל-Supabase.
  const snap = lsGet(key)
  if (snap && Date.now() - snap.t < ttlMs) {
    const p = Promise.resolve(snap.data)
    _cache.set(key, { t: snap.t, p })
    return p
  }
  const p = Promise.resolve().then(fetcher).then((data) => { lsSet(key, data); return data })
  p.catch(() => _cache.delete(key))   // כישלון לא ננעל במטמון
  _cache.set(key, { t: Date.now(), p })
  return p
}
export function invalidate(prefix) {
  for (const k of _cache.keys()) if (k.startsWith(prefix)) _cache.delete(k)
  // מנקים גם את ה-localStorage כדי שלא תוגש תמונת-מצב ישנה אחרי כתיבה מהאדמין
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith(LS_PREFIX + prefix)) localStorage.removeItem(k) } } catch { /* noop */ }
}

// ---------- Cloudinary (וידאו/מדיה כבדה) ----------
/* החשבון של קבוצת קורקוס. שני הערכים האלה ציבוריים מטבעם (הם מופיעים בכל בקשת
   העלאה מהדפדפן), וה-preset הוא Unsigned: מאפשר להעלות בלבד, לא למחוק ולא לשנות.
   משתני הסביבה גוברים, כך שאפשר להחליף חשבון בלי לשנות קוד. ה-API Secret לא
   נמצא כאן ולא צריך להיות כאן. */
const CLOUDINARY_CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'hb7875r8'
const CLOUDINARY_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'kurkoos_site'
export const hasCloudinary = Boolean(CLOUDINARY_CLOUD && CLOUDINARY_PRESET)
export async function uploadToCloudinary(file, folder) {
  if (!hasCloudinary) throw new Error('Cloudinary לא מוגדר')
  const send = (withFolder) => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('upload_preset', CLOUDINARY_PRESET)
    if (withFolder) fd.append('folder', `kurkoos/${withFolder}`)
    return fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/auto/upload`, { method: 'POST', body: fd })
  }
  let res = await send(folder)
  // preset שנועל תיקייה מחזיר שגיאה על folder: מנסים שוב בלי
  if (!res.ok && folder && res.status === 400) res = await send(null)
  if (!res.ok) {
    let msg = 'שגיאת העלאה ל-Cloudinary'
    try { const j = await res.json(); if (j?.error?.message) msg += `: ${j.error.message}` } catch { /* noop */ }
    throw new Error(msg)
  }
  const data = await res.json()
  return data.secure_url
}

/* סרטון שהועלה ל-Cloudinary: מוגש מכווץ (איכות אוטומטית, עד 720 פיקסלים רוחב)
   וכ-mp4, גם כשהקובץ המקורי הוא mov מהאייפון. כתובת אחרת חוזרת כמו שהיא */
/* The site's own clips used to ship inside every Vercel build (public/divisions, about 12 MB with the WebM copies).
   They live in Cloudinary now, uploaded as they were: these are the same files, served untransformed, because
   Cloudinary's automatic re-encode came out larger than our hand-made ones. Saved editor settings still hold the
   old /divisions/ paths, so they are mapped here. */
const MOVED_VIDEOS = {
  '/divisions/kurkoos-showcase-m.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/kurkoos-showcase-m.mp4',
  '/divisions/kurkoos-showcase-m.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/kurkoos-showcase-m-webm.webm',
  '/divisions/kurkoos-showcase.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/kurkoos-showcase.mp4',
  '/divisions/showcase/frame-a.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-frame-a.mp4',
  '/divisions/showcase/frame-a.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-frame-a-webm.webm',
  '/divisions/showcase/frame-b.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-frame-b.mp4',
  '/divisions/showcase/frame-b.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-frame-b-webm.webm',
  '/divisions/showcase/piles-a.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-piles-a.mp4',
  '/divisions/showcase/piles-a.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-piles-a-webm.webm',
  '/divisions/showcase/piles-b.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-piles-b.mp4',
  '/divisions/showcase/piles-b.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-piles-b-webm.webm',
  '/divisions/showcase/szold-a.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-szold-a.mp4',
  '/divisions/showcase/szold-a.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-szold-a-webm.webm',
  '/divisions/showcase/szold-b.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-szold-b.mp4',
  '/divisions/showcase/szold-b.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534298/kurkoos/site/videos/showcase-szold-b-webm.webm',
  '/divisions/showcase/szold-c.mp4': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534177/kurkoos/site/videos/showcase-szold-c.mp4',
  '/divisions/showcase/szold-c.webm': 'https://res.cloudinary.com/hb7875r8/video/upload/v1793534297/kurkoos/site/videos/showcase-szold-c-webm.webm',
}
export const movedVideo = (src) => (src && MOVED_VIDEOS[src]) || src

export function cloudVideo(src, width = 720) {
  if (src && MOVED_VIDEOS[src]) return MOVED_VIDEOS[src]
  if (!src || !src.includes('res.cloudinary.com/') || !src.includes('/video/upload/')) return src
  const marker = '/video/upload/'
  const i = src.indexOf(marker)
  const rest = src.slice(i + marker.length)
  if (/^[a-z]+_[^/]*\//.test(rest)) return src
  return src.slice(0, i + marker.length) + `q_auto,vc_auto,c_limit,w_${width}/` + rest.replace(/\.(mov|m4v|webm|avi|mkv)$/i, '.mp4')
}

/* The sources a background video offers. MP4 (H.264) first, typed with its codec so a browser built without the H.264
   licence (Chromium on Linux, some Firefox and Opera builds) skips it, then WebM (VP9) for those browsers.
   Cloudinary makes both from one upload. Local clips under /divisions/ ship a .webm next to the .mp4; `webm` overrides it. */
const MP4 = 'video/mp4; codecs="avc1.640028"'
export function videoSources(src, webm, width = 720) {
  if (!src) return []
  if (MOVED_VIDEOS[src]) {
    const alt = MOVED_VIDEOS[webm || src.replace(/\.mp4$/i, '.webm')]
    return alt ? [{ src: MOVED_VIDEOS[src], type: MP4 }, { src: alt, type: 'video/webm' }] : [{ src: MOVED_VIDEOS[src], type: MP4 }]
  }
  if (src.includes('res.cloudinary.com/') && src.includes('/video/upload/')) {
    const mp4 = cloudVideo(src, width)
    const vp9 = mp4.replace('q_auto,vc_auto,', 'q_auto,vc_vp9,').replace(/\.mp4(\?|$)/i, '.webm$1')
    return vp9 !== mp4 ? [{ src: mp4, type: MP4 }, { src: vp9, type: 'video/webm' }] : [{ src: mp4, type: MP4 }]
  }
  const alt = webm || (/^\/divisions\/.+\.mp4$/i.test(src) ? src.replace(/\.mp4$/i, '.webm') : null)
  /* with no alternative the browser gets the file untyped and decides by itself (an uploaded .mov may be HEVC) */
  return alt ? [{ src, type: MP4 }, { src: alt, type: 'video/webm' }] : [{ src }]
}

// העלאת וידאו — מעדיף Cloudinary (מתאים לקבצים כבדים) ונופל-לאחור ל-Supabase
export async function uploadVideoFile(file, folder = 'videos') {
  if (hasCloudinary) {
    try { return await uploadToCloudinary(file, folder) } catch (e) {
      // Cloudinary לא זמין: לא מאבדים את ההעלאה, נופלים לאחסון של Supabase
      if (!supabase) throw e
    }
  }
  return uploadMedia(file, folder, { compress: false })
}

// ---------- Media (Storage) ----------
/* דחיסת תמונה בצד-לקוח לפני העלאה: מקטין רזולוציה (עד 1920px) וממיר ל-WebP.
   → העלאה הרבה יותר מהירה + קבצים קלים שנטענים מהר באתר, בלי שינוי נראה לעין.
   מדלג על SVG/GIF, ועל קבצים שכבר קטנים/לא משתפרים. */
export async function compressImage(file, { maxW = 1920, maxH = 1920, quality = 0.85 } = {}) {
  if (typeof document === 'undefined' || !file || !file.type || !file.type.startsWith('image/')) return file
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return file
  if (file.size < 120 * 1024) return file   // כבר קטן — לא נוגעים
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, maxW / bmp.width, maxH / bmp.height)
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h)
    bmp.close && bmp.close()
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', quality))
    if (!blob || blob.size >= file.size) return file   // לא השתפר → משאירים מקור
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' })
  } catch { return file }
}

export async function uploadMedia(file, folder = 'general', { compress = true } = {}) {
  // דחיסה אוטומטית לתמונות → העלאה וטעינה מהירות. מדלגים כשהקובץ כבר אופטימלי
  // (למשל פלט עורך התמונות, שכבר יוצא ב-WebP ברזולוציה מבוקרת) — כדי לא לדחוס
  // פעמיים / להקטין רזולוציה ולפגוע באיכות.
  if (compress) {
    // חיתוך אוטומטי של מסגרת לבנה צרובה (הדמיות שיווקיות) — כך התמונה ממלאה
    // את הכרטיס ומקבלת פינות מעוגלות כמו כולן. לא חל על לוגואים ופונטים,
    // ששוליים לבנים בהם הם לעיתים מכוונים.
    if (!/logo|font/i.test(folder)) file = await trimUniformBorders(file)
    file = await compressImage(file)
  }
  // Cloudinary תחילה (כשמוגדר): המדיה מוגשת מ-CDN חינמי במקום ממכסת ה-Egress
  // של Supabase. נפילה חיננית ל-Storage אם ההעלאה נכשלת.
  if (hasCloudinary) {
    try { return await uploadToCloudinary(file, folder) } catch { /* fallback ל-Supabase */ }
  }
  if (!supabase) throw new Error('Supabase לא מוגדר')
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const rand = (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.round(Math.random() * 1e9)}`
  const path = `${folder}/${rand}.${ext}`
  // קבצים ייחודיים (שם אקראי) → ניתן למטמן לטווח ארוך מאוד (immutable)
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { cacheControl: '31536000', upsert: false })
  if (error) throw error
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

export async function deleteMedia(url) {
  if (!supabase || !url) return
  const marker = `/storage/v1/object/public/${BUCKET}/`
  const i = url.indexOf(marker)
  if (i === -1) return
  const path = url.slice(i + marker.length)
  await supabase.storage.from(BUCKET).remove([path])
}

// ---------- Projects ----------
export async function listProjects({ includeArchived = false } = {}) {
  return cached(`projects:${includeArchived}`, FRESH_MS, async () => {
    let q = supabase.from('projects').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true })
    if (!includeArchived) q = q.eq('is_archived', false)
    const { data, error } = await q
    if (error) throw error
    return data
  })
}

/* עמודות כרטיס בלבד — לרשימות הציבוריות (גלריית הבית, עמוד הפרויקטים).
   מדלג על עמודות ה-JSONB/טקסט הכבדות (גלריות, תוכניות, תיאור ארוך, קוביות,
   סביבה, יזמים, סרטונים) → payload קטן בהרבה וטעינה מהירה משמעותית. תמונת
   הכריכה נלקחת מ-hero_image_url. */
const CARD_COLS = 'id, slug, name, location, subtitle, year, status, hero_image_url, pages, card_layout, is_published'
export async function listProjectCards() {
  return cached('projects:cards', FRESH_MS, async () => {
    const fetchCards = (cols) => supabase
      .from('projects').select(cols)
      .eq('is_archived', false)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
    let res = await fetchCards(CARD_COLS)
    // רשת ביטחון: אם עמודה חסרה במסד (סכמה ישנה) — נופלים-לאחור לשליפה
    // מלאה. שאילתה כושלת לעולם לא תעלים פרויקטים מהאתר.
    if (res.error) res = await fetchCards('*')
    if (res.error) throw res.error
    // רק פרויקטים מפורסמים — גם כשמנהל מחובר (RLS מחזיר לו טיוטות)
    return (res.data || []).filter((p) => p.is_published !== false)
  })
}

export async function getProjectBySlug(slug) {
  return cached(`projects:one:${slug}`, FRESH_MS, async () => {
    // קודם לפי slug; אם לפרויקט אין slug — מנסים לפי id (כך שהעמוד ייפתח תמיד)
    const { data, error } = await supabase.from('projects').select('*').eq('slug', slug).maybeSingle()
    if (error) throw error
    if (data) return data
    const byId = await supabase.from('projects').select('*').eq('id', slug).maybeSingle()
    if (!byId.error && byId.data) return byId.data
    return null
  })
}

// pages עשוי לחזור מה-DB כמערך (jsonb/text[]) או כמחרוזת JSON / מופרד-פסיקים —
// מנרמלים תמיד למערך כדי שסינון "עמודים נבחרים/יעד" יעבוד בלי תקלות.
export function projectPages(p) {
  const v = p?.pages
  if (Array.isArray(v)) return v
  if (typeof v === 'string') {
    const s = v.trim()
    if (!s) return []
    try { const arr = JSON.parse(s); return Array.isArray(arr) ? arr : [] }
    catch { return s.split(',').map((x) => x.trim()).filter(Boolean) }
  }
  return []
}

// פרויקטים מפורסמים המשויכים לעמוד יעד מסוים
// (development | execution | supervision | brokerage | featured | all). פרויקט יכול להיות בכמה עמודים.
export async function listProjectsByPage(page) {
  // לעמודי תצוגה ציבוריים — מספיקות עמודות הכרטיס (קל ומהיר יותר)
  const rows = await listProjectCards()
  return (rows || []).filter(
    (p) => p.is_published !== false && projectPages(p).includes(page)
  )
}

// ממיר שורת CMS למבנה שכרטיס הפרויקט הציבורי מצפה לו
export function cmsRowToCard(p) {
  return {
    slug: p.slug || p.id,   // אם אין slug — נופלים ל-id כדי שהקישור לעמוד הפרויקט יעבוד
    name: p.name,
    city: p.location,
    type: p.subtitle,
    short: p.subtitle || p.description,
    year: p.year,
    status: p.status,
    category: p.category,
    // כיוון הכרטיס (wide/normal/tall) → כרטיס מותאם-פרופורציה כך שתמונות לא נחתכות
    layout: p.card_layout || 'normal',
    cover: srcOfResponsive(p.hero_image_url) || srcOfResponsive(p.gallery && p.gallery[0]) || '',
  }
}

/* עמודות אופציונליות שנוספו לאחרונה — אם ה-migration עדיין לא הורץ ב-Supabase,
   העמודות לא קיימות ושמירה תיכשל. מסירים אותן ומנסים שוב כדי שהשמירה לא תישבר. */
const OPTIONAL_PROJECT_COLS = ['about_image_url', 'about_rounded', 'about_spaced', 'towers_label', 'more_projects', 'units_label', 'floors_label']
const isMissingColumnError = (error) =>
  !!error && (error.code === 'PGRST204' || error.code === '42703' ||
    /column .* does not exist|could not find the .* column|schema cache/i.test(error.message || ''))
const stripOptional = (obj) => {
  const clean = { ...obj }
  OPTIONAL_PROJECT_COLS.forEach((c) => delete clean[c])
  return clean
}

export async function createProject(row) {
  let { data, error } = await supabase.from('projects').insert(row).select().single()
  if (isMissingColumnError(error)) {
    ;({ data, error } = await supabase.from('projects').insert(stripOptional(row)).select().single())
  }
  if (error) throw error
  invalidate('projects')
  return data
}

export async function updateProject(id, patch) {
  let { data, error } = await supabase.from('projects').update(patch).eq('id', id).select().single()
  if (isMissingColumnError(error)) {
    ;({ data, error } = await supabase.from('projects').update(stripOptional(patch)).eq('id', id).select().single())
  }
  if (error) throw error
  invalidate('projects')
  return data
}

export async function archiveProject(id) {
  return updateProject(id, { is_archived: true })
}

export async function reorderRows(table, orderedIds) {
  // עדכון sort_order לפי הסדר החדש
  const updates = orderedIds.map((id, i) => supabase.from(table).update({ sort_order: i }).eq('id', id))
  await Promise.all(updates)
  const prefix = { projects: 'projects', properties: 'projects', site_logos: 'logos', site_counters: 'counters' }[table]
  if (prefix) invalidate(prefix)
}

// ---------- Properties ----------
export async function listProperties(projectId, { includeArchived = false } = {}) {
  let q = supabase.from('properties').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
  if (!includeArchived) q = q.eq('is_archived', false)
  const { data, error } = await q
  if (error) throw error
  return data
}

export async function listPropertiesBySlug(slug) {
  const project = await getProjectBySlug(slug)
  if (!project) return { project: null, properties: [] }
  const properties = await listProperties(project.id)
  return { project, properties }
}

export async function createProperty(row) {
  const { data, error } = await supabase.from('properties').insert(row).select().single()
  if (error) throw error
  return data
}

export async function updateProperty(id, patch) {
  const { data, error } = await supabase.from('properties').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function archiveProperty(id) {
  return updateProperty(id, { is_archived: true })
}

// ---------- Counters ----------
export async function listCounters({ activeOnly = false } = {}) {
  return cached(`counters:${activeOnly}`, FRESH_MS, async () => {
    let q = supabase.from('site_counters').select('*').order('sort_order', { ascending: true })
    if (activeOnly) q = q.eq('is_active', true)
    const { data, error } = await q
    if (error) throw error
    return data
  })
}
export async function createCounter(row) {
  const { data, error } = await supabase.from('site_counters').insert(row).select().single()
  if (error) throw error
  invalidate('counters')
  return data
}
export async function updateCounter(id, patch) {
  const { data, error } = await supabase.from('site_counters').update(patch).eq('id', id).select().single()
  if (error) throw error
  invalidate('counters')
  return data
}
export async function deleteCounter(id) {
  const { error } = await supabase.from('site_counters').delete().eq('id', id)
  if (error) throw error
  invalidate('counters')
}

// ---------- Logos (carousel) ----------
export async function listLogos({ activeOnly = false } = {}) {
  return cached(`logos:${activeOnly}`, FRESH_MS, async () => {
    let q = supabase.from('site_logos').select('*').order('sort_order', { ascending: true })
    if (activeOnly) q = q.eq('is_active', true)
    const { data, error } = await q
    if (error) throw error
    return data
  })
}
export async function createLogo(row) {
  const { data, error } = await supabase.from('site_logos').insert(row).select().single()
  if (error) throw error
  invalidate('logos')
  return data
}
export async function updateLogo(id, patch) {
  const { data, error } = await supabase.from('site_logos').update(patch).eq('id', id).select().single()
  if (error) throw error
  invalidate('logos')
  return data
}
export async function deleteLogo(id, imageUrl) {
  if (imageUrl) await deleteMedia(imageUrl).catch(() => {})
  const { error } = await supabase.from('site_logos').delete().eq('id', id)
  if (error) throw error
  invalidate('logos')
}

// ---------- Leads (CRM) ----------
const _LEAD_MAX = { name: 200, phone: 30, email: 200, message: 2000, notes: 2000, project: 200, ...ATTR_MAX }
const _VALID_SOURCES = new Set(['project', 'contact', 'home', 'manual', 'whatsapp'])

function sanitizeLead(row) {
  const out = { ...row }
  for (const [f, max] of Object.entries(_LEAD_MAX)) {
    if (out[f] != null) {
      // project is jsonb — preserve {he,en,slug} objects, only stringify plain strings
      if (f === 'project' && typeof out[f] === 'object') continue
      out[f] = String(out[f]).slice(0, max)
    }
  }
  if (out.source && !_VALID_SOURCES.has(out.source)) out.source = 'contact'
  return out
}

/* שדות הליב של ליד — מה שבאמת צריך כדי לחזור לאדם. אם ההכנסה נכשלת בגלל
   עמודה שחסרה במסד (סכמה ישנה: notes/project), מנסים שוב רק עם אלה במקום
   לאבד את הפנייה כולה. */
const _LEAD_CORE = ['name', 'phone', 'email', 'message', 'source', 'status']
const _coreOnly = (row) => Object.fromEntries(_LEAD_CORE.filter((k) => row[k] != null).map((k) => [k, row[k]]))
// עמודה חסרה / סכמה לא תואמת — PostgREST מחזיר PGRST204 או קוד Postgres 42703/42P01
const _isSchemaError = (e) => /PGRST204|42703|42P01/.test(`${e?.code || ''} ${e?.message || ''}`)
const _sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// יצירת ליד — נקראת גם מטפסי האתר (אנונימי, RLS מתיר insert לכולם)
export async function createLead(row, { read = true } = {}) {
  row = sanitizeLead(row)
  /* אין בכלל חיבור למסד מהדפדפן (משתני הסביבה של Supabase חסרים בבנייה).
     קודם זה החזיר undefined בשקט, והטופס הציג "תודה, הפנייה התקבלה" בלי
     שנשמר דבר בשום מקום. עכשיו הפנייה נשלחת לשרת, ששומר אותה במפתח משלו,
     ואם גם זה נכשל נזרקת שגיאה כדי שהמבקר יידע ויתקשר. */
  if (!supabase) {
    if (read || row.source === 'manual') throw new Error('אין חיבור למסד הנתונים')
    const saved = { ...row, created_at: new Date().toISOString() }
    const rescued = await notifyNewLead({ ...saved, saveFailed: true }, { wait: true, retries: 2 })
    if (!rescued) throw new Error('אין חיבור למסד הנתונים והשמירה בשרת נכשלה')
    return saved
  }
  let lead
  try {
    if (read) {
      // מסלול מנהל (מחובר) — קוראים בחזרה את השורה (כולל id) עבור ה-UI
      const { data, error } = await supabase.from('leads').insert(row).select().single()
      if (error) throw error
      lead = data
    } else {
      /* מסלול ציבורי (אנונימי) — למבקר יש הרשאת *הכנסה* אך לא *קריאה* (RLS). לכן לא
         מבקשים RETURNING (.select) שהיה נכשל למרות שההכנסה הצליחה. בונים את האובייקט
         מהנתונים שנשלחו (להתראת המייל).
         פנייה של אדם אמיתי שווה יותר מניסיון אחד: תקלת רשת רגעית אצל המבקר
         מקבלת שני ניסיונות חוזרים, וסכמה לא תואמת מקבלת ניסיון אחרון עם שדות
         הליב בלבד. */
      let error = null
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await _sleep(400 * attempt)
        ;({ error } = await supabase.from('leads').insert(row))
        if (!error) break
        if (_isSchemaError(error)) {
          const fallback = await supabase.from('leads').insert(_coreOnly(row))
          error = fallback.error
          break
        }
      }
      if (error) throw error
      lead = { ...row, created_at: new Date().toISOString() }
    }
  } catch (err) {
    /* רשת ביטחון אחרונה: כל הניסיונות מהדפדפן נכשלו (RLS, רשת, מסד למטה).
       שולחים את הפרטים ל-/api/notify-lead מסומנים saveFailed. שם, עם מפתח
       service role ומהשרת של Vercel, מנסים להכניס את הליד למסד בשם המבקר,
       וגם שולחים מייל. כאן ממתינים לתשובה ומנסים שוב, כי זה הערוץ האחרון
       שנותר: אם גם הוא ייפול בשקט הפנייה תיעלם. */
    if (row.source !== 'manual') {
      const saved = { ...row, created_at: new Date().toISOString() }
      const rescued = await notifyNewLead({ ...saved, saveFailed: true }, { wait: true, retries: 2 })
      // השרת אכן הכניס את הליד למערכת — מבחינת המבקר הפנייה נשלחה בהצלחה,
      // ואין טעם להציג לו שגיאה שתגרום לו לשלוח שוב וליצור כפילות
      if (rescued) return saved
    }
    throw err
  }
  // התראת מייל אוטומטית בזמן אמת — רק לפניות מהאתר (לא לידים שנוספו ידנית בניהול)
  if (lead && row.source !== 'manual') notifyNewLead(lead)
  return lead
}

/* שולח את הליד לפונקציית /api/notify-lead (Vercel) שמפיצה מייל לנמענים,
   ובמסלול הכשל גם מכניסה אותו למסד עם מפתח service role.

   ברירת מחדל: fire-and-forget — לא חוסם את חוויית המשתמש ובולע שגיאות
   (למשל בפיתוח מקומי). עם wait: ממתינים לתשובה ומנסים שוב, ומחזירים אם
   השרת באמת שמר את הליד (rescued). במסלול הכשל זה הערוץ האחרון שנותר,
   ולכן שם הוא חייב להיות מנוסה ונבדק ולא נשלח ונשכח. */
async function notifyNewLead(lead, { wait = false, retries = 0 } = {}) {
  const send = () => fetch('/api/notify-lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lead }),
    keepalive: true,
  })
  if (!wait) {
    try { send().catch(() => {}) } catch { /* אין רשת / אין endpoint — מתעלמים */ }
    return false
  }
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt) await _sleep(600 * attempt)
    try {
      const res = await send()
      const out = await res.json().catch(() => ({}))
      if (out.rescued === true) return true
      // 4xx מהשרת (הגדרה חסרה, חסימת קצב) לא ישתנה בניסיון נוסף
      if (res.status >= 400 && res.status < 500) return false
    } catch { /* תקלת רשת — מנסים שוב */ }
  }
  return false
}

// ---------- Lead notifications (settings) ----------
export async function listRecipients() {
  if (!supabase) return []
  const { data, error } = await supabase.from('lead_notify_recipients').select('*').order('sort_order').order('created_at')
  if (error) throw error
  return data || []
}
export async function createRecipient(row) {
  const { data, error } = await supabase.from('lead_notify_recipients').insert(row).select().single()
  if (error) throw error
  return data
}
export async function updateRecipient(id, patch) {
  const { data, error } = await supabase.from('lead_notify_recipients').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}
export async function deleteRecipient(id) {
  const { error } = await supabase.from('lead_notify_recipients').delete().eq('id', id)
  if (error) throw error
}
export async function getNotifySettings() {
  if (!supabase) return null
  const { data, error } = await supabase.from('lead_notify_settings').select('*').eq('id', 1).maybeSingle()
  if (error) throw error
  return data
}
export async function saveNotifySettings(patch) {
  const { data, error } = await supabase.from('lead_notify_settings').upsert({ id: 1, ...patch }).select().single()
  if (error) throw error
  return data
}
// שליחת מייל בדיקה — מפעיל את אותה פונקציית /api/notify-lead עם דגל test (דורש JWT)
export async function sendTestNotification() {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/notify-lead', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: JSON.stringify({ test: true }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = out.detail ? ' · ' + (typeof out.detail === 'string' ? out.detail : JSON.stringify(out.detail)) : ''
    throw new Error((out.error || `שגיאה (${res.status})`) + detail)
  }
  return out
}
export async function listLeads() {
  const { data, error } = await supabase.from('leads').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}
export async function updateLead(id, patch) {
  const { error } = await supabase.from('leads').update(patch).eq('id', id)
  if (error) throw error
}
export async function deleteLead(id) {
  const { error } = await supabase.from('leads').delete().eq('id', id)
  if (error) throw error
}
export async function restoreLead(lead) {
  const { data, error } = await supabase.from('leads').insert(lead).select().single()
  if (error) throw error
  return data
}

/* ============================================================
   שכבת תאימות (legacy) — לרכיבי האדמין הקיימים + גודל הלוגו.
   עובדת מעל הטבלאות stats / projects / site_settings (הקיימות).
   אינה נוגעת ב-API החדש למעלה.
   ============================================================ */
export function clearCmsCache() { _cache.clear() }

export async function fetchStats() {
  if (!supabase) return []
  const { data, error } = await supabase.from('stats').select('*').order('sort_order')
  return error ? [] : (data || [])
}
export async function upsertStat(stat) {
  const { error } = await supabase.from('stats').upsert(stat)
  if (error) throw error
}

export async function fetchProjects() {
  if (!supabase) return []
  const { data, error } = await supabase.from('projects').select('*').order('sort_order')
  return error ? [] : (data || [])
}
export async function upsertProject(project) {
  const { data, error } = await supabase.from('projects').upsert(project, { onConflict: 'slug' }).select()
  if (error) throw error
  return data?.[0]
}
export async function deleteProject(id) {
  const { error } = await supabase.from('projects').delete().eq('id', id)
  if (error) throw error
  invalidate('projects')
}

/* מפתחות "כבדים" — עריכות כתבות מלאות (גוף מאמרים שלם ב-JSON). לא נטענים
   בבקשת ההגדרות הגלובלית שכל עמוד מושך; כל טור טוען את המפתח שלו בנפרד,
   רק בעמודים שצריכים אותו. חיסכון Egress גדול: דף הבית ורוב העמודים
   מפסיקים למשוך מאות KB של כתבות שאינן מוצגות בהם. */
export const HEAVY_SETTING_KEYS = [
  'yazamut_articles',
  'brokerage_articles',
  'constructions_articles',
  'supervision_articles',
  'mentorguide_articles',
]

export async function fetchSettings() {
  if (!supabase) return {}
  // הגדרות האתר נקראות ע"י כמה רכיבים בו-זמנית (פונטים, לוגו, יומן, כותרות)
  // — המטמון מאחד אותן לבקשת רשת אחת. המפתחות הכבדים מוחרגים (ר' למעלה).
  return cached('settings', FRESH_MS, async () => {
    const { data, error } = await supabase
      .from('site_settings')
      .select('*')
      .not('key', 'in', `(${HEAVY_SETTING_KEYS.join(',')})`)
    if (error) return {}
    return Object.fromEntries((data || []).map((r) => [r.key, r.value]))
  })
}

/* טעינת מפתח בודד (לרוב מפתח כבד של טור) — מטמון עצמאי, localStorage-first */
export async function fetchSettingKey(key) {
  if (!supabase) return null
  return cached(`setting:${key}`, FRESH_MS, async () => {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle()
    if (error) return null
    return data ? data.value : null
  })
}

export function useSettingKey(key) {
  const [value, setValue] = useState(() => cachedSnapshot(`setting:${key}`))
  useEffect(() => {
    let on = true
    fetchSettingKey(key).then((v) => { if (on) setValue(v) }).catch(() => {})
    return () => { on = false }
  }, [key])
  return value
}

export async function setSetting(key, value) {
  const { error } = await supabase.from('site_settings').upsert({ key, value })
  if (error) throw error
  // 'setting' מכסה גם את המטמון הגלובלי ('settings') וגם מפתחות בודדים ('setting:*')
  invalidate('setting')
}

/* ---- עדכון בזמן אמת להגדרות האתר ----
   מנוי Realtime *יחיד* לכל האפליקציה (לא ערוץ לכל קומפוננטה — כדי להימנע
   מערוצים כפולים באותו topic). הכול עטוף ב-try/catch כך שגם אם Realtime
   לא מאופשר על הטבלה / נכשל — זה לעולם לא יפיל את הרינדור. */
let _settingsChannel = null
const _settingsListeners = new Set()
/* רענון ההגדרות בכל הקומפוננטות שמחוברות, למשל בתצוגה של עורך העמודים אחרי שמירה */
export function refreshSettings() {
  invalidate('setting')
  _settingsListeners.forEach((fn) => { try { fn() } catch { /* noop */ } })
}
function ensureSettingsRealtime() {
  if (_settingsChannel || !supabase || typeof supabase.channel !== 'function') return
  try {
    _settingsChannel = supabase
      .channel('site_settings_rt')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, () => {
        invalidate('setting')
        _settingsListeners.forEach((fn) => { try { fn() } catch { /* noop */ } })
      })
      .subscribe()
  } catch { _settingsChannel = null }
}

export function useSettings() {
  // זריעה מיידית מתמונת-המצב השמורה → ההגדרות (פונטים/לוגו/תמונות) חלות מיד, בלי המתנה לרשת
  const [settings, setSettings] = useState(() => cachedSnapshot('settings') || {})
  useEffect(() => {
    let on = true
    const load = () => fetchSettings().then((s) => on && setSettings(s)).catch(() => {})
    load()

    // הצטרפות למנוי המשותף + רענון בעת חזרה ללשונית (גיבוי לנתונים טריים)
    _settingsListeners.add(load)
    // Realtime נפתח רק למשתמש מחובר (אדמין) — מבקרים אנונימיים אינם פותחים
    // חיבור websocket (חיסכון משמעותי במכסת ה-Realtime של Supabase). הם
    // מתעדכנים ממילא בטעינת העמוד ובחזרה ללשונית (focus).
    let cancelled = false
    if (supabase?.auth?.getSession) {
      supabase.auth.getSession()
        .then(({ data }) => { if (!cancelled && data?.session) ensureSettingsRealtime() })
        .catch(() => {})
    }
    // רענון בחזרה ללשונית — רק אם תמונת-המצב כבר ישנה (חוסך בקשות ו-Egress)
    const onFocus = () => { if (!cachedSnapshot('settings', FRESH_MS)) { invalidate('settings'); load() } }
    if (typeof window !== 'undefined') window.addEventListener('focus', onFocus)

    return () => {
      on = false
      cancelled = true
      _settingsListeners.delete(load)
      if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus)
    }
  }, [])
  return settings
}

// ---------- Newsletter (מאגר נרשמים + וובהוק לאוטומציות) ----------
// הכנסה + webhook מתבצעים דרך /api/newsletter-subscribe (צד שרת) — כך ה-webhook URL
// לא נחשף ללקוח (לא נשלח בתגובת Supabase ולא מופיע ב-bundle).
export async function subscribeNewsletter(email, source = 'site', page = '') {
  const clean = String(email || '').trim().toLowerCase()
  if (!clean) throw new Error('אימייל ריק')
  const res = await fetch('/api/newsletter-subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: clean, source, page: String(page || '').slice(0, 120) }),
  })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || `שגיאה (${res.status})`)
}

export async function listSubscribers() {
  const { data, error } = await supabase.from('newsletter_subscribers').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function deleteSubscriber(id) {
  const { error } = await supabase.from('newsletter_subscribers').delete().eq('id', id)
  if (error) throw error
}
