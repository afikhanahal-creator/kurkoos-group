/* הצד של הדפדפן: רשימת הסרטונים והפוסטים מ-engine_docs (רק עובדי האתר, לפי ה-RLS),
   הסנכרון מול הרשתות (server/social-videos.js) ושינוי הכיתוב לפי סגנון (‎/api/claude). */
import { supabase } from '../supabase.js'
import { uploadToCloudinary } from '../cms.js'
import { merged, mergedVideos, rewritePrompt } from './core.js'
import { reelProblem } from './schedule.js'
import { POSTS, VIDEOS } from './seed.js'

const T = () => supabase.from('engine_docs')
const rowsOf = async (collection) => {
  const { data, error } = await T().select('id,data').eq('collection', collection).limit(2000)
  if (error) throw error
  return data || []
}
export async function loadAll() {
  const [v, p, s] = await Promise.all([rowsOf('social_videos'), rowsOf('social_posts'), rowsOf('social_sync')])
  return { videos: mergedVideos(VIDEOS, v), posts: merged(POSTS, p), sync: (s[0] && s[0].data) || null }
}
async function put(collection, id, data) {
  // בלי שורה חזרה אין שגיאה כשההרשאה חסרה, ולכן מבקשים אותה: שמירה שלא נכתבה לא מוצגת כהצלחה
  const { data: out, error } = await T().upsert({ collection, id, data }, { onConflict: 'collection,id' }).select('id')
  if (error && error.code !== '42501') throw new Error('בודקים את החיבור לאינטרנט ומנסים שוב')
  if (error || !out || !out.length) throw new Error('לחשבון הזה אין הרשאה לשנות את הרשימה')
}
export const saveVideo = (id, data) => put('social_videos', id, data)
export const savePost = (key, data) => put('social_posts', key, data)

async function call(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('ההתחברות פגה. מתחברים שוב ומנסים')
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || `שגיאה ${r.status}`)
  return d
}
export const syncNow = () => call('/api/social-videos', { a: 'sync' })
export const adoptPosts = (keys) => call('/api/social-videos', { a: 'adopt', keys })
export async function rewrite(input) {
  const d = await call('/api/claude', { input: rewritePrompt(input), tier: 'default' })
  const text = String(d.text || '').trim().replace(/^```\w*\n?|```$/g, '').trim()
  if (!text || d.truncated) throw new Error('לא התקבל נוסח מלא. נסו שוב')
  return text
}

/* ---------- תזמון: התור של פונקציית השרת social, המשותף עם מנוע התוכן ---------- */
const social = (a, body) => call(`${import.meta.env.VITE_SUPABASE_URL || 'https://filnzlnvujnlazwcxbuq.supabase.co'}/functions/v1/social`, { a, ...body })
export const queueList = async () => (await social('list')).items || []
export const channels = () => social('status')
export async function enqueue(items) {
  const d = await social('enqueue', { items })
  if ((d.queued || []).length !== items.length) throw new Error('חלק מהערוצים כבר יצאו לפרסום. סוגרים ופותחים שוב כדי לראות את המצב')
}
export const cancelQueued = (item_ids) => social('cancel', { item_ids })
export const retryQueued = (only) => social('run', { only })

/* הסרטון לפרסום עולה ל-Cloudinary בלבד: סרטונים לא נשמרים ב-Supabase (CLAUDE.md), ולכן אין כאן מסלול חלופי */
export async function uploadReel(file) {
  if (file.size > 100 * 1048576) throw new Error('הקובץ גדול מ-100MB')
  const url = URL.createObjectURL(file)
  try {
    const meta = await new Promise((ok) => {
      const el = document.createElement('video')
      el.preload = 'metadata'; el.muted = true
      el.onloadedmetadata = () => ok({ width: el.videoWidth, height: el.videoHeight, duration: el.duration })
      el.onerror = () => ok({})
      el.src = url
    })
    const bad = file.type === 'video/mp4' ? reelProblem(meta) : 'צריך קובץ MP4'
    if (bad) throw new Error(bad)
    return { file: await uploadToCloudinary(file, 'social-videos'), dur: Math.round(meta.duration) }
  } finally { URL.revokeObjectURL(url) }
}
