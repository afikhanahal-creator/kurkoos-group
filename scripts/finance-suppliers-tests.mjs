// The supplier list's rules (src/pages/finance/supplierTidy.js): duplicates, the alphabet, the order, the merge.
import { fillFrom, keeperOf, letterOf, nameKey, sameSupplier, sortSuppliers, supplierGroups, LATIN } from '../src/pages/finance/supplierTidy.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }
const S = (id, name, x = {}) => ({ id, name, status: 'pending', ...x })

// the same supplier written twice
ok(nameKey('קורל - תל בע"מ') === nameKey('קורל תל בע״מ'), 'legal form and punctuation do not matter')
ok(sameSupplier(S(1, 'משרד המשפטים - הרשות לרישום'), S(2, 'משרד המשפטים - רשות לרישום'))?.sure, 'a leading ה does not matter: sure')
ok(sameSupplier(S(1, 'חברת החשמל לישראל בע"מ'), S(2, 'החשמל לישראל'))?.sure, '"חברת" and the legal form are filler: sure')
ok(sameSupplier(S(1, 'א', { vat_id: '514230101' }), S(2, 'ב', { vat_id: '0514230101' }))?.why === 'אותו ח.פ', 'the same company number is the same supplier, whatever the names')
ok(sameSupplier(S(1, 'אלקטרה', { vat_id: '511111111' }), S(2, 'אלקטרה', { vat_id: '522222222' })) === null, 'two different company numbers are never the same supplier')
ok(sameSupplier(S(1, 'Meta Platforms Ireland Limited'), S(2, 'Meta Platforms, Inc.'))?.sure === false, 'a name inside another: only "worth checking"')
ok(sameSupplier(S(1, 'משרד המשפטים - שירותי הפנייה'), S(2, 'משרד המשפטים - רשות לרישום')) === null, 'two offices of one ministry are not one supplier')
ok(sameSupplier(S(1, 'שקל וחצי ועוד משהו'), S(2, 'שקל סוכנות לביטוח (2008) בע"מ')) === null, 'one shared first word is not enough')
// groups: a sure group is never pulled into doubt by a "maybe"
const g = supplierGroups([S('a', 'משרד המשפטים - הרשות לרישום'), S('b', 'משרד המשפטים - רשות לרישום'), S('c', 'Meta Platforms Ireland Limited'), S('d', 'Meta Platforms, Inc.'), S('e', 'סיטי קלין')])
ok(g.length === 2 && g[0].sure && g[0].items.length === 2 && !g[1].sure, 'groups: sure first, the maybe pair on its own', JSON.stringify(g.map((x) => [x.sure, x.items.map((i) => i.id)])))
ok(supplierGroups([S('a', 'סיטי קלין'), S('b', 'סיטי קלין בע"מ')], ['a|b']).length === 0, '"not a duplicate" is remembered')
ok(supplierGroups([S('a', 'סיטי קלין'), S('b', 'סיטי קלין', { status: 'archived' })]).length === 0, 'an archived supplier is not offered')
ok(supplierGroups([S('a', 'קפה'), S('b', 'קפה'), S('c', 'קפה בע"מ')])[0].items.length === 3, 'three spellings are one group')
// the record that stays, and what it gets
ok(keeperOf([S('a', 'x'), S('b', 'x', { status: 'active' })]).id === 'b', 'keeps the approved one')
ok(keeperOf([S('a', 'x'), S('b', 'x', { vat_id: '1' })]).id === 'b', 'then the one with a company number')
ok(keeperOf([S('a', 'x'), S('b', 'x')], { a: { docs: 1 }, b: { docs: 7 } }).id === 'b', 'then the one with more documents')
const f = fillFrom(S('k', 'x', { phone: '03' }), [S('d', 'y', { phone: '04', vat_id: '5', email: 'a@b.c' })])
ok(f.vat_id === '5' && f.email === 'a@b.c' && !('phone' in f), 'fills what is missing, never overwrites')
// the alphabet
ok(letterOf('"אביאלי"') === 'א' && letterOf('Autodesk') === LATIN && letterOf('3M') === '#' && letterOf('') === '#', 'the letter: Hebrew, Latin, other')
// the order
const rows = [S(1, 'בית', { total: 5, docs: 1, last: '2026-01-01' }), S(2, 'אלון', { total: 50, docs: 3, last: '2026-03-01' }), S(3, 'גשר', { total: 0, docs: 9, last: '2026-02-01' })]
ok(sortSuppliers(rows, 'total-desc').map((r) => r.id).join() === '2,1,3', 'amount: high to low')
ok(sortSuppliers(rows, 'total-asc').map((r) => r.id).join() === '3,1,2', 'amount: low to high')
ok(sortSuppliers(rows, 'name-asc').map((r) => r.id).join() === '2,1,3', 'א to ת')
ok(sortSuppliers(rows, 'name-desc').map((r) => r.id).join() === '3,1,2', 'ת to א')
ok(sortSuppliers(rows, 'docs-desc')[0].id === 3 && sortSuppliers(rows, 'last-desc')[0].id === 2, 'documents and the latest document')
console.log(`suppliers: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
