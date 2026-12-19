// Document understanding: the rules of src/pages/finance/understand.js against the acceptance cases of the brief
// (docs/finance/UNDERSTANDING.md). Pure logic, no database: what kind a paper is and what it does to the books, whether
// its rows add up, a contractor's claim, how papers relate (and never across companies), and what to do next.
// node scripts/finance-understand-tests.mjs  → exit 1 on any failure. Runs inside scripts/finance-e2e/run.mjs (UNDERSTAND).
import { claimCheck, factSummary, kindOf, linesCheck, moneyRole, nextSteps, relationsOf, understandingIssues } from '../src/pages/finance/understand.js'

let fail = 0; let pass = 0
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`) } }
const U = (o) => ({ extraction: { understanding: o } })
const doc = (o) => ({ id: o.id || Math.random().toString(36).slice(2), status: 'review', business_id: 'b1', supplier_id: 's1', ...o })

// 1. every kind has its role; a receipt is proof, never a second expense
ok(moneyRole(kindOf(doc(U({ kind: 'tax_invoice' })))) === 'expense', '1 tax invoice is an expense')
ok(moneyRole(kindOf(doc(U({ kind: 'receipt' })))) === 'proof', '1 receipt is proof of payment')
ok(moneyRole('bank_transfer') === 'proof' && moneyRole('payment_confirmation') === 'proof', '1 transfer / confirmation are proof')
// 2. a receipt pays the invoice it names: related by the printed number, not double counted
ok(relationsOf(doc({ id: 'q1', total_amount: 50, issue_date: '2026-11-02', ...U({ kind: 'receipt' }) }), [doc({ id: 'q2', total_amount: 50, issue_date: '2026-11-01', ...U({ kind: 'tax_invoice' }) })])[0]?.reasons.includes('יום אחד אחרי'), '2 one day reads as a day, not "1 ימים"')
const inv = doc({ id: 'inv', doc_number: 'MT-301', total_amount: 1180, issue_date: '2026-11-02', ...U({ kind: 'tax_invoice' }) })
const rcpt = doc({ id: 'rcpt', doc_number: 'R-77', total_amount: 1180, issue_date: '2026-11-20', ...U({ kind: 'receipt', references: [{ kind: 'invoice', number: 'MT-301' }] }) })
const r1 = relationsOf(rcpt, [inv, rcpt])
ok(r1.length === 1 && r1[0].rel === 'pays' && r1[0].reasons.some((x) => x.includes('MT-301')), '2 receipt pays MT-301 with the reason', JSON.stringify(r1.map((r) => [r.rel, r.reasons])))
const r2 = relationsOf(inv, [inv, rcpt])
ok(r2.length === 1 && r2[0].rel === 'paid_by', '2 the invoice sees it was paid')
ok(!nextSteps({ ...inv, issue_date: '2026-01-01' }, { relations: r2, now: new Date('2026-12-01T10:00:00Z') }).some((s) => s.key === 'receipt'), '2 a paid invoice is not sent to look for a receipt')
ok(nextSteps({ ...inv, issue_date: '2026-01-01' }, { relations: [], now: new Date('2026-12-01T10:00:00Z') }).some((s) => s.key === 'receipt'), '2 an old unpaid invoice is')
ok(nextSteps(rcpt, { relations: [] }).some((s) => s.key === 'invoice'), '2 a receipt without its invoice asks for it')
// 3. a quote / order is an offer, never an expense; an invoice is related to it as "from offer"
ok(moneyRole('quote') === 'offer' && moneyRole('purchase_order') === 'offer' && moneyRole('work_order') === 'offer', '3 quote and orders are offers')
const po = doc({ id: 'po', doc_number: 'PO-5500', total_amount: 1180, issue_date: '2026-10-20', ...U({ kind: 'purchase_order' }) })
const invPo = doc({ id: 'i2', doc_number: '9001', total_amount: 1180, issue_date: '2026-11-02', ...U({ kind: 'tax_invoice', references: [{ kind: 'purchase_order', number: 'PO-5500' }] }) })
ok(relationsOf(invPo, [po])[0]?.rel === 'from_offer', '3 invoice relates to its purchase order')
// 4. rows: they add up, they don't, a row's own math, a row without a total
const rows = (items, extra = {}) => doc({ amount_before_vat: 1000, vat_amount: 180, total_amount: 1180, ...U({ kind: 'tax_invoice', line_items: items, lines_are: 'before_vat', ...extra }) })
ok(linesCheck(rows([{ description: 'a', quantity: 2, unit_price: 500, total: 1000 }])).state === 'ok', '4 rows add up')
ok(linesCheck(rows([{ description: 'a', quantity: 2, unit_price: 400, total: 800 }])).state === 'mismatch', '4 rows that do not add up')
ok(linesCheck(rows([{ description: 'a', quantity: 3, unit_price: 500, total: 1000 }])).state === 'line_math', '4 a row whose quantity × price is off')
ok(linesCheck(rows([{ description: 'a', total: 600 }, { description: 'b' }])).state === 'partial', '4 a row without a total = partial, never filled')
ok(linesCheck(rows([{ description: 'a', total: 1100 }], { discount_total: 100 })).state === 'ok', '4 a document discount is allowed for')
ok(linesCheck(rows([{ description: 'a', total: 1180 }], { lines_are: 'including_vat' })).state === 'ok', '4 rows including VAT are compared to the total')
ok(understandingIssues(rows([{ description: 'a', total: 800 }])).some((i) => i.code === 'lines_mismatch' && i.level === 'warn'), '4 a mismatch becomes a warning, never an error')
ok(linesCheck(doc({ total_amount: 5 })).state === 'none', '4 no rows = nothing to say')
// 5. delivery note / weighing slip / protocols are records: no money
ok(['delivery_note', 'weighing_slip', 'handover_protocol', 'supervision_report'].every((k) => moneyRole(k) === 'record'), '5 delivery / weighing / protocols are records')
// 6. a contractor's claim: figures as printed, arithmetic checked, never invented
const claim = (c) => claimCheck(doc(U({ kind: 'partial_bill', contract: c })))
const good = claim({ contract_value: 250000, previously_billed: 100000, this_claim: 50000, cumulative_billed: 150000, retention: 2500, advance_deduction: null, balance_due: 47500 })
ok(good && good.problems.length === 0 && good.contractLeft === 100000, '6 a correct claim, the contract balance', JSON.stringify(good))
ok(claim({ previously_billed: 100000, this_claim: 50000, cumulative_billed: 160000 }).problems.length === 1, '6 a cumulative that does not add up')
ok(claim({ contract_value: 100000, cumulative_billed: 120000 }).problems.some((p) => p.includes('עובר')), '6 billed past the contract')
ok(claim({ this_claim: 50000, retention: 2500, balance_due: 40000 }).problems.length === 1, '6 a due that ignores the deductions')
ok(claim({ this_claim: 50000 }).contractLeft === null && claim({ this_claim: 50000 }).due === null, '6 a figure not printed stays missing')
ok(claimCheck(doc(U({ kind: 'tax_invoice' }))) === null, '6 an invoice has no claim')
ok(moneyRole('partial_bill') === 'claim' && moneyRole('transaction_invoice') === 'claim', '6 a bill is a claim, not a tax document')
// 7. a credit note credits the invoice it names; without one it asks
const credit = doc({ id: 'cr', doc_number: 'C-12', total_amount: 200, issue_date: '2026-11-10', ...U({ kind: 'credit_note', references: [{ kind: 'invoice', number: 'MT-301' }] }) })
ok(relationsOf(credit, [inv])[0]?.rel === 'credits', '7 credit note credits MT-301')
ok(nextSteps(credit, { relations: [] }).some((s) => s.key === 'original'), '7 a credit without its invoice asks for it')
// 8. two companies are never compared, even with the same supplier, number and sum
const other = { ...rcpt, id: 'x', business_id: 'b2' }
ok(relationsOf(other, [inv]).length === 0, '8 no relation across companies')
ok(relationsOf({ ...inv, business_id: 'b2' }, [rcpt]).length === 0, '8 either way')
// supplier + sum alone, far apart in time, is not a relation; supplier alone never
ok(relationsOf(doc({ id: 'a', total_amount: 500, issue_date: '2026-01-01', ...U({ kind: 'tax_invoice' }) }), [doc({ id: 'b', total_amount: 500, issue_date: '2026-11-01', ...U({ kind: 'receipt' }) })]).length === 0, '8 same supplier and sum 10 months apart is not a relation')
ok(relationsOf(doc({ id: 'a', total_amount: 500, ...U({ kind: 'tax_invoice' }) }), [doc({ id: 'b', total_amount: 900, ...U({ kind: 'tax_invoice' }) })]).length === 0, '8 the supplier alone is not a relation')
ok(relationsOf(doc({ id: 'a', supplier_id: 's1', doc_number: 'MT-301', total_amount: 1 }), [doc({ id: 'b', supplier_id: 's2', total_amount: 1, ...U({ kind: 'receipt', references: [{ kind: 'invoice', number: 'MT-301' }] }) })]).length === 0, '8 a reference from another supplier is not a relation')
ok(relationsOf(rcpt, [{ ...inv, status: 'rejected' }]).length === 0, '8 a rejected document is not related')
// 9. an unsure kind is not forced; a document read before kinds falls back to its class
ok(kindOf(doc(U({ kind: 'nonsense' }))) === 'unknown', '9 an unknown kind stays unknown')
ok(kindOf(doc({ document_class: 'receipt' })) === 'receipt' && kindOf(doc({ doc_type: 'credit' })) === 'credit_note', '9 older documents fall back to their class / type')
ok(kindOf(doc({})) === 'unknown', '9 nothing known = unknown')
// 10. a lifecycle: claims on one contract, a tax invoice replacing a transaction invoice
const c1 = doc({ id: 'c1', project_id: 'p1', doc_number: '1', total_amount: 30000, issue_date: '2026-08-01', ...U({ kind: 'partial_bill' }) })
const c2 = doc({ id: 'c2', project_id: 'p1', doc_number: '2', total_amount: 50000, issue_date: '2026-10-01', ...U({ kind: 'partial_bill' }) })
ok(relationsOf(c2, [c1])[0]?.rel === 'same_contract', '10 claims of one supplier and project form a series')
ok(relationsOf({ ...c2, project_id: 'p2' }, [c1]).length === 0, '10 not across projects without another signal')
const ti = doc({ id: 'ti', doc_number: 'T-4', total_amount: 59000, issue_date: '2026-10-01', ...U({ kind: 'transaction_invoice' }) })
const tax = doc({ id: 'tx', doc_number: '7001', total_amount: 59000, issue_date: '2026-10-15', ...U({ kind: 'tax_invoice', references: [{ kind: 'invoice', number: 'T-4' }] }) })
ok(relationsOf(tax, [ti])[0]?.rel === 'replaces' && relationsOf(ti, [tax])[0]?.rel === 'replaced_by', '10 a tax invoice replaces its transaction invoice')
// summary and steps are words from what is known, never invented
const fs = factSummary(doc({ supplier_name: 'מתכת הצפון', doc_number: 'MT-301', issue_date: '2026-11-02', total_amount: 1180 }))
ok(fs[0].includes('מתכת הצפון') && fs[0].includes('02.11.2026') && fs.some((l) => l.includes('1,180')), 'summary from fields', JSON.stringify(fs))
ok(factSummary(doc({})).some((l) => l.includes('לא נקרא')), 'summary says a missing sum is missing')
ok(nextSteps(doc({ business_id: null })).some((s) => s.key === 'company'), 'steps: unassigned → company')
ok(nextSteps(doc({ ...U({ kind: 'tax_invoice', line_items: [{ description: 'a', total: 1 }] }), amount_before_vat: 9 })).every((s) => s.key !== 'approve'), 'steps: never approve over a mismatch')
ok(nextSteps(doc({ status: 'approved' })).some((s) => s.key === 'export'), 'steps: approved and not sent → export')
ok(nextSteps(doc({})).every((s) => !['delete', 'pay', 'send'].includes(s.key)), 'steps only suggest')

// the reading schema: the API refuses a schema with more than 16 nullable (union-typed) parameters — on 2026-12-09
// every document failed with "too many parameters with union types" after the understanding added 19 of them
{
  const { SCHEMA, VERIFY_SCHEMA, asNumbers } = await import('../server/finance/extract.js')
  const unions = (s) => { let n = 0; const w = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x.type) || x.anyOf || x.oneOf) n++; for (const v of Object.values(x.properties || {})) w(v); if (x.items) w(x.items) }; w(s); return n }
  ok(unions(SCHEMA) <= 16, 'schema: at most 16 union-typed parameters', String(unions(SCHEMA)))
  ok(unions(VERIFY_SCHEMA) <= 16, 'verify schema: at most 16 union-typed parameters')
  // and then "the compiled grammar is too large": the understanding is its own call, never inside the reading schema
  const { UND_SCHEMA } = await import('../server/finance/extract.js')
  const leaves = (x) => { if (!x || typeof x !== 'object') return 0; if (x.properties) return Object.values(x.properties).reduce((a, v) => a + leaves(v), 0); if (x.items) return leaves(x.items); return 1 }
  ok(!('understanding' in SCHEMA.properties) && !SCHEMA.required.includes('understanding'), 'the reading schema has no understanding inside it')
  // every field the rules read from the reading is one the reading is asked for (owner, 2026-12-19: the compliance rules
  // read "allocation_number" from the reading, the reading never had that field, and every invoice above the threshold
  // read as missing one). A new rule that reads a new field fails here until the field is in the reading's schema.
  {
    const fs = await import('node:fs'); const path = await import('node:path')
    const used = new Set()
    for (const dir of ['src/pages/finance', 'server/finance']) for (const f of fs.readdirSync(dir).filter((x) => /\.(js|jsx)$/.test(x))) {
      const t = fs.readFileSync(path.join(dir, f), 'utf8')
      for (const m of t.matchAll(/extraction\?\.([a-z_]+)|extraction->>'?([a-z_]+)/g)) used.add(m[1] || m[2])
    }
    const KNOWN_LATER = new Set(['understanding', 'verification', 'error', 'reading', 'model', 'raw'])   // written by the system, not read from the paper
    const missing = [...used].filter((k) => !KNOWN_LATER.has(k) && !SCHEMA.required.includes(k))
    ok(used.has('allocation_number') && missing.length === 0, 'every field the rules read is asked of the reading', missing.join(', ') || `${used.size} fields`)
  }
  ok(leaves(SCHEMA) <= 70 && leaves(UND_SCHEMA) <= 70 && unions(UND_SCHEMA) <= 16, 'each schema stays small', `${leaves(SCHEMA)} / ${leaves(UND_SCHEMA)}`)
  const a = asNumbers({ line_items: [{ description: 'x', quantity: '12', unit_price: '1,200.50', discount: '', total: '-40', page: '2' }], discount_total: '', contract: { balance_due: '414795', retention: '' }, field_pages: { total_amount: '1', doc_number: '' } })
  ok(a.line_items[0].quantity === 12 && a.line_items[0].unit_price === 1200.5 && a.line_items[0].discount === null && a.line_items[0].total === -40 && a.line_items[0].page === 2, 'asNumbers: rows to numbers, empty to null')
  ok(a.discount_total === null && a.contract.balance_due === 414795 && a.contract.retention === null && a.field_pages.total_amount === 1 && a.field_pages.doc_number === null, 'asNumbers: contract and pages')
  ok(asNumbers({ discount_total: 'לא ידוע' }).discount_total === null, 'asNumbers: words are not a number')
}

console.log(`understanding: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
