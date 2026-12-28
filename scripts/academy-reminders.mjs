// Asks the academy to send the reminders whose time has come (server/academy.js, remindAll). No names here: the log is public, numbers only
const secret = process.env.AI_CONTROL_SECRET
if (!secret) { console.error('AI_CONTROL_SECRET is not set'); process.exit(1) }
const r = await fetch('https://www.kurkoos-group.co.il/api/academy', { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }, body: '{"type":"remind-tick"}', signal: AbortSignal.timeout(58_000) })
if (!r.ok) { console.error(`HTTP ${r.status}`); process.exit(1) }
const d = await r.json()
console.log(`due: ${Number(d.due) || 0}, sent: ${Number(d.sent) || 0}`)
