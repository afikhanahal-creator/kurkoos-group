// Post stack approval queue UI. Approval only marks status locally; nothing publishes or schedules.
import { POST_STACK, ANNUAL_CALENDAR, stackSummary } from './poststack.js'
// the post previews are image files next to this module (webp, about 60 KB each), not base64 inside the code:
// the code stays small and the site keeps under its deploy size cap
const POST_IMAGES = new Proxy({}, { get: (_, name) => typeof name === 'string' && /\.jpe?g$/i.test(name) ? new URL('./poststack/' + name.replace(/\.jpe?g$/i, '.webp'), import.meta.url).href : undefined })

const KEY = 'kurkoos-poststack-status-v1'
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
const save = (s) => localStorage.setItem(KEY, JSON.stringify(s))
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export function viewStack() {
  const st = load()
  const ready = POST_STACK.map((p) => ({ ...p, status: st[p.id] || p.status }))
  const sum = stackSummary(ready)
  const cards = ready.map((p) => `
    <article style="background:#f7f8fa;border:1px solid #8fb6c8;border-radius:14px;overflow:hidden">
      <img src="${POST_IMAGES[p.file.split('/').pop()] || ''}" alt="${esc(p.headline)}" loading="lazy" style="width:100%;aspect-ratio:4/5;object-fit:cover;display:block">
      <div style="padding:14px;color:#07293a">
        <div style="font-size:13px;color:#105572">${esc(p.date)} · ${esc(p.category)} · ${esc(p.style)}</div>
        <h3 style="margin:6px 0">${esc(p.headline)}</h3>
        <p style="margin:0 0 8px">${esc(p.caption)}</p>
        <p style="margin:0 0 10px"><b>${esc(p.cta)}</b></p>
        <div style="display:flex;gap:8px;align-items:center">
          <button type="button" data-stack-approve="${p.id}" style="background:#07293a;color:#f7f8fa;border:0;border-radius:999px;padding:8px 16px;cursor:pointer">אישור</button>
          <button type="button" data-stack-reject="${p.id}" style="background:transparent;color:#a90b0c;border:1px solid #a90b0c;border-radius:999px;padding:8px 16px;cursor:pointer">דחייה</button>
          <span>${p.status === 'approved' ? 'מאושר' : p.status === 'rejected' ? 'נדחה' : 'ממתין לאישור'}</span>
        </div>
      </div>
    </article>`).join('')
  return `<section style="padding:20px">
    <h2 style="color:#07293a;margin:0 0 6px">מחסנית פוסטים מוכנים</h2>
    <p style="color:#105572;margin:0 0 16px">${ready.length} פוסטים מוכנים · ${sum.approved || 0} מאושרים · לוח שנתי ${ANNUAL_CALENDAR.length} משבצות. אישור כאן לא מפרסם ולא מתזמן.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px">${cards}</div>
  </section>`
}

export function bindStack(main, redraw) {
  main.addEventListener('click', (e) => {
    const a = e.target.closest('[data-stack-approve],[data-stack-reject]')
    if (!a) return
    const st = load()
    if (a.dataset.stackApprove) st[a.dataset.stackApprove] = 'approved'
    if (a.dataset.stackReject) st[a.dataset.stackReject] = 'rejected'
    save(st); redraw()
  })
}
