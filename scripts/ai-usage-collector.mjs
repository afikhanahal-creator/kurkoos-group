#!/usr/bin/env node
// The office computer's collector for the AI control center (docs/ai-control/README.md, "המחשב המקומי").
//
// 1. Claude Code usage: reads the conversation files of Claude Code (~/.claude/projects/**/*.jsonl), where every answer
//    carries the tokens it used, and sends one total per job, day, model and folder. The scheduled tasks are recognised by
//    their task id in the conversation (afik-marketplace-agent, ibi-holdings-sheet-sync), the marketplace queue guard by the
//    first line of its prompt; everything else counts as manual sessions. The cost is the API list price "for comparison":
//    Claude Code runs on the subscription, so it is sent with cost_basis 'subscription' and kept apart from the real spend.
// 2. Local control: asks the control center what the owner wants for the local jobs and turns the Windows task on or off
//    (schtasks). Scheduled tasks of the Claude app are only reported (they are changed in the app).
//
// Usage:  node scripts/ai-usage-collector.mjs --no-control   send, but do not enable / disable the local tasks
//         node scripts/ai-usage-collector.mjs            send (needs ~/.ai-control/config.json: { "url", "secret" })
//         node scripts/ai-usage-collector.mjs --dry      print what would be sent, change nothing
//         node scripts/ai-usage-collector.mjs --days 35  how far back (default 35)
// Nothing leaves the computer except numbers: no text of any conversation is sent.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync, createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const HOME = homedir()
const DIR = process.env.AI_CONTROL_HOME || join(HOME, '.ai-control')   // AI_CONTROL_HOME: another state folder (tests)
const STATE = join(DIR, 'collector-state.json')
const CONFIG = join(DIR, 'config.json')
const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const NO_CONTROL = args.includes('--no-control')   // report only: leave the local tasks as they are
const DAYS = Number(args[args.indexOf('--days') + 1]) > 0 && args.includes('--days') ? Number(args[args.indexOf('--days') + 1]) : 35

/* which job a conversation belongs to (pure, tested) */
export const MARKERS = [
  { job: 'PC-CC-MARKETPLACE', test: (t) => t.includes('afik-marketplace-agent') },
  { job: 'PC-CC-IBI', test: (t) => t.includes('ibi-holdings-sheet-sync') },
  { job: 'PC-WIN-MARKETQUEUE', test: (t) => t.includes('You carry out a request from the Marketplace queue') },
]
export function jobOf(firstUserTexts) {
  const t = firstUserTexts.join('\n').slice(0, 20_000)
  return MARKERS.find((m) => m.test(t))?.job || 'PC-CC-SESSIONS'
}
const ilDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })
/** the folder a project directory name stands for, short (C--Users-HP-Projects-afik-hanahal → afik-hanahal) */
export function folderOf(dirName) {
  if (/scratch-workspaces/.test(dirName)) return 'scratch'
  const parts = dirName.split('-').filter(Boolean)
  const i = parts.lastIndexOf('Projects') >= 0 ? parts.lastIndexOf('Projects') : parts.lastIndexOf('Downloads') >= 0 ? parts.lastIndexOf('Downloads') : parts.lastIndexOf('Desktop')
  return (i >= 0 ? parts.slice(i + 1) : parts.slice(-2)).join('-').slice(0, 60) || dirName.slice(-40)
}

/** one conversation (its lines, an array or an async stream) → { job, folder, session, firstAt, rows: { 'day|model': {...} } } */
export async function readConversation(lines, dirName) {
  const firstUser = []
  const msgs = new Map()   // message id → { at, model, usage } (an answer is written several times as it streams: the last one counts)
  let session = null, firstAt = null
  for await (const line of lines) {
    if (!line) continue
    let x; try { x = JSON.parse(line) } catch { continue }
    if (x.sessionId) session = session || x.sessionId
    if (x.type === 'user' && firstUser.length < 3 && x.message) {
      const c = x.message.content
      firstUser.push(typeof c === 'string' ? c : JSON.stringify(c).slice(0, 8000))
    }
    if (x.type === 'assistant' && x.message?.usage && x.message?.id && x.timestamp) {
      if (!firstAt) firstAt = x.timestamp
      msgs.set(x.message.id, { at: x.timestamp, model: x.message.model || 'unknown', usage: x.message.usage })
    }
  }
  const job = jobOf(firstUser)
  const rows = {}
  for (const m of msgs.values()) {
    if (m.model === '<synthetic>') continue
    const k = `${ilDay(m.at)}|${m.model}`
    const r = rows[k] || (rows[k] = { calls: 0, in: 0, out: 0, cr: 0, cw: 0, last: m.at })
    r.calls++; r.in += m.usage.input_tokens || 0; r.out += m.usage.output_tokens || 0
    r.cr += m.usage.cache_read_input_tokens || 0; r.cw += m.usage.cache_creation_input_tokens || 0
    if (m.at > r.last) r.last = m.at
  }
  return { job, folder: folderOf(dirName), session, firstAt, rows }
}

function walk(root, since) {
  const out = []
  if (!existsSync(root)) return out
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const dir = join(root, d.name)
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
      const p = join(dir, f.name); const st = statSync(p)
      if (st.mtimeMs >= since) out.push({ p, dir: d.name, size: st.size, mtime: st.mtimeMs })
    }
  }
  return out
}

async function main() {
  mkdirSync(DIR, { recursive: true })
  const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { files: {}, sentRuns: [] }
  const cfg = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8')) : {}
  const url = String(process.env.AI_CONTROL_URL || cfg.url || 'https://www.kurkoos-group.co.il').replace(/\/$/, '')
  const secret = process.env.AI_CONTROL_SECRET || cfg.secret
  const since = Date.now() - DAYS * 86400_000
  const files = walk(join(HOME, '.claude', 'projects'), since)
  // a file that did not change since the last run is not read again
  for (const f of files) {
    const s = state.files[f.p]
    if (s && s.size === f.size && s.mtime === f.mtime) continue
    // line by line: one conversation file can pass 500 MB
    try { state.files[f.p] = { size: f.size, mtime: f.mtime, ...(await readConversation(createInterface({ input: createReadStream(f.p, 'utf8'), crlfDelay: Infinity }), f.dir)) } } catch (e) { console.log(`skip ${basename(f.p)}: ${e.message}`) }
  }
  for (const k of Object.keys(state.files)) if (!files.some((f) => f.p === k)) delete state.files[k]

  // totals per job | day | model | folder
  const { costOf } = await import(pathToFileURL(join(import.meta.dirname, '..', 'src', 'lib', 'aiControl', 'logic.js')).href)
  const agg = {}
  const runs = []
  for (const [path, c] of Object.entries(state.files)) {
    for (const [k, r] of Object.entries(c.rows || {})) {
      const [day, model] = k.split('|')
      const key = `${c.job}|${day}|${model}|${c.folder}`
      const a = agg[key] || (agg[key] = { job: c.job, day, model, folder: c.folder, calls: 0, in: 0, out: 0, cr: 0, cw: 0, last: r.last })
      a.calls += r.calls; a.in += r.in; a.out += r.out; a.cr += r.cr; a.cw += r.cw; if (r.last > a.last) a.last = r.last
    }
    // a scheduled task's conversation is one run
    if (c.job !== 'PC-CC-SESSIONS' && c.session && c.firstAt && !state.sentRuns.includes(c.session)) runs.push({ job: c.job, at: c.firstAt, outcome: 'ran', session: c.session, path })
  }
  const events = Object.values(agg).map((a) => {
    const usage = { input_tokens: a.in, output_tokens: a.out, cache_read_input_tokens: a.cr, cache_creation_input_tokens: a.cw }
    return { job: a.job, provider: 'claude-code', model: a.model, feature: a.folder, calls: a.calls, usage, cost_usd: costOf(a.model, usage).usd, cost_basis: 'subscription', at: a.last, source: 'collector', dedupe: `cc:${a.job}:${a.day}:${a.model}:${a.folder}`, reason: 'Claude Code' }
  })
  const byJob = {}
  for (const e of events) { const j = byJob[e.job] || (byJob[e.job] = { calls: 0, tokens: 0, usd: 0 }); j.calls += e.calls; j.tokens += e.usage.input_tokens + e.usage.output_tokens + e.usage.cache_read_input_tokens + e.usage.cache_creation_input_tokens; j.usd += e.cost_usd || 0 }
  console.log(`Claude Code, last ${DAYS} days (API list price for comparison; the subscription is what is paid):`)
  for (const [j, v] of Object.entries(byJob).sort((a, b) => b[1].usd - a[1].usd)) console.log(`  ${j.padEnd(20)} ${String(v.calls).padStart(6)} answers  ${(v.tokens / 1e6).toFixed(1).padStart(7)}M tokens  ~$${v.usd.toFixed(2)}`)
  console.log(`  ${events.length} rows, ${runs.length} new scheduled runs`)

  if (DRY) { writeFileSync(STATE, JSON.stringify(state)); return }
  if (!secret) { console.log(`No secret: put { "url": "${url}", "secret": "<AI_CONTROL_SECRET>" } in ${CONFIG}`); writeFileSync(STATE, JSON.stringify(state)); return }
  const post = (b) => fetch(`${url}/api/ai-control`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` }, body: JSON.stringify(b), signal: AbortSignal.timeout(30_000) })
  for (let i = 0; i < events.length; i += 200) {
    const r = await post({ action: 'ingest', events: events.slice(i, i + 200) })
    console.log(`ingest ${i}-${i + 200}: ${r.status}`)
    if (!r.ok) { writeFileSync(STATE, JSON.stringify(state)); process.exitCode = 1; return }
  }
  if (runs.length) {
    const r = await post({ action: 'ingest', runs: runs.map(({ job, at, outcome }) => ({ job, at, outcome })) })
    if (r.ok) state.sentRuns = [...state.sentRuns, ...runs.map((x) => x.session)].slice(-2000)
  }

  // local control: the Windows task follows the owner's choice in the control center
  if (NO_CONTROL) { writeFileSync(STATE, JSON.stringify(state)); return }
  const d = await fetch(`${url}/api/ai-control?action=desired`, { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.json() : { jobs: [] })).catch(() => ({ jobs: [] }))
  for (const j of d.jobs || []) {
    if (j.trigger === 'windows_task' && j.trigger_ref && process.platform === 'win32') {
      const want = j.status === 'active'
      let enabled = null
      try { enabled = !/Disabled/i.test(execFileSync('schtasks', ['/Query', '/TN', j.trigger_ref, '/FO', 'LIST'], { encoding: 'utf8' })) } catch { console.log(`windows task ${j.trigger_ref}: not found`); continue }
      if (enabled !== want) {
        try { execFileSync('schtasks', ['/Change', '/TN', j.trigger_ref, want ? '/ENABLE' : '/DISABLE'], { encoding: 'utf8' }); console.log(`windows task ${j.trigger_ref}: ${want ? 'enabled' : 'disabled'} (control center: ${j.status})`) } catch (e) { console.log(`windows task ${j.trigger_ref}: ${e.message}`) }
      }
    } else if (j.trigger === 'claude_scheduled' && j.status !== 'active') {
      console.log(`NOTE: ${j.id} (${j.trigger_ref}) is "${j.status}" in the control center: pause it in the Claude app › Scheduled`)
    }
  }
  writeFileSync(STATE, JSON.stringify(state))
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exitCode = 1 })
