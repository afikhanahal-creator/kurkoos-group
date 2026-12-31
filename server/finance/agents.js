// The daily run (Vercel cron) and the automations it drives. Each automation records its own
// last run, status and error in fin_automations, and each agent records its batch in fin_agent_runs.
import { nis } from './format-server.js'
import { escHtml as esc } from '../../src/pages/finance/format.js'
import { env, TIME_BUDGET_MS } from './env.js'
import { financeFrom, resendPost } from './http.js'
import { rpc, sb, one, patch, insert, agentRun, audit } from './db.js'
import { syncMailbox, processStored, MAX_ATTEMPTS, sweepEmailDuplicates, accessTokenFor, PROVIDERS } from './pipeline.js'

export function newRuns(trigger) {
  const make = async () => ({
    scanner: await agentRun('scanner', trigger),
    collector: await agentRun('collector', trigger),
    ocr: await agentRun('ocr', trigger),
    validation: await agentRun('validation', trigger),
    classification: await agentRun('classification', trigger),
  })
  return make()
}
export async function closeRuns(runs) {
  for (const r of Object.values(runs)) await r.done()
}
/* A run whose function was killed (a timeout, a deploy) stays "running" for ever and the agents screen shows it as
   work in progress. After 15 minutes it is closed as cut off. It did not finish, so it is not counted as a success. */
export async function closeStaleRuns() {
  const before = encodeURIComponent(new Date(Date.now() - 15 * 60_000).toISOString())
  await sb(`fin_agent_runs?status=eq.running&started_at=lt.${before}`, { method: 'PATCH', body: { status: 'partial', finished_at: new Date().toISOString(), details: { interrupted: true, error: 'הריצה נקטעה לפני שהסתיימה' } }, prefer: 'return=minimal' })
  // minute runs of the scan that did nothing say nothing: after an hour they are removed (the scan's own tables keep
  // what was read, message by message)
  const hour = encodeURIComponent(new Date(Date.now() - 3600_000).toISOString())
  await sb(`fin_agent_runs?trigger=eq.scan&processed=eq.0&errors=eq.0&started_at=lt.${hour}`, { method: 'DELETE', prefer: 'return=minimal' })
}
/* an upload touches only the reading agents */
export async function newDocRuns(trigger) {
  const ocr = await agentRun('ocr', trigger); const validation = await agentRun('validation', trigger); const classification = await agentRun('classification', trigger)
  return { ocr, validation, classification, collector: { stat: { processed: 0, errors: 0, details: {} }, done: async () => {} }, scanner: { stat: { processed: 0, errors: 0, details: {} }, done: async () => {} } }
}

const nextRun = (frequency, cfg = {}) => {
  const d = new Date()
  d.setUTCHours(3, 23, 0, 0)
  if (frequency === 'daily') d.setUTCDate(d.getUTCDate() + 1)
  else if (frequency === 'weekly') d.setUTCDate(d.getUTCDate() + 7)
  else if (frequency === 'monthly') { d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(Number(cfg.day) || 1) }
  else return null
  return d.toISOString()
}

async function automation(key, fn, { force = false } = {}) {
  const a = await one(`fin_automations?key=eq.${key}&select=*`)
  if (!a) return { key, status: 'missing' }
  if (!a.enabled && !force) return { key, status: 'disabled' }
  if (!force && a.frequency === 'monthly' && new Date().getUTCDate() !== (Number(a.config?.day) || 1)) return { key, status: 'not_today' }
  let status = 'ok'; let error = null; let result = null
  try { result = await fn(a.config || {}) } catch (e) { status = 'error'; error = String(e.message || e).slice(0, 500) }
  await patch(`fin_automations?key=eq.${key}`, { last_run_at: new Date().toISOString(), last_status: status, last_error: error, next_run_at: nextRun(a.frequency, a.config), updated_at: new Date().toISOString() }).catch(() => {})
  return { key, status, error, result }
}

export async function syncAll({ mailboxId, trigger = 'manual', started = Date.now(), user, onlyBackfill = false, recentOnly = false } = {}) {
  // recentOnly (the quick collection): only mailboxes that already had their first scan and owe no history scan
  let boxes = (await sb(`fin_mailboxes?status=in.(active,error)${mailboxId ? `&id=eq.${mailboxId}` : ''}${onlyBackfill ? '&backfill_pending=is.true' : ''}${recentOnly ? '&last_sync_at=not.is.null&or=(backfill_pending.is.null,backfill_pending.is.false)' : ''}&select=*&order=last_scan_at.asc.nullsfirst`)) || []
  if (user && user.role === 'employee') boxes = boxes.filter((b) => b.connected_by === user.id)
  const runs = await newRuns(trigger)
  const results = []
  for (const mb of boxes) {
    if (Date.now() - started > TIME_BUDGET_MS) { results.push({ mailbox: mb.email, complete: false, error: null, deferred: true }); continue }
    results.push(await syncMailbox(mb, started, runs, trigger))
  }
  runs.scanner.stat.details.mailboxes = boxes.length
  await closeRuns(runs)
  // what this run cost in Claude calls (triage + reading + second reading), for the history scan's running total
  results.cost_usd = Math.round(((runs.ocr.stat.details.cost_usd || 0) + (runs.collector.stat.details.triage_usd || 0)) * 10000) / 10000
  return results
}

/* failed readings whose backoff time has come (15 min, 1 h, 4 h, 12 h), and documents stuck "in processing"
   because a function died half way (a deploy, a timeout). Nothing is lost: the original file is always stored. */
export async function retryFailed({ max = MAX_ATTEMPTS, started = Date.now(), trigger = 'retry', force = false, stuckOnly = false } = {}) {
  const now = encodeURIComponent(new Date().toISOString())
  const due = force ? '' : `&or=(next_retry_at.is.null,next_retry_at.lte.${now})`
  // failures counts readings that failed in a row (a success resets it), so successful re-reads never use up retries
  const docs = stuckOnly ? [] : (await sb(`fin_documents?status=eq.failed&failures=lt.${max}&file_path=not.is.null${due}&select=*&order=updated_at.asc&limit=20`)) || []
  const stuckBefore = encodeURIComponent(new Date(Date.now() - 10 * 60_000).toISOString())
  const stuck = (await sb(`fin_documents?status=eq.processing&failures=lt.${MAX_ATTEMPTS}&file_path=not.is.null&or=(stage_at.lt.${stuckBefore},and(stage_at.is.null,created_at.lt.${stuckBefore}))&select=*&limit=20`)) || []
  if (!docs.length && !stuck.length) return { retried: 0, recovered: 0, stuck: 0 }
  // the nightly retries are automatic readings too: over the cap they wait for the next night (a person's "read again" does not)
  if (!force) { const { overBudget } = await import('./budget.js'); const cap = await overBudget().catch(() => ({ over: false })); if (cap.over) return { retried: 0, recovered: 0, stuck: stuck.length, budget: cap.over } }
  const runs = await newDocRuns(trigger)
  let ok = 0; let unstuck = 0
  for (const d of [...stuck, ...docs]) {
    // a reading takes up to ~20 s: never start one that cannot finish inside the function limit
    if (Date.now() - started > TIME_BUDGET_MS - 20_000) break
    const r = await processStored(d, runs, 'retry', started)
    if (r && ((r.status && r.status !== 'failed') || r.absorbed)) { ok++; if (d.status === 'processing') unstuck++ }
  }
  await closeRuns(runs)
  return { retried: docs.length, recovered: ok, stuck: stuck.length, unstuck }
}

/* the engine between the nightly runs: recover and retry, and when the last collection is older than the
   configured gap, a short incremental collection. Runs when the cron calls it or when someone opens the app. */
export async function engineTick({ started = Date.now(), trigger = 'tick', force = false, collect = false } = {}) {
  // an admin's "check the mailboxes now" runs whatever the engine is doing
  if (collect) return { collect: await quickCollectTick({ started, force: true }) }
  let claimed = force
  if (!claimed) {
    const r = await rpc('fin_engine_claim', { p_minutes: 5 }).catch((e) => (/fin_engine_claim|schema cache/.test(String(e.message)) ? 'missing' : false))
    if (r === 'missing') return { skipped: 'not_installed', hint: 'run supabase/finance.sql (v9)' }
    claimed = r === true
  }
  if (!claimed) return { skipped: 'busy' }
  // collection and retries happen once a night (runDaily). Between nights only documents a crashed function left
  // "in processing" are read again (an admin can force a full retry from the agents screen)
  const out = { retry: await retryFailed({ started, trigger, stuckOnly: !force }) }
  // every 15 minutes: the connected mailboxes are checked for new mail, so an invoice is in the system minutes after it
  // arrives (the night pass stays as the double check). Cheap: only messages never seen are read (fin_mail_seen), the
  // same ones the night would read; nothing runs over the spending cap. FINANCE_QUICK_COLLECT=0 turns it off.
  try { out.collect = await quickCollectTick({ started }) } catch (e) { out.collect = { error: String(e.message || e).slice(0, 200) } }
  // once an hour: an email document that is the same as one already in the system joins it (no duplicate waits in the lists)
  try { out.duplicates = await duplicateSweepTick({ force }) } catch { /* the next tick tries again */ }
  // a document waiting without a company is asked once who it is for (the company written on it, also by hand)
  try { out.companies = await companyHealTick({ started }) } catch (e) { out.companies = { error: String(e.message || e).slice(0, 200) } }
  try { const { flushOutbound } = await import('./outbound.js'); out.outbound = await flushOutbound({ budgetMs: 8_000 }) } catch { /* optional */ }
  return out
}

export const QUICK_COLLECT_MINUTES = 15
export async function quickCollectTick({ started = Date.now(), force = false } = {}) {
  if (!force && process.env.FINANCE_QUICK_COLLECT === '0') return null
  const row = await one('fin_settings?key=eq.quick_collect_at&select=value').catch(() => null)
  const last = Date.parse(row?.value || '') || 0
  if (!force && Date.now() - last < QUICK_COLLECT_MINUTES * 60_000) return null
  const { overBudget } = await import('./budget.js'); const cap = await overBudget().catch(() => ({ over: false }))
  if (cap.over) return { skipped: 'budget' }
  const at = { value: new Date().toISOString(), updated_at: new Date().toISOString() }
  const done = await patch('fin_settings?key=eq.quick_collect_at', at).catch(() => null)
  if (!done || (Array.isArray(done) && !done.length)) await insert('fin_settings', { key: 'quick_collect_at', ...at }).catch(() => {})
  const r = await syncAll({ trigger: 'quick', started, recentOnly: true })
  return { mailboxes: r.length, imported: r.reduce((a, x) => a + (x.imported || 0), 0) }
}

/* The one-minute mail watch (owner, 2026-12-25: "an email Yaakov sends to Afik Hanahal's mailbox is in the system after a minute,
   not more"). Every minute it asks each connected Gmail box only "anything from the last hour I have not seen?": two list calls to
   Google and one small read of fin_mail_seen, and nothing is written while the answer is no. A new message starts the regular
   collection of that mailbox at once (the same reading, rules and duplicate checks as the 15-minute pass). A message that keeps
   failing is not retried every minute: the ids that started a collection are kept for 15 minutes (fin_settings.mail_watch). */
export const MAIL_WATCH_WINDOW_MIN = 60
export function watchDecision(ids, seen, recent = {}, now = Date.now()) {
  const fresh = ids.filter((id) => !seen.has(id))
  const due = fresh.filter((id) => !(recent[id] && now - recent[id] < 15 * 60_000))
  return { fresh, due, run: due.length > 0 }
}
export async function mailWatchTick({ started = Date.now() } = {}) {
  if (process.env.FINANCE_MAIL_WATCH === '0') return null
  const boxes = (await sb('fin_mailboxes?status=eq.active&last_sync_at=not.is.null&or=(backfill_pending.is.null,backfill_pending.is.false)&select=id,email,provider,query,status,last_sync_at,last_scan_at,backfill_pending,sync_from,backfill_until,days_back,business_id,connected_by').catch(() => [])) || []
  const out = []
  for (const mb of boxes) {
    const prov = PROVIDERS[mb.provider]
    if (!prov?.listCandidates) continue
    try {
      const token = await accessTokenFor(mb)
      const ids = await prov.listCandidates(token, new Date(Date.now() - MAIL_WATCH_WINDOW_MIN * 60_000), mb.query, { max: 200 })
      if (!ids.length) { out.push({ mailbox: mb.email, new: 0 }); continue }
      const seen = new Set(((await sb(`fin_mail_seen?mailbox_id=eq.${mb.id}&select=message_id&message_id=in.(${ids.map((x) => `"${x}"`).join(',')})`)) || []).map((r) => r.message_id))
      const row = await one('fin_settings?key=eq.mail_watch&select=value').catch(() => null)
      const recent = row?.value?.[mb.id] || {}
      const d = watchDecision(ids, seen, recent)
      if (!d.run) { out.push({ mailbox: mb.email, new: d.fresh.length, waiting: d.fresh.length }); continue }
      const keep = Object.fromEntries(Object.entries(recent).filter(([, at]) => Date.now() - at < 15 * 60_000))
      for (const id of d.due) keep[id] = Date.now()
      const value = { ...(row?.value || {}), [mb.id]: keep }
      const at = { value, updated_at: new Date().toISOString() }
      const done = await patch('fin_settings?key=eq.mail_watch', at).catch(() => null)
      if (!done || (Array.isArray(done) && !done.length)) await insert('fin_settings', { key: 'mail_watch', ...at }).catch(() => {})
      const r = await syncAll({ mailboxId: mb.id, trigger: 'watch', started, recentOnly: true })
      out.push({ mailbox: mb.email, new: d.due.length, imported: r.reduce((a, x) => a + (x.imported || 0), 0) })
    } catch (e) { out.push({ mailbox: mb.email, error: String(e.message || e).slice(0, 160) }) }
  }
  return out
}

export async function duplicateSweepTick({ force = false } = {}) {
  const row = await one('fin_settings?key=eq.duplicate_sweep_at&select=value').catch(() => null)
  const last = Date.parse(row?.value || '') || 0
  if (!force && Date.now() - last < 60 * 60_000) return null
  const at = { value: new Date().toISOString(), updated_at: new Date().toISOString() }
  const done = await patch('fin_settings?key=eq.duplicate_sweep_at', at).catch(() => null)
  if (!done || (Array.isArray(done) && !done.length)) await insert('fin_settings', { key: 'duplicate_sweep_at', ...at }).catch(() => {})
  return sweepEmailDuplicates()
}

async function managers() {
  return ((await sb("fin_members?active=eq.true&role=in.(admin,finance_manager)&select=email")) || []).map((m) => m.email).filter(Boolean)
}
export { financeFrom }
export async function sendMail(to, subject, html) {
  const key = process.env.RESEND_API_KEY
  if (!key || !to.length) return { sent: false, reason: key ? 'no recipients' : 'RESEND_API_KEY missing' }
  const r = await resendPost({ to, subject, html }, 30_000)
  if (!r.ok) throw new Error(`resend ${r.status}: ${(await r.text()).slice(0, 200)}`)
  return { sent: true }
}

/* Agent 7: the day's numbers, read from the stored records (not from AI) */
export async function buildSummary(now = new Date()) {
  const from = new Date(now.getTime() - 24 * 3600_000).toISOString()
  const count = async (path) => ((await sb(`${path}&select=id`)) || []).length
  const data = {
    since: from,
    collected: await count(`fin_documents?created_at=gte.${from}`),
    processed: await count(`fin_documents?processed_at=gte.${from}&status=neq.failed`),
    review: await count('fin_documents?status=eq.review'),
    duplicates: await count(`fin_documents?status=eq.duplicate&created_at=gte.${from}`),
    failed_docs: await count('fin_documents?status=eq.failed'),
    failed_mailboxes: ((await sb("fin_mailboxes?status=eq.error&select=email,last_error")) || []),
    by_whatsapp: await count(`fin_documents?created_at=gte.${from}&source=eq.whatsapp`),
    by_email: await count(`fin_documents?created_at=gte.${from}&mailbox_id=not.is.null`),
    by_upload: await count(`fin_documents?created_at=gte.${from}&source=in.(upload,camera)`),
    suspected_duplicates: await count('fin_documents?duplicate_state=eq.suspected&status=eq.review'),
    needs_person: await count(`fin_documents?status=eq.failed&failures=gte.${MAX_ATTEMPTS}`),
    verified: await count(`fin_documents?processed_at=gte.${from}&extraction->verification->second=not.is.null`),
    ai_tokens: ((await sb(`fin_documents?processed_at=gte.${from}&select=ai_tokens_in,ai_tokens_out`)) || []).reduce((a, d) => a + (d.ai_tokens_in || 0) + (d.ai_tokens_out || 0), 0),
  }
  // ready for the accountant: approved, not sent, dated in the current reporting period (two months, or one), as on the screens
  const { reportPeriod, periodKindOf, docDate } = await import('../../src/pages/finance/format.js')
  const businesses = (await sb('fin_businesses?select=active,archived_at,report_settings')) || []
  const p = reportPeriod(periodKindOf(businesses), 0, israelDay(now))
  const approved = (await sb('fin_documents?status=eq.approved&exported_at=is.null&select=issue_date,email_date,created_at,total_amount,currency,doc_type,business_id')) || []
  const inP = approved.filter((d) => { const day = String(docDate(d)).slice(0, 10); return day >= p.from && day <= p.to })
  data.period = { label: p.label, from: p.from, to: p.to, kind: p.kind }
  data.ready_to_export = inP.length
  data.ready_total = Math.round(inP.filter((d) => (d.currency || 'ILS') === 'ILS').reduce((a, d) => a + (d.doc_type === 'credit' ? -1 : 1) * Math.abs(Number(d.total_amount) || 0), 0) * 100) / 100
  data.ready_older = approved.filter((d) => String(docDate(d)).slice(0, 10) < p.from).length
  // by company: what waits for review, and what is ready for the accountant in the period with its total
  const names = Object.fromEntries(((await sb('fin_businesses?select=id,name,sort&order=sort')) || []).map((b) => [b.id, b.name]))
  const waiting = (await sb('fin_documents?status=eq.review&select=business_id')) || []
  const signed = (d) => ((d.currency || 'ILS') === 'ILS' ? (d.doc_type === 'credit' ? -1 : 1) * Math.abs(Number(d.total_amount) || 0) : 0)
  const by = new Map()
  const row = (id) => { const k = id && names[id] ? id : 'none'; if (!by.has(k)) by.set(k, { name: k === 'none' ? 'לא משויך לחברה' : names[k], review: 0, ready: 0, total: 0 }); return by.get(k) }
  for (const d of waiting) row(d.business_id).review++
  for (const d of inP) { const r = row(d.business_id); r.ready++; r.total += signed(d) }
  data.by_company = [...by.values()].map((r) => ({ ...r, total: Math.round(r.total * 100) / 100 }))
    .sort((a, b) => (a.name === 'לא משויך לחברה') - (b.name === 'לא משויך לחברה') || b.total - a.total || b.review - a.review)
  return data
}
const israelDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t)

/* the morning report: a professional email that reads right to left in every mail app (tables, inline styles, every cell
   with its own direction; Gmail drops <body> styles), the three numbers that need someone first, then the night's detail */
export function summaryHtml(d, origin, now = new Date()) {
  const F = 'font-family:Arial,Helvetica,sans-serif'
  const day = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)
  const link = (path) => `${esc(origin)}/admin/finance${path}`
  const issues = [
    d.failed_mailboxes.length ? `${d.failed_mailboxes.length === 1 ? 'תיבת מייל אחת מנותקת' : `${d.failed_mailboxes.length} תיבות מייל מנותקות`}: ${d.failed_mailboxes.map((m) => esc(m.email)).join(', ')}` : '',
    d.needs_person ? `${d.needs_person} מסמכים לא נקראו גם אחרי 3 ניסיונות ומחכים לטיפול ידני` : '',
    d.suspected_duplicates ? `${d.suspected_duplicates} מסמכים חשודים ככפילות מחכים להחלטה` : '',
  ].filter(Boolean)
  // a card: a colour bar on top, the label, the number large, then one or two short lines (equal height in a row)
  const kpi = (label, value, lines, tone, href) => `<td dir="rtl" width="33%" valign="top" style="padding:5px"><a href="${href}" style="text-decoration:none;display:block;color:inherit"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #dbe3ea;border-top:4px solid ${tone};border-radius:12px"><tr><td dir="rtl" height="136" valign="top" style="padding:14px 12px 12px;text-align:right;${F}">
    <div style="font-size:13px;font-weight:700;color:#3d4b57;${F}">${label}</div>
    <div style="font-size:34px;font-weight:700;color:${tone};line-height:1.15;margin:6px 0 8px;${F}">${value}</div>
    ${lines.filter(Boolean).map((t) => `<div style="font-size:12px;line-height:1.5;color:#5b6b7a;${F}">${t}</div>`).join('')}</td></tr></table></a></td>`
  const row = (label, value) => `<tr><td dir="rtl" style="padding:9px 0;border-bottom:1px solid #e6ecf2;text-align:right;color:#5b6b7a;font-size:14px;${F}">${label}</td><td dir="rtl" style="padding:9px 0;border-bottom:1px solid #e6ecf2;text-align:left;color:#14202b;font-size:14px;font-weight:700;${F}">${value}</td></tr>`
  const btn = (label, href, main) => `<a href="${href}" style="display:inline-block;margin:4px;padding:12px 22px;border-radius:10px;${main ? 'background:#07293a;color:#ffffff;' : 'background:#ffffff;color:#07293a;border:1px solid #c5d3df;'}font-size:14px;font-weight:700;text-decoration:none;${F}">${label}</a>`
  return `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"></head>
<body dir="rtl" style="margin:0;padding:0;background:#eef2f6;${F}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="760" cellpadding="0" cellspacing="0" style="max-width:760px;width:100%;background:#f7f9fb;border-radius:16px;overflow:hidden">
  <tr><td dir="rtl" style="background:#07293a;padding:20px 26px;${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td dir="rtl" valign="middle" style="text-align:right;${F}">
      <div style="font-size:12px;letter-spacing:0.08em;color:#8cc4dc;font-weight:700;${F}">KURKOOS FINANCE</div>
      <div style="font-size:22px;font-weight:700;color:#ffffff;margin-top:4px;${F}">דוח בוקר</div>
      <div style="font-size:13px;color:#cfe3ec;margin-top:2px;${F}">${esc(day)}</div>
    </td>
    <td width="70" valign="middle" style="text-align:left"><img src="${esc(origin)}/finance/email-logo.png" width="55" height="64" alt="Kurkoos Group" style="display:block;border:0;width:55px;height:64px"></td>
  </tr></table></td></tr>
  <tr><td style="padding:16px 14px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${kpi('ממתינים לבדיקה', d.review, [d.review ? 'מחכים לאישור שלכם' : 'אין מה לאשר'], d.review ? '#b7791f' : '#1f6f4c', link('/pending'))}
    ${kpi('מוכנים לרו״ח', d.ready_to_export, [esc(String(d.period?.label || '').replace(/\s+\d{4}$/, '')), d.ready_to_export ? `<span dir="ltr" style="font-weight:700;color:#14202b">${nis(d.ready_total)}</span>` : 'אין מסמכים מאושרים'], '#07293a', link('/report'))}
    ${kpi('נאספו ב-24 שעות', d.collected, [[['WhatsApp', d.by_whatsapp], ['מייל', d.by_email], ['העלאה וצילום', d.by_upload]].filter(([, v]) => v).map(([k, v]) => `<bdi>${k}</bdi> ${v}`).join(' · ') || 'לא נאספו מסמכים'], '#16688c', link('/new'))}
  </tr></table></td></tr>
  ${(d.by_company || []).length ? `<tr><td dir="rtl" style="padding:8px 26px 4px;text-align:right;${F}">
    <div style="font-size:15px;font-weight:700;color:#07293a;margin-bottom:6px;${F}">לפי חברה</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #d5dee8;border-radius:12px;background:#ffffff">
      <tr>${[['חברה', '46%'], ['לבדיקה', '14%'], ['מוכנים', '14%'], ['סכום מוכן', '26%']].map(([h, w], i) => `<td dir="rtl" width="${w}" style="padding:9px 8px;background:#eef3f7;color:#5b6b7a;font-size:12px;font-weight:700;text-align:${i ? 'center' : 'right'};${F}">${h}</td>`).join('')}</tr>
      ${d.by_company.map((c) => `<tr><td dir="rtl" style="padding:10px 8px 10px 4px;border-top:1px solid #e6ecf2;text-align:right;color:#14202b;font-size:13px;font-weight:700;line-height:1.35;${F}">${esc(c.name)}</td><td style="padding:10px 4px;border-top:1px solid #e6ecf2;text-align:center;color:${c.review ? '#8a5a00' : '#8a97a3'};font-size:14px;font-weight:700;${F}">${c.review}</td><td style="padding:10px 4px;border-top:1px solid #e6ecf2;text-align:center;color:#14202b;font-size:14px;${F}">${c.ready}</td><td dir="ltr" style="padding:10px 4px;border-top:1px solid #e6ecf2;text-align:center;color:#14202b;font-size:14px;font-weight:700;white-space:nowrap;${F}">${c.ready ? nis(c.total) : '—'}</td></tr>`).join('')}
    </table></td></tr>` : ''}
  ${issues.length ? `<tr><td dir="rtl" style="padding:6px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf2dc;border:1px solid #ecd9a6;border-radius:12px"><tr><td dir="rtl" style="padding:12px 16px;text-align:right;color:#6b4600;font-size:14px;${F}"><b>דורש תשומת לב</b>${issues.map((t) => `<div style="margin-top:4px;${F}">• ${t}</div>`).join('')}</td></tr></table></td></tr>` : ''}
  <tr><td dir="rtl" style="padding:10px 26px 4px;text-align:right;${F}">
    <div style="font-size:15px;font-weight:700;color:#07293a;margin-bottom:4px;${F}">מה קרה בלילה</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${row('מסמכים שנקראו בהצלחה', d.processed)}
      ${row('כפילויות שזוהו וצורפו למקור', d.duplicates)}
      ${row('מסמכים שהקריאה שלהם נכשלה', d.failed_docs)}
      ${row('תיבות מייל עם תקלה', d.failed_mailboxes.length)}
    </table>
  </td></tr>
  <tr><td align="center" style="padding:18px 20px 22px">${btn('לבדיקה ואישור', link('/pending'), true)}${btn('לדוח ולשליחה לרו״ח', link('/report'), false)}</td></tr>
  <tr><td dir="rtl" style="padding:14px 26px;border-top:1px solid #e1e8ef;text-align:right;color:#8a97a3;font-size:12px;${F}">כל המסמכים שבדוח שמורים במערכת. "מוכנים לרו״ח" הם מסמכים מאושרים שעוד לא נשלחו, מתקופת הדיווח ${esc(d.period?.label || '')}.<br>Kurkoos Finance · קבוצת קורקוס</td></tr>
</table></td></tr></table></body></html>`
}

export async function dailySummary({ origin = '', email = true } = {}) {
  const run = await agentRun('summary', 'cron')
  try {
    const data = await buildSummary()
    const day = (await import('../../src/pages/finance/format.js')).israelToday()
    let sentTo = []
    if (email) { const to = await managers(); const s = await sendMail(to, `דוח בוקר · ${data.review} לבדיקה · ${data.ready_to_export} מוכנים לרו״ח (${data.period?.label || ''})${data.failed_mailboxes.length ? ` · ${data.failed_mailboxes.length} תיבות עם תקלה` : ''}`, summaryHtml(data, origin)); if (s.sent) sentTo = to; run.stat.details.email = s }
    await sb('fin_summaries', { method: 'POST', body: { day, data, sent_to: sentTo }, prefer: 'resolution=merge-duplicates,return=minimal' })
    run.stat.processed = 1
    await run.done('ok')
    return { ...data, sent_to: sentTo }
  } catch (e) { run.stat.errors = 1; run.stat.details.error = String(e.message || e); await run.done('error'); throw e }
}

/* the whole daily run */
export async function runDaily(origin) {
  await closeStaleRuns().catch(() => {})
  const started = Date.now()
  const out = []
  // The night pass: every mailbox, every message of the last days, once, through the scan engine (nightlyCheck in scan.js).
  // FINANCE_NIGHT_CHECK=0 keeps the older collection (the e2e stack starts its scans by hand).
  const engine = process.env.FINANCE_NIGHT_CHECK !== '0'
  out.push(await automation('daily_scan', async () => (engine ? (await import('./scan.js')).nightlyCheck({ pass: 1 }) : syncAll({ trigger: 'cron', started }))))
  out.push(await automation('retry_failed', () => retryFailed({ started, trigger: 'cron' })))
  // the scan engine runs every minute through pg_cron; if that is not set up yet, the night run moves active scans on too
  try { const { tick, ensureCoverage } = await import('./scan.js'); out.push({ key: 'scan_coverage', result: await ensureCoverage({}) }); out.push({ key: 'scan_engine', result: await tick({ started, trigger: 'cron' }) }) } catch (e) { out.push({ key: 'scan_engine', error: String(e.message || e).slice(0, 200) }) }
  out.push(await automation('connection_alerts', async () => {
    const bad = (await sb('fin_mailboxes?status=eq.error&select=email,last_error')) || []
    if (!bad.length) return { alerts: 0 }
    // a technical alert: the same people as the guardian's (fin_settings guardian_to), not every manager
    const { alertRecipients } = await import('./guardian.js')
    const to = (await alertRecipients().catch(() => null))?.emails
    return sendMail(to?.length ? to : await managers(), `תיבת מייל מנותקת · ${bad.map((b) => b.email).join(', ')}`, `<div dir="rtl">${bad.map((b) => `<p><b>${b.email}</b>: ${b.last_error || ''}</p>`).join('')}<p><a href="${origin}/admin/finance/mailboxes">לחיבור מחדש</a></p></div>`)
  }))
  out.push(await automation('missing_docs', async () => {
    // a regular supplier's invoice is late only after its usual day of the month has passed (src/pages/finance/recurring.js), and each
    // late supplier is told once a month
    const { lateRecurring, toTell, israelDay } = await import('../../src/pages/finance/recurring.js')
    const today = israelDay()
    const since = `${(() => { const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 4); return d.toISOString().slice(0, 7) })()}-01`
    const rows = (await sb(`fin_documents?issue_date=gte.${since}&status=in.(review,approved,sent,archived,duplicate)&select=supplier_name,issue_date`)) || []
    const late = lateRecurring(rows, today)
    const row = await one('fin_settings?key=eq.missing_docs_state&select=value').catch(() => null)
    const { fresh, next } = toTell(late, row?.value, today)
    if (fresh.length) {
      const mon = (ym) => new Date(`${ym}-01T12:00:00Z`).toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      const items = fresh.map((x) => `<li style="margin:0 0 8px;"><b>${esc(x.name)}</b><br><span style="color:#6b7680;">בדרך כלל מגיעה עד ה-${x.usual} בחודש. החשבונית האחרונה שהגיעה: ${mon(x.lastMonth)}.</span></li>`).join('')
      await sendMail(await managers(), fresh.length === 1 ? `חשבונית של ${fresh[0].name} מאחרת החודש` : `${fresh.length} חשבוניות קבועות מאחרות החודש`,
        `<div dir="rtl" style="font-family:Arial,sans-serif;text-align:right;"><p>החשבונית של ${mon(today.slice(0, 7))} עוד לא הגיעה, אף שהמועד הרגיל שלה עבר:</p><ul style="padding-right:18px;">${items}</ul><p><a href="${origin}/admin/finance/documents">לרשימת המסמכים</a></p></div>`)
    }
    const saved = await patch('fin_settings?key=eq.missing_docs_state', { value: next, updated_at: new Date().toISOString() }).catch(() => null)
    if (!saved || (Array.isArray(saved) && !saved.length)) await insert('fin_settings', { key: 'missing_docs_state', value: next }).catch(() => {})
    return { late: late.map((x) => x.name), told: fresh.map((x) => x.name) }
  }))
  out.push(await automation('outbound', async () => { const { flushOutbound } = await import('./outbound.js'); return flushOutbound({ max: 200, started, budgetMs: 40_000, trigger: 'cron' }) }))
  out.push(await automation('cloud_sync', async () => { const { syncCloud } = await import('./cloud.js'); return syncCloud({ started, trigger: 'cron' }) }))
  // the archive's night check: everything that should be in Drive is there, or a person sees what is missing
  try { const { reconcile } = await import('./archive.js'); out.push({ key: 'drive_reconcile', result: await reconcile({ started, trigger: 'night' }) }) } catch (e) { out.push({ key: 'drive_reconcile', error: String(e.message || e).slice(0, 200) }) }

  // the VAT agent: after the night's documents are in, every document is assessed again and what changed is recorded
  try { const { vatAudit } = await import('./vat.js'); const r = await vatAudit({ trigger: 'night' }); out.push({ key: 'vat_audit', result: { ok: r.ok, audited: r.audited, changed: r.changed, error: r.error } }) } catch (e) { out.push({ key: 'vat_audit', error: String(e.message || e).slice(0, 200) }) }
  // the compliance agent: every document against the rules of its own date, then the official sources the rules come from
  try { const { complianceAudit, watchSources } = await import('./compliance.js'); const r = await complianceAudit({ trigger: 'night' }); out.push({ key: 'tax_check', result: { ok: r.ok, checked: r.checked, changed: r.changed, error: r.error } }); const w = await watchSources({ trigger: 'night' }); out.push({ key: 'tax_watch', result: { unchanged: w.unchanged, changed: w.changed, unreachable: w.unreachable } }) } catch (e) { out.push({ key: 'tax_check', error: String(e.message || e).slice(0, 200) }) }
  // what deletions left behind in storage (a file whose document is gone) is removed once a night
  try { const { sweep } = await import('./remove.js'); out.push({ key: 'storage_sweep', result: await sweep({}) }) } catch (e) { out.push({ key: 'storage_sweep', error: String(e.message || e).slice(0, 200) }) }

  out.push(await automation('monthly_package', async () => {
    const { israelToday, shiftMonth } = await import('../../src/pages/finance/format.js')
    const period = shiftMonth(israelToday().slice(0, 7), -1)
    const ready = ((await sb(`fin_documents?accounting_period=eq.${period}&status=eq.approved&exported_at=is.null&select=id`)) || []).length
    const pending = ((await sb(`fin_documents?accounting_period=eq.${period}&status=in.(review,processing,failed)&select=id`)) || []).length
    await sendMail(await managers(), `חבילת ${period} לרו״ח: ${ready} מאושרים, ${pending} עוד לא נבדקו`, `<div dir="rtl"><p>${ready} מסמכים מאושרים מחודש ${period} מוכנים לייצוא, ו-${pending} עוד מחכים לבדיקה.</p><p><a href="${origin}/admin/finance/integrations">לייצוא</a></p></div>`)
    return { period, ready, pending }
  }))
  await audit('automation', 'daily', 'cron_run', { results: out.map((o) => ({ key: o.key, status: o.status, error: o.error })) }, null)
  return out
}


/* the morning: the report of what the night collected (in the app, and by email when enabled) */
export async function morningReport(origin) {
  const started = Date.now()
  // the second look of the night: what arrived since the night pass and what it could not finish, then the report
  if (process.env.FINANCE_NIGHT_CHECK !== '0') {
    try { const { nightlyCheck, tick } = await import('./scan.js'); await nightlyCheck({ pass: 2 }); await tick({ started, trigger: 'cron' }) } catch { /* the report still goes out; the minute run finishes the pass */ }
  }
  return [await automation('morning_report', (cfg) => dailySummary({ origin, email: cfg.email !== false && !Array.isArray(cfg.reports) }))]   // once reports are set up, the schedule sends them
}

/* documents that wait without a company (owner, 2026-12-30: "you must work out who it belongs to by yourself, without me
   telling you"): each is asked once, on its own, which group company the paper names as the customer (extract.whoIsItFor).
   Only the company is filled, never another field a person may have corrected; a certain answer assigns it with a note to
   look, an unsure one is kept as a suggestion. Four documents a tick, inside the spending cap, every document once. */
export async function companyHealTick({ started = Date.now(), max = 4 } = {}) {
  if (process.env.FINANCE_COMPANY_HEAL === '0') return null
  const since = encodeURIComponent(new Date(Date.now() - 120 * 86400_000).toISOString())
  // documents asked before the suggestion existed: their stored answer becomes the suggestion, with no new question
  const older = (await sb(`fin_documents?business_id=is.null&status=eq.review&extraction->company_heal->>assigned=eq.false&extraction->company_heal->>answer=not.is.null&extraction->company_heal->>filled=is.null&select=id,supplier_vat_id,extraction,suggestions,issues&limit=20`).catch(() => [])) || []
  let suggested = 0
  if (older.length) {
    const { matchRecipient: mr, sameId: same } = await import('./recipient.js')
    const cos = ((await sb('fin_businesses?select=id,name,commercial_name,name_en,vat_id,reg_number,active')) || []).filter((c) => c.active !== false)
    for (const d of older) {
      const h = d.extraction.company_heal
      const first = String(h.answer || '').split(' / ')[0].trim()
      const exact = cos.find((c) => [c.name, c.commercial_name, c.name_en].filter(Boolean).some((n) => n.trim() === first))
      const m = exact ? { id: exact.id } : mr(first, cos)
      const co = m && cos.find((c) => c.id === m.id)
      const issuer = String(d.supplier_vat_id || '').replace(/\D/g, '')
      const ok = co && !(issuer && (same(co.vat_id, issuer) || same(co.reg_number, issuer)))
      const fill = ok && Number(h.confidence) >= FILL_AT
      const body = fill ? filled(d, co, h) : ok ? { suggestions: { ...(d.suggestions || {}), business_id: healSuggestion(co, h) } } : {}
      const saved = await patch(`fin_documents?id=eq.${d.id}&business_id=is.null`, { ...body, extraction: { ...d.extraction, company_heal: { ...h, suggested: ok ? co.id : '', filled: fill ? co.id : '' } } }).catch(() => null)
      if (fill && saved) await audit('document', d.id, 'company_from_document', { business_id: co.id, company: co.name, evidence: h.evidence, confidence: h.confidence })
      if (ok) suggested++
    }
  }
  const docs = (await sb(`fin_documents?business_id=is.null&status=eq.review&file_path=not.is.null&created_at=gte.${since}&extraction->company_heal=is.null&select=id,file_path,file_mime,file_name,supplier_vat_id,extraction,issues,suggestions&order=created_at.desc&limit=${max}`)) || []
  if (!docs.length) return { asked: 0, suggested }
  const { overBudget, noteSpend } = await import('./budget.js'); const cap = await overBudget().catch(() => ({ over: false }))
  if (cap.over) return { skipped: 'budget' }
  const { whoIsItFor } = await import('./extract.js')
  const { groupNames } = await import('./pipeline.js')
  const { matchRecipient, sameId } = await import('./recipient.js')
  const { download } = await import('./db.js')
  const names = await groupNames()
  const companies = ((await sb('fin_businesses?select=id,name,commercial_name,name_en,vat_id,reg_number,active')) || []).filter((c) => c.active !== false)
  let asked = 0; let assigned = 0
  for (const d of docs) {
    if (Date.now() - started > TIME_BUDGET_MS - 25_000) break
    const mark = (heal) => patch(`fin_documents?id=eq.${d.id}&business_id=is.null`, { extraction: { ...(d.extraction || {}), company_heal: { at: new Date().toISOString(), ...heal } } }).catch(() => null)
    let a
    try {
      const buf = await download(d.file_path)
      const mime = d.file_mime || 'application/pdf'
      a = mime.startsWith('text/') ? await whoIsItFor({ text: buf.toString('utf8').replace(/<[^>]+>/g, ' '), companies: names }) : await whoIsItFor({ buf, mime, companies: names })
      asked++
      noteSpend(a._usage?.usd || 0)
    } catch (e) { if (e?.status === 429 || e?.status >= 500) break; await mark({ error: String(e.message || e).slice(0, 120) }); continue }
    const first = String(a.recipient_company || '').split(' / ')[0].trim()
    const exact = first && companies.find((c) => [c.name, c.commercial_name, c.name_en].filter(Boolean).some((n) => n.trim() === first))
    const m = exact ? { id: exact.id } : first ? matchRecipient(first, companies) : null
    const co = m && companies.find((c) => c.id === m.id)
    const issuer = String(d.supplier_vat_id || '').replace(/\D/g, '')
    const isIssuer = co && issuer && (sameId(co.vat_id, issuer) || sameId(co.reg_number, issuer))
    const heal = { answer: first || null, evidence: a.evidence || null, confidence: Math.round((Number(a.confidence) || 0) * 100) / 100 }
    if (!co || isIssuer || heal.confidence < FILL_AT) {
      // unsure, but a company of ours was named: a short suggestion on the document, applied in one click (owner, 2026-12-31)
      if (co && !isIssuer) await patch(`fin_documents?id=eq.${d.id}&business_id=is.null`, { suggestions: { ...(d.suggestions || {}), business_id: healSuggestion(co, heal) }, extraction: { ...(d.extraction || {}), company_heal: { at: new Date().toISOString(), ...heal, assigned: false, suggested: co.id, filled: '' } } }).catch(() => null)
      else await mark({ ...heal, assigned: false })
      continue
    }
    const saved = await patch(`fin_documents?id=eq.${d.id}&business_id=is.null`, { ...filled(d, co, heal), extraction: { ...(d.extraction || {}), company_heal: { at: new Date().toISOString(), ...heal, assigned: co.id, filled: co.id } } }).catch(() => null)
    if (saved) { assigned++; await audit('document', d.id, 'company_from_document', { business_id: co.id, company: co.name, evidence: heal.evidence, confidence: heal.confidence, usd: a._usage?.usd || 0 }) }
  }
  return { asked, assigned, suggested }
}

// fill the company the paper names (owner, 2026-12-31: "if you already suggest a company, put it in the field"): the
// company is set, with a short note to look and an audit line; a person still approves. Below 0.5: a suggestion only.
export const FILL_AT = 0.5
function filled(d, co, heal) {
  const issues = (d.issues || []).filter((i) => !['no_company', 'company_suggested', 'unknown_recipient', 'company_check'].includes(i.code))
  const ev = String(heal.evidence || '').replace(/\s+/g, ' ').trim()
  issues.push({ level: 'warn', code: 'company_check', field: 'business_id', message: ev ? `לפי המסמך (כתוב "${ev.length > 28 ? `${ev.slice(0, 27)}…` : ev}"). בדקו לפני האישור` : 'לפי המסמך. בדקו לפני האישור' })
  return { business_id: co.id, business_source: 'auto_likely', issues, suggestions: { ...(d.suggestions || {}), business_id: { ...healSuggestion(co, heal), level: heal.confidence >= 0.8 ? 'likely' : 'unsure' } } }
}
// the suggestion the document card shows under the company ("הצעה: <company> (מופיע במסמך: כתוב "…") · החלה"), short
export function healSuggestion(co, heal) {
  const ev = String(heal.evidence || '').replace(/\s+/g, ' ').trim()
  return { value: co.id, confidence: Math.round((Number(heal.confidence) || 0) * 100) / 100, source: 'document', reason: ev ? `כתוב "${ev.length > 28 ? `${ev.slice(0, 27)}…` : ev}"` : 'שם החברה במסמך', level: 'unsure' }
}
