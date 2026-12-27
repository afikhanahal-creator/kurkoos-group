// Keeps the Google review requests going while the admin screen is closed: asks the site for the next message until the queue is empty,
// the day's cap is reached or sending hours are over (server/reviews.js decides all of that). No model, no cost. The log is public: counts only.
const secret = process.env.AI_CONTROL_SECRET
if (!secret) { console.error('AI_CONTROL_SECRET is not set'); process.exit(1) }
const end = Date.now() + 24 * 60e3
let sent = 0, last = ''
while (Date.now() < end) {
  const r = await fetch('https://www.kurkoos-group.co.il/api/reviews', { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: '{"type":"tick"}', signal: AbortSignal.timeout(58_000) })
  if (!r.ok) { console.error(`HTTP ${r.status}`); process.exit(1) }
  const d = await r.json()
  if (d.state === 'sent') sent++
  last = `${d.state}, left ${Number(d.left) || 0}, line ${/^(afik|direct)$/.test(d.line) ? d.line : 'none'}`
  if (!d.left || d.state === 'paused' || d.state === 'no-line' || !(d.nextAt - Date.now() < 10 * 60e3)) break
  await new Promise((ok) => setTimeout(ok, Math.max(d.nextAt - Date.now(), 3000) + 500))
}
console.log(`sent: ${sent} (${last})`)
