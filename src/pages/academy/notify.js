/* notifications of this browser. The permission is asked only after a tap on a button that says what will come */
export const inside = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const can = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const reg = () => navigator.serviceWorker.getRegistration('/academy')
const current = async () => { try { return can() ? (await (await reg())?.pushManager.getSubscription()) || null : null } catch { return null } }
/** off | on | denied | install (an iPhone outside the installed app) | none. A device whose key was replaced signs up again by itself */
export async function pushState(api) {
  if (!can()) return isIos() && !inside() ? 'install' : 'none'
  if (Notification.permission === 'denied') return 'denied'
  const s = await current(); if (!s || Notification.permission !== 'granted') return 'off'
  const { key, on } = await api('push-key'), id = await idOf(s.endpoint); if (b64(s.options.applicationServerKey) !== key) { await s.unsubscribe(); await sign(api, key); return 'on' } if (!on.includes(id)) await api('push-on', { sub: s.toJSON() }); return 'on'
}
const idOf = async (e) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 14)
async function sign(api, key) { const r = await reg(); if (!r) throw new Error('האפליקציה עוד נטענת. מנסים שוב בעוד רגע'); const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); await api('push-on', { sub: s.toJSON() }) }
/* the key is brought before the tap: Safari wants the sign-up to follow the tap at once, with no waiting on the network in between */
let ready = null; export const warm = (api) => { ready = api('push-key').then((x) => x.key).catch(() => null) }
export async function pushOn(api) { const p = await Notification.requestPermission(); if (p !== 'granted') return p === 'denied' ? 'denied' : 'off'; await sign(api, (await ready) || (await api('push-key')).key); return 'on' }
export async function pushOff(api) { const s = await current(); if (!s) return; await api('push-off', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe().catch(() => {}) }
