// Sends the API credit balance, as Anthropic's Billing page shows it, to the AI control center.
// Usage: node scripts/ai-control/send-balance.mjs 3.80 [--plan 71.50] [--dry]
//   3.80   "Credit balance" · --plan  what is left of the Claude plan's monthly credits ("Promotional credits"), only when the page shows them
// The address and the secret are in ~/.ai-control/config.json, as for ai-usage-collector.mjs. The secret is never printed.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const money = (v) => (/^\$?\d{1,3}(,?\d{3})*(\.\d{1,2})?$/.test(String(v ?? '').trim()) ? Number(String(v).replace(/[$,\s]/g, '')) : null)
const args = process.argv.slice(2), dry = args.includes('--dry'), p = args.indexOf('--plan')
const usd = money(args[0]), plan = p < 0 ? undefined : money(args[p + 1])

async function main() {
  if (usd == null || plan === null) throw new Error('the balance must be an amount in dollars, such as 3.80')
  const body = { action: 'balance', usd, ...(plan !== undefined && { plan_left: plan }) }
  if (dry) { console.log(JSON.stringify(body)); return }
  let cfg = {}
  try { cfg = JSON.parse(readFileSync(join(homedir(), '.ai-control', 'config.json'), 'utf8').replace(/^﻿/, '')) } catch { /* reported below */ }
  if (!cfg.url || !cfg.secret) throw new Error('~/.ai-control/config.json has no url or secret')
  const r = await fetch(`${cfg.url}/api/ai-control`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.secret}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.ok) throw new Error(`the control center answered ${r.status} ${d.error || ''}`)
  console.log(`Saved: $${d.usd}${d.plan_left == null ? '' : ` + $${d.plan_left} of the plan`}`)
}
main().catch((e) => { console.error(`Not saved: ${e.message}`); process.exitCode = 1 })
