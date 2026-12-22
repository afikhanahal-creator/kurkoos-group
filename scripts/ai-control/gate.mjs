// The AI control center's gate for a GitHub Actions job (docs/ai-control/README.md).
//   node scripts/ai-control/gate.mjs KG-GH-YAZAMUT          → writes run=true|false to $GITHUB_OUTPUT
//   node scripts/ai-control/gate.mjs --done KG-GH-YAZAMUT   → reports whether this run published something (effect)
// Fails open: no secret, no answer or an error → the job runs as it always did.
import { appendFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
const args = process.argv.slice(2)
const done = args[0] === '--done'
const job = done ? args[1] : args[0]
const base = String(process.env.AI_CONTROL_URL || 'https://www.kurkoos-group.co.il').replace(/\/$/, '')
const secret = process.env.AI_CONTROL_SECRET
const out = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); console.log(`${k}=${v}`) }
if (!/^[A-Z0-9][A-Z0-9_-]{2,63}$/.test(String(job || ''))) { console.log('no job id'); out('run', 'true'); process.exit(0) }
if (!secret) { console.log('[ai-control] AI_CONTROL_SECRET is not set: running as before'); if (!done) out('run', 'true'); process.exit(0) }
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` }
try {
  if (done) {
    let effect = 0
    try { effect = execSync('git rev-parse HEAD').toString().trim() !== process.env.GITHUB_SHA ? 1 : 0 } catch {}
    const r = await fetch(`${base}/api/ai-control`, { method: 'POST', headers: H, body: JSON.stringify({ action: 'ingest', runs: [{ job, outcome: 'effect', effect }] }), signal: AbortSignal.timeout(10_000) })
    console.log(`[ai-control] effect ${effect} sent: ${r.status}`)
  } else {
    const r = await fetch(`${base}/api/ai-control?action=gate&job=${job}`, { headers: H, signal: AbortSignal.timeout(10_000) })
    const d = r.ok ? await r.json() : { run: true }
    if (d.run === false) console.log(`[ai-control] skipped: ${d.why}`)
    out('run', d.run === false ? 'false' : 'true')
  }
} catch (e) { console.log(`[ai-control] ${e.message}: running as before`); if (!done) out('run', 'true') }
