/* shared labels, formatting and the permission table of the finance system */
export const ROLE = {
  admin: 'מנהל מערכת',
  finance_manager: 'מנהל/ת כספים',
  employee: 'עובד/ת',
  accountant: 'רואה חשבון',
}
/* what each role may do in the screens. The database enforces the same rules (supabase/finance.sql). */
const CAN = {
  approve: ['admin', 'finance_manager'],
  edit: ['admin', 'finance_manager'],
  export: ['admin', 'finance_manager'],
  upload: ['admin', 'finance_manager', 'employee'],
  connect: ['admin', 'finance_manager', 'employee'],
  operate: ['admin', 'finance_manager'],      // agents, automations, rules, reports of everything
  manage: ['admin'],                          // users, companies, integrations, automation switches
  reports: ['admin', 'finance_manager', 'accountant'],
}
export const can = (role, what) => !!role && (CAN[what] || []).includes(role)

export const STATUS = {
  processing: { label: 'בעיבוד', tone: 'info' },
  review: { label: 'לבדיקה', tone: 'warn' },
  approved: { label: 'מוכן לרו״ח', tone: 'ok' },
  sent: { label: 'נשלח לרו״ח', tone: 'done' },
  rejected: { label: 'נדחה', tone: 'muted' },
  duplicate: { label: 'חשד לכפילות', tone: 'muted' },
  failed: { label: 'לא נקרא', tone: 'bad' },
  archived: { label: 'בארכיון', tone: 'muted' },
}
export const DOC_TYPE = {
  invoice: 'חשבונית מס',
  invoice_receipt: 'חשבונית מס/קבלה',
  receipt: 'קבלה',
  credit: 'חשבונית זיכוי',
  supplier_bill: 'חשבון ספק',
  payment_confirmation: 'אישור תשלום',
  proforma: 'חשבון עסקה',
  quote: 'הצעת מחיר',
  other: 'אחר',
}
export const SOURCE = { gmail: 'Gmail', outlook: 'Outlook', upload: 'העלאה', camera: 'צילום', forward: 'העברה במייל', whatsapp: 'וואטסאפ' }
export const PROJECT_STATUS = { planning: 'בתכנון', active: 'פעיל', on_hold: 'מושהה', done: 'הסתיים' }
export const AGENTS = {
  scanner: { name: 'סוכן סריקת מייל', desc: 'עובר על כל התיבות המחוברות ומזהה מיילים כספיים' },
  collector: { name: 'סוכן איסוף מסמכים', desc: 'מוריד קבצים, שומר את המקור ומונע כפילויות' },
  ocr: { name: 'סוכן קריאה (OCR + AI)', desc: 'Claude מסווג את המסמך וקורא ממנו את השדות' },
  validation: { name: 'סוכן בקרה', desc: 'חשבון, מע״מ, מספר עוסק, כפילויות וסכומים חריגים' },
  classification: { name: 'סוכן שיוך', desc: 'מציע חברה, פרויקט וקטגוריה לפי כללים והיסטוריה' },
  export: { name: 'סוכן ייצוא', desc: 'מכין חבילות לרו״ח ורושם כל ייצוא' },
  summary: { name: 'סוכן סיכום יומי', desc: 'דוח בוקר: חדשים, לבדיקה, תקלות, מוכנים לייצוא' },
}
export const FIELD_LABEL = {
  supplier_name: 'ספק', supplier_vat_id: 'ח.פ ספק', doc_type: 'סוג', doc_number: 'מספר מסמך', issue_date: 'תאריך',
  payment_date: 'תאריך תשלום', amount_before_vat: 'לפני מע״מ', vat_amount: 'מע״מ', total_amount: 'סה״כ', currency: 'מטבע',
  category: 'קטגוריה', description: 'תיאור', customer: 'לקוח', business_id: 'חברה', project_id: 'פרויקט', status: 'סטטוס',
  paid: 'שולם', payment_method: 'אמצעי תשלום', notes: 'הערות', due_date: 'לתשלום עד', source: 'מקור', file_name: 'קובץ',
}

const fmtCache = {}
export function money(v, currency = 'ILS') {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—'
  const key = currency || 'ILS'
  try { fmtCache[key] ||= new Intl.NumberFormat('he-IL', { style: 'currency', currency: key, maximumFractionDigits: 2 }) } catch { fmtCache[key] = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 2 }) }
  return fmtCache[key].format(Number(v))
}
export const date = (d) => (d ? new Date(String(d).length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')
export const dateTime = (d) => (d ? new Date(d).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
export function ago(t) {
  if (!t) return 'אף פעם'
  const m = Math.round((Date.now() - new Date(t).getTime()) / 60000)
  if (m < 1) return 'עכשיו'
  if (m < 60) return `לפני ${m} דק׳`
  if (m < 1440) return `לפני ${Math.round(m / 60)} שע׳`
  return `לפני ${Math.round(m / 1440)} ימים`
}
export const monthKey = (d) => (d ? String(d).slice(0, 7) : '')
export const monthLabel = (k) => (k ? new Date(`${k}-01T00:00:00`).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' }) : '')
// when the document reached the system: the email's time when it came by mail, else when it was added
export const arrivedAt = (d) => d.email_date || d.created_at || ''
// newest first, by a chosen time and then by the other (two documents that came in together keep a stable, sensible order)
/* a document a person just handed in (upload, camera, WhatsApp) in the last half hour: it is shown first wherever
   documents are listed, whatever the sort, so it never seems to vanish into its date */
export const isFresh = (d) => ['upload', 'camera', 'whatsapp'].includes(d.source) && !d.email_date && Date.now() - new Date(d.created_at).getTime() < 30 * 60_000
export const byArrival = (a, b) => String(arrivedAt(b)).localeCompare(String(arrivedAt(a))) || String(docDate(b)).localeCompare(String(docDate(a))) || String(b.id).localeCompare(String(a.id))
export const byDocDate = (a, b) => String(docDate(b)).localeCompare(String(docDate(a))) || String(arrivedAt(b)).localeCompare(String(arrivedAt(a))) || String(b.id).localeCompare(String(a.id))
// the printed date, else the day the mail arrived, else the day it came in: Israel's day (a mail at 01:00 on the 1st is the 1st)
export const docDate = (d) => d.issue_date || israelDay(d.email_date || d.created_at) || ''
export const period = (d) => d.accounting_period || monthKey(docDate(d))
/* "today" and "this month" are Israel's, at every hour: toISOString() is UTC, and between midnight and 2–3 am in Israel
   it still said yesterday (and on the 1st, last month). Every screen and agent asks these two (finance-calendar-tests). */
export const israelToday = (d = new Date()) => IL_DAY.format(d instanceof Date ? d : new Date(d))
export const thisMonth = (d = new Date()) => israelToday(d).slice(0, 7)
export const shiftMonth = (k, n) => { const d = new Date(`${k}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7) }

const sign = (d) => (d.doc_type === 'credit' ? -1 : 1)
export const signedTotal = (d) => sign(d) * Math.abs(Number(d.total_amount) || 0)
export const signedNet = (d) => sign(d) * Math.abs(Number(d.amount_before_vat) || 0)
// the VAT that may be offset for a document, as the VAT service decides it (vatRules.js): only a tax invoice, a tax
// invoice-receipt or a credit note carries deductible VAT; a receipt or a payment confirmation does not
export function claimableVat(doc, categories) {
  if (!['invoice', 'invoice_receipt', 'credit'].includes(doc.doc_type)) return 0
  const c = categories.find((x) => x.name === doc.category)
  const pct = c ? Number(c.vat_deductible_pct) : 100
  return sign(doc) * Math.abs(Number(doc.vat_amount) || 0) * pct / 100
}
/* documents that count in the books: not quotes, proformas, duplicates, rejected or unread */
/* One rule for every screen, report and email (owner's decision, 2026-11-21):
   - a document that is rejected, a duplicate, archived, unread or still being read is in no sum and no count;
   - "invoices" in a count are tax invoices, invoice-receipts, supplier bills and credit notes. A proforma (חשבון עסקה)
     is a request for payment, not an invoice. What may be deducted for VAT is a separate, stricter rule (vatRules.js). */
export const NOT_COUNTED = ['rejected', 'duplicate', 'archived', 'failed', 'processing']
export const INVOICE_TYPES = ['invoice', 'invoice_receipt', 'supplier_bill', 'credit']
/* A document a person approved always counts (owner's decision, 2026-11-21): approval is the person saying "this is an
   expense of ours", whatever type the reading gave it (a payment confirmation, a proforma, a quote). The only thing kept
   out is the same money twice: a receipt that pays an invoice already counted, a proforma replaced by its tax invoice. */
export const APPROVED = ['approved', 'sent']
const TYPE_NOT_COUNTED = ['quote', 'proforma', 'payment_confirmation']
/* Comparisons only against months the system was already collecting (owner's decision, 2026-11-22).
   Documents dated before the system started were picked up partly, from the mailboxes' history, so a "previous period"
   or "last year" from before then is not a fair base: it made figures like "+37,950% from the previous period".
   collectingSince(docs) = the first day of the month in which the first document entered the system (its created_at);
   comparable(from, since) = a window that starts on or after it. A month is compared with the month before it as soon as
   that month is covered; a year with the year before it only after a full year of collecting. */
export function collectingSince(docs) {
  let first = ''
  for (const d of docs || []) { const c = String(d.created_at || '').slice(0, 10); if (c && (!first || c < first)) first = c }
  return first ? `${first.slice(0, 7)}-01` : null
}
export const comparable = (from, since) => !!since && !!from && String(from).slice(0, 10) >= since
export const counts = (d) => !NOT_COUNTED.includes(d.status) && !d._proofFor   // a receipt that pays an invoice already counted (ledger.js)
  && (APPROVED.includes(d.status) ? !d._replacedBy : !TYPE_NOT_COUNTED.includes(d.doc_type))
export const issuesOf = (d) => (Array.isArray(d.issues) ? d.issues : [])
export const hasError = (d) => issuesOf(d).some((i) => i.level === 'error')
export const nameOf = (list, id) => list.find((x) => x.id === id)?.name || ''

/* CSV with a BOM so Excel opens Hebrew correctly */
export function toCsv(head, rows) {
  const cell = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return '﻿' + [head, ...rows].map((l) => l.map(cell).join(',')).join('\r\n')
}
/* Excel 2003 XML: opens in Excel with Hebrew, right-to-left, numbers as numbers */
export function toExcel(sheet, head, rows) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const cell = (v) => (typeof v === 'number' && Number.isFinite(v) ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell><Data ss:Type="String">${esc(v ?? '')}</Data></Cell>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/></Style></Styles><Worksheet ss:Name="${esc(sheet).slice(0, 30)}" ss:RightToLeft="1"><Table><Row>${head.map((h) => `<Cell ss:StyleID="h"><Data ss:Type="String">${esc(h)}</Data></Cell>`).join('')}</Row>${rows.map((r) => `<Row>${r.map(cell).join('')}</Row>`).join('')}</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><DisplayRightToLeft/></WorksheetOptions></Worksheet></Workbook>`
}

/* the last n months, newest first, for month pickers */
export const recentMonths = (n = 36) => Array.from({ length: n }, (_, i) => shiftMonth(thisMonth(), -i))

// colours of a breakdown (a category, a company, a supplier): told apart on a light and on a dark surface, in this order
export const SERIES = ['#16688c', '#c2571a', '#2f7d5b', '#8a4fa8', '#b8860b', '#c0395a', '#3b6fb6', '#5d6b78']
export const seriesColor = (i) => SERIES[i % SERIES.length]

/* ---- the VAT reporting period: the months a report to the accountant covers ----
   Bimonthly (the default, the group's reporting): January–February, March–April, … November–December. Monthly when every
   active company reports monthly (CompanySettings, "תדירות דיווח מע״מ"). "Ready for the accountant" means approved, not
   yet sent, and dated inside the current reporting period; an older approved document is shown on request, never lost. */
/* the Hebrew month names, the HTML escape and the Israel calendar day: defined once, used by the screens and the server */
export const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
export const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const IL_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' })
/* the calendar day in Israel of a moment (YYYY-MM-DD); '' for an empty or invalid time */
const DAY_CACHE = new Map()   // docDate runs inside sorts: a stored timestamp is turned into its day once
export const israelDay = (t) => {
  if (!t) return ''
  if (typeof t === 'string' && DAY_CACHE.has(t)) return DAY_CACHE.get(t)
  const x = new Date(t); const v = Number.isNaN(x.getTime()) ? '' : IL_DAY.format(x)
  if (typeof t === 'string') { if (DAY_CACHE.size > 50_000) DAY_CACHE.clear(); DAY_CACHE.set(t, v) }
  return v
}
export const periodKindOf = (businesses = []) => {
  const live = businesses.filter((b) => b.active !== false && !b.archived_at)
  return live.length && live.every((b) => (b.report_settings?.vat_period || 'bimonthly') === 'monthly') ? 'monthly' : 'bimonthly'
}
/* the period that holds `day` (YYYY-MM-DD), moved by `shift` periods: { key, from, to, label, short } */
export function reportPeriod(kind = 'bimonthly', shift = 0, day = israelToday()) {
  const span = kind === 'monthly' ? 1 : 2
  const y0 = Number(day.slice(0, 4)); const m0 = Number(day.slice(5, 7)) - 1
  const start = Math.floor(m0 / span) * span + shift * span
  const y = y0 + Math.floor(start / 12); const m = ((start % 12) + 12) % 12
  const endM = m + span - 1
  const last = new Date(Date.UTC(y, endM + 1, 0)).getUTCDate()
  const from = `${y}-${String(m + 1).padStart(2, '0')}-01`; const to = `${y}-${String(endM + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`
  const label = span === 1 ? `${HE_MONTHS[m]} ${y}` : `${HE_MONTHS[m]}–${HE_MONTHS[endM]} ${y}`
  return { key: from.slice(0, 7), from, to, label, kind }
}
export const inPeriod = (d, p) => { const day = String(docDate(d)).slice(0, 10); return !!day && day >= p.from && day <= p.to }
/* approved, not sent, and in the current reporting period */
export const readyNow = (d, p) => d.status === 'approved' && !d.exported_at && inPeriod(d, p)
