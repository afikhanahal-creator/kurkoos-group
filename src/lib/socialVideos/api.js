/* הצד של הדפדפן: רשימת הסרטונים והפוסטים מ-engine_docs (רק עובדי האתר, לפי ה-RLS),
   הסנכרון מול הרשתות (server/social-videos.js) ושינוי הכיתוב לפי סגנון (‎/api/claude). */
import { supabase } from '../supabase.js'
import { merged, rewritePrompt } from './core.js'
import { POSTS, VIDEOS } from './seed.js'

const T = () => supabase.from('engine_docs')
const rowsOf = async (collection) => {
  const { data, error } = await T().select('id,data').eq('collection', collection).limit(2000)
  if (error) throw error
  return data || []
}
export async function loadAll() {
  const [v, p, s] = await Promise.all([rowsOf('social_videos'), rowsOf('social_posts'), rowsOf('social_sync')])
  return { videos: merged(VIDEOS, v), posts: merged(POSTS, p), sync: (s[0] && s[0].data) || null }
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
