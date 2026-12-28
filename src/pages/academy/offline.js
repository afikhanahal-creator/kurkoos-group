/* Learning without a connection. Kept in this browser only (IndexedDB), and never in a shared cache: the student's own page and the chapters
   that were already opened, without the answers of the tests, for seven days from the last time the server confirmed the permission.
   Signing out, a closed account or another student on the same device erase it. Documents are never kept. */
import { merge } from './api.js'
const DAYS = 7, FLAG = 'acad-offline', Q = 'acad-queue'
const get = (k) => { try { return localStorage.getItem(k) } catch { return null } }, put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private window */ } }
export const offlineOn = () => (get(FLAG) ?? (window.matchMedia('(pointer: coarse)').matches ? '1' : '0')) === '1'
export const setOffline = (on) => { put(FLAG, on ? '1' : '0'); if (!on) wipe() }
const open = () => new Promise((ok, no) => { const r = indexedDB.open('academy', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
async function tx(mode, f) { const d = await open(); try { return await new Promise((ok, no) => { const t = d.transaction('k', mode), r = f(t.objectStore('k')); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error) }) } finally { d.close() } }
export const wipe = () => tx('readwrite', (s) => s.clear()).catch(() => {})
/** Everything of this student on this device: on signing out, and when somebody else signs in */
export const forget = async () => { put(Q, null); put('acad-who', null); try { for (const k of Object.keys(localStorage)) if (k.startsWith('acad-draft-')) localStorage.removeItem(k) } catch { /* private window */ } await wipe() }
export async function keepMe(data) {
  try {
    if (get('acad-who') && get('acad-who') !== data.me.key) await forget(); put('acad-who', data.me.key)
    if (!offlineOn() || !data.course) { await wipe(); return }
    const may = new Set(data.course.lessons.map((l) => `l-${l.n}`)), keys = (await tx('readonly', (s) => s.getAllKeys())) || []
    await tx('readwrite', (s) => { for (const k of keys) if (k !== 'me' && !may.has(k)) s.delete(k); return s.put({ key: data.me.key, at: Date.now(), data }, 'me') })
  } catch { /* the learning goes on without it */ }
}
export async function readMe() {
  try { const x = await tx('readonly', (s) => s.get('me')); if (!x || !offlineOn()) return null; const age = Date.now() - x.at, end = x.data.me.rights.view_until; if (age < 0 || age > DAYS * 86400e3 || (end && Date.parse(end) < Date.now())) { await wipe(); return null } return { ...x.data, saved: x.at } } catch { return null }
}
/** true when it is really on the device: a full disk or a private window must not look like a success */
export const keepLesson = (key, n, lesson) => (offlineOn() ? tx('readwrite', (s) => s.put({ key, lesson }, `l-${n}`)).then(() => true, () => false) : Promise.resolve(false))
export const readLesson = async (key, n) => { try { const x = await tx('readonly', (s) => s.get(`l-${n}`)); return x?.key === key ? x.lesson : null } catch { return null } }
export const keptLessons = async () => { try { return ((await tx('readonly', (s) => s.getAllKeys())) || []).filter((k) => k !== 'me').map((k) => +k.slice(2)) } catch { return [] } }
/** What is on this device now: which chapters, and how much room each one takes */
export const keptInfo = async (key) => { try { const all = (await tx('readonly', (s) => s.getAll())) || []; return all.filter((x) => x.lesson && x.key === key).map((x) => ({ n: x.lesson.n, kb: Math.max(1, Math.round(new Blob([JSON.stringify(x.lesson)]).size / 1024)) })) } catch { return [] } }
export const dropLesson = (n) => tx('readwrite', (s) => s.delete(`l-${n}`)).catch(() => {})
/* what was written and did not reach the server yet. It survives a closed page, a dead battery and a session that ended */
export const keepQueue = (key, patch, base) => put(Q, Object.keys(patch).length ? JSON.stringify({ key, patch, base }) : null)
export const readQueue = (key) => { try { const q = JSON.parse(get(Q)); return q?.key === key ? q : null } catch { return null } }
export const dropQueue = () => put(Q, null)
export { merge }
/* two digits for this browser: active time is counted for each device by itself */
export const device = () => { let d = get('acad-dev'); if (!/^\d{1,2}$/.test(d || '')) { d = String(Math.floor(Math.random() * 100)); put('acad-dev', d) } return d }
