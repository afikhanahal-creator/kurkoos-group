/* The suppliers of the finance system in the project budgets, with their company number and phones, on the server
   (owner, 2027-01-01: "make sure every supplier reaches the budget management with its ח.פ and phone numbers").
   The same rules as the budget screen (src/pages/budget/lib/contacts.js: autoAdd, fillPlan), which only ran while somebody
   had that screen open and could read the finance tables. Runs hourly from the finance cron.
   - added: a supplier that was approved there, or is on an approved invoice there, and is certainly new here
   - filled: a phone, a mail or a company number that is empty here and known there. Nothing written here is replaced
   - remembered (fin_settings bud_supplier_sync): what was added or filled once, so a supplier a person deleted here, or a
     field a person emptied, is never brought back by itself. A name that looks like someone here waits for a person. */
import { sb, patch } from './finance/db.js'
import { autoAdd, directory, fillKey, fillPlan } from '../src/pages/budget/lib/contacts.js'

const KEY = 'bud_supplier_sync'
const EVERY_MS = 60 * 60_000

async function all(path) {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const rows = (await sb(`${path}&limit=1000&offset=${offset}`)) || []
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

export async function syncBudgetSuppliers({ force = false, now = Date.now() } = {}) {
  const mem = (await sb(`fin_settings?key=eq.${KEY}&select=value`).catch(() => []))?.[0]?.value || null
  if (!force && mem?.at && now - Date.parse(mem.at) < EVERY_MS) return null
  const [suppliers, docs, companies, ours] = await Promise.all([
    all('fin_suppliers?select=id,name,status,vat_id,vat_number,phone,email,address,website,contact_person&or=(status.is.null,status.neq.archived)&order=id'),
    all('fin_documents?select=id,supplier_id,supplier_name,supplier_vat_id,date:issue_date,pay:payment_date,total:total_amount,mail:supplier_email,phone:extraction->>supplier_phone&status=in.(approved,sent)&order=id'),
    all('fin_businesses?select=id,name,vat_id,phone,email&order=id'),
    all('bud_suppliers?select=*&order=id'),
  ])
  const dir = directory(suppliers, docs, companies)
  const skip = new Set(mem?.skip || [])
  // new here: certainly new, approved or paid there, never added before
  const add = autoAdd(dir, ours, skip, () => ({}))
  const made = []
  for (const r of add.rows) {
    const row = await sb('bud_suppliers', { method: 'POST', body: [r] }).then((x) => x?.[0], (e) => { if (e.code === '23505') return null; throw e })
    if (row) made.push(row)
  }
  add.ids.forEach((id) => skip.add(id))
  // the details that are missing here (the new ones too)
  const plan = fillPlan(dir, [...ours, ...made], skip, [])
  let filled = 0
  for (const { s, c } of plan) {
    if (await patch(`bud_suppliers?id=eq.${s.id}`, c).catch(() => null)) filled++
    Object.keys(c).forEach((k) => skip.add(fillKey(s, k)))
  }
  const value = { at: new Date(now).toISOString(), skip: [...skip].slice(-5000), last: { added: made.length, filled } }
  if (mem) await patch(`fin_settings?key=eq.${KEY}`, { value, updated_at: value.at }).catch(() => null)
  else await sb('fin_settings', { method: 'POST', body: { key: KEY, value }, prefer: 'return=minimal' }).catch(() => null)
  return { added: made.length, filled, names: made.map((r) => r.name).slice(0, 20) }
}
