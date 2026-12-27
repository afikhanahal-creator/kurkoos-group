/* Kurkoos Academy: keeps versioned code and fonts, so the app opens fast. Course content, progress and documents are never kept here */
const NAME = 'academy-1', OK = /^\/(assets\/[^?]+\.(js|css|woff2)|fonts\/almoni-\d+\.woff2|kurkoos-logo-h(-white)?\.svg)$/
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('academy-') && x !== NAME).map((x) => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  if (OK.test(u.pathname)) { e.respondWith(caches.open(NAME).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r }))); return }
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>אין חיבור</title><body style="font:20px Arial;background:#07293a;color:#fff;display:grid;place-content:center;min-height:90vh;text-align:center"><h1>אין חיבור לאינטרנט</h1><p>הלמידה תמשיך מאותו מקום כשהחיבור יחזור.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })))
})
