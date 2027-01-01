// The finance suppliers in the project budgets, on the server (server/budget-suppliers.js).
// Run: node scripts/budget-suppliers-tests.mjs
import assert from 'node:assert/strict'

Object.assign(process.env, { SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service' })
const { syncBudgetSuppliers } = await import('../server/budget-suppliers.js')

let db
const reset = () => {
  db = {
    fin_suppliers: [
      { id: 'f1', name: 'מתכת הצפון בע״מ', status: 'active', vat_id: '514000001', phone: '04-6000000', email: 'office@metal.test' },
      { id: 'f2', name: 'אלקטרה שירותים', status: 'active', vat_id: '514000002', phone: '050-1112222', email: '' },
      { id: 'f3', name: 'ספק שלא אושר', status: 'pending', vat_id: '514000003', phone: '050-3334444', email: '' },
      { id: 'f4', name: 'בטון השרון', status: 'active', vat_id: '514000004', phone: '', email: '' },
    ],
    fin_documents: [{ id: 'd4', supplier_id: 'f4', supplier_name: 'בטון השרון', supplier_vat_id: '514000004', date: '2026-12-10', total: 1000, phone: '09-7000000' }],
    fin_businesses: [{ id: 'b1', name: 'רוניר', vat_id: '515000000', phone: '09-9999999', email: '' }],
    bud_suppliers: [{ id: 's2', name: 'אלקטרה שירותים', phone: '', email: '', vat_id: '', notes: '', trade: '', fin_supplier_id: null }],
    fin_settings: [],
  }
}
let seq = 0
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), table = u.pathname.split('/').pop(), method = init.method || 'GET'
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status })
  const rows = db[table] || []
  const off = Number(u.searchParams.get('offset') || 0)
  const byKey = (r) => { const k = u.searchParams.get('key'); const id = u.searchParams.get('id'); return (!k || `eq.${r.key}` === k) && (!id || `eq.${r.id}` === id) }
  if (method === 'GET') return json(rows.filter(byKey).slice(off, off + 1000))
  const body = JSON.parse(init.body)
  if (method === 'POST') {
    for (const r of [].concat(body)) {
      if (table === 'bud_suppliers' && rows.some((x) => x.name === r.name)) return json({ code: '23505', message: 'duplicate' }, 409)
      rows.push({ id: r.id || `new${++seq}`, ...r })
    }
    db[table] = rows
    return json([].concat(body).map((r) => rows.find((x) => x.name === r.name || x.key === r.key)), 201)
  }
  if (method === 'PATCH') { const hit = rows.filter(byKey); hit.forEach((r) => Object.assign(r, body)); return json(hit) }
  return json({}, 400)
}

const test = async (name, f) => { reset(); try { await f(); console.log('ok', name) } catch (e) { console.log('FAIL', name, e.message); process.exitCode = 1 } }
const by = (name) => db.bud_suppliers.find((s) => s.name === name)

await test('an approved supplier is added with its company number and phone', async () => {
  const r = await syncBudgetSuppliers({ force: true })
  const m = by('מתכת הצפון בע״מ')
  assert.ok(m, 'added'); assert.equal(m.vat_id, '514000001'); assert.equal(m.phone, '04-6000000'); assert.equal(m.fin_supplier_id, 'f1')
  assert.ok(r.added >= 1)
})
await test('a supplier on an approved invoice gets the phone from the invoice', async () => {
  await syncBudgetSuppliers({ force: true })
  assert.equal(by('בטון השרון')?.phone, '09-7000000')
})
await test('a supplier that is here gets the missing company number and phone, linked', async () => {
  await syncBudgetSuppliers({ force: true })
  const e = by('אלקטרה שירותים')
  assert.equal(e.vat_id, '514000002'); assert.equal(e.phone, '050-1112222'); assert.equal(e.fin_supplier_id, 'f2')
  assert.equal(db.bud_suppliers.filter((s) => s.name === 'אלקטרה שירותים').length, 1)
})
await test('a supplier nobody approved, with no approved invoice, waits', async () => {
  await syncBudgetSuppliers({ force: true })
  assert.equal(by('ספק שלא אושר'), undefined)
})
await test('what is written here is never replaced', async () => {
  db.bud_suppliers[0].phone = '052-0000000'
  await syncBudgetSuppliers({ force: true })
  assert.equal(by('אלקטרה שירותים').phone, '052-0000000')
})
await test('a supplier a person deleted is not brought back, a field a person emptied stays empty', async () => {
  await syncBudgetSuppliers({ force: true })
  db.bud_suppliers = db.bud_suppliers.filter((s) => s.name !== 'מתכת הצפון בע״מ')
  by('אלקטרה שירותים').phone = ''
  const r = await syncBudgetSuppliers({ force: true })
  assert.equal(by('מתכת הצפון בע״מ'), undefined); assert.equal(by('אלקטרה שירותים').phone, ''); assert.equal(r.added, 0)
})
await test('once an hour: a second call inside the hour does nothing', async () => {
  await syncBudgetSuppliers({ force: true })
  assert.equal(await syncBudgetSuppliers(), null)
  assert.ok(await syncBudgetSuppliers({ now: Date.now() + 61 * 60_000 }))
})
