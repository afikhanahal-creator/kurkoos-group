/* Kurkoos Academy: keeps versioned code and fonts, so the app opens fast. Course content, progress and documents are never kept here.
   The page itself is empty of any personal detail, so it is kept too: without a connection the app still opens (offline.js decides what it may show) */
const NAME = 'academy-2', OK = /^\/(assets\/[^?]+\.(js|css|woff2)|fonts\/(ui\/)?[a-z]+-[a-z0-9]+\.woff2|kurkoos-logo-h(-white)?\.svg)$/
const PAGE = '/academy'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then((c) => c.add(PAGE)).catch(() => {})) })
/* the page sends the list of its own files, because the first visit loads them before this worker exists. Files of older versions go away */
self.addEventListener('message', (e) => { const list = (Array.isArray(e.data) ? e.data : []).filter((p) => typeof p === 'string' && OK.test(p)).slice(0, 60); if (list.length) e.waitUntil(caches.open(NAME).then(async (c) => { for (const r of await c.keys()) { const p = new URL(r.url).pathname; if (p.startsWith('/assets/') && !list.includes(p)) await c.delete(r) } await Promise.all(list.map(async (p) => (await c.match(p)) || c.add(p).catch(() => {}))) })) })
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('academy-') && x !== NAME).map((x) => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (OK.test(u.pathname)) { e.respondWith(caches.open(NAME).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r }))); return }
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then((r) => { if (r.ok && !r.redirected) { const k = r.clone(); e.waitUntil(caches.open(NAME).then((c) => c.put(PAGE, k))) } return r }).catch(async () => (await (await caches.open(NAME)).match(PAGE)) || new Response('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>אין חיבור</title><body style="font:20px Arial;background:#07293a;color:#fff;display:grid;place-content:center;min-height:90vh;text-align:center"><h1>אין חיבור לאינטרנט</h1><p>הלמידה תמשיך מאותו מקום כשהחיבור יחזור.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
})
