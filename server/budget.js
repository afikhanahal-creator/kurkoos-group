// Project budgets (/admin/budget): the parts that need the server.
//
//   GET  /api/budget?action=cron            Vercel cron, every morning (Authorization: Bearer CRON_SECRET): one WhatsApp
//                                           message with what leaves the bank, reminders and overruns
//   POST /api/budget?action=test            a test message to the saved recipients (site staff only)
//   POST /api/budget?action=read            {data}: an attached invoice, read by Claude into the fields of the form (site staff only)
//   POST /api/budget?action=intake          {id}: one stored document of an intake is read, and the answer is kept on it (site staff only)
//   POST /api/budget?action=split           {images}: small pictures of pages -> which of them continue the one before (site staff only)
//   GET  /api/budget?action=share&token=…   the read-only report behind /b/<token> (public: the token is the key)
//
// Everything else is read and written by the browser under the rules of supabase/budget.sql.
import { createHash, timingSafeEqual } from 'node:crypto'
import { adminUser } from './_auth.js'
import { sendWhatsAppText, whatsAppReady } from './_whatsapp.js'
import { readInvoice, ReadError, readStored, splitPages } from './budget-read.js'
import { env } from './finance/env.js'
import { one, sb } from './finance/db.js'
import { isOpen, projectStats } from '../src/pages/budget/lib/calc.js'
import { israelToday } from '../src/pages/budget/lib/format.js'
import { message, notices } from '../src/pages/budget/lib/notify.js'
import { emptyDB, TABLES } from '../src/pages/budget/lib/types.js'

const sha256 = (s) => createHash('sha256').update(s)
const sameSecret = (a, b) => timingSafeEqual(sha256(a).digest(), sha256(b).digest())
const PROJECT_ROWS = new Set(['bud_units', 'bud_lines', 'bud_expenses', 'bud_controls', 'bud_stages', 'bud_baselines'])

/* every row of the tables, or only what one project's report needs */
async function load(project) {
  const db = emptyDB()
  await Promise.all(TABLES.filter((t) => !project || (t !== 'bud_shares' && t !== 'bud_reminders')).map(async (t) => {
    const only = !project ? '' : t === 'bud_projects' ? `&id=eq.${project}` : PROJECT_ROWS.has(t) ? `&project_id=eq.${project}` : ''
    const all = []
    for (let offset = 0; ; offset += 1000) { // the API answers at most 1,000 rows at a time
      const rows = await sb(`${t}?select=*&order=id&limit=1000&offset=${offset}${only}`)
      all.push(...rows)
      if (rows.length < 1000) break
    }
    if (t !== 'bud_settings' || all.length) db[t] = all
  }))
  return db
}

const adminUrl = () => `${String(process.env.SITE_URL || 'https://www.kurkoos-group.co.il').replace(/\/+$/, '')}/admin/budget`

export async function morning(today = israelToday()) {
  const db = await load(), settings = db.bud_settings[0], result = {}
  if (!settings.wa_enabled || !settings.recipients.length) result.skipped = 'whatsapp is off'
  else if (!whatsAppReady()) result.error = 'missing_credentials'
  else {
    const all = notices(db, today, new Set())
    const keys = settings.recipients.flatMap((to) => all.map((n) => `${n.key}:${to}`)), sent = new Set()
    for (let i = 0; i < keys.length; i += 50) { // when this read fails the run stops: not knowing what was sent must not become sending it again
      const list = keys.slice(i, i + 50).map((k) => `"${k}"`).join(',')
      for (const r of await sb(`bud_sent?select=key&key=in.(${encodeURIComponent(list)})`)) sent.add(r.key)
    }
    // each person has a record of their own, so someone whose message failed gets it next time
    const answers = await Promise.all(settings.recipients.map(async (to) => {
      const fresh = all.filter((n) => !sent.has(`${n.key}:${to}`)), text = message(fresh, adminUrl())
      if (!text) return null
      const answer = await sendWhatsAppText(to, text)
      if (!answer.ok) return answer
      try { await sb('bud_sent', { method: 'POST', body: fresh.map((n) => ({ key: `${n.key}:${to}` })), prefer: 'resolution=ignore-duplicates,return=minimal' }) } catch { return { ok: false, error: 'not_recorded' } }
      return answer
    }))
    const tried = answers.filter(Boolean), failed = tried.filter((a) => !a.ok)
    Object.assign(result, { notices: all.length, delivered: tried.length - failed.length, failed: failed.length, errors: failed.map((a) => a.error) })
  }
  if (settings.auto_mark_paid) {
    const late = db.bud_expenses.filter((e) => isOpen(e) && e.due_date && e.due_date < today)
    for (const e of late) await sb(`bud_expenses?id=eq.${e.id}&status=eq.pending`, { method: 'PATCH', body: { status: 'paid', paid_date: e.due_date }, prefer: 'return=minimal' })
    result.markedPaid = late.length
  }
  return result
}

/* only what the report shows leaves the server; the payments only when the link allows them */
export function reportOf(db, share, today) {
  const p = db.bud_projects.find((x) => x.id === share.project_id)
  if (!p) return null
  const s = projectStats(db, p, today), pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
  const name = (list, id) => list.find((x) => x.id === id)?.name ?? ''
  return {
    today, project: pick(p, ['name', 'address', 'budget_vat']),
    stats: {
      ...pick(s, ['budget', 'paid', 'pending', 'left', 'usedPct', 'timePct', 'vat', 'gross', 'contingency']),
      groups: s.groups.map((g) => ({ name: g.name, used: g.used, rows: g.rows.map((r) => pick(r, ['id', 'name', 'planned', 'paid', 'pending', 'left', 'vat', 'gross', 'pct', 'health'])) })),
    },
    payments: !share.show_payments ? [] : [...s.expenses].sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((e) => ({ ...pick(e, ['date', 'due_date', 'status', 'approval', 'net', 'vat', 'gross']), category: name(db.bud_categories, e.category_id), supplier: name(db.bud_suppliers, e.supplier_id) })),
  }
}
async function shared(token) {
  if (!/^[\w-]{43}$/.test(token)) return null
  const share = await one(`bud_shares?token_hash=eq.${sha256(token).digest('hex')}&expires_at=gt.${new Date().toISOString()}&select=project_id,show_payments`)
  return share && reportOf(await load(share.project_id), share, israelToday())
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const query = new URL(req.url, 'http://x').searchParams, action = query.get('action')
  const answer = (status, body) => { res.status(status).json(body) }
  if (action === 'cron' && req.method === 'GET') {
    const secret = process.env.CRON_SECRET
    if (!secret || !sameSecret(String(req.headers.authorization || ''), `Bearer ${secret}`)) return answer(401, { error: 'unauthorized' })
  } else if (['test', 'read', 'intake', 'split'].includes(action) && req.method === 'POST') {
    if (!(await adminUser(req))) return answer(401, { error: 'unauthorized' })
  } else if (action !== 'share' || req.method !== 'GET') return answer(404, { error: 'Not found' })
  if (!env.sbUrl() || !env.sbKey()) return answer(500, { error: 'SUPABASE_SERVICE_ROLE_KEY is missing' })
  try {
    if (action === 'cron') {
      const { gate } = await import('./_ai-usage.js')
      const g = await gate('KG-BUD-CRON')
      if (!g.run) return answer(200, { skipped: g.why })
      const result = await morning()
      return answer(result.error || result.failed ? 502 : 200, result)
    }
    if (action === 'read') return answer(200, await readInvoice(req.body?.data))
    if (action === 'intake') return answer(200, await readStored(req.body?.id))
    if (action === 'split') return answer(200, await splitPages(req.body?.images))
    if (action === 'share') {
      const report = await shared(query.get('token') || '')
      return report ? answer(200, report) : answer(404, { error: 'not_found' })
    }
    if (!whatsAppReady()) return answer(503, { error: 'missing_credentials' })
    const to = (await one('bud_settings?id=eq.1&select=recipients'))?.recipients ?? []
    if (!to.length) return answer(400, { error: 'no_recipients' })
    const sent = await Promise.all(to.map((n) => sendWhatsAppText(n, '✅ הודעת בדיקה ממערכת התקציב של קבוצת קורקוס. מכאן יגיעו התזכורות על תשלומים.')))
    const delivered = sent.filter((a) => a.ok).length
    return answer(delivered ? 200 : 502, { delivered, total: to.length })
  } catch (e) {
    if (e instanceof ReadError) return answer(e.status, { error: e.message })
    console.error('budget', action, e?.message)
    return answer(500, { error: 'failed' })
  }
}
