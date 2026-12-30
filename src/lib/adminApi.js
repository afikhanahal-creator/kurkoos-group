/* POST to one of the site's own /api handlers with the signed-in admin's token */
import { supabase } from './supabase.js'

export async function adminPost(route, body = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('נדרשת התחברות')
  const res = await fetch(`/api/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) })
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(out.error || `שגיאה (${res.status})`), { code: out.code, fix: out.fix })
  return out
}
export const fetchSearch = (days = 28) => adminPost('search-console', { type: 'dashboard', days })
export const fetchIndexState = (from = 0) => adminPost('search-console', { type: 'index', from })
export const fetchLastScan = () => adminPost('search-console', { type: 'index-last' })
export const fetchRanks = () => adminPost('search-console', { type: 'rank-last' })
export const runRanks = () => adminPost('search-console', { type: 'rank-run' })
export const sendToBing = () => adminPost('search-console', { type: 'bing' })
export const connectSearch = () => adminPost('search-console', { type: 'connect' })
export const disconnectSearch = () => adminPost('search-console', { type: 'disconnect' })
export const fetchOps = () => adminPost('ops')
