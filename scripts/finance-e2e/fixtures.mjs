// Renders the test invoices (real PDF and PNG files) and the table of what Claude "reads" from each.
import { createRequire } from 'node:module'
import crypto from 'node:crypto'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

const OUT = process.env.FIN_FIXTURES || '/var/tmp/finfix'
fs.mkdirSync(OUT, { recursive: true })
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(`${OUT}/${f}`)).digest('hex')

/* a valid Israeli company number: 8 digits + check digit */
export function validId(prefix8) {
  for (let d = 0; d < 10; d++) {
    const s = `${prefix8}${d}`; let sum = 0
    for (let i = 0; i < 9; i++) { let x = Number(s[i]) * ((i % 2) + 1); if (x > 9) x -= 9; sum += x }
    if (sum % 10 === 0) return s
  }
}
export const IDS = { ronir: validId('51611111'), raita: validId('51622222'), metal: validId('51633333'), cast: validId('51644444'), granite: validId('51377777'), hasharon: validId('51366666'), iec: validId('52000046'), cafe: validId('51333333'), meta: validId('51577777'), office: validId('51488888'), soleh: validId('52000121'), henrietta: validId('51699999'), tambour: validId('52003187'), bezeq: validId('52003193'), paz: validId('51021605'), electra: validId('51345678'), ace: validId('52003841'), kurkoos: validId('51500000'), execution: validId('51500001'), garage: validId('51471111'), print: validId('51472222') }

import { fixtureDay } from './fixture-day.mjs'
const iso = (daysAgo) => fixtureDay(daysAgo)
const D = { photo: iso(0), old: iso(150), wa: iso(1), tambour: iso(6), bezeq: iso(5), paz: iso(4), electra: iso(3), ace: iso(2), meta: iso(2), office: iso(1), bg: iso(1), soleh: iso(1) }

const invoice = ({ supplier, id, title, number, date, lines, before, vat, total, customer, customerId, note = '' }) => `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><style>
body{font-family:'DejaVu Sans',Arial,sans-serif;margin:48px;color:#222}h1{color:#a00;margin:0}table{width:100%;border-collapse:collapse;margin:20px 0}td,th{border:1px solid #999;padding:8px;text-align:right}.t{font-size:22px;font-weight:bold}</style></head><body>
<h1>${supplier}</h1><p>ע.מ ${id}</p><h2>${title} ${number}</h2><p>תאריך: ${date}</p><p>לכבוד: ${customer} · ח.פ ${customerId}</p>
<table><tr><th>פריט</th><th>סכום</th></tr>${lines.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
<p>סה״כ לפני מע״מ: ${before}</p><p>מע״מ 18%: ${vat}</p><p class="t">סה״כ לתשלום: ₪${total}</p><p>${note}</p></body></html>`

const answer = (o) => ({
  is_financial_document: true, document_class: 'tax_invoice', relevance_confidence: 0.97, doc_type: 'invoice', supplier_name: '', supplier_vat_id: '', customer_name: 'קורקוס גרופ', customer_vat_id: IDS.kurkoos,
  doc_number: '', issue_date: '', due_date: '', payment_date: '', currency: 'ILS', amount_before_vat: null, vat_amount: null, total_amount: null, vat_rate: 18,
  description: '', category: 'אחר', payment_method: '', project_hint: '', notes: '', supplier_trading_name: '', discount_amount: null, extra_charges: null, page_count: 1, totals_text: '',
  quality: { readable: true, blurry: false, cropped: false, rotated: false, missing_pages: false, handwritten: false },
  field_confidence: { supplier_name: 0.98, supplier_vat_id: 0.97, doc_type: 0.95, doc_number: 0.97, issue_date: 0.96, payment_date: 0.9, amount_before_vat: 0.95, vat_amount: 0.95, total_amount: 0.97, currency: 0.99, category: 0.85, description: 0.9, customer: 0.95 },
  ...o,
})

const browser = await chromium.launch()
const page = await browser.newPage()
async function pdf(name, html) { await page.setContent(html); await page.pdf({ path: `${OUT}/${name}`, format: 'A4' }) }
async function png(name, html) { await page.setViewportSize({ width: 700, height: 900 }); await page.setContent(html); await page.screenshot({ path: `${OUT}/${name}` }) }

await pdf('tambour-4521.pdf', invoice({ supplier: 'טמבור בע״מ', id: IDS.tambour, title: 'חשבונית מס', number: '4521', date: D.tambour, lines: [['צבע אקרילי 18 ל׳ ×12, אתר מוהליבר 17', '3,050.85']], before: '3,050.85', vat: '549.15', total: '3,600.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('tambour-4521-copy.pdf', invoice({ supplier: 'טמבור בע״מ', id: IDS.tambour, title: 'חשבונית מס (העתק)', number: '4521', date: D.tambour, lines: [['צבע אקרילי 18 ל׳ ×12, אתר מוהליבר 17', '3,050.85']], before: '3,050.85', vat: '549.15', total: '3,600.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos, note: 'העתק נאמן למקור' }))
await pdf('bezeq-oct.pdf', invoice({ supplier: 'בזק החברה הישראלית לתקשורת', id: IDS.bezeq, title: 'חשבונית מס/קבלה', number: '88-120394', date: D.bezeq, lines: [['קו אינטרנט עסקי', '500.00']], before: '500.00', vat: '90.00', total: '590.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('brochure.pdf', '<html dir="rtl"><body style="font-family:sans-serif;padding:60px"><h1>קטלוג סתיו 2026</h1><p>מבצעים על ריהוט גן!</p></body></html>')
await pdf('quote-hs22.pdf', '<html dir="rtl"><body style="font-family:sans-serif;padding:60px"><h1>הצעת מחיר 2026-118</h1><p>סולל בונה תשתיות</p><p>עבודות פיתוח, פרויקט HS-22: 180,000 ₪ + מע״מ</p><p>ההצעה בתוקף 30 יום</p></body></html>')
// v11: a group of companies. The same supplier sells to Ronir (its company ID is printed) and to Raita (only the name)
await pdf('ronir-inv.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'חשבונית מס', number: 'MT-301', date: D.office, lines: [['קורות פלדה', '1,000.00']], before: '1,000.00', vat: '180.00', total: '1,180.00', customer: 'רוניר בע״מ', customerId: IDS.ronir }))
await pdf('ronir-receipt.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'קבלה', number: 'R-77', date: D.photo, lines: [['תשלום חשבונית MT-301', '1,180.00']], before: '1,000.00', vat: '180.00', total: '1,180.00', customer: 'רוניר בע״מ', customerId: IDS.ronir }))
await pdf('raita-inv.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'חשבונית מס', number: 'MT-302', date: D.office, lines: [['רשתות ברזל', '2,000.00']], before: '2,000.00', vat: '360.00', total: '2,360.00', customer: 'ראיתה חברה לבניין בע״מ', customerId: '' }))
// one company and one category for a whole upload: a receipt with no recipient, and one made out to another company
await pdf('batch-ads-1.pdf', invoice({ supplier: 'מדיה צפון', id: IDS.meta, title: 'קבלה', number: 'BT-901', date: D.office, lines: [['קידום ממומן', '500.00']], before: '423.73', vat: '76.27', total: '500.00', customer: '', customerId: '' }))
await pdf('ronir-sale.pdf', invoice({ supplier: 'רוניר בע״מ', id: IDS.ronir, title: 'חשבונית מס', number: 'RN-77', date: D.office, lines: [['שכירות חנייה', '700.00']], before: '700.00', vat: '126.00', total: '826.00', customer: 'מאפיית השכונה', customerId: '' }))
await pdf('newco-argaman.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'חשבונית מס', number: 'MT-410', date: D.office, lines: [['פרופילים', '500.00']], before: '500.00', vat: '90.00', total: '590.00', customer: 'לכבוד ארגמן נכסים בעמ', customerId: '' }))
await pdf('shlomo-loan.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'חשבונית מס', number: 'MT-411', date: D.office, lines: [['ריבית הלוואה', '400.00']], before: '400.00', vat: '72.00', total: '472.00', customer: 'שלמה קורקוס', customerId: '59591412' }))
// what the document IS decides its category (owner, 2026-12-20): a garage is vehicles even when the reading said building
// materials; a copy shop is printing, not office supplies
await pdf('garage-service.pdf', invoice({ supplier: 'מוסך א.א.א ברק 2007', id: IDS.garage, title: 'חשבונית מס', number: 'GA-37427', date: D.office, lines: [['טיפול 30,000 ק״מ והחלפת צמיגים', '1,000.00']], before: '1,000.00', vat: '180.00', total: '1,180.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('print-shop.pdf', invoice({ supplier: 'לייזר מכרני העתקות', id: IDS.print, title: 'חשבונית מס/קבלה', number: 'LP-8133774', date: D.office, lines: [['תוכניות A1 בצבע', '152.54']], before: '152.54', vat: '27.46', total: '180.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
// a Meta ads receipt has no recipient: its ad account number (in the subject / file name) decides the company (2026-12-20)
await pdf('Meta ads receipt (Account ID: 1895193714805232).pdf', invoice({ supplier: 'Meta Platforms Ireland Limited', id: IDS.meta, title: 'Receipt', number: 'PW2GGKJWJ4', date: D.office, lines: [['Meta ads, Dec 14-17', '278.46']], before: '236.00', vat: '42.46', total: '278.46', customer: '', customerId: '' }))
await pdf('argaman-owner-id.pdf', invoice({ supplier: 'מתכת הצפון', id: IDS.metal, title: 'חשבונית מס', number: 'MT-412', date: D.office, lines: [['ברגים', '300.00']], before: '300.00', vat: '54.00', total: '354.00', customer: 'ארגמן נכסים בע״מ', customerId: '059591412' }))
await pdf('batch-ads-2.pdf', invoice({ supplier: 'מדיה צפון', id: IDS.meta, title: 'קבלה', number: 'BT-902', date: D.office, lines: [['קידום ממומן', '300.00']], before: '254.24', vat: '45.76', total: '300.00', customer: 'רוניר בע״מ', customerId: IDS.ronir }))
await pdf('cast-1.pdf', invoice({ supplier: 'יציקות גליל', id: IDS.cast, title: 'חשבונית מס', number: 'YG-1', date: D.office, lines: [['יציקת בטון', '5,000.00']], before: '5,000.00', vat: '900.00', total: '5,900.00', customer: 'מאפיית השכונה', customerId: '' }))
await pdf('cast-2.pdf', invoice({ supplier: 'יציקות גליל', id: IDS.cast, title: 'חשבונית מס', number: 'YG-2', date: D.photo, lines: [['יציקת בטון, שלב ב׳', '3,000.00']], before: '3,000.00', vat: '540.00', total: '3,540.00', customer: '', customerId: '' }))
await pdf('electra-778.pdf', invoice({ supplier: 'אלקטרה בנייה בע״מ', id: IDS.electra, title: 'חשבונית מס', number: '778', date: D.electra, lines: [['עבודות חשמל, שלב ב׳', '50,000.00']], before: '50,000.00', vat: '9,000.00', total: '59,000.00', customer: 'קורקוס ביצוע', customerId: IDS.execution }))
await png('ace-receipt.png', invoice({ supplier: 'ACE', id: IDS.ace, title: 'קבלה', number: '5501', date: D.ace, lines: [['מקדחה', '200.00']], before: '200.00', vat: '36.00', total: '236.00', customer: '', customerId: '' }))
await pdf('meta-ads.pdf', invoice({ supplier: 'Meta Platforms Ireland Ltd', id: IDS.meta, title: 'חשבונית מס', number: 'FBADS-90211', date: D.meta, lines: [['Facebook & Instagram ads, campaign "וילות השרון"', '4,000.00']], before: '4,000.00', vat: '720.00', total: '4,720.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('office-depot.pdf', invoice({ supplier: 'אופיס דיפו ישראל', id: IDS.office, title: 'חשבונית מס/קבלה', number: '330178', date: D.office, lines: [['כסאות משרד ×4, נייר, טונר', '2,500.00']], before: '2,500.00', vat: '450.00', total: '2,950.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('benguryon-blocks.pdf', invoice({ supplier: 'טמבור בע״מ', id: IDS.tambour, title: 'חשבונית מס', number: '4602', date: D.bg, lines: [['בלוקים ומלט לפרויקט BG-17 בן גוריון 17 יהוד', '10,000.00']], before: '10,000.00', vat: '1,800.00', total: '11,800.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('soleh-boneh.pdf', invoice({ supplier: 'סולל בונה תשתיות', id: IDS.soleh, title: 'חשבונית מס', number: 'SB-5521', date: D.soleh, lines: [['ייעוץ הנדסי, פרויקט HS-22', '20,000.00']], before: '20,000.00', vat: '3,600.00', total: '23,600.00', customer: 'הנרייטה סולד 22 בע״מ', customerId: IDS.henrietta }))
await pdf('old-invoice.pdf', invoice({ supplier: 'חברת החשמל לישראל', id: IDS.iec, title: 'חשבונית מס/קבלה', number: 'IEC-20419', date: D.old, lines: [['חשמל משרד, חודשיים', '1,200.00']], before: '1,200.00', vat: '216.00', total: '1,416.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await png('wa-receipt.png', invoice({ supplier: 'קפה לנדוור', id: IDS.cafe, title: 'חשבונית מס/קבלה', number: '88123', date: D.wa, lines: [['ארוחת עבודה, פגישת יזמים', '250.00']], before: '250.00', vat: '45.00', total: '295.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
// the WhatsApp café receipt arriving again by email: once with its number (a certain duplicate), once without (suspected)
await pdf('cafe-dup-exact.pdf', invoice({ supplier: 'קפה לנדוור', id: IDS.cafe, title: 'חשבונית מס/קבלה (נשלח במייל)', number: '88123', date: D.wa, lines: [['ארוחת עבודה, פגישת יזמים', '250.00']], before: '250.00', vat: '45.00', total: '295.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('cafe-dup-fuzzy.pdf', invoice({ supplier: 'קפה לנדוור', id: IDS.cafe, title: 'קבלה', number: '', date: D.wa, lines: [['ארוחת עבודה', '250.00']], before: '250.00', vat: '45.00', total: '295.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await pdf('cafe-second.pdf', invoice({ supplier: 'קפה לנדוור', id: IDS.cafe, title: 'חשבונית מס/קבלה', number: '88124', date: D.wa, lines: [['ארוחת עבודה, פגישה שנייה', '250.00']], before: '250.00', vat: '45.00', total: '295.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
// a file whose reading fails three times in a row (one full failed attempt), then works
await pdf('flaky.pdf', invoice({ supplier: 'גרניט הנדסה', id: IDS.granite, title: 'חשבונית מס', number: 'GR-12', date: D.office, lines: [['שיש למטבח, דירה 4', '3,000.00']], before: '3,000.00', vat: '540.00', total: '3,540.00', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
async function photo(name, html) { const p2 = await browser.newPage({ viewport: { width: 1200, height: 1600 }, deviceScaleFactor: 2 }); await p2.setContent(`<div style="background:#c9c4b8;padding:60px;min-height:1600px;box-sizing:border-box"><div style="background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.25);transform:rotate(-1.2deg)">${html}</div></div>`); await p2.screenshot({ path: `${OUT}/${name}`, type: 'jpeg', quality: 92 }); await p2.close() }
await photo('receipt-photo.jpg', invoice({ supplier: 'חומרי בניין השרון', id: IDS.hasharon, title: 'חשבונית מס/קבלה', number: '24-7781', date: D.photo, lines: [['ברגים, דיבלים ומקדחים לאתר מוהליבר 17', '640.00']], before: '640.00', vat: '115.20', total: '755.20', customer: 'קורקוס גרופ', customerId: IDS.kurkoos }))
await browser.close()

const H = { ronirInv: sha('ronir-inv.pdf'), ronirRcpt: sha('ronir-receipt.pdf'), raitaInv: sha('raita-inv.pdf'), cast1: sha('cast-1.pdf'), cast2: sha('cast-2.pdf'), quote: sha('quote-hs22.pdf'), second: sha('cafe-second.pdf'), dupExact: sha('cafe-dup-exact.pdf'), dupFuzzy: sha('cafe-dup-fuzzy.pdf'), flaky: sha('flaky.pdf'), old: sha('old-invoice.pdf'), wa: sha('wa-receipt.png'), meta: sha('meta-ads.pdf'), office: sha('office-depot.pdf'), bg: sha('benguryon-blocks.pdf'), soleh: sha('soleh-boneh.pdf'), tambour: sha('tambour-4521.pdf'), copy: sha('tambour-4521-copy.pdf'), bezeq: sha('bezeq-oct.pdf'), brochure: sha('brochure.pdf'), electra: sha('electra-778.pdf'), ace: sha('ace-receipt.png'), batch1: sha('batch-ads-1.pdf'), batch2: sha('batch-ads-2.pdf'), sale: sha('ronir-sale.pdf'), argaman: sha('newco-argaman.pdf'), shlomo: sha('shlomo-loan.pdf'), ownerId: sha('argaman-owner-id.pdf'), garage: sha('garage-service.pdf'), print: sha('print-shop.pdf'), metaAcct: sha('Meta ads receipt (Account ID: 1895193714805232).pdf') }
// a mail's time: its own day at h:15 UTC, as before; when the day was moved into this month (fixture-day.mjs) or the time
// is still ahead, it is the start of that Israel day plus a few seconds, kept in the original order (older day first,
// then by hour), so "the original arrived before the forwarded copy" stays true on the 1st of a month too
const AGO = { tambour: 6, bezeq: 5, paz: 4, electra: 3, ace: 2, meta: 2, office: 1, bg: 1, soleh: 1, wa: 1, photo: 0, old: 150 }
const ilMidnight = (day) => { const t = Date.parse(`${day}T00:00:00Z`); const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(new Date(t))); return t - h * 3600_000 }
const at = (key, h = 9) => {
  const raw = `${fixtureDay(AGO[key], new Date(), { clamp: false })}T0${h}:15:00Z`
  if (D[key] === raw.slice(0, 10) && Date.parse(raw) < Date.now() - 60_000) return raw
  return new Date(ilMidnight(D[key]) + ((10 - Math.min(AGO[key], 10)) * 12 + h) * 1000).toISOString()
}
// the deeper reading (extraction.understanding): an empty frame, filled per document below
const und = (o) => ({ ...{ kind: 'tax_invoice', kind_confidence: 0.96, purpose: '', summary: '', line_items: [], lines_are: 'unknown', discount_total: null, contract: { contract_value: null, previously_billed: null, previously_paid: null, this_claim: null, cumulative_billed: null, retention: null, advance_deduction: null, balance_due: null }, payment_status: 'unknown', payment_evidence: '', payment_terms: '', references: [], project_hint: '', findings: [], missing: [], field_pages: { supplier_name: 1, doc_number: 1, issue_date: 1, total_amount: 1, vat_amount: 1 } }, ...o })
const fixtures = {
  answers: {
    [H.ronirInv]: answer({ supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'רוניר בע״מ', customer_vat_id: IDS.ronir, doc_number: 'MT-301', issue_date: D.office, amount_before_vat: 1000, vat_amount: 180, total_amount: 1180, description: 'קורות פלדה', category: 'חומרי בניין' , understanding: und({ kind: 'tax_invoice', purpose: 'רכישת קורות פלדה לאתר', summary: 'חשבונית מס של מתכת הצפון לרוניר בע״מ\nקורות פלדה, 2 טון\nלפני מע״מ 1,000 ₪, מע״מ 180 ₪, סה״כ 1,180 ₪\nתנאי תשלום: שוטף + 30', line_items: [{ description: 'קורות פלדה', quantity: 2, unit: 'טון', unit_price: 500, discount: null, total: 1000, page: 1 }], lines_are: 'before_vat', payment_terms: 'שוטף + 30' }) }),
    [H.ronirRcpt]: answer({ doc_type: 'receipt', document_class: 'receipt', supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'רוניר בע״מ', customer_vat_id: IDS.ronir, doc_number: 'R-77', issue_date: D.photo, amount_before_vat: 1000, vat_amount: 180, total_amount: 1180, description: 'תשלום חשבונית', category: 'חומרי בניין' , understanding: und({ kind: 'receipt', purpose: 'אישור על תשלום חשבונית MT-301', summary: 'קבלה של מתכת הצפון על תשלום חשבונית MT-301\nסה״כ 1,180 ₪', references: [{ kind: 'invoice', number: 'MT-301', note: 'תשלום חשבונית MT-301' }], payment_status: 'paid', payment_evidence: 'תשלום חשבונית MT-301' }) }),
    [H.batch1]: answer({ doc_type: 'receipt', document_class: 'receipt', supplier_name: 'מדיה צפון', supplier_vat_id: IDS.meta, customer_name: '', customer_vat_id: '', doc_number: 'BT-901', issue_date: D.office, amount_before_vat: 423.73, vat_amount: 76.27, total_amount: 500, description: 'קידום ממומן', category: 'אחר' }),
    [H.argaman]: answer({ supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'לכבוד ארגמן נכסים בעמ', customer_vat_id: '', doc_number: 'MT-410', issue_date: D.office, amount_before_vat: 500, vat_amount: 90, total_amount: 590, description: 'פרופילים', category: 'חומרי בניין' }),
    [H.shlomo]: answer({ supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'שלמה קורקוס', customer_vat_id: '59591412', doc_number: 'MT-411', issue_date: D.office, amount_before_vat: 400, vat_amount: 72, total_amount: 472, description: 'ריבית הלוואה', category: 'אחר' }),
    [H.ownerId]: answer({ supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'ארגמן נכסים בע״מ', customer_vat_id: '059591412', doc_number: 'MT-412', issue_date: D.office, amount_before_vat: 300, vat_amount: 54, total_amount: 354, description: 'ברגים', category: 'חומרי בניין' }),
    [H.sale]: answer({ supplier_name: 'רוניר בע״מ', supplier_vat_id: IDS.ronir, customer_name: 'מאפיית השכונה', customer_vat_id: '', doc_number: 'RN-77', issue_date: D.office, amount_before_vat: 700, vat_amount: 126, total_amount: 826, description: 'שכירות חנייה', category: 'אחר' }),
    [H.batch2]: answer({ doc_type: 'receipt', document_class: 'receipt', supplier_name: 'מדיה צפון', supplier_vat_id: IDS.meta, customer_name: 'רוניר בע״מ', customer_vat_id: IDS.ronir, doc_number: 'BT-902', issue_date: D.office, amount_before_vat: 254.24, vat_amount: 45.76, total_amount: 300, description: 'קידום ממומן', category: 'אחר' }),
    [H.metaAcct]: answer({ doc_type: 'receipt', document_class: 'receipt', supplier_name: 'Meta Platforms Ireland Limited', supplier_vat_id: IDS.meta, customer_name: '', customer_vat_id: '', doc_number: 'PW2GGKJWJ4', issue_date: D.office, amount_before_vat: 236, vat_amount: 42.46, total_amount: 278.46, description: 'Meta ads', category: 'פרסום ושיווק' }),
    [H.garage]: answer({ supplier_name: 'מוסך א.א.א ברק 2007', supplier_vat_id: IDS.garage, doc_number: 'GA-37427', issue_date: D.office, amount_before_vat: 1000, vat_amount: 180, total_amount: 1180, description: 'טיפול 30,000 ק״מ והחלפת צמיגים', category: 'חומרי בניין' }),
    [H.print]: answer({ doc_type: 'invoice_receipt', supplier_name: 'לייזר מכרני העתקות', supplier_vat_id: IDS.print, doc_number: 'LP-8133774', issue_date: D.office, amount_before_vat: 152.54, vat_amount: 27.46, total_amount: 180, description: 'תוכניות A1 בצבע', category: 'משרד וציוד משרדי' }),
    [H.raitaInv]: answer({ supplier_name: 'מתכת הצפון', supplier_vat_id: IDS.metal, customer_name: 'ראיתה חברה לבניין בע״מ', customer_vat_id: '', doc_number: 'MT-302', issue_date: D.office, amount_before_vat: 2000, vat_amount: 360, total_amount: 2360, description: 'רשתות ברזל', category: 'חומרי בניין' }),
    [H.cast1]: answer({ supplier_name: 'יציקות גליל', supplier_vat_id: IDS.cast, customer_name: 'מאפיית השכונה', customer_vat_id: '', doc_number: 'YG-1', issue_date: D.office, amount_before_vat: 5000, vat_amount: 900, total_amount: 5900, description: 'יציקת בטון', category: 'חומרי בניין' }),
    [H.cast2]: answer({ supplier_name: 'יציקות גליל', supplier_vat_id: IDS.cast, customer_name: '', customer_vat_id: '', doc_number: 'YG-2', issue_date: D.photo, amount_before_vat: 3000, vat_amount: 540, total_amount: 3540, description: 'יציקת בטון', category: 'חומרי בניין' }),
    // a quote: amounts are printed, but it is not an expense. Sure (0.93) → skipped, no financial record
    [H.quote]: answer({ is_financial_document: false, document_class: 'quote', relevance_confidence: 0.93, doc_type: 'quote', supplier_name: 'סולל בונה תשתיות', doc_number: '2026-118', amount_before_vat: 180000, total_amount: null, vat_amount: null, category: 'אחר' }),
    [H.second]: answer({ doc_type: 'invoice_receipt', supplier_name: 'קפה לנדוור', supplier_vat_id: IDS.cafe, doc_number: '88124', issue_date: D.wa, amount_before_vat: 250, vat_amount: 45, total_amount: 295, description: 'ארוחת עבודה', category: 'אחר' }),
    [H.dupExact]: answer({ doc_type: 'invoice_receipt', supplier_name: 'קפה לנדוור', supplier_vat_id: IDS.cafe, doc_number: '88123', issue_date: D.wa, amount_before_vat: 250, vat_amount: 45, total_amount: 295, description: 'ארוחת עבודה', category: 'אחר' }),
    [H.dupFuzzy]: answer({ doc_type: 'receipt', supplier_name: 'קפה לנדוור', supplier_vat_id: IDS.cafe, doc_number: '', issue_date: D.wa, amount_before_vat: 250, vat_amount: 45, total_amount: 295, description: 'ארוחת עבודה', category: 'אחר' }),
    [H.flaky]: answer({ supplier_name: 'גרניט הנדסה', supplier_vat_id: IDS.granite, doc_number: 'GR-12', issue_date: D.office, amount_before_vat: 3000, vat_amount: 540, total_amount: 3540, description: 'שיש למטבח', category: 'חומרי בניין' }),
    [H.old]: answer({ doc_type: 'invoice_receipt', supplier_name: 'חברת החשמל לישראל', supplier_vat_id: IDS.iec, doc_number: 'IEC-20419', issue_date: D.old, amount_before_vat: 1200, vat_amount: 216, total_amount: 1416, description: 'חשמל משרד', category: 'חשמל, מים וארנונה' }),
    [H.wa]: answer({ doc_type: 'invoice_receipt', supplier_name: 'קפה לנדוור', supplier_vat_id: IDS.cafe, doc_number: '88123', issue_date: D.wa, amount_before_vat: 250, vat_amount: 45, total_amount: 295, description: 'ארוחת עבודה', category: 'כיבוד ואירוח', payment_method: 'אשראי' }),
    [H.meta]: answer({ supplier_name: 'Meta Platforms Ireland Ltd', supplier_vat_id: IDS.meta, doc_number: 'FBADS-90211', issue_date: D.meta, amount_before_vat: 4000, vat_amount: 720, total_amount: 4720, description: 'פרסום בפייסבוק ואינסטגרם', category: 'פרסום ושיווק', supplier_website: 'www.facebook.com', field_confidence: { supplier_name: 0.99, supplier_vat_id: 0.97, doc_type: 0.95, doc_number: 0.98, issue_date: 0.97, payment_date: 0.9, amount_before_vat: 0.96, vat_amount: 0.96, total_amount: 0.98, currency: 0.99, category: 0.91, description: 0.9, customer: 0.95 } }),
    [H.office]: answer({ doc_type: 'invoice_receipt', supplier_name: 'אופיס דיפו ישראל', supplier_vat_id: IDS.office, doc_number: '330178', issue_date: D.office, amount_before_vat: 2500, vat_amount: 450, total_amount: 2950, description: 'כסאות משרד וציוד', category: 'ציוד משרדי', supplier_email: 'billing@officedepot.test', supplier_phone: '03-5551234', supplier_address: 'הברזל 3, תל אביב', field_confidence: { supplier_name: 0.97, supplier_vat_id: 0.95, doc_type: 0.95, doc_number: 0.97, issue_date: 0.96, payment_date: 0.9, amount_before_vat: 0.95, vat_amount: 0.95, total_amount: 0.97, currency: 0.99, category: 0.88, description: 0.9, customer: 0.95 } }),
    [H.bg]: answer({ supplier_name: 'טמבור בע״מ', supplier_vat_id: IDS.tambour, doc_number: '4602', issue_date: D.bg, amount_before_vat: 10000, vat_amount: 1800, total_amount: 11800, description: 'בלוקים ומלט', category: 'חומרי בניין', project_hint: 'BG-17 בן גוריון 17 יהוד', field_confidence: { supplier_name: 0.98, supplier_vat_id: 0.97, doc_type: 0.95, doc_number: 0.97, issue_date: 0.96, payment_date: 0.9, amount_before_vat: 0.95, vat_amount: 0.95, total_amount: 0.97, currency: 0.99, category: 0.86, description: 0.9, customer: 0.95 } }),
    [H.soleh]: answer({ supplier_name: 'סולל בונה תשתיות', supplier_vat_id: IDS.soleh, customer_name: 'הנרייטה סולד 22 בע״מ', customer_vat_id: IDS.henrietta, doc_number: 'SB-5521', issue_date: D.soleh, amount_before_vat: 20000, vat_amount: 3600, total_amount: 23600, description: 'ייעוץ הנדסי', category: 'שירותים מקצועיים', project_hint: 'HS-22' }),
    [H.tambour]: answer({ supplier_name: 'טמבור בע״מ', supplier_vat_id: IDS.tambour, doc_number: '4521', issue_date: D.tambour, amount_before_vat: 3050.85, vat_amount: 549.15, total_amount: 3600, description: 'צבע אקרילי לאתר', category: 'חומרי בניין', project_hint: 'מוהליבר 17' }),
    [H.copy]: answer({ supplier_name: 'טמבור בע״מ', supplier_vat_id: IDS.tambour, doc_number: '4521', issue_date: D.tambour, amount_before_vat: 3050.85, vat_amount: 549.15, total_amount: 3600, description: 'צבע אקרילי לאתר (העתק)', category: 'חומרי בניין' }),
    [H.bezeq]: answer({ doc_type: 'invoice_receipt', supplier_name: 'בזק', supplier_vat_id: IDS.bezeq, doc_number: '88-120394', issue_date: D.bezeq, amount_before_vat: 500, vat_amount: 90, total_amount: 590, description: 'אינטרנט עסקי', category: 'תקשורת ואינטרנט', payment_method: 'הוראת קבע' }),
    [H.electra]: answer({ supplier_name: 'אלקטרה בנייה', supplier_vat_id: IDS.electra, customer_name: 'קורקוס ביצוע', customer_vat_id: IDS.execution, doc_number: '778', issue_date: D.electra, amount_before_vat: 50000, vat_amount: 9000, total_amount: 59000, description: 'עבודות חשמל שלב ב׳', category: 'קבלני משנה' , understanding: und({ kind: 'partial_bill', kind_confidence: 0.9, purpose: 'חשבון חלקי מס׳ 3 על עבודות שלד באתר', summary: 'חשבון חלקי של אלקטרה בנייה לקורקוס ביצוע\nעבודות שלד, חשבון מס׳ 3\nהחשבון הזה 50,000 ₪ לפני מע״מ, 59,000 ₪ כולל מע״מ', contract: { contract_value: 250000, previously_billed: 100000, previously_paid: 100000, this_claim: 50000, cumulative_billed: 150000, retention: null, advance_deduction: null, balance_due: 59000 }, findings: [{ level: 'info', text: 'לפי החשבון שולמו עד היום 100,000 ₪ מתוך חוזה של 250,000 ₪' }] }) }),
    [H.ace]: answer({ doc_type: 'receipt', supplier_name: 'ACE', supplier_vat_id: IDS.ace, customer_name: '', customer_vat_id: '', doc_number: '5501', issue_date: D.ace, amount_before_vat: 200, vat_amount: 36, total_amount: 263, description: 'מקדחה', category: 'ציוד וכלים', field_confidence: { supplier_name: 0.99, supplier_vat_id: 0.9, doc_type: 0.9, doc_number: 0.93, issue_date: 0.92, payment_date: 0.5, amount_before_vat: 0.88, vat_amount: 0.86, total_amount: 0.58, currency: 0.99, category: 0.8, description: 0.9, customer: 0.4 } }),
  },
  // a resized phone photo has new bytes: the stand-in recognises it by its pixel size (1650 x 2200 after preparing)
  dimAnswers: {
    // the phone photo after straightening (docscan.js): the sheet only, 1372 × 569
    '1372x569': answer({ doc_type: 'invoice_receipt', supplier_name: 'חומרי בניין השרון', supplier_trading_name: 'השרון', supplier_vat_id: IDS.hasharon, doc_number: '24-7781', issue_date: D.photo, amount_before_vat: 640, vat_amount: 115.2, total_amount: 755.2, description: 'ברגים ודיבלים', category: 'חומרי בניין', project_hint: 'מוהליבר 17', quality: { readable: true, blurry: true, cropped: false, rotated: false, missing_pages: false, handwritten: false }, field_confidence: { supplier_name: 0.95, supplier_vat_id: 0.9, doc_type: 0.92, doc_number: 0.8, issue_date: 0.9, payment_date: 0.5, amount_before_vat: 0.88, vat_amount: 0.86, total_amount: 0.8, currency: 0.99, category: 0.8, description: 0.8, customer: 0.9 } }),
  },
  // the second, focused reading (validation layer 3): what is really printed
  verifyAnswers: {
    [H.ace]: { supplier_vat_id: IDS.ace, doc_number: '5501', issue_date: D.ace, amount_before_vat: 200, vat_amount: 36, total_amount: 236 },
    'dims:1372x569': { supplier_vat_id: IDS.hasharon, doc_number: '24-7781', issue_date: D.photo, amount_before_vat: 640, vat_amount: 115.2, total_amount: 755.2 },
  },
  textAnswers: {
    // the finance assistant: questions become queries (the server computes the numbers)
    'Question: כמה הוצאנו החודש בכל החברות': { intent: 'spend_total', period: 'month', from: '', to: '', company: '', project: '', category: '', supplier: '', limit: 5 },
    'Question: איזו חברה הוציאה הכי הרבה': { intent: 'top_companies', period: 'month', from: '', to: '', company: '', project: '', category: '', supplier: '', limit: 5 },
    'Question: כמה מסמכים עדיין לא שויכו': { intent: 'unassigned', period: 'all', from: '', to: '', company: '', project: '', category: '', supplier: '', limit: 5 },
    'פז חברת נפט': answer({ doc_type: 'invoice_receipt', supplier_name: 'פז חברת נפט', supplier_vat_id: IDS.paz, doc_number: '7731-22', issue_date: D.paz, amount_before_vat: 349.41, vat_amount: 62.89, total_amount: 412.3, description: 'דלק 95', category: 'רכב ודלק', payment_method: 'אשראי' }),
  },
  // SCANCROP's photographed receipts (a new picture every run, so no hash): read as a receipt while /__claude_receipt is on
  scanReceipt: answer({ doc_type: 'invoice_receipt', document_class: 'invoice_receipt', supplier_name: 'קפה הבדיקה', doc_number: '4471', amount_before_vat: 61.02, vat_amount: 10.98, total_amount: 72, description: 'קפה', category: 'כיבוד' }),
  notFinancial: answer({ is_financial_document: false, document_class: 'marketing', relevance_confidence: 0.96, doc_type: 'other', customer_name: '', customer_vat_id: '', category: 'אחר', vat_rate: null }),
  claudeFail: { [H.electra]: 3, [H.flaky]: 3 },   // three overloads in a row: the document fails once, the retry recovers it
  mailboxes: {
    'invoices@kurkoos.test': {
      messages: [
        { id: 'm1', date: at('tambour'), subject: 'חשבונית מס 4521 - טמבור', from: 'טמבור <billing@tambour.test>', text: 'מצורפת חשבונית', files: ['tambour-4521.pdf'] },
        { id: 'm2', date: at('bezeq'), subject: 'Your October statement is ready', from: 'Bezeq Business <noreply@bezeq.test>', text: 'Your statement is attached.', files: ['bezeq-oct.pdf'] },
        { id: 'm3', date: at('bezeq', 8), subject: 'קטלוג סתיו - מבצעים', from: 'Garden Shop <news@garden.test>', text: 'ניוזלטר', files: ['brochure.pdf', 'quote-hs22.pdf'] },
        { id: 'm4', date: at('paz'), subject: 'קבלה על תדלוק', from: 'פז <receipts@paz.test>', html: '<div dir="rtl"><h2>פז חברת נפט בע״מ</h2><p>חשבונית מס/קבלה 7731-22</p><p>דלק 95, 52.4 ליטר</p><p>סה״כ לפני מע״מ 349.41, מע״מ 62.89</p><p><b>סה״כ 412.30 ₪</b>, שולם באשראי</p></div>' },
        { id: 'm5', date: at('paz', 7), subject: 'Fwd: חשבונית מס 4521', from: 'יוסי <yossi@kurkoos.test>', text: 'שוב החשבונית', files: ['tambour-4521.pdf'] },
        { id: 'm6', date: at('electra', 6), subject: 'העתק חשבונית 4521', from: 'טמבור <billing@tambour.test>', text: 'העתק', files: ['tambour-4521-copy.pdf'] },
        { id: 'm0', date: at('old'), subject: 'חשבונית חשמל', from: 'חברת החשמל <bills@iec.test>', text: 'מצורפת', files: ['old-invoice.pdf'] },
        { id: 'm7', date: at('electra'), subject: 'חשבון 778 עבודות חשמל', from: 'אלקטרה <office@electra.test>', text: 'מצורף', files: ['electra-778.pdf'] },
      ],
    },
    'broken@kurkoos.test': { failing: true, messages: [] },
    'second-box@kurkoos.test': { messages: [] },
  },
}
fs.writeFileSync(`${OUT}/fixtures.json`, JSON.stringify(fixtures, null, 1))
fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify({ IDS, D, H }, null, 1))
console.log('fixtures ready', Object.keys(H).length)
