// One PDF for the accountant (server/finance/bundlePdf.js). Run: node scripts/finance-bundle-tests.mjs [out.pdf]
import fs from 'node:fs'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { bundlePdf, headerOf, htmlText, visual } from '../server/finance/bundlePdf.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }

// the right-to-left order a line is drawn in
ok(visual('abc 123') === 'abc 123', 'a line with no Hebrew stays as it is')
ok(visual('שלום') === 'םולש', 'Hebrew is drawn right to left')
ok(visual('מס׳ 37427') === '37427 ׳סמ', 'a number inside Hebrew keeps its own order', visual('מס׳ 37427'))
ok(visual('סה״כ ₪1,234.50') === '₪1,234.50 כ״הס', 'an amount stays whole', visual('סה״כ ₪1,234.50'))
ok(visual('תאריך 17.12.2026') === '17.12.2026 ךיראת', 'a date stays whole', visual('תאריך 17.12.2026'))
ok(visual('הנרייטה סאלד 24 ₪10,384.00') === '₪10,384.00 24 דלאס הטיירנה', 'two numbers with a space between them stay apart', visual('הנרייטה סאלד 24 ₪10,384.00'))
ok(visual('(ראיתה)') === '(התיאר)', 'brackets are mirrored', visual('(ראיתה)'))
ok(visual('מסמך 3 · Meta Platforms Ireland · ₪278.46') === '₪278.46 · Meta Platforms Ireland · 3 ךמסמ', 'Latin words keep their order inside a Hebrew line', visual('מסמך 3 · Meta Platforms Ireland · ₪278.46'))

ok(headerOf({ supplier_name: 'מוסך א.א.א ברק', doc_number: '37427', issue_date: '2026-12-20', total_amount: 17700, business_id: 'a' }, 3, 24, { a: 'אפיק הנחל' }) === 'מסמך 3 מתוך 24 · מוסך א.א.א ברק · מס׳ 37427 · 20.12.2026 · ₪17,700.00 · אפיק הנחל', 'the header line of a document')
const t = htmlText('<html><head><style>p{}</style></head><body><table><tr><td>Amount</td><td>₪278.46</td></tr></table><p>Billing period Dec 14-17, 2026</p><script>x()</script></body></html>')
ok(t === 'Amount ₪278.46\nBilling period Dec 14-17, 2026', 'an email receipt as text, no styles or scripts', JSON.stringify(t))

// a real bundle: a two-page PDF, a photo, an email receipt, a Word file, a document with no file
const two = await PDFDocument.create(); const f = await two.embedFont(StandardFonts.Helvetica)
for (const n of [1, 2]) two.addPage([595, 842]).drawText(`Invoice page ${n}`, { x: 60, y: 760, size: 24, font: f })
const pdfBuf = Buffer.from(await two.save())
const jpg = fs.readFileSync(new URL('./finance-e2e/receipt-on-table.jpg', import.meta.url))
const docs = [
  { id: 'p', supplier_name: 'אביאלי טייג 2008', doc_number: '106022', issue_date: '2026-12-01', total_amount: 10384, business_id: 'h', file_mime: 'application/pdf', file_name: 'a.pdf', doc_type: 'invoice', buf: pdfBuf },
  { id: 'j', supplier_name: 'סטופמרקט הוד השרון', doc_number: '', issue_date: '2026-12-09', total_amount: 55.7, business_id: 'a', file_mime: 'image/jpeg', file_name: 'r.jpg', doc_type: 'receipt', buf: jpg },
  { id: 'h', supplier_name: 'Meta Platforms Ireland', doc_number: 'PW2GGKJWJ4', issue_date: '2026-12-18', total_amount: 278.46, business_id: 'r', file_mime: 'text/html', file_name: 'Your Meta ads receipt.html', doc_type: 'receipt', buf: Buffer.from('<p>Your Meta ads receipt</p><p>Amount: ₪278.46</p><p>Billing period Dec 14-17, 2026</p>') },
  { id: 'w', supplier_name: 'קבלן', doc_number: 'W1', issue_date: '2026-12-19', total_amount: 500, business_id: 'a', file_mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', file_name: 'x.docx', doc_type: 'invoice', buf: Buffer.from('PK not really') },
  { id: 'e', supplier_name: 'מוצפן', doc_number: 'E1', issue_date: '2026-12-19', total_amount: 10, business_id: 'a', file_mime: 'application/pdf', file_name: 'broken.pdf', doc_type: 'invoice', buf: Buffer.from('%PDF-1.4 broken') },
  { id: 'n', supplier_name: 'בלי קובץ', doc_number: 'N1', issue_date: '2026-12-20', total_amount: 1, business_id: 'a', file_mime: 'application/pdf', file_name: 'n.pdf', doc_type: 'invoice', buf: null },
]
const r = await bundlePdf(docs, { title: 'מסמכים לרו״ח · דצמבר 2026', sub: 'כל החברות', companies: { a: 'אפיק הנחל', h: 'הנרייטה סאלד 24', r: 'ראיתה' } })
const back = await PDFDocument.load(r.pdf)
// 1 contents + 2 (pdf) + 1 (photo) + 1 (email) + 1 (word) + 1 (broken) + 1 (no file) = 8
ok(back.getPageCount() === 8 && r.pages === 8, 'one contents page, then every document from a page of its own', `${back.getPageCount()} pages`)
ok(JSON.stringify(r.included) === '["p","j","h"]', 'the PDF, the photo and the email are inside', JSON.stringify(r.included))
ok(JSON.stringify(r.separate) === '["w","e"]', 'the Word file and the broken PDF go as separate attachments; nothing is lost', JSON.stringify(r.separate))
ok(back.getPage(1).getHeight() > 842 && Math.abs(back.getPage(1).getWidth() - 595) < 1, 'a PDF page keeps its size, with room for the header line')
ok(back.getTitle() === 'מסמכים לרו״ח · דצמבר 2026', 'the file carries its title')
if (process.argv[2]) fs.writeFileSync(process.argv[2], r.pdf)
// bookmarks for every document, and the contents rows jump to their pages
const { PDFName } = await import('pdf-lib')
const ol = back.catalog.lookup(PDFName.of('Outlines'))
ok(ol && ol.get(PDFName.of('Count')).asNumber() === 7, 'a bookmark for the contents and one per document', ol ? String(ol.get(PDFName.of('Count'))) : 'none')
const annots = back.getPage(0).node.lookup(PDFName.of('Annots'))
ok(annots && annots.size() === 6, 'every row of the contents is a link to its document', annots ? String(annots.size()) : 'none')

// many documents: the contents run over more than one page, page numbers still right
const many = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, supplier_name: `ספק ${i + 1}`, doc_number: String(i), issue_date: '2026-12-01', total_amount: 100, file_mime: 'image/jpeg', file_name: 'r.jpg', doc_type: 'receipt', buf: jpg }))
const r2 = await bundlePdf(many)
ok(r2.pages === 32 && r2.included.length === 30, '30 documents: two contents pages and 30 more', `${r2.pages}`)

console.log(`\nbundle: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
