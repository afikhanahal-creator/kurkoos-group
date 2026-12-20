// The recipient's printed name → the company (server/finance/recipient.js). Names are the ones read from real documents.
import { aliasMap, issuedByGroup, matchInText, matchRecipient, markers, nameKey, sameId } from '../server/finance/recipient.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }
const C = [
  { id: 'raita', name: 'ראיתה חברה לבנין והשקעות בע"מ', commercial_name: 'ראיתה חברה לבנין והשקעות בע"מ', name_en: 'Raita Building and Investment company Ltd' },
  { id: 'ronir', name: 'רוניר קורקוס חברה לבניין בע"מ', commercial_name: 'רוניר קורקוס חברה לבניין בע"מ', name_en: 'RONIR KURKOOS BUILDING COMPANY LTD' },
  { id: 'hs', name: 'הנרייטה סאלד 24 יזמות בעמ', commercial_name: 'הנרייטה סאלד 24 יזמות בעמ', name_en: 'Henriatta Sald 24 LTD' },
  { id: 'shlomi', name: 'שלומי קורקוס', commercial_name: 'שלומי קורקוס', name_en: 'Shlomi Kurkoos' },
  { id: 'afik', name: 'אפיק הנחל', commercial_name: 'אפיק הנחל יזום שיווק תיווך נדלן בע"מ', name_en: 'Afik HaNahal Real Estate Development, Marketing & Brokerage Ltd.' },
]
const m = (t, a) => matchRecipient(t, C, a)?.id || null
const cases = [
  ['אפיק הנחל בעמ', 'afik'], ['אפיק הנחל בע"מ', 'afik'], ['אפיק הנחל ייזום שייוק תיווך נדלן בע"מ', 'afik'], ['אפיק הנחל ייזום שייוק תיווך נדלן בע$1מ', 'afik'],
  ['OURIEL KESLASSY אפיק הנחל בע"מ', 'afik'], ['הנרייטה סאלד 22-24', 'hs'], ['הנרייטה סאלד 24 יזמות בע״מ', 'hs'],
  ['ראיתה חברה לבניין בע"מ', 'raita'], ['ראיתה חב\' לבניין והשקעות בע"מ', 'raita'], ['ראיתה חברה לביניין', 'raita'], ['ראיתה חברה לבנין והשקעות בע\'מ', 'raita'],
  ['רוניר קורקוס חברה לבניין', 'ronir'], ['רוניר קורקוס', 'ronir'], ['שלומי קורקוס', 'shlomi'],
  ['חלי קורקוס', null], ['אי.די.אר מיוזיק בע"מ', null], ['עו"ד עידית עם שלם', null], ['אינוויסק פתרונות בע"מ', null], ['', null],
  ['חברה לבניין בע"מ', null], ['הנריטה סולל 3 בע"מ', 'hs'], ['הנרייטה', 'hs'], ['רוניר', 'ronir'], ['ראיתה', 'raita'], ['אפיק', 'afik'], ['אפיק הנהל בע"מ', 'afik'],
  ['עבור ראיתה', 'raita'], ['להנרייטה סאלד', 'hs'], ['קורקוס', null], ['שלומי', null], ['רוניר וראיתה', null], ['Raita Ltd', 'raita'],
]
for (const [t, want] of cases) ok(m(t) === want, `"${t}" → ${want}`, m(t))
// what people decided before wins for a name the words cannot place
const al = aliasMap([{ business_id: 'hs', cust: 'הנריטה סולל 3 בע"מ' }, { business_id: 'hs', cust: 'הנריטה סולל 3 בע"מ' }, { business_id: 'afik', cust: 'אפיק הנהל בע"מ' }])
const r1 = matchRecipient('הנריטה סולל 3 בע"מ', C, al)
ok(r1?.id === 'hs' && r1.confidence >= 0.95 && /2 פעמים/.test(r1.reason), 'a printed name assigned twice before: that company, certain', JSON.stringify(r1))
const r2 = matchRecipient('אפיק הנהל בעמ', C, al)
ok(r2?.id === 'afik' && r2.confidence < 0.95, 'assigned once before: likely, not certain', JSON.stringify(r2))
// two people's decisions that disagree: no shortcut, the words decide
const split = aliasMap([{ business_id: 'raita', cust: 'קורקוס' }, { business_id: 'ronir', cust: 'קורקוס' }])
ok(matchRecipient('קורקוס', C, split) === null, 'decisions that disagree: nothing')
ok(nameKey('ראיתה חברה לבניין בע"מ') === nameKey('ראיתה חברה לבנין בעמ'), 'one key for both spellings')
ok(matchRecipient('הנרייטה סאלד 22-24', C).confidence >= 0.95, 'the company\'s own words: certain')
// the document's own text: a Meta receipt names the ad account, not a recipient
ok(matchInText('Meta Platforms Ireland\nקבלה\nחשבון מודעות: הנרייטה סאלד 22-24\nסכום ₪120', C, 'Meta Platforms Ireland')?.id === 'hs', 'text: the ad account names the company')
ok(matchInText('חשבונית מס\nשלומי קורקוס\nסה"כ 500', C)?.id === 'shlomi', 'text: a person by the whole name')
ok(matchInText('חשבונית לשלומי כהן', C) === null, 'text: a first name alone is not the person')
ok(matchInText('רוניר קורקוס חברה לבניין\nחשבונית לראיתה', C) === null, 'text: two companies named, nothing assigned')
ok(matchInText('ראיתה חברה לבנין והשקעות\nלכבוד: מאפיית השכונה', C, 'ראיתה חברה לבנין והשקעות') === null, 'text: our company as the supplier is not the recipient')
ok(!markers(C).has('קרקס'), 'a shared surname is never a marker')

// invoices our companies issued (the four that waited as expenses on 2026-12-17)
const CV = C.map((c) => ({ ...c, vat_id: { raita: '514230101', ronir: '514987361', hs: '516680857', shlomi: '059591412', afik: '517082038' }[c.id] }))
const iss = (x) => issuedByGroup(x, CV)?.id || null
ok(iss({ supplier_name: 'ראיתה חברה לבניין והשקעות בע"מ', customer_name: 'הבית ברחוב חנקין 41 הוד השרון' }) === 'raita', 'Raita to an outside customer: issued')
ok(iss({ supplier_name: 'הנרייטה סאלד 24 יזמות בע"מ', supplier_vat_id: '516680857', customer_name: 'אי.די.אר מיוזיק בע"מ' }) === 'hs', 'by our ID: issued')
ok(iss({ supplier_name: 'שלומי וחלי קורקוס', customer_name: 'אינוויסק פתרונות בע"מ' }) === 'shlomi', 'a person by every word of the name')
ok(iss({ supplier_name: 'רוניר קורקוס חברה לבניין בע"מ', customer_name: 'עו"ד עידית עם שלם' }) === 'ronir', 'Ronir to a lawyer: issued')
ok(iss({ supplier_name: 'רוניר קורקוס חברה לבניין בע"מ', customer_name: 'ראיתה חברה לבניין' }) === null, 'within the group: an expense')
ok(iss({ supplier_name: 'רוניר קורקוס', customer_name: '', customer_vat_id: '514230101' }) === null, 'customer is ours by ID: an expense')
ok(iss({ supplier_name: 'ראיתה חברה לבניין', customer_name: '' }) === null, 'no customer printed: a person decides')
ok(iss({ supplier_name: 'אביאלי טייג 2008 בע"מ', customer_name: 'הנרייטה סאלד 24 יזמות בע"מ' }) === null, 'a supplier\'s invoice to us: an expense')
ok(iss({ supplier_name: 'מרכז ריפוי והעצמה', customer_name: 'חלי קורקוס' }) === null, 'neither side ours: nothing')
ok(iss({ supplier_name: 'רמות הנגר 24 בע"מ', supplier_vat_id: '512345678', customer_name: 'רוניר קורקוס' }) === null, 'a supplier with its own ID that has our street in it: an expense')

// 2026-12-18: four invoices to "שלמה קורקוס", ID 59591412 (the company "שלומי קורקוס", 059591412) waited without a company
ok(sameId('059591412', '59591412') && sameId('059-591-412', '59591412'), 'one ID with or without the leading zero')
ok(!sameId('', '') && !sameId('12', '012') && !sameId('514230101', '514987361'), 'short or different IDs are not the same')
ok(matchRecipient('שלמה קורקוס', C)?.id === 'shlomi', 'שלמה קורקוס is שלומי קורקוס')
ok(matchRecipient('שלמה כהן', C) === null, 'another שלמה is not Shlomi')
ok(iss({ supplier_name: 'אמפא קפיטל בע"מ', supplier_vat_id: '513000000', customer_name: 'שלמה קורקוס', customer_vat_id: '59591412' }) === null, 'a loan invoice to Shlomi is his expense, not income')

// a company added later is recognized the same way, with nothing written in the code for it (owner, 2026-12-18)
const NEW = { id: 'galil', name: 'גליל צפון נכסים בע"מ', commercial_name: 'גליל צפון נכסים בע"מ', name_en: 'Galil Tzafon Assets Ltd', active: true }
const C2 = [...C, NEW]
ok(matchRecipient('גליל צפון נכסים בע"מ', C2)?.id === 'galil', 'new company: its full name')
ok(matchRecipient('לכבוד גליל צפון נכסים בעמ', C2)?.id === 'galil', 'new company: another spelling')
ok(matchRecipient('Galil Tzafon Assets Ltd.', C2)?.id === 'galil', 'new company: its English name')
ok(matchInText('חשבונית מס\nעבור: גליל צפון\nסה"כ 1,200', C2, 'אביאלי טייג')?.id === 'galil', 'new company: named in the text')
ok(matchRecipient('ראיתה חברה לבנין', C2)?.id === 'raita', 'the old ones still work next to a new one')
const NEWP = { id: 'yaakov', name: 'יעקב קורקוס', commercial_name: 'יעקב קורקוס', name_en: 'Yaakov Kurkoos', active: true }
ok(matchRecipient('יעקב קורקוס', [...C2, NEWP])?.id === 'yaakov' && matchRecipient('קורקוס', [...C2, NEWP]) === null, 'a new person: the whole name only')
// a Meta ads receipt names its ad account; the account decides the company (server/finance/assign.js)
{
  const { metaAccountId } = await import('../server/finance/assign.js')
  ok(metaAccountId('Your Meta ads receipt (Account ID: 1895193714805232)') === '1895193714805232', 'Meta receipt subject → its ad account')
  ok(metaAccountId('Your Meta ads receipt (Account ID: 1895193714805232).html') === '1895193714805232', 'the saved file name too')
  ok(metaAccountId('מזהה חשבון: 1642065424227645') === '1642065424227645', 'Hebrew receipt → its ad account')
  ok(metaAccountId('קבלה 37427, טלפון 0543049491') === null && metaAccountId('') === null, 'no account → nothing')
}
console.log(`recipient: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
