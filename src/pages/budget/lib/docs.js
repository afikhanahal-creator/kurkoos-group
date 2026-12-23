import { phoneKey, phonesOf } from './contacts.js'
import { maybeSame, missingDetails, sameSupplier } from './suppliers.js'

/* Documents and expenses: which invoice belongs to which expense that is already here, so that nothing is entered twice. */
const DAY = 864e5
const plainNo = (t) => String(t ?? '').replace(/[^\p{L}\p{N}]+/gu, '').replace(/^0+/, '').toLowerCase()
export const sameNo = (a, b) => !!plainNo(a) && plainNo(a) === plainNo(b)
const otherNo = (a, b) => !!plainNo(a) && !!plainNo(b) && plainNo(a) !== plainNo(b)
const apart = (e, date) => (date ? Math.min(...[e.date, e.due_date, e.paid_date].filter(Boolean).map((d) => Math.abs(Date.parse(d) - Date.parse(date)) / DAY)) : Infinity)
const live = (e) => e.approval !== 'cancelled'

/* expenses that may be the same as this one: the same number of the same supplier, or the same sum within `days`. The closest first */
export function twins({ supplier_id, invoice_no, gross, date }, expenses, { except, days = 10 } = {}) {
  if (!supplier_id) return []
  return expenses
    .filter((e) => e.id !== except && e.supplier_id === supplier_id && live(e))
    .map((e) => ({ e, number: sameNo(e.invoice_no, invoice_no), far: apart(e, date) }))
    .filter(({ e, number, far }) => number || (!!gross && Math.abs(e.gross - gross) <= 1 && far <= days && !otherNo(e.invoice_no, invoice_no)))
    .sort((a, b) => b.number - a.number || a.far - b.far)
}

/* when the money leaves, as the document says it. A printed payment day that passed means paid on that day;
   one that is still ahead (a postdated cheque, a transfer that was ordered) is the day to expect it */
/* "שוטף + 30" -> the day to pay: the end of the month of the document, and the days after it. "30 יום" counts from the document itself */
export function dueBy(terms, date) {
  const t = String(terms ?? '').replace(/["'׳״]/g, '')
  if (!date || !t) return ''
  const days = Number(/\d{1,3}/.exec(t)?.[0] ?? 0),
    end = /שוטף|ש\s*\+/.test(t)
  if (days > 180 || (!end && !/\d\s*(יום|ימים|ימי)/.test(t))) return ''
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, end ? m : m - 1, (end ? 0 : d) + days)).toISOString().slice(0, 10)
}
/* how it was paid, in the words of the expense form */
export const METHODS = ['העברה בנקאית', 'צ׳ק', 'כרטיס אשראי', 'הוראת קבע', 'מזומן']
export function methodOf(t) {
  const s = String(t ?? '').replace(/["'׳״]/g, '')
  return [[/קבע/, 3], [/אשראי|ויזה|מסטרקארד|ישראכרט|credit|visa/i, 2], [/העברה|bank/i, 0], [/צק|שיק|המחאה/, 1], [/מזומן|cash/i, 4]].filter(([re]) => re.test(s)).map(([, i]) => METHODS[i])[0] ?? ''
}
export function payOf({ paid, paid_date, due_date, date }, today) {
  if (paid_date && paid_date > today) return { paid: false, paid_date: '', due_date: paid_date }
  if (paid_date) return { paid: true, paid_date, due_date: due_date || '' }
  return paid ? { paid: true, paid_date: date && date < today ? date : today, due_date: due_date || '' } : { paid: false, paid_date: '', due_date: due_date || '' }
}
/* the same, for an expense that is here and the document was put on it. What a person wrote is not changed, and one part of an expense is not the whole payment */
export function payChange(e, pay) {
  if (!pay || e.split_group || e.status !== 'pending' || e.approval === 'cancelled') return {}
  if (pay.paid) return { status: 'paid', paid_date: pay.paid_date, approval: 'approved' }
  return !e.due_date && pay.due_date ? { due_date: pay.due_date } : {}
}

/* a document of the finance system, in the words of the budget */
export function docOf(d) {
  const sign = d.doc_type === 'credit' ? -1 : 1
  return { id: d.id, supplier: { name: d.supplier_name ?? '', vat_id: d.supplier_vat_id ?? '' }, fin_supplier_id: d.supplier_id ?? null, invoice_no: d.doc_number ?? '', date: d.issue_date ?? d.payment_date ?? '', gross: sign * Math.abs(d.total_amount ?? 0), waiting: d.status === 'review', due_date: d.due_date ?? '', paid_date: d.payment_date ?? '' }
}
export const supplierOfDoc = (d, suppliers) => suppliers.find((s) => d.fin_supplier_id && s.fin_supplier_id === d.fin_supplier_id) ?? suppliers.find((s) => sameSupplier(s, d.supplier))

/* documents of the finance system -> the expenses here that they belong to, each document and each expense once.
   Only the same supplier with the same sum: a number that repeats with another sum is not certain enough */
export function matchDocs(docs, expenses, suppliers, used, skip = new Set()) {
  const pairs = []
  for (const raw of docs) {
    if (used.has(raw.id) || raw.duplicate_of) continue
    const d = docOf(raw),
      s = d.gross && supplierOfDoc(d, suppliers)
    if (!s) continue
    for (const t of twins({ supplier_id: s.id, invoice_no: d.invoice_no, gross: d.gross, date: d.date }, expenses, { days: 45 }))
      if (!t.e.fin_document_id && !t.e.split_group && Math.abs(t.e.gross - d.gross) <= 1 && !skip.has(tagKey(d, t.e))) pairs.push({ d, s, ...t })
  }
  const doc = new Set(),
    exp = new Set()
  return pairs
    .sort((a, b) => b.number - a.number || a.far - b.far)
    .filter(({ d, e }) => !doc.has(d.id) && !exp.has(e.id) && doc.add(d.id) && exp.add(e.id))
}
export const tagKey = (d, e) => `tag:${d.id}:${e.id}`
/* what is written on the expense when a document is tagged. A number that is there stays */
export const tagChange = ({ d, e }, today) => ({ ...payChange(e, payOf(d, today)), fin_document_id: d.id, ...(!e.invoice_no && d.invoice_no && { invoice_no: d.invoice_no }) })

/* who the document is from: somebody here for certain, maybe somebody here, or new */
export function whoIs(from, suppliers) {
  if (!from?.name && !from?.vat_id) return { id: null, near: [], fresh: false }
  const sure = suppliers.find((s) => sameSupplier(s, from) && !differs(s, from))
  if (sure) return { id: sure.id, near: [], fresh: false }
  const near = suppliers.filter((s) => maybeSame(s, from))
  return { id: null, near, fresh: !!from.name }
}
const digits = (t) => String(t ?? '').replace(/\D/g, '').replace(/^0+/, '')
const differs = (a, b) => !!digits(a.vat_id) && !!digits(b.vat_id) && digits(a.vat_id) !== digits(b.vat_id)
/* what the document adds to a supplier that is here. Of another company: nothing */
export const adds = (from, s) => (differs(from, s) ? {} : missingDetails({ ...from, trade: '', notes: '' }, s, false))

/* the reading of a document -> the fields of the form */
export function formOf(r) {
  const credit = r.credit ? -1 : 1,
    gross = r.gross == null ? null : credit * Math.abs(r.gross),
    vat = r.vat == null ? null : credit * Math.abs(r.vat),
    net = r.net == null ? null : credit * Math.abs(r.net)
  const round = (n) => String(Math.round(n * 100) / 100)
  if (gross == null && net == null) return {}
  if (gross != null && vat) return { mode: 'excl', amount: round(gross - vat), gross }
  if (gross != null && vat === 0) return { mode: 'exempt', amount: round(gross), gross }
  return gross != null ? { mode: 'incl', amount: round(gross), gross } : { mode: 'excl', amount: round(net) }
}

/* ---------- what the server keeps of a reading: only what can be trusted ---------- */
/* the check digit of an Israeli company number or id */
export function validVat(t) {
  const s = String(t ?? '').replace(/\D/g, '').padStart(9, '0')
  if (s.length !== 9 || /^0+$/.test(s)) return ''
  const sum = [...s].reduce((n, c, i) => {
    const d = Number(c) * ((i % 2) + 1)
    return n + (d > 9 ? d - 9 : d)
  }, 0)
  return sum % 10 ? '' : s
}
/* the phones that are theirs: our own number is printed on invoices that we get, as the customer's */
export function theirPhones(t, ours = []) {
  const mine = new Set(ours.flatMap((p) => phonesOf(p).map(phoneKey)))
  return phonesOf(t).filter((p) => !mine.has(phoneKey(p))).join(', ')
}
