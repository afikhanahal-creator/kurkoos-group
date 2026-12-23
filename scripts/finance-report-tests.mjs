// The accountant's report, checked as a file: the workbook is built from sample documents, unpacked, and read back.
//   node scripts/finance-report-tests.mjs      (needs `unzip`)
// Exits 1 when any check fails.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execSync } from 'node:child_process'
import { auditCompliance } from '../src/pages/finance/compliance.js'
import { markLedger } from '../src/pages/finance/ledger.js'
import { COLUMNS, accountantCsv, accountantHtml, accountantWorkbook, reportLine, reportName, reportSummary } from '../src/pages/finance/accountantReport.js'

const results = []
const check = (id, name, expected, actual, pass) => { results.push({ id, pass: !!pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${id} ${name}\n      expected: ${expected}\n      actual:   ${actual}`) }
const cats = [{ name: 'חומרי בניין', vat_deductible_pct: 100 }, { name: 'רכב ודלק', vat_deductible_pct: 66.67 }, { name: 'כיבוד ואירוח', vat_deductible_pct: 0 }, { name: 'קבלני משנה', vat_deductible_pct: 100 }, { name: 'פרסום ושיווק', vat_deductible_pct: 100 }]
let n = 0
const d = (o) => ({ id: `00000000-0000-4000-8000-0000000000${String(++n).padStart(2, '0')}`, status: 'approved', doc_type: 'invoice', supplier_vat_id: '514000009', supplier_id: `s${n}`, doc_number: String(4000 + n), issue_date: '2026-10-05', currency: 'ILS', business_id: 'b1', confidence: 0.95, ...o })
const docs = markLedger([
  d({ supplier_name: 'אלקטרה בנייה בע״מ', category: 'קבלני משנה', description: 'עבודות שלד, חשבון חלקי מס׳ 4', amount_before_vat: 30000, vat_amount: 5400, total_amount: 35400, allocation_number: '912345678', payment_method: 'העברה בנקאית', payment_date: '2026-10-20' }),
  d({ supplier_name: 'טמבור בע״מ', category: 'חומרי בניין', description: 'צבע "סופרקריל" & שפכטל <לבן>', amount_before_vat: 3600, vat_amount: 648, total_amount: 4248, supplier_id: 'tam', doc_number: '77120' }),
  d({ supplier_name: 'טמבור בע״מ', doc_type: 'receipt', category: 'חומרי בניין', total_amount: 4248, supplier_id: 'tam', doc_number: 'K-551', issue_date: '2026-10-09' }),
  d({ supplier_name: 'טמבור בע״מ', doc_type: 'credit', category: 'חומרי בניין', amount_before_vat: 500, vat_amount: 90, total_amount: 590, supplier_id: 'tam', doc_number: 'Z-19', issue_date: '2026-10-15' }),
  d({ supplier_name: 'פז חברת נפט', doc_type: 'invoice_receipt', category: 'רכב ודלק', description: 'תדלוק רכב', amount_before_vat: 300, vat_amount: 54, total_amount: 354 }),
  d({ supplier_name: 'Meta Platforms Ireland Limited', supplier_vat_id: 'IE9692928F', doc_type: 'receipt', currency: 'USD', category: 'פרסום ושיווק', description: 'Ads campaign: Raita Villas', total_amount: 300, doc_number: 'FBADS-108' }),
  d({ supplier_name: 'מכולת השכונה', supplier_vat_id: '', doc_type: 'receipt', status: 'review', category: 'חומרי בניין', total_amount: 590, doc_number: 'R-1' }),
  d({ supplier_name: 'חשמל ישיר', status: 'review', category: 'חומרי בניין', amount_before_vat: 1000, vat_amount: 150, total_amount: 1150, file_path: null }),
])
const audit = auditCompliance(docs, { categories: cats, today: '2026-11-14' })
const lines = audit.rows.map((x) => reportLine(x.doc, x.c, { businesses: [{ id: 'b1', name: 'קורקוס ביצוע בע״מ' }], links: { [docs[0].id]: 'https://drive.google.com/file/d/abc/view' }, origin: 'https://www.kurkoos-group.co.il' }))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-report-')); const file = path.join(dir, 'report.xlsx')
fs.writeFileSync(file, accountantWorkbook(lines, { today: '2026-11-14' }))
const read = (p) => execSync(`unzip -p ${file} ${p}`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const list = execSync(`unzip -l ${file}`, { encoding: 'utf8' })
const book = read('xl/workbook.xml'); const s1 = read('xl/worksheets/sheet1.xml'); const s2 = read('xl/worksheets/sheet2.xml'); const s3 = read('xl/worksheets/sheet3.xml'); const s4 = read('xl/worksheets/sheet4.xml'); const styles = read('xl/styles.xml'); const rels1 = read('xl/worksheets/_rels/sheet1.xml.rels')
const sum = reportSummary(lines); const by = (name) => lines.find((l) => l.supplier === name || l.number === name)

{ const names = [...book.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])
  check('X1', 'שמות הגיליונות בעברית, והרשימות מוסתרות', 'דוח הוצאות לרואה החשבון, סיכום הוצאות, מסמכים לבדיקה, רשימות (מוסתר)', `${names.join(' | ')}; מוסתר: ${/name="רשימות"[^>]*state="hidden"/.test(book)}`, names.join('|') === 'דוח הוצאות לרואה החשבון|סיכום הוצאות|מסמכים לבדיקה|רשימות' && /name="רשימות"[^>]*state="hidden"/.test(book)) }
check('X2', 'כל גיליון מוגדר מימין לשמאל בהגדרות הקובץ', 'rightToLeft="1" בכל ארבעת הגיליונות; סדר קריאה מימין לשמאל בכל סגנון תא', `${[s1, s2, s3, s4].map((x) => /<sheetView rightToLeft="1"/.test(x)).join(',')}; סגנונות בלי readingOrder: ${(styles.match(/<xf [^>]*xfId="0"[^>]*>(?!<alignment[^>]*readingOrder="2")/g) || []).length}`, [s1, s2, s3, s4].every((x) => /<sheetView rightToLeft="1"/.test(x)) && !(styles.match(/<xf [^>]*xfId="0"[^>]*>(?!<alignment[^>]*readingOrder="2")/g) || []).length)
{ const heads = [...s1.matchAll(/<row r="3"[^>]*>(.*?)<\/row>/gs)][0][1]; const texts = [...heads.matchAll(/<t xml:space="preserve">([^<]*)<\/t>/g)].map((m) => m[1].replace(/&quot;/g, '"'))
  check('X3', 'העמודות לפי הסדר, העמודה הראשונה היא "ספק"', `${COLUMNS.length} כותרות בעברית, הראשונה "ספק" בתא A3`, `${texts.length}: ${texts.slice(0, 5).join(', ')} … ${texts[texts.length - 2]}`, texts.length === COLUMNS.length && texts[0] === 'ספק' && texts.join('|') === COLUMNS.map((c) => c.h).join('|') && /<c r="A3"[^>]*>.*?ספק/.test(heads)) }
check('X4', 'עברית תקינה: בלי ג׳יבריש, בלי סימני שאלה, תווים מיוחדים נשמרים', 'אין תו החלפה ואין "???"; גרשיים, & ו-< נשמרים; שם ספק באנגלית נשמר כמו שהוא', `החלפה: ${/�/.test(s1 + s2 + s3)}; ???: ${/\?\?\?/.test(s1 + s2 + s3)}; ${/צבע &quot;סופרקריל&quot; &amp; שפכטל &lt;לבן&gt;/.test(s1)}; ${/Meta Platforms Ireland Limited/.test(s1)}; ${/Ads campaign: Raita Villas/.test(s1)}`, !/�/.test(s1 + s2 + s3) && !/\?\?\?/.test(s1 + s2 + s3) && /צבע &quot;סופרקריל&quot; &amp; שפכטל &lt;לבן&gt;/.test(s1) && /Meta Platforms Ireland Limited/.test(s1) && /Ads campaign: Raita Villas/.test(s1))
check('X5', 'שורת הכותרות קפואה, מסננים בכל העמודות, רשימות נפתחות', 'הקפאה אחרי שורה 3; מסנן A3 עד העמודה האחרונה; 4 רשימות נפתחות', `${/<pane ySplit="3"[^>]*state="frozen"/.test(s1)}; ${s1.match(/<autoFilter ref="([^"]+)"/)?.[1]}; ${(s1.match(/<dataValidation /g) || []).length}`, /<pane ySplit="3"[^>]*state="frozen"/.test(s1) && s1.match(/<autoFilter ref="([^"]+)"/)?.[1] === `A3:AA${3 + lines.length}` && (s1.match(/<dataValidation /g) || []).length === 4 && /<autoFilter/.test(s3))
{ const targets = [...rels1.matchAll(/Target="([^"]+)"/g)].map((m) => m[1]); const withLink = lines.filter((l) => l.link).length
  check('X6', 'קישור אמיתי לכל מסמך', 'קישור לכל שורה: לעותק ב-Google Drive כשיש, אחרת למסמך במערכת; אין קישור ריק', `${targets.length}/${withLink}; Drive: ${targets.filter((t) => /drive\.google/.test(t)).length}; במערכת: ${targets.filter((t) => /kurkoos-group\.co\.il\/admin\/finance\/documents\/[0-9a-f-]{36}$/.test(t)).length}`, targets.length === withLink && withLink === lines.length && targets.filter((t) => /drive\.google/.test(t)).length === 1 && targets.every((t) => /^https:\/\//.test(t))) }
{ const cr = by('Z-19'); const rc = by('K-551')
  check('X7', 'זיכוי בשלילי; קבלה שמשלמת חשבונית לא נספרת פעמיים', 'זיכוי: -590; הקבלה K-551 מסומנת "לא נספר"; הסכום הכולל = 35,400 + 4,248 − 590 + 354 + 590 + 1,150 = 41,152', `זיכוי ${cr.total}/${cr.vat}; קבלה נספרת: ${rc.counted}; סה״כ ${sum.total}; לא נספרו ${sum.notCounted}`, cr.total === -590 && cr.vat === -90 && rc.counted === false && sum.total === 41152 && sum.notCounted === 1) }
{ const fx = by('FBADS-108'); const rcp = by('R-1')
  check('X8', 'מטבע זר ומע״מ משוער אינם בסכומים', 'מסמך בדולר: בלי שער ובלי סכום בשקלים, לא בסה״כ; קבלה בלי חשבונית מס: 0 ₪ מע״מ לניכוי, וההערכה רק בהערות; מע״מ לניכוי אינו עולה על המע״מ במסמכים', `דולר: שער ${fx.fx}, בשקלים ${fx.ils}; קבלה: ${rcp.vatAllowed} "${rcp.notes.match(/אם תתקבל[^|]*/)?.[0].slice(0, 40)}"; ${sum.vatAllowed} ≤ ${sum.vat}; זרים ${sum.foreign}`, fx.fx === null && fx.ils === null && rcp.vatAllowed === 0 && /אם תתקבל חשבונית מס/.test(rcp.notes) && sum.vatAllowed <= sum.vat && sum.foreign === 1) }
{ const fuel = by('פז חברת נפט'); const rate = by('חשמל ישיר')
  check('X9', 'מס הכנסה ומע״מ הם שתי תשובות; חריג לא מוצג כתקין', 'דלק: 45% הכרה (הערכה), 2/3 קיזוז = 36 ₪, 18 ₪ לא מותר; מע״מ 15% מסומן ונמצא בגיליון הבדיקות', `${fuel.incPct}/${fuel.vatAllowed}/${fuel.vatBlocked}; ${rate.statusKey}; בגיליון: ${/15\.0%/.test(s3)}`, fuel.incPct === 0.45 && fuel.vatAllowed === 36 && fuel.vatBlocked === 18 && rate.statusKey === 'accountant' && /15\.0%/.test(s3) && /חשמל ישיר/.test(s3)) }
check('X10', 'גיליון הסיכום', 'כל אחד עשר הנתונים והפילוחים: ספק, קטגוריה, חודש, סוג מסמך, מטבע, סטטוס', ['מספר המסמכים', 'מספר הספקים', 'סך ההוצאות לפני מע״מ', 'סך המע״מ במסמכים', 'סך ההוצאות כולל מע״מ', 'סך המע״מ המותר לקיזוז', 'סך המע״מ שאינו מותר לקיזוז', 'סך ההוצאות המוכרות למס הכנסה', 'סך ההוצאות שאינן מוכרות', 'סך ההוצאות המוכרות באופן חלקי', 'מספר המסמכים הדורשים בדיקה', 'לפי ספק', 'לפי קטגוריית הוצאה', 'לפי חודש', 'לפי סוג מסמך', 'לפי מטבע', 'לפי סטטוס חשבונאי'].filter((t) => !s2.includes(t)).join(',') || 'הכול נמצא', ['מספר המסמכים', 'מספר הספקים', 'סך ההוצאות לפני מע״מ', 'סך המע״מ במסמכים', 'סך ההוצאות כולל מע״מ', 'סך המע״מ המותר לקיזוז', 'סך המע״מ שאינו מותר לקיזוז', 'סך ההוצאות המוכרות למס הכנסה', 'סך ההוצאות שאינן מוכרות', 'סך ההוצאות המוכרות באופן חלקי', 'מספר המסמכים הדורשים בדיקה', 'לפי ספק', 'לפי קטגוריית הוצאה', 'לפי חודש', 'לפי סוג מסמך', 'לפי מטבע', 'לפי סטטוס חשבונאי'].every((t) => s2.includes(t)))
{ const tot = s1.match(/<f>(SUMPRODUCT[^<]*)<\/f><v>([^<]*)<\/v>/g) || []
  check('X11', 'שורת הסיכום מחושבת בנוסחה שעוקבת אחרי הסינון', '7 נוסחאות SUBTOTAL עם ערך שמור; סכום כולל 41,152', `${tot.length}; ${tot.map((t) => t.match(/<v>([^<]*)/)[1]).join(',')}`, tot.length === 7 && tot.some((t) => /<v>41152<\/v>/.test(t)) && tot.every((t) => /SUBTOTAL\(109/.test(t))) }
{ const csv = accountantCsv(lines); const html = accountantHtml(lines, { today: '2026-11-14' }); const nm = reportName(lines)
  check('X12', 'CSV, PDF ושם הקובץ', 'CSV עם BOM וכותרות בעברית; עמוד ההדפסה dir="rtl" עם הטבלה והחריגים; שם: "דוח הוצאות – החברה – חודש ושנה"', `${csv.charCodeAt(0) === 0xfeff}; ${csv.split('\r\n')[0].slice(1, 30)}; שורות ${csv.trim().split('\r\n').length}; ${/<html dir="rtl" lang="he">/.test(html)}; ${nm.title}`, csv.charCodeAt(0) === 0xfeff && csv.split('\r\n')[0].slice(1).startsWith('ספק,מספר עוסק / ח.פ,מספר מסמך') && csv.trim().split('\r\n').length === lines.length + 1 && /<html dir="rtl" lang="he">/.test(html) && /מסמכים לבדיקה/.test(html) && nm.title === 'דוח הוצאות – קורקוס ביצוע בע״מ – אוקטובר 2026') }
check('X14', 'בתוך כל תא הכול מיושר לימין', 'כל סגנון תא עם יישור אופקי לימין וסדר קריאה מימין לשמאל; אין יישור לשמאל או למרכז', `ימין: ${(styles.match(/horizontal="right"/g) || []).length}; אחר: ${(styles.match(/horizontal="(left|center)"/g) || []).length}`, (styles.match(/horizontal="right"/g) || []).length > 10 && !(styles.match(/horizontal="(left|center)"/g) || []).length)
check('X13', 'מבנה הקובץ', 'כל החלקים של קובץ XLSX, כולל קישורים וסגנונות', list.split('\n').filter((l) => /xl\/|Content|_rels/.test(l)).length + ' חלקים', ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/_rels/sheet1.xml.rels', 'xl/worksheets/sheet4.xml'].every((p) => list.includes(p)))

// the older writer (the documents export, the monthly package, the mail to the accountant, the tax workbook, the reports)
{ const { expenseWorkbook } = await import('../src/pages/finance/expenseReport.js'); const { buildXlsx } = await import('../src/pages/finance/xlsx.js')
  const f2 = path.join(dir, 'export.xlsx'); fs.writeFileSync(f2, expenseWorkbook(docs, { businesses: { b1: 'קורקוס ביצוע בע״מ' }, projects: {} }, {}, { title: 'בדיקה' }))
  const f3 = path.join(dir, 'plain.xlsx'); fs.writeFileSync(f3, buildXlsx([{ name: 'גיליון', columns: [{ header: 'שם', type: 'text' }, { header: 'סכום', type: 'money' }, { header: 'תאריך', type: 'date' }, { header: 'כמות', type: 'int' }, { header: 'אחוז', type: 'pct' }], rows: [['א', 10.5, '2026-11-01', 3, 0.5]], totals: [['סה״כ', 10.5, '', 3, 0.5]] }]))
  const part = (f, p) => execSync(`unzip -p ${f} ${p}`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const sheets2 = [1, 2, 3].map((i) => part(f2, `xl/worksheets/sheet${i}.xml`)); const st2 = part(f2, 'xl/styles.xml'); const sh3 = part(f3, 'xl/worksheets/sheet1.xml')
  const xfs = [...st2.slice(st2.indexOf('<cellXfs')).matchAll(/<xf [^>]*?(\/>|>.*?<\/xf>)/g)].map((m) => m[0])
  const firstHead = sheets2[0].match(/<c r="A3"[^>]*>.*?<t[^>]*>([^<]*)<\/t>/)?.[1]
  check('X15', 'גם קובצי הייצוא האחרים: מימין לשמאל, והכול בצד ימין של התא', 'כל גיליון rightToLeft; כותרת בשורה 1, שמות העמודות בשורה 3 ו-A3 הוא הראשון; לכל סגנון תא יישור לימין וסדר קריאה מימין לשמאל, גם למספרים, לתאריכים ולשורת הסיכום', `RTL: ${sheets2.map((x) => /<sheetView rightToLeft="1"/.test(x)).join(',')},${/<sheetView rightToLeft="1"/.test(sh3)}; A1: ${firstHead}; סגנונות: ${xfs.length}, בלי יישור לימין: ${xfs.filter((x) => !/horizontal="right"[^>]*readingOrder="2"/.test(x)).length}`,
    sheets2.every((x) => /<sheetView rightToLeft="1"/.test(x)) && /<sheetView rightToLeft="1"/.test(sh3) && firstHead === 'תאריך המסמך' && xfs.length > 10 && xfs.every((x) => /horizontal="right"[^>]*readingOrder="2"/.test(x))) }

// the expenses Excel: no status / source columns; documents of several companies → a tab named after each company
{ const { expenseWorkbook, COLUMNS } = await import('../src/pages/finance/expenseReport.js')
  const D = (id, biz, total) => ({ id, issue_date: '2026-11-0' + id, supplier_name: 'ספק ' + id, business_id: biz, total_amount: total, amount_before_vat: total, vat_amount: 0, doc_type: 'receipt', currency: 'ILS' })
  const names = { businesses: { b1: 'אפיק הנחל', b2: 'ראיתה חברה לבניין והשקעות בע״מ', b3: 'קורקוס/ביצוע: [א]' }, projects: {} }
  const f4 = path.join(dir, 'companies.xlsx'); fs.writeFileSync(f4, expenseWorkbook([D(1, 'b1', 100), D(2, 'b2', 50), D(3, 'b1', 20), D(4, 'b3', 5), D(5, null, 7)], names, {}))
  const wb = execSync(`unzip -p ${f4} xl/workbook.xml`, { encoding: 'utf8' }); const tabs = [...wb.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1].replace(/&quot;/g, '"'))
  const sheetOf = (name) => execSync(`unzip -p ${f4} xl/worksheets/sheet${tabs.indexOf(name) + 1}.xml`, { encoding: 'utf8' })
  const afik = sheetOf('אפיק הנחל'); const rowsIn = (x) => (x.match(/<row /g) || []).length
  const single = path.join(dir, 'single.xlsx'); fs.writeFileSync(single, expenseWorkbook([D(1, 'b1', 100), D(3, 'b1', 20)], names, {}))
  const tabs1 = [...execSync(`unzip -p ${single} xl/workbook.xml`, { encoding: 'utf8' }).matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1])
  const heads = COLUMNS.map((c) => c.header)
  check('X16', 'Excel ההוצאות: בלי סטטוס ומקור, טאב לכל חברה', 'אין עמודות "סטטוס" ו"מקור"; כשיש כמה חברות: טאב בשם של כל חברה (תווים אסורים מוחלפים), "ללא חברה" אחרון, בכל טאב רק המסמכים שלה עם סיכום; חברה אחת: בלי טאבים נוספים',
    `עמודות: ${heads.length}; טאבים: ${tabs.join(' | ')}; באפיק הנחל: ${rowsIn(afik)} שורות, 120: ${/<v>120<\/v>/.test(afik)}; חברה אחת: ${tabs1.join(' | ')}`,
    !heads.includes('סטטוס') && !heads.includes('מקור') && heads.length === 14 && tabs.join('|') === 'מסמכים|אפיק הנחל|קורקוס ביצוע א|ראיתה חברה לבניין והשקעות בע״מ|לא משויך|לפי חברה|לפי חודש|לטיפול|לפי קטגוריה|לפי ספק' && /<v>120<\/v>/.test(afik) && tabs1.join('|') === 'מסמכים|לפי חברה|לפי חודש|לטיפול|לפי קטגוריה|לפי ספק') }

// the accountant's workbook split by company: the report, then a sheet per company with only its documents, then the summary
{ const biz = [{ id: 'b1', name: 'קורקוס ביצוע בע״מ' }, { id: 'b2', name: 'אפיק הנחל' }]
  const docs2 = docs.map((x, i) => ({ ...x, business_id: i % 3 === 0 ? 'b2' : i % 3 === 1 ? 'b1' : null }))
  const audit2 = auditCompliance(docs2, { categories: cats, today: '2026-11-14' })
  const lines2 = audit2.rows.map((x) => reportLine(x.doc, x.c, { businesses: biz }))
  const f5 = path.join(dir, 'by-company.xlsx'); fs.writeFileSync(f5, accountantWorkbook(lines2, { today: '2026-11-14', byCompany: true }))
  const f6 = path.join(dir, 'one-sheet.xlsx'); fs.writeFileSync(f6, accountantWorkbook(lines2, { today: '2026-11-14' }))
  const tabsOf = (f) => [...execSync(`unzip -p ${f} xl/workbook.xml`, { encoding: 'utf8' }).matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1].replace(/&quot;/g, '"'))
  const t5 = tabsOf(f5); const t6 = tabsOf(f6)
  const sheetRows = (f, i) => (execSync(`unzip -p ${f} xl/worksheets/sheet${i}.xml`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).match(/<row /g) || []).length
  const want = { 'אפיק הנחל': lines2.filter((l) => l.company === 'אפיק הנחל').length, 'קורקוס ביצוע בע״מ': lines2.filter((l) => l.company === 'קורקוס ביצוע בע״מ').length }
  const got = Object.fromEntries(Object.keys(want).map((n) => [n, sheetRows(f5, t5.indexOf(n) + 1) - 5]))
  check('X17', 'דוח רואה החשבון: גיליון לכל חברה', 'בבחירה "גיליון לכל חברה": אחרי הדוח גיליון בשם כל חברה ("לא משויך" אחרון) עם המסמכים שלה בלבד, ואחריהם הסיכום והמסמכים לבדיקה; בלי הבחירה: כמו קודם',
    `גיליונות: ${t5.join(' | ')}; שורות לחברה: ${JSON.stringify(got)} מתוך ${JSON.stringify(want)}; בלי: ${t6.join(' | ')}`,
    t5.join('|') === 'דוח הוצאות לרואה החשבון|אפיק הנחל|קורקוס ביצוע בע״מ|לא משויך|סיכום הוצאות|מסמכים לבדיקה|רשימות' && JSON.stringify(got) === JSON.stringify(want) && t6.join('|') === 'דוח הוצאות לרואה החשבון|סיכום הוצאות|מסמכים לבדיקה|רשימות') }

fs.rmSync(dir, { recursive: true, force: true })
// X18: one rule for what is counted, on every screen and in every report
{
  const { counts, NOT_COUNTED, INVOICE_TYPES } = await import('../src/pages/finance/format.js')
  const { booked, overview, periodOf } = await import('../src/pages/finance/insights.js')
  const { buildModel } = await import('../server/finance/reports.js')
  const mk = (id, status, doc_type, total) => ({ id, status, doc_type, total_amount: total, currency: 'ILS', issue_date: '2026-10-15', created_at: '2026-10-15T08:00:00Z', business_id: 'b1', supplier_name: `ספק ${id}`, doc_number: String(id) })
  const docs = [mk(1, 'approved', 'invoice', 1000), mk(2, 'archived', 'invoice', 500), mk(3, 'review', 'credit', 100), mk(4, 'review', 'proforma', 700), mk(5, 'rejected', 'invoice', 50), mk(6, 'duplicate', 'receipt', 60)]
  const o = overview(docs, { businesses: [{ id: 'b1', name: 'חברה' }] }, periodOf('custom', new Date('2026-11-21'), { from: '2026-10-01', to: '2026-10-31' }))
  const m = buildModel({ template: 'daily', period: 'custom', from: '2026-10-01', to: '2026-10-31' }, { docs, businesses: [{ id: 'b1', name: 'חברה' }], today: '2026-11-21' })
  const row = m.tables.find((t) => t.title === 'לפי חברה')?.rows[0] || []
  check('X18', 'כלל אחד למה נספר: ארכיון לא נספר, חשבון עסקה אינו חשבונית', 'מסמך בארכיון, נדחה או כפול לא בסכום; הסקירה סופרת 900 (1,000 פחות זיכוי 100, בלי חשבון העסקה) ו-2 חשבוניות; הדוח המתוזמן מציג את אותו סכום, 900, ו-2 חשבוניות; אותה פונקציה בסקירה ובדוחות',
    `counts(ארכיון)=${counts(docs[1])}; booked===counts: ${booked === counts}; סקירה: ${o.kpi.spend}, חשבוניות ${o.kpi.invoices}; דוח מתוזמן: ${row.join(' | ')}; רשימות: ${NOT_COUNTED.join(',')} / ${INVOICE_TYPES.join(',')}`,
    counts(docs[1]) === false && booked === counts && o.kpi.spend === 900 && o.kpi.invoices === 2 && row[2] === '2' && row[4] === '₪900.00' && NOT_COUNTED.includes('archived') && !INVOICE_TYPES.includes('proforma') && INVOICE_TYPES.includes('credit'))
}

// X19: a document a person approved always counts, whatever its type; the same money is still never counted twice
{
  const { counts } = await import('../src/pages/finance/format.js')
  const { overview, periodOf } = await import('../src/pages/finance/insights.js')
  const { markLedger } = await import('../src/pages/finance/ledger.js')
  const { buildModel } = await import('../server/finance/reports.js')
  const mk = (id, status, doc_type, total, extra = {}) => ({ id, status, doc_type, total_amount: total, currency: 'ILS', issue_date: '2026-10-15', created_at: '2026-10-15T08:00:00Z', business_id: 'b1', supplier_name: `ספק ${id}`, doc_number: String(id), ...extra })
  const make = () => [
    mk(1, 'approved', 'payment_confirmation', 18), mk(2, 'sent', 'proforma', 700), mk(3, 'approved', 'quote', 40),      // approved: counted
    mk(4, 'review', 'payment_confirmation', 25), mk(5, 'review', 'proforma', 300),                                          // not approved yet: by type, not counted
    mk(6, 'approved', 'invoice', 1000, { supplier_id: 's1' }), mk(7, 'approved', 'receipt', 1000, { supplier_id: 's1', issue_date: '2026-10-20' }),   // the receipt pays the invoice: once
    mk(8, 'approved', 'proforma', 500, { supplier_id: 's2', issue_date: '2026-10-02' }), mk(9, 'approved', 'invoice', 500, { supplier_id: 's2', issue_date: '2026-10-09' }),   // proforma replaced by its invoice: once
  ]
  const docs = markLedger(make())
  const by = Object.fromEntries(docs.map((d) => [d.id, counts(d)]))
  const o = overview(markLedger(make()),   // the app marks the ledger once, where the documents are loaded (data.jsx)
    { businesses: [{ id: 'b1', name: 'חברה' }] }, periodOf('custom', new Date('2026-11-21'), { from: '2026-10-01', to: '2026-10-31' }))
  const m = buildModel({ template: 'daily', period: 'custom', from: '2026-10-01', to: '2026-10-31' }, { docs: make(), businesses: [{ id: 'b1', name: 'חברה' }], today: '2026-11-21' })
  const row = m.tables.find((t) => t.title === 'לפי חברה')?.rows[0] || []
  const want = 18 + 700 + 40 + 1000 + 500
  check('X19', 'מסמך שאושר תמיד נספר, ואותו כסף לא נספר פעמיים', `אישור תשלום, חשבון עסקה והצעת מחיר שאושרו נספרים; אותם סוגים בלי אישור לא; קבלה שמשלמת חשבונית וחשבון עסקה שהוחלף בחשבונית נספרים פעם אחת; סקירה ודוח מתוזמן: ${want}`,
    `נספר: ${JSON.stringify(by)}; סקירה: ${o.kpi.spend}; דוח מתוזמן: ${row.join(' | ')}`,
    by[1] && by[2] && by[3] && !by[4] && !by[5] && by[6] && !by[7] && !by[8] && by[9] && o.kpi.spend === want && row[4] === `₪${want.toLocaleString('en-US')}.00`)
}

// X20: comparisons only against months the system was already collecting (owner, 2026-11-22: "+37950% from the previous period")
{
  const { collectingSince, comparable } = await import('../src/pages/finance/format.js')
  const { overview, periodOf } = await import('../src/pages/finance/insights.js')
  const { markLedger } = await import('../src/pages/finance/ledger.js')
  const { buildModel } = await import('../server/finance/reports.js')
  const mk = (id, day, total, created) => ({ id, status: 'approved', doc_type: 'invoice', total_amount: total, currency: 'ILS', issue_date: day, created_at: `${created}T08:00:00Z`, business_id: 'b1', supplier_name: `ספק ${id}`, doc_number: String(id) })
  const P = periodOf('custom', new Date('2026-11-22'), { from: '2026-11-01', to: '2026-11-30' })
  const R = { template: 'expenses', period: 'custom', from: '2026-11-01', to: '2026-11-30' }
  // a new system: started in November; October's documents were picked up from the mailboxes' history
  const fresh = [mk(1, '2026-10-12', 3826, '2026-11-09'), mk(2, '2026-11-05', 1455781, '2026-11-10')]
  const a = overview(markLedger(fresh.map((d) => ({ ...d }))), { businesses: [{ id: 'b1', name: 'חברה' }] }, P, { now: new Date('2026-11-22') })
  const ma = buildModel(R, { docs: fresh.map((d) => ({ ...d })), businesses: [{ id: 'b1', name: 'חברה' }], today: '2026-11-22' })
  // a system collecting since September: November against October is fair
  const old = [mk(1, '2026-10-12', 1000, '2026-09-03'), mk(2, '2026-11-05', 1500, '2026-11-10')]
  const b = overview(markLedger(old.map((d) => ({ ...d }))), { businesses: [{ id: 'b1', name: 'חברה' }] }, P, { now: new Date('2026-11-22') })
  const mb = buildModel(R, { docs: old.map((d) => ({ ...d })), businesses: [{ id: 'b1', name: 'חברה' }], today: '2026-11-22' })
  const labels = (m) => m.cards.map((c) => c.label).join(',')
  check('X20', 'השוואה רק לחודשים שהמערכת כבר אספה בהם', 'מערכת שהתחילה בנובמבר: אין אחוז מול אוקטובר ולא מול השנה שעברה, בלי עמודות שנה קודמת, ובדוח המתוזמן אין כרטיס "שינוי" ולא טבלת שינוי; מערכת שאוספת מספטמבר: נובמבר מול אוקטובר +50%, והשנה שעברה עדיין לא',
    `התחלה: ${collectingSince(fresh)}; חדשה: שינוי ${a.kpi.spendChange}, שנה ${a.kpi.ytdChange}, עמודות שנה קודמת ${a.trend.filter((t) => t.lastYear).length}, כרטיסים ${labels(ma)}, טבלאות ${ma.tables.map((t) => t.title).join('/')}; ותיקה: שינוי ${b.kpi.spendChange}, שנה ${b.kpi.ytdChange}, כרטיסים ${labels(mb)}`,
    collectingSince(fresh) === '2026-11-01' && !comparable('2026-10-01', '2026-11-01') && comparable('2026-11-01', '2026-11-01')
      && a.kpi.spendChange === null && a.kpi.ytdChange === null && a.trend.every((t) => !t.lastYear) && !a.kpi.compare.prev
      && !/שינוי/.test(labels(ma)) && !ma.tables.some((t) => /מול התקופה הקודמת/.test(t.title))
      && Math.round(b.kpi.spendChange) === 50 && b.kpi.ytdChange === null && /שינוי/.test(labels(mb)))
}

const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) { console.log('failed:', failed.map((r) => r.id).join(', ')); process.exit(1) }
