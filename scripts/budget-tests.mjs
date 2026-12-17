// The server side of the project budgets: the daily WhatsApp message and the shared report. Run: node scripts/budget-tests.mjs
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

Object.assign(process.env, { SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', CRON_SECRET: 'cron', ANTHROPIC_API_KEY: 'k', FINANCE_ANTHROPIC_API: 'http://ai.test', GREENAPI_ID_INSTANCE: '1101', GREENAPI_TOKEN: 'secret-token', GREENAPI_BASE: 'http://wa.test', SITE_URL: 'https://site.test/' })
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

const asked = [], readings = []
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
  if (u.host === 'ai.test') {
    asked.push(JSON.parse(init.body))
    const next = readings.shift()
    return next ? json({ model: 'm', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(next) }], usage: {} }) : json({ error: { message: 'bad' } }, 400)
  }
  if (u.pathname === '/auth/v1/user') return init.headers.Authorization === 'Bearer staff' ? json({ id: 'u' }) : json({}, 401)
  if (u.pathname.endsWith('/rpc/is_site_staff')) return json(true)
  if (u.host !== 'db.test') return json({}, 500) // the next address of the WhatsApp service
  const table = u.pathname.split('/').pop()
  if (table === 'bud_sent' && init.method === 'POST') { for (const r of JSON.parse(init.body)) record.add(r.key); return new Response(null, { status: 201 }) }
  if (table === 'bud_sent') return json([...record].filter((k) => u.searchParams.get('key').includes(`"${k}"`)).map((key) => ({ key })))
  if (table === 'bud_shares' && u.searchParams.has('token_hash')) return json(db.bud_shares.filter((s) => u.searchParams.get('token_hash') === `eq.${s.token_hash}`))
  return json(db[table] ?? [])
}
const call = async (url, { method = 'GET', headers = {}, body } = {}) => {
  const out = {}
  await handler({ url, method, headers, body }, { setHeader() {}, status(s) { out.status = s; return this }, json(b) { out.body = b } })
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

// an attached invoice: who may ask, what is accepted, and what is kept of the reading
{
  const read = (data, who = 'staff') => call('/api/budget?action=read', { method: 'POST', headers: { authorization: `Bearer ${who}` }, body: { data } })
  const pdf = Buffer.from('%PDF-1.4 test').toString('base64')
  const good = { is_financial_document: true, document_class: 'invoice_receipt', doc_type: 'invoice_receipt', supplier_name: 'ספק לדוגמה בע"מ', supplier_trading_name: '', supplier_vat_id: '514072156', supplier_phone: '03-1234567, 054-0000003', supplier_email: 'Office@Supplier.co.il', doc_number: ' 77 ', issue_date: '2026-11-16', due_date: '', payment_date: '', currency: 'ILS', amount_before_vat: 100, vat_amount: 18, total_amount: 118, category: 'ברזל', description: 'ברזל', field_confidence: {}, quality: {} }
  assert.equal((await read(pdf, 'nobody')).status, 401)
  assert.equal((await call('/api/budget?action=read')).status, 404)
  assert.equal((await read('')).status, 413)
  assert.equal((await read(Buffer.from('<html>').toString('base64'))).status, 415)
  assert.equal(asked.length, 0) // nothing of that cost a reading
  readings.push(good)
  const r = await read(pdf)
  assert.equal(r.status, 200)
  assert.deepEqual(r.body.supplier, { name: 'ספק לדוגמה בע"מ', vat_id: '514072156', phone: '03-1234567, 054-0000003', email: 'office@supplier.co.il', address: '' })
  assert.deepEqual([r.body.invoice_no, r.body.gross, r.body.paid, r.body.category, r.body.unsure, asked.length], ['77', 118, true, 'ברזל', false, 1])
  assert.deepEqual([r.body.place, r.body.project], ['', ''])
  // a first reading that does not hold is thrown away, and a number that fails its check digit is not kept
  readings.push({ ...good, total_amount: 999 }, { ...good, supplier_vat_id: '514072157', category: 'משהו', supplier_email: 'no-reply@x.com' })
  const second = (await read(pdf)).body
  assert.deepEqual([second.gross, second.supplier.vat_id, second.supplier.email, second.category, asked.length], [118, '', '', '', 3])
  // what was bought comes back with the document, and the question knows how the supplier was recorded before
  const rows = { ...good, items: [{ what: 'מוטות פלדה', sum: '1,200.50' }, { what: '', sum: '5' }], payment_terms: 'שוטף + 30', payment_method: 'אשראי', category_why: 'מוטות פלדה' }
  readings.push({ ...rows, field_confidence: { category: 0.4 } }, rows)
  const third = (await read(pdf)).body
  assert.deepEqual([third.items, third.due_date, third.terms, third.pay_method, third.category_sure, asked.length], [[{ what: 'מוטות פלדה', sum: 1200.5 }], '2026-12-30', 'שוטף + 30', 'כרטיס אשראי', true, 5]) // not sure of the category: the stronger model read it again
  assert.match(asked.at(-1).system[0].text, /Categories: ברזל[\s\S]*ספק לדוגמה: ברזל ×\d/)
  readings.length = 0
  assert.equal((await read(pdf)).status, 500)
}
console.log('budget server: all passed')
