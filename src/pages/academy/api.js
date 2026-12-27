/* The student's calls. The session is an HttpOnly cookie that the browser sends to /api/academy only: this code never sees it */
export async function call(type, body = {}, keepalive = false) {
  let r; try { r = await fetch('/api/academy', { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, type }) }) } catch { throw Object.assign(new Error('אין חיבור לאינטרנט'), { code: 0 }) }
  const out = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(out.error || 'משהו השתבש. מנסים שוב'), { code: r.status }); return out
}
/** What was written on the screen merges the same way the server merges it */
export function merge(p, patch) { const n = { ...p }; for (const [k, v] of Object.entries(patch)) { if (v && typeof v === 'object') { const part = { ...n[k] }; for (const [i, w] of Object.entries(v)) part[i] = w && typeof w === 'object' && !Array.isArray(w) ? { ...part[i], ...w } : w; n[k] = part } else n[k] = v } return n }
