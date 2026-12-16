// The server side of the project budgets: the daily WhatsApp message and the shared report. Run: node scripts/budget-tests.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

Object.assign(process.env, { SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', CRON_SECRET: 'cron', GREENAPI_ID_INSTANCE: '1101', GREENAPI_TOKEN: 'secret-token', GREENAPI_BASE: 'http://wa.test', SITE_URL: 'https://site.test/' })
const { default: handler, morning, reportOf } = await import('../server/budget.js')
const { emptyDB } = await import('../src/pages/budget/lib/types.js')

const TODAY = '2026-12-16', TOKEN = 'a'.repeat(43)
const expense = (x) => ({ id: 'e1', project_id: 'p', category_id: 'c', unit_id: null, supplier_id: 's', net: 100, vat: 18, gross: 118, vat_rate: 18, date: TODAY, due_date: TODAY, status: 'pending', paid_date: null, notes: 'הערה פנימית', doc_path: '', doc_url: '', wa_remind: true, remind_days: [0, 1], split_group: null, ...x })
const db = {
  ...emptyDB(),
  bud_projects: [{ id: 'p', name: 'וילה', address: '', budget: 1000, budget_vat: 'excl', contingency_pct: 10, status: 'active', start_date: null, end_date: null, notes: 'סודי' }],
  bud_categories: [{ id: 'c', name: 'ברזל', group_name: 'שלד', sort: 1 }],
  bud_suppliers: [{ id: 's', name: 'ספק לדוגמה', phone: '0500000000' }],
  bud_lines: [{ id: 'l', project_id: 'p', category_id: 'c', unit_id: null, supplier_id: null, amount: 1000 }],
  bud_expenses: [expense(), expense({ id: 'e2', due_date: '2026-12-17', net: 200, vat: 36, gross: 236 }), expense({ id: 'e3', due_date: '2026-12-30' })],
  bud_settings: [{ id: 1, recipients: ['972500000001', '972500000002'], wa_enabled: true, wa_overrun: true, near_pct: 85, auto_mark_paid: false }],
  bud_shares: [{ project_id: 'p', show_payments: false, token_hash: createHash('sha256').update(TOKEN).digest('hex') }],
}

const said = [], record = new Set()
let broken = ''
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), json = (body, status = 200) => new Response(JSON.stringify(body), { status })
  if (u.host === 'wa.test') {
    const { chatId, message } = JSON.parse(init.body)
    if (chatId.startsWith(broken || 'none')) return json({}, 500)
    said.push({ chatId, message })
    return json({})
  }
  if (u.host !== 'db.test') return json({}, 500) // the next address of the WhatsApp service
  const table = u.pathname.split('/').pop()
  if (table === 'bud_sent' && init.method === 'POST') { for (const r of JSON.parse(init.body)) record.add(r.key); return new Response(null, { status: 201 }) }
  if (table === 'bud_sent') return json([...record].filter((k) => u.searchParams.get('key').includes(`"${k}"`)).map((key) => ({ key })))
  if (table === 'bud_shares' && u.searchParams.has('token_hash')) return json(db.bud_shares.filter((s) => u.searchParams.get('token_hash') === `eq.${s.token_hash}`))
  return json(db[table] ?? [])
}
const call = async (url, { method = 'GET', headers = {} } = {}) => {
  const out = {}
  await handler({ url, method, headers }, { setHeader() {}, status(s) { out.status = s; return this }, json(b) { out.body = b } })
  return out
}

// one message a person, with today's payment, tomorrow's, the amounts and the way in; not the far one
broken = '972500000002'
assert.deepEqual(await morning(TODAY), { notices: 2, delivered: 1, failed: 1, errors: ['http_500'] })
assert.equal(said.length, 1)
assert.match(said[0].message, /היום יורד כסף[\s\S]*118[\s\S]*תשלומים קרובים[\s\S]*236[\s\S]*https:\/\/site\.test\/admin\/budget/)
// again: only who did not get it
broken = ''
assert.equal((await morning(TODAY)).delivered, 1)
assert.equal(said[1].chatId, '972500000002@c.us')
assert.equal((await morning(TODAY)).delivered, 0)

// doors
assert.equal((await call('/api/budget?action=cron')).status, 401)
assert.equal((await call('/api/budget?action=cron', { headers: { authorization: 'Bearer undefined' } })).status, 401)
assert.equal((await call('/api/budget?action=test', { method: 'POST' })).status, 401)
assert.equal((await call('/api/budget')).status, 404)
assert.equal((await call('/api/budget?action=share&token=short')).status, 404)
assert.equal((await call(`/api/budget?action=share&token=${'b'.repeat(43)}`)).status, 404)

// the report holds no notes, suppliers or payments unless the link shows them
const { status, body } = await call(`/api/budget?action=share&token=${TOKEN}`)
assert.equal(status, 200)
assert.equal(body.project.name, 'וילה')
assert.equal(body.stats.groups[0].rows[0].name, 'ברזל')
assert.doesNotMatch(JSON.stringify(body), /סודי|הערה פנימית|ספק לדוגמה|0500000000/)
const full = JSON.stringify(reportOf(db, { project_id: 'p', show_payments: true }, TODAY))
assert.match(full, /ספק לדוגמה/)
assert.doesNotMatch(full, /סודי|הערה פנימית|0500000000/)

console.log('budget server: all passed')
