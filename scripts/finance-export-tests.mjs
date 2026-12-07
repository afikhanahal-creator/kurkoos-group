// The Excel files the system exports, checked as files: built from sample documents, read back with openpyxl.
// Every figure must be the system's figure, every company must have its tab, every sheet right to left, every total equal
// to the sum of its rows (shekels only), and a credit note negative. node scripts/finance-export-tests.mjs → exit 1 on a failure.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'
import { expenseWorkbook, expenseRows, actionRows } from '../src/pages/finance/expenseReport.js'
import { byCompanyTabs, tableXlsx } from '../src/pages/finance/xlsxLook.js'

let fail = 0; let pass = 0
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`) } }
let n = 0
const d = (o) => ({ id: `d${++n}`, status: 'approved', exported_at: '2026-11-30', doc_type: 'invoice', currency: 'ILS', doc_number: String(1000 + n), issue_date: '2026-11-05', business_id: 'b1', category: 'חומרי בניין', ...o })
const docs = [
  d({ supplier_name: 'תחנת דלק "גליל"', amount_before_vat: 10.08, vat_amount: 1.82, total_amount: 11.9 }),
  d({ supplier_name: 'בזק', amount_before_vat: 46.07, vat_amount: 8.29, total_amount: 54.36, business_id: 'b2' }),
  d({ supplier_name: 'Midjourney Inc', currency: 'USD', doc_type: 'receipt', total_amount: 61.71 }),
  d({ supplier_name: 'אלקטרה בנייה', amount_before_vat: 50000, vat_amount: 9000, total_amount: 59000, business_id: 'b2', issue_date: '2026-10-28', status: 'review', exported_at: null }),
  d({ supplier_name: 'טמבור', doc_type: 'credit', amount_before_vat: 500, vat_amount: 90, total_amount: 590 }),
  d({ supplier_name: 'איקאה', amount_before_vat: 254.24, vat_amount: 45.76, total_amount: 300, business_id: null, doc_number: '' }),
  d({ supplier_name: 'שופרסל', amount_before_vat: 0.1, vat_amount: 0.02, total_amount: 0.12 }),
  d({ supplier_name: 'שופרסל', amount_before_vat: 0.2, vat_amount: 0.04, total_amount: 0.24 }),
]
const names = { businesses: { b1: 'קורקוס ביצוע', b2: 'ראיתה: חברה/לבניין בע״מ שם ארוך מאוד שעובר את הגבול' }, projects: {} }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-export-')); const file = path.join(dir, 'x.xlsx')
fs.writeFileSync(file, expenseWorkbook(docs, names, { d1: 'https://drive.google.com/file/d/x/view' }, { title: 'הוצאות', today: '2026-12-07' }))
const py = `
import openpyxl, json, sys
wb = openpyxl.load_workbook(sys.argv[1])
out = {'names': wb.sheetnames, 'rtl': all(wb[n].sheet_view.rightToLeft for n in wb.sheetnames), 'sheets': {}}
for n in wb.sheetnames:
    ws = wb[n]
    out['sheets'][n] = {'head': [c.value for c in ws[3]], 'rows': [[(v.isoformat()[:10] if hasattr(v, 'isoformat') else v) for v in r] for r in ws.iter_rows(min_row=4, values_only=True)], 'freeze': ws.freeze_panes, 'filter': ws.auto_filter.ref, 'link': next((c.hyperlink.target for r in ws.iter_rows() for c in r if c.hyperlink), None)}
print(json.dumps(out, ensure_ascii=False))
`
const book = JSON.parse(execFileSync('python3', ['-c', py, file], { encoding: 'utf8' }))
const S = book.sheets
ok(book.rtl, 'every sheet right to left')
ok(book.names[0] === 'מסמכים' && book.names.slice(-2).join('|') === 'לפי קטגוריה|לפי ספק', 'sheet order', book.names.join(' | '))
ok(['קורקוס ביצוע', 'לא משויך', 'לפי חברה', 'לפי חודש', 'לטיפול'].every((x) => book.names.includes(x)), 'a tab per company, unassigned too, and the summaries', book.names.join(' | '))
const long = book.names.find((x) => x.startsWith('ראיתה'))
ok(long && long.length <= 31 && !/[:/]/.test(long), 'a long company name makes a legal tab name', long)
const data = (n) => S[n].rows.filter((r) => r[0] && !String(r[0]).startsWith('סה״כ') && r.some((v) => v !== null))
const totalOf = (n) => S[n].rows.find((r) => String(r[0] || '').startsWith('סה״כ'))
// every row is the system's figure, to the agora
const sys = expenseRows(docs, names, {})
ok(data('מסמכים').length === docs.length, 'one row per document', data('מסמכים').length)
ok(data('מסמכים').every((r) => { const s = sys.find((x) => x[4] === (r[4] ?? '') && x[1] === r[1]); return s && [8, 9, 10].every((i) => (s[i] ?? null) === (r[i] ?? null)) }), 'every amount as in the system')
ok(data('מסמכים').find((r) => r[1] === 'טמבור')[10] === -590, 'a credit note is negative')
ok(S['מסמכים'].head[0] === 'תאריך המסמך' && /^\d{4}-\d{2}-\d{2}$/.test(data('מסמכים')[0][0]), 'dates are real dates')
// the totals: shekels only, equal to the rows, to the agora (0.12 + 0.24 must be 0.36, not 0.36000000000000004)
const ilsRows = sys.filter((r) => r[11] === 'ILS')
const r2 = (v) => Math.round(v * 100) / 100
const exp = [8, 9, 10].map((i) => r2(ilsRows.reduce((a, r) => a + (r[i] || 0), 0)))
// openpyxl reads the formula; the stored value is checked in the XML
const xml = execFileSync('unzip', ['-p', file, 'xl/worksheets/sheet1.xml'], { encoding: 'utf8' })
const cached = [...xml.matchAll(/<f>SUMPRODUCT[^<]*<\/f><v>([^<]+)<\/v>/g)].map((m) => Number(m[1]))
ok(cached.length === 3 && cached.every((v, i) => v === exp[i]), 'the total row holds the system total (shekels only)', `${cached} vs ${exp}`)
ok(/USD 61\.71/.test(totalOf('מסמכים').join(' ')), 'foreign currency named, not added')
const byCo = S['לפי חברה']; const coRows = data('לפי חברה')
ok(r2(coRows.reduce((a, r) => a + r[4], 0)) === exp[2] && totalOf('לפי חברה')[4] === exp[2], 'companies add up to the total', `${coRows.map((r) => r[4])}`)
ok(totalOf('לפי חברה')[1] === coRows.reduce((a, r) => a + r[1], 0), 'document count in the total = the rows above it')
ok(r2(data('קורקוס ביצוע').filter((r) => r[11] === 'ILS').reduce((a, r) => a + r[10], 0)) === r2(sys.filter((r) => r[5] === 'קורקוס ביצוע' && r[11] === 'ILS').reduce((a, r) => a + r[10], 0)), 'a company tab holds exactly its documents')
ok(S['מסמכים'].freeze === 'A4' && /^A3:N\d+$/.test(S['מסמכים'].filter || ''), 'header frozen, filter on', `${S['מסמכים'].freeze} ${S['מסמכים'].filter}`)
ok(S['מסמכים'].link === 'https://drive.google.com/file/d/x/view', 'the Drive link is a real link')
// what needs a hand: oldest first, with the reason
const acts = actionRows(docs, names, {}, '2026-12-07')
ok(acts[0][2] === 'אלקטרה בנייה' && acts[0][1] === 40 && /ממתין לאישור/.test(acts[0][7]), 'the oldest open document first, with days and reason', JSON.stringify(acts[0]))
ok(acts.some((a) => a[2] === 'איקאה' && /לא משויך לחברה/.test(a[7]) && /חסר מספר מסמך/.test(a[7])), 'every reason of a document is listed')
ok(!acts.some((a) => a[2] === 'Midjourney Inc'), 'a receipt without a number is not "missing a number"')
// the generic tables (reports, compliance package): the same look, a tab per company
const t2 = path.join(dir, 't.xlsx')
const rows = [['2026-11-01', 'ספק א', 'חשבונית מס', 'חברה א', 100.1, 'ILS'], ['2026-11-02', 'ספק ב', 'קבלה', 'חברה ב', 200.2, 'ILS']]
const cols = [{ header: 'תאריך', type: 'date' }, { header: 'ספק', type: 'text' }, { header: 'סוג מסמך', type: 'text' }, { header: 'חברה', type: 'text' }, { header: 'סכום', type: 'money' }, { header: 'מטבע', type: 'text' }]
fs.writeFileSync(t2, tableXlsx([{ name: 'הכל', columns: cols, rows, totals: [['סה״כ', '', '', '', 300.3, '']] }, ...byCompanyTabs(rows, 3, ['הכל']).map((g) => ({ name: g.name, columns: cols, rows: g.rows }))], { title: 't', today: '2026-12-07' }))
const b2 = JSON.parse(execFileSync('python3', ['-c', py, t2], { encoding: 'utf8' }))
ok(b2.names.join('|') === 'הכל|חברה א|חברה ב' && b2.rtl, 'generic tables: tabs per company, right to left', b2.names.join('|'))
ok(b2.sheets['הכל'].rows.find((r) => r[0] === 'סה״כ')?.[4] === 300.3, 'generic total as given')
ok(byCompanyTabs([['a'], ['a']], 0).length === 0, 'one company: no extra tabs')
console.log(`exports: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
