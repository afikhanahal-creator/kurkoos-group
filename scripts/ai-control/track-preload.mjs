// Loaded with `node --import ./scripts/ai-control/track-preload.mjs` by the GitHub Actions article agents.
// Watches every call to Anthropic / OpenAI / Gemini that the script makes (the SDKs use fetch), keeps the usage the
// provider returned, and before the process ends sends it to the AI control center (/api/ai-control, action ingest)
// under the job in AI_JOB. Without AI_CONTROL_SECRET it only prints a summary: the article is written exactly as before.
const PROVIDERS = [['api.anthropic.com', 'anthropic'], ['api.openai.com', 'openai'], ['generativelanguage.googleapis.com', 'google']]
const events = []
const orig = globalThis.fetch
if (orig) {
  globalThis.fetch = async (input, init) => {
    const url = String(typeof input === 'string' ? input : input?.url || '')
    const p = PROVIDERS.find(([h]) => url.includes(h))
    if (!p) return orig(input, init)
    const t0 = Date.now()
    try {
      const r = await orig(input, init)
      const ms = Date.now() - t0
      const ct = String(r.headers.get('content-type') || '')
      const d = ct.includes('json') ? await r.clone().json().catch(() => null) : null
      events.push({ job: process.env.AI_JOB, provider: p[1], model: d?.model || null, usage: d?.usage || null, ms, status: r.ok ? 'ok' : 'error', error: r.ok ? null : d?.error?.message || String(r.status), source: 'github', run_id: process.env.GITHUB_RUN_ID || null, reason: process.env.GITHUB_EVENT_NAME || null, at: new Date().toISOString() })
      return r
    } catch (e) {
      events.push({ job: process.env.AI_JOB, provider: p[1], status: 'error', error: String(e?.message || e), ms: Date.now() - t0, source: 'github', at: new Date().toISOString() })
      throw e
    }
  }
}
let sent = false
async function flush() {
  if (sent || !events.length) return
  sent = true
  const tokens = events.reduce((s, e) => s + (e.usage?.input_tokens || 0) + (e.usage?.output_tokens || 0) + (e.usage?.cache_read_input_tokens || 0), 0)
  console.log(`[ai-control] ${events.length} calls, ${tokens} tokens (${process.env.AI_JOB || 'no AI_JOB'})`)
  const base = String(process.env.AI_CONTROL_URL || 'https://www.kurkoos-group.co.il').replace(/\/$/, '')
  if (!process.env.AI_CONTROL_SECRET) { console.log('[ai-control] AI_CONTROL_SECRET is not set: usage not sent'); return }
  try {
    const r = await orig(`${base}/api/ai-control`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_CONTROL_SECRET}` }, body: JSON.stringify({ action: 'ingest', events }), signal: AbortSignal.timeout(10_000) })
    console.log(`[ai-control] sent: ${r.status}`)
  } catch (e) { console.log(`[ai-control] not sent: ${e.message}`) }
}
process.on('beforeExit', () => { flush() })
