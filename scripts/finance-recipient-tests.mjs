// The recipient's printed name → the company (server/finance/recipient.js). Names are the ones read from real documents.
import { aliasMap, matchRecipient, nameKey } from '../server/finance/recipient.js'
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
  ['חברה לבניין בע"מ', null], ['הנריטה סולל 3 בע"מ', null],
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
console.log(`recipient: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
