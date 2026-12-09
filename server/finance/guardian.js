// The guardian: makes sure nothing is missed (owner, 2026-11-30: "this should be the agent's job, all the time, the most
// important thing there is"). Runs every 20 minutes from the scan tick. It does three things:
//  1. recovers: a document that failed because the reading account was out (no Claude credit, a bad key) is
//     read again as soon as the service answers, without using up its attempts; one a crashed function left "in
//     processing" is read again too;
//  2. completes: a document waiting for approval with no company or no category gets them from its supplier's history
//     (the company / category the same supplier's approved documents had, when they all agree) — never on an approved one;
//  3. tells: what a person must do (the reading service is out, a mailbox stopped, documents that failed for good,
//     documents waiting long) goes to the managers by email and to the report's WhatsApp numbers, once when it starts
//     and at most once a day while it lasts, and once more when it is solved.
// Every run is one row in fin_agent_runs (agent "validation", details.kind "guardian"), shown on the agents screen.
import { sb, one, insert, patch, agentRun } from './db.js'
import { sendMail } from './agents.js'
import { escHtml as esc } from '../../src/pages/finance/format.js'

export const GUARDIAN_MINUTES = 20
const DAY = 86400_000
// a reading that failed because of the service, not the file (pipeline.js explainFailure)
export const OUTAGE = /אין יתרה בחשבון Claude|מפתח Claude לא תקין/
export const outageKind = (msg) => (/אין יתרה/.test(msg) ? 'credit' : /מפתח Claude/.test(msg) ? 'key' : null)
const msgOf = (d) => (Array.isArray(d.issues) ? d.issues : []).map((i) => i?.message || '').join(' ')

/* what is wrong right now, from the stored records only (pure on its inputs, tested) */
export function findProblems({ docs, mailboxes, now = Date.now() }) {
  const out = []
  const failed = docs.filter((d) => d.status === 'failed')
  const outage = failed.filter((d) => OUTAGE.test(msgOf(d)))
  const kinds = new Set(outage.map((d) => outageKind(msgOf(d))))
  if (kinds.has('credit')) out.push({ key: 'credit', level: 'crit', title: 'אין יתרה בחשבון Claude: מסמכים לא נקראים', text: `${outage.length === 1 ? 'מסמך אחד מחכה' : `${outage.length} מסמכים מחכים`} לקריאה. מוסיפים קרדיט ב-https://console.anthropic.com/settings/billing והמערכת תקרא אותם מעצמה תוך 20 דקות.`, ids: outage.map((d) => d.id) })
  else if (kinds.has('key')) out.push({ key: 'key', level: 'crit', title: 'מפתח Claude לא תקין: מסמכים לא נקראים', text: `${outage.length} מסמכים מחכים. בודקים את ANTHROPIC_API_KEY ב-Vercel.`, ids: outage.map((d) => d.id) })
  const dead = failed.filter((d) => !OUTAGE.test(msgOf(d)) && !d.next_retry_at)
  if (dead.length) out.push({ key: 'dead', level: 'warn', title: `${dead.length === 1 ? 'מסמך אחד לא נקרא' : `${dead.length} מסמכים לא נקראו`} גם אחרי כל הניסיונות`, text: 'צריך לפתוח אותם ולמלא ידנית, או לבדוק שהקובץ תקין.', ids: dead.map((d) => d.id) })
  const stuck = docs.filter((d) => d.status === 'processing' && now - Date.parse(d.stage_at || d.created_at) > 60 * 60_000)
  if (stuck.length) out.push({ key: 'stuck', level: 'warn', title: `${stuck.length} מסמכים תקועים בקריאה יותר משעה`, text: 'המערכת מנסה לקרוא אותם שוב.', ids: stuck.map((d) => d.id) })
  for (const m of mailboxes.filter((x) => x.status !== 'revoked')) {
    const last = Date.parse(m.last_success_at || '') || 0
    if (m.status === 'error') out.push({ key: `mailbox:${m.id}`, level: 'crit', title: `תיבת המייל ${m.email} לא נסרקת`, text: `${m.last_error ? `${String(m.last_error).slice(0, 140)}. ` : ''}מחברים אותה מחדש במסך "חשבונות אימייל".` })
    else if (last && now - last > 6 * 60 * 60_000) out.push({ key: `mailbox:${m.id}`, level: 'warn', title: `תיבת המייל ${m.email} לא נסרקה ${Math.round((now - last) / 3600_000)} שעות`, text: 'בדרך כלל היא נסרקת כל 15 דקות. בודקים את החיבור במסך "חשבונות אימייל".' })
  }
  const waiting = docs.filter((d) => d.status === 'review' && now - Date.parse(d.created_at) > 3 * DAY)
  if (waiting.length) out.push({ key: 'waiting', level: 'info', title: `${waiting.length === 1 ? 'מסמך אחד מחכה' : `${waiting.length} מסמכים מחכים`} לאישור יותר משלושה ימים`, text: 'הם במסך "ממתינים לבדיקה".', ids: waiting.map((d) => d.id) })
  const bare = docs.filter((d) => d.status === 'review' && (!d.business_id || !d.category))
  if (bare.length) out.push({ key: 'bare', level: 'info', title: `${bare.length === 1 ? 'מסמך אחד' : `${bare.length} מסמכים`} לאישור בלי ${bare.every((d) => !d.business_id) ? 'חברה' : bare.every((d) => !d.category) ? 'קטגוריה' : 'חברה או קטגוריה'}`, text: 'לספק אין היסטוריה ברורה, אז צריך לבחור ידנית.', ids: bare.map((d) => d.id) })
  return out
}

/* the supplier's history decides a missing company or category only when it is unanimous (pure, tested) */
export function fillFromHistory(doc, history) {
  const same = history.filter((h) => h.id !== doc.id && ['approved', 'sent'].includes(h.status) && ((doc.supplier_id && h.supplier_id === doc.supplier_id) || (!doc.supplier_id && doc.supplier_vat_id && h.supplier_vat_id === doc.supplier_vat_id)))
  if (!same.length) return null
  const only = (k) => { const v = [...new Set(same.map((h) => h[k]).filter(Boolean))]; return v.length === 1 && same.every((h) => h[k]) ? v[0] : null }
  const out = {}
  if (!doc.business_id && only('business_id')) out.business_id = only('business_id')
  if (!doc.category) { const c = only('category'); if (c) { out.category = c; const id = only('category_id'); if (id) out.category_id = id } }
  return Object.keys(out).length ? out : null
}

/* when to tell: once when a problem starts, at most once a day while it lasts, and once when it is solved (pure, tested) */
export function whatToSend(problems, seen, now = Date.now()) {
  const next = {}; const send = []; const solved = []
  for (const p of problems) {
    const s = seen[p.key]
    if (p.level === 'info') { next[p.key] = s || { since: now, sent: null }; continue }   // in the agents screen only
    if (!s || !s.sent || now - s.sent >= DAY) { send.push(p); next[p.key] = { since: s?.since || now, sent: now } } else next[p.key] = s
  }
  for (const [k, s] of Object.entries(seen)) if (!next[k] && s.sent) solved.push(k)
  return { next, send, solved }
}

const SOLVED = { credit: 'היתרה בחשבון Claude חזרה, והמסמכים שחיכו נקראים עכשיו.', key: 'מפתח Claude תקין שוב, והמסמכים שחיכו נקראים.', stuck: 'המסמכים שנתקעו בקריאה טופלו.', dead: 'המסמכים שלא נקראו טופלו.' }
const solvedText = (k) => SOLVED[k] || (k.startsWith('mailbox:') ? 'תיבת המייל נסרקת שוב.' : null)

/* who gets the control alerts. fin_settings "guardian_to" { emails: [...], senders: [whatsapp sender ids] } narrows them
   (owner, 2026-12-09: "only to Yogev, not to Shlomi or Yaakov" — they are technical); without it, every admin / finance
   manager by email and the morning report's WhatsApp numbers. Only active members and active senders, ever (pure, tested). */
export function pickRecipients({ members = [], senders = [], reportIds = [], only = null }) {
  const list = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim().toLowerCase()).filter(Boolean) : null)
  const emails = list(only?.emails); const ids = list(only?.senders)
  const ok = (m) => m?.email && (!emails || emails.includes(String(m.email).toLowerCase()))
  const want = ids ? new Set(ids) : new Set(reportIds.map((x) => String(x).toLowerCase()))
  return { emails: members.filter(ok).map((m) => m.email), phones: senders.filter((x) => x?.phone && want.has(String(x.id).toLowerCase())).map((x) => x.phone) }
}
export async function alertRecipients() {
  const [members, senders, auto, only] = await Promise.all([
    sb('fin_members?active=eq.true&role=in.(admin,finance_manager)&select=email').catch(() => []),
    sb('fin_whatsapp_senders?active=eq.true&select=id,phone').catch(() => []),
    one('fin_automations?key=eq.morning_report&select=config').catch(() => null),
    one('fin_settings?key=eq.guardian_to&select=value').catch(() => null),
  ])
  const to = (() => { const v = only?.value; try { return typeof v === 'string' ? JSON.parse(v) : v || null } catch { return null } })()
  const reportIds = (auto?.config?.reports || []).flatMap((r) => (Array.isArray(r.wa) ? r.wa : []))
  return pickRecipients({ members: members || [], senders: senders || [], reportIds, only: to })
}

async function tell(lines, origin) {
  if (!lines.length) return { email: false, whatsapp: 0 }
  const to = await alertRecipients()
  const link = `${origin || 'https://www.kurkoos-group.co.il'}/admin/finance/today`
  const text = `Kurkoos Finance · בקרה\n\n${lines.map((l) => `• ${l}`).join('\n')}\n\n${link}`
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;color:#1f2a33;line-height:1.6;text-align:right"><p><b>Kurkoos Finance · בקרה</b></p><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p><a href="${esc(link)}">למערכת</a></p></div>`
  const mail = await sendMail(to.emails, 'Kurkoos Finance: דורש טיפול', html).catch(() => ({ sent: false }))
  let wa = 0
  if (to.phones.length) { const { sendText } = await import('./whatsapp.js'); for (const p of to.phones) if ((await sendText(p, text).catch(() => ({ ok: false }))).ok) wa++ }
  return { email: !!mail.sent, whatsapp: wa }
}

export async function guardianTick({ origin = '', force = false, started = Date.now() } = {}) {
  const row = await one('fin_settings?key=eq.guardian_state&select=value').catch(() => null)
  const state = (() => { try { return typeof row?.value === 'string' ? JSON.parse(row.value) : row?.value || {} } catch { return {} } })()
  if (!force && Date.now() - (state.at || 0) < GUARDIAN_MINUTES * 60_000) return null
  const save = async (v) => { const value = v; const done = await patch('fin_settings?key=eq.guardian_state', { value, updated_at: new Date().toISOString() }).catch(() => null); if (!done || (Array.isArray(done) && !done.length)) await insert('fin_settings', { key: 'guardian_state', value }).catch(() => {}) }
  await save({ ...state, at: Date.now() })   // claim the slot first: two ticks never run it twice

  const since = new Date(Date.now() - 45 * DAY).toISOString()
  const docs = (await sb(`fin_documents?or=(created_at.gte.${since},status.in.(failed,processing,review))&select=id,status,created_at,stage_at,next_retry_at,failures,issues,business_id,category,category_id,supplier_id,supplier_vat_id&limit=2000`)) || []
  const mailboxes = (await sb('fin_mailboxes?select=id,email,status,last_success_at,last_error').catch(() => [])) || []

  // 1. recover: outage failures and stuck readings, now (the readings check the spending cap themselves)
  let recovered = null
  if (docs.some((d) => (d.status === 'failed' && OUTAGE.test(msgOf(d))) || d.status === 'processing')) {
    // an outage failure is due now, whatever night it was parked for: the service may be back
    const due = docs.filter((d) => d.status === 'failed' && OUTAGE.test(msgOf(d)) && Date.parse(d.next_retry_at || 0) > Date.now()).map((d) => d.id)
    if (due.length) await patch(`fin_documents?id=in.(${due.join(',')})&status=eq.failed`, { next_retry_at: new Date().toISOString() }).catch(() => null)
    const { retryFailed } = await import('./agents.js')
    recovered = await retryFailed({ started, trigger: 'guardian' }).catch((e) => ({ error: String(e.message || e).slice(0, 200) }))
  }
  // 2. complete: a missing company or category from the supplier's unanimous history (waiting documents only)
  const bare = docs.filter((d) => d.status === 'review' && (!d.business_id || !d.category) && (d.supplier_id || d.supplier_vat_id))
  let filled = 0
  if (bare.length) {
    const sup = [...new Set(bare.map((d) => d.supplier_id).filter(Boolean))]
    const history = sup.length ? (await sb(`fin_documents?supplier_id=in.(${sup.join(',')})&status=in.(approved,sent)&select=id,status,supplier_id,supplier_vat_id,business_id,category,category_id&limit=2000`)) || [] : []
    for (const d of bare) {
      const f = fillFromHistory(d, history)
      if (!f) continue
      const ok = await patch(`fin_documents?id=eq.${d.id}&status=eq.review`, f).catch(() => null)
      if (ok && (!Array.isArray(ok) || ok.length)) { filled++; Object.assign(d, f) }
    }
  }
  // 3. tell: read the state again after the recovery, then send what is new
  const fresh = recovered?.recovered ? ((await sb(`fin_documents?or=(created_at.gte.${since},status.in.(failed,processing,review))&select=id,status,created_at,stage_at,next_retry_at,failures,issues,business_id,category,category_id,supplier_id,supplier_vat_id&limit=2000`)) || docs) : docs
  const problems = findProblems({ docs: fresh, mailboxes })
  const { next, send, solved } = whatToSend(problems, state.seen || {})
  const lines = [...send.map((p) => `${p.title}. ${p.text}`), ...solved.map(solvedText).filter(Boolean)]
  const told = await tell(lines, origin)
  await save({ at: Date.now(), seen: next })
  const details = { kind: 'guardian', problems: problems.map((p) => ({ key: p.key, level: p.level, title: p.title, count: p.ids?.length || null })), recovered, filled, told: lines.length ? { ...told, lines } : null }
  const run = await agentRun('validation', 'guardian').catch(() => null)
  if (run) { run.stat.processed = (recovered?.recovered || 0) + filled; run.stat.errors = problems.filter((p) => p.level === 'crit').length; run.stat.details = details; await run.done().catch(() => {}) }
  return details
}
