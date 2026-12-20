// One company / category for a whole upload (server/finance/uploadChoice.js): the choice wins, the paper is still checked.
import { applyUploadChoice, keepMismatch, MISMATCH } from '../server/finance/uploadChoice.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }
const NAMES = { A: 'אפיק הנחל', B: 'ראיתה חברה לבניין' }
const name = (id) => NAMES[id] || ''
const read = (sug, issues = []) => ({ business_id: sug?.value || null, category: 'פרסום ושיווק', project_id: null, issues, suggestions: sug ? { business_id: sug } : {} })
const codes = (f) => (f.issues || []).map((i) => i.code).join(',')

// 1. nothing chosen: the reading stays as it is
let f = applyUploadChoice(read({ value: 'B', confidence: 1, source: 'document', reason: 'ח.פ הנמען במסמך' }), { business_id: null, processed_at: null }, name)
ok(f.business_id === 'B' && !codes(f).includes(MISMATCH), 'no choice: the reading decides', JSON.stringify(f))

// 2. chosen, and the paper agrees: the company is set, no company findings left
f = applyUploadChoice(read({ value: 'A', confidence: 0.9, source: 'name', reason: 'שם הנמען' }, [{ code: 'company_check' }, { code: 'missing_vat' }]), { business_id: 'A', processed_at: null }, name)
ok(f.business_id === 'A' && codes(f) === 'missing_vat', 'chosen + paper agrees: set, the "check the company" note goes, other findings stay', codes(f))

// 3. chosen, nothing found on the paper: the "no company" note goes
f = applyUploadChoice(read(null, [{ code: 'no_company' }]), { business_id: 'A', processed_at: null }, name)
ok(f.business_id === 'A' && codes(f) === '' && f.business_source === 'manual', 'chosen + nothing on the paper: assigned, as a person\'s choice', JSON.stringify(f))

// 4. chosen, the printed recipient ID is another company: the choice is kept, with a warning naming both
f = applyUploadChoice(read({ value: 'B', confidence: 1, source: 'document', reason: 'ח.פ הנמען במסמך (ראיתה חברה לבניין)' }), { business_id: 'A', processed_at: null }, name)
const w = f.issues.find((i) => i.code === MISMATCH)
ok(f.business_id === 'A' && w && w.level === 'warn' && w.message.includes('אפיק הנחל') && w.message.includes('ראיתה חברה לבניין'), 'paper says another company: kept, warned with both names', JSON.stringify(f.issues))

// 5. only the supplier's history points elsewhere: not the paper, no warning
f = applyUploadChoice(read({ value: 'B', confidence: 0.84, source: 'history', reason: 'היסטוריית הספק' }), { business_id: 'A', processed_at: null }, name)
ok(!codes(f).includes(MISMATCH), 'history alone is not the paper: no warning', codes(f))

// 6. a weak name hint (below 0.7): no warning
f = applyUploadChoice(read({ value: 'B', confidence: 0.6, source: 'name', reason: 'שם דומה' }), { business_id: 'A', processed_at: null }, name)
ok(!codes(f).includes(MISMATCH), 'a weak hint: no warning', codes(f))

// 7. category and project chosen at upload win on the first reading
f = applyUploadChoice(read(null), { business_id: 'A', category_id: 'c1', category: 'אחזקת רכב', project_id: 'p1', processed_at: null }, name)
ok(f.category === 'אחזקת רכב' && f.project_id === 'p1' && f.suggestions.upload.category_id === 'c1', 'first reading: the chosen category and project', JSON.stringify(f))

// 8. a later "read again": the category may change as before, the company stays
f = applyUploadChoice(read(null), { business_id: 'A', category_id: 'c1', category: 'אחזקת רכב', processed_at: '2026-12-16T08:00:00Z' }, name)
ok(f.category === 'פרסום ושיווק' && f.business_id === 'A', 'read again: the new reading\'s category, the same company', JSON.stringify(f))

// 9. reading twice never doubles the warning
f = read({ value: 'B', confidence: 1, source: 'document', reason: 'ח.פ' }, [{ code: MISMATCH, value: 'A' }])
f = applyUploadChoice(f, { business_id: 'A', processed_at: null }, name)
ok(f.issues.filter((i) => i.code === MISMATCH).length === 1, 'one warning, not two', codes(f))

// 10. after an edit: the warning stays while the company is the chosen one, and goes when a person moves the document
ok(keepMismatch({ code: MISMATCH, value: 'A' }, { business_id: 'A' }) && !keepMismatch({ code: MISMATCH, value: 'A' }, { business_id: 'B' }) && !keepMismatch({ code: 'no_company' }, { business_id: 'A' }), 'the warning follows the company')

// 11. a company the reading had assigned by itself keeps its source on a new reading
f = applyUploadChoice(read(null), { business_id: 'A', business_source: 'auto', processed_at: '2026-12-01' }, name)
ok(f.business_source === 'auto', 'an automatic company stays automatic', f.business_source)

console.log(`upload choice: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
