import { round2, splitVat, vatRateFor } from './calc.js'
import { adds, docOf, payOf, sameNo, supplierOfDoc, twins, whoIs } from './docs.js'
import { REMIND_DAYS } from './notify.js'
import { addDays } from './format.js'
import { projectOf } from './places.js'
import { sameSupplier } from './suppliers.js'

/* Taking in many documents at once: what each one says, what is wrong with it, and what it becomes.
   Nothing here writes anything. A document becomes an expense only through commitRows, after a person approved it. */
export const KIND = {
  tax_invoice: 'חשבונית מס', invoice_receipt: 'חשבונית מס/קבלה', receipt: 'קבלה', transaction_invoice: 'חשבון עסקה', credit_note: 'חשבונית זיכוי', supplier_bill: 'דרישת תשלום', payment_confirmation: 'אישור תשלום',
  quote: 'הצעת מחיר', purchase_order: 'הזמנה', contract: 'חוזה', legal: 'מכתב', marketing: 'פרסום', correspondence: 'מכתב', bank_statement: 'דף חשבון', personal: 'מסמך אישי', other: 'מסמך אחר',
}
/* papers that say "this was paid": they often follow an invoice that is already recorded, under another number */
const PROOF = new Set(['receipt', 'payment_confirmation'])
const NOBODY = { name: '', vat_id: '', phone: '', email: '', address: '' }

/* pages with "continues" and "blank" -> the documents, each a list of pages. A file never continues the file before it,
   except photos, where every page is a file of its own */
export function groupPages(pages) {
  const out = []
  for (const p of pages) {
    if (p.blank) continue
    if (p.continues && !p.first && out.length) out.at(-1).push(p)
    else out.push([p])
  }
  return out
}
/* windows of pages to ask about; each one starts with the last page of the window before it */
export function windows(n, size) {
  const out = []
  for (let from = 0; from < n; from += size - 1) {
    out.push([from, Math.min(n, from + size)])
    if (from + size >= n) break
  }
  return out
}
export const pagesText = (pages) => (!pages?.length ? '' : pages.length === 1 ? `עמוד ${pages[0]}` : `עמודים ${pages[0]}-${pages.at(-1)}`)

/* the VAT percent of two sums. What is close to the rate of the law is that rate; anything else stays as it is */
export function rateOf(net, vat) {
  if (!net || !vat) return 0
  const r = Math.abs(vat / net) * 100,
    known = [17, 18].find((k) => Math.abs(r - k) <= 0.6)
  return known ?? Math.min(100, round2(r))
}
/* what was printed -> three sums that add up. guess says what was not printed */
export function sumsOf(r, date) {
  const s = (n) => (n == null ? null : round2((r.credit ? -1 : 1) * Math.abs(n)))
  const gross = s(r.gross),
    vat = s(r.vat),
    net = s(r.net)
  if (r.foreign || (gross == null && net == null)) return { net: null, vat: null, gross: null, vat_rate: 0, guess: '' }
  if (gross != null && vat != null) return { net: round2(gross - vat), vat, gross, vat_rate: rateOf(gross - vat, vat), guess: '' }
  if (gross != null && net != null) return { net, vat: round2(gross - net), gross, vat_rate: rateOf(net, gross - net), guess: '' }
  if (gross != null) return { ...splitVat(gross, 'incl', vatRateFor(date)), guess: 'vat' }
  if (vat != null) return { net, vat, gross: round2(net + vat), vat_rate: rateOf(net, vat), guess: '' }
  return { ...splitVat(net, 'excl', vatRateFor(date)), guess: 'vat' }
}

/* the category: what was read on the paper when it is clear there, else what this supplier is always recorded under, else the best guess,
   which a person looks at. Never a new one, and empty when there is nothing to go by */
function categoryOf(r, who, db) {
  const of = (name) => db.bud_categories.find((c) => c.name === name)?.id ?? null,
    read = of(r.category)
  if (read && r.category_sure) return { id: read, sure: true }
  const used = new Set(db.bud_expenses.filter((e) => who && who !== 'new' && e.supplier_id === who && e.approval !== 'cancelled').map((e) => e.category_id))
  if (used.size === 1) return { id: [...used][0], sure: true }
  return { id: read, sure: read !== null && r.category_sure !== false, other: of(r.category_2) }
}

/* a document as it would be recorded: what was read, and over it what a person corrected */
export function draftOf(doc, db, today, { project = '', memory } = {}) {
  const r = doc.reading ?? {},
    e = doc.edits ?? {},
    from = { ...NOBODY, ...r.supplier, ...e.from },
    w = whoIs(from, db.bud_suppliers),
    here = (id) => id === 'new' || db.bud_suppliers.some((s) => s.id === id),
    who = e.who && here(e.who) ? e.who : (w.id ?? (w.near.length || !w.fresh ? null : 'new')),
    date = e.date ?? r.date ?? '',
    sums = e.net != null ? { net: e.net, vat: e.vat, gross: e.gross, vat_rate: rateOf(e.net, e.vat), guess: '' } : sumsOf(r, date || today)
  const pay = payOf({ paid: r.paid, paid_date: r.paid_date, due_date: r.due_date, date }, today)
  const kind = categoryOf(r, who, db)
  const guess = projectOf(r, who, db, memory),
    real = (id) => (db.bud_projects.some((p) => p.id === id) ? id : null)
  return {
    from,
    who,
    home: guess,
    project_id: real(e.project) ?? real(project) ?? (guess?.sure ? guess.id : null), // a person, the choice for the whole scan, the paper
    near: w.near,
    category_id: e.category_id !== undefined ? e.category_id : kind.id,
    kinds: e.category_id === undefined && kind.id && !kind.sure ? [kind.id, kind.other].filter(Boolean) : null, // a guess, and the next best one
    invoice_no: e.invoice_no ?? r.invoice_no ?? '',
    date,
    due_date: e.due_date ?? pay.due_date,
    paid: e.paid ?? pay.paid,
    paid_date: e.paid_date || pay.paid_date || (date && date < today ? date : today),
    notes: e.notes ?? r.description ?? '',
    kind: r.kind ?? '',
    pay_method: r.pay_method ?? '',
    terms: !e.due_date && r.terms && pay.due_date ? r.terms : '',
    ...sums,
  }
}

const sameFrom = (a, b) => (a.who && a.who !== 'new' && a.who === b.who) || ((a.who ?? 'new') === 'new' && (b.who ?? 'new') === 'new' && sameSupplier(a.from, b.from))
const daysApart = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : Infinity)

/* every document of one intake with what there is to say about it.
   needs   cannot be recorded without it
   cares   can be, after a person looked
   dup     looks like something that is here already; a person says whether it is another expense
   level   ok | care | bad | busy, and done / joined / skip for what was already handled */
export function review(docs, db, today, { hashes = new Map(), project = '', memory } = {}) {
  const rows = []
  for (const doc of [...docs].sort((a, b) => a.sort - b.sort)) {
    const d = draftOf(doc, db, today, { project, memory }),
      r = doc.reading,
      e = doc.edits ?? {},
      row = { doc, d, needs: [], cares: [], dup: null, level: 'busy' }
    rows.push(row)
    if (doc.state === 'done' || doc.state === 'joined' || e.skip) {
      row.level = doc.state === 'read' || doc.state === 'failed' || doc.state === 'waiting' ? 'skip' : doc.state
      continue
    }
    if (doc.state === 'waiting') continue
    if (doc.state === 'failed') row.needs.push('read')
    else {
      if (r?.foreign && e.net == null) row.needs.push('foreign')
      else if (!d.gross) row.needs.push('amount')
      if (!d.date) row.needs.push('date')
      if (!d.who) row.needs.push(d.near.length ? 'who' : 'supplier')
      if (!d.category_id) row.needs.push('category')
      else if (d.kinds) row.cares.push('kind')
      if (!d.project_id) row.needs.push('project')
      else if (d.home?.sure && d.home.id !== d.project_id && e.project !== d.project_id) row.cares.push('place') // the paper names another project
      const touched = e.net != null
      if (r && !r.invoice) row.cares.push('paper')
      if (r?.missing_pages) row.cares.push('pages')
      if (!touched && r?.gross != null && r.net != null && r.vat != null && Math.abs(Math.abs(r.net) + Math.abs(r.vat) - Math.abs(r.gross)) > 1) row.cares.push('sum')
      if (d.guess) row.cares.push('vat')
      else if (d.vat_rate && d.date && ![vatRateFor(d.date)].includes(d.vat_rate)) row.cares.push('rate')
      if (!d.invoice_no && !PROOF.has(d.kind)) row.cares.push('number')
      if (d.date && (d.date > addDays(today, 3) || d.date < addDays(today, -365 * 7))) row.cares.push('when')
      if (r?.unsure || r?.unclear?.length) row.cares.push('unclear')
    }
    row.dup = e.alone ? null : doubleOf(row, rows, db, hashes)
    if (e.checked) row.cares = []
    row.level = doc.state === 'failed' || row.dup ? 'bad' : row.needs.length || row.cares.length ? 'care' : 'ok'
  }
  return rows
}
function doubleOf({ doc, d }, rows, db, hashes) {
  const scanned = doc.hash && hashes.get(doc.hash)
  if (scanned) {
    const e = db.bud_expenses.find((x) => x.id === scanned)
    if (e) return { why: 'file', e }
  }
  const proof = PROOF.has(d.kind),
    ask = { invoice_no: d.invoice_no, gross: d.gross, date: d.date }
  if (d.who && d.who !== 'new') {
    // a receipt has a number of its own, and comes weeks after the invoice that it pays
    const [t] = twins({ supplier_id: d.who, ...ask, ...(proof && { invoice_no: '' }) }, db.bud_expenses, { except: doc.id, days: proof ? 120 : 10 })
    if (t) return { why: t.number ? 'number' : proof ? 'proof' : 'sum', e: t.e }
  }
  for (const o of rows) {
    if (o.doc === doc || !['read', 'done'].includes(o.doc.state) || o.doc.edits?.skip || !sameFrom(o.d, d)) continue
    const number = sameNo(o.d.invoice_no, d.invoice_no),
      paper = proof !== PROOF.has(o.d.kind)
    if (number) return { why: 'number', row: o }
    if (d.gross && Math.abs(o.d.gross - d.gross) <= 1 && daysApart(o.d.date, d.date) <= (paper ? 120 : 3) && (paper || !o.d.invoice_no || !d.invoice_no)) return { why: paper ? 'proof' : 'sum', row: o }
  }
  return null
}

export const SAY = {
  read: 'המסמך לא נקרא',
  foreign: 'מטבע זר, חסר סכום בשקלים',
  amount: 'חסר סכום',
  date: 'חסר תאריך',
  who: 'מי הספק?',
  supplier: 'חסר שם ספק',
  category: 'חסרה קטגוריה',
  kind: 'הקטגוריה היא הצעה',
  project: 'לאיזה פרויקט?',
  place: 'במסמך כתוב פרויקט אחר',
  paper: 'לא נראה כמו חשבונית',
  pages: 'אולי חסר עמוד',
  sum: 'הסכומים לא מסתדרים',
  vat: 'המע״מ לא כתוב וחושב לבד',
  rate: 'שיעור מע״מ לא רגיל',
  number: 'חסר מספר חשבונית',
  when: 'תאריך לא סביר',
  unclear: 'לא לגמרי קריא',
}
export const DUP = { file: 'העמוד הזה כבר נקלט', number: 'מספר החשבונית כבר רשום', proof: 'נראה כמו תשלום של חשבונית רשומה', sum: 'אותו ספק ואותו סכום' }

export const totals = (rows) => ['net', 'vat', 'gross'].reduce((o, k) => ({ ...o, [k]: round2(rows.reduce((s, r) => s + (r.d[k] ?? 0), 0)) }), {})

export const paidBy = (d, pay) => (pay === 'doc' ? d.paid : pay === 'paid')

/* by project, in the order they appear */
export const byProject = (rows) => [...rows.reduce((m, r) => m.set(r.d.project_id, [...(m.get(r.d.project_id) ?? []), r]), new Map())]

/* the approved documents -> what is written: the new suppliers (one each, however many papers they have here), the details
   that are missing on suppliers that are here, and one expense for every document */
export function commitRows(rows, { db, pay = 'doc', today, now, make, books = [], used = new Set() }) {
  const suppliers = [],
    fills = new Map(),
    names = new Set(db.bud_suppliers.map((s) => s.name)),
    taken = new Set(used)
  const ownerOf = ({ from, who }) => {
    if (who !== 'new') {
      const s = db.bud_suppliers.find((x) => x.id === who),
        c = adds(from, { ...s, ...fills.get(who) })
      if (Object.keys(c).length) fills.set(who, { ...fills.get(who), ...c })
      return who
    }
    const had = suppliers.find((s) => sameSupplier(s, from) && !(s.vat_id && from.vat_id && s.vat_id !== from.vat_id))
    if (had) {
      for (const k of ['vat_id', 'phone', 'email']) had[k] ||= from[k]
      return had.id
    }
    let name = from.name
    for (let n = 2; names.has(name); n++) name = `${from.name} (${n === 2 && from.vat_id ? from.vat_id : n})`
    names.add(name)
    const s = { id: make(), name, phone: from.phone, email: from.email, vat_id: from.vat_id, notes: from.address ? `כתובת: ${from.address}` : '', trade: '', fin_supplier_id: null, created_at: now }
    suppliers.push(s)
    return s.id
  }
  const expenses = rows.map(({ doc, d }) => {
    const r = doc.reading ?? {},
      supplier_id = ownerOf(d),
      paid = paidBy(d, pay)
    const book = books.map(docOf).find((b) => !taken.has(b.id) && sameNo(b.invoice_no, d.invoice_no) && Math.abs(b.gross - d.gross) <= 1 && supplierOfDoc(b, [...db.bud_suppliers, ...suppliers])?.id === supplier_id)
    if (book) taken.add(book.id)
    return {
      id: doc.id,
      project_id: d.project_id,
      category_id: d.category_id,
      unit_id: null,
      supplier_id,
      net: d.net,
      vat: d.vat,
      gross: d.gross,
      vat_rate: d.vat_rate,
      date: d.date,
      due_date: d.due_date || null,
      status: paid ? 'paid' : 'pending',
      paid_date: paid ? d.paid_date : null,
      notes: [d.notes, r.order_no && `הזמנה ${r.order_no}`, r.withheld && `ניכוי מס במקור ${r.withheld} ₪`].filter(Boolean).join('. '),
      doc_path: doc.doc_path,
      doc_url: '',
      wa_remind: !paid && d.due_date >= today, // like an expense that is typed by hand
      remind_days: REMIND_DAYS,
      split_group: null,
      series_group: null,
      fin_document_id: book?.id ?? null,
      legacy_id: null,
      created_at: now,
      approval: 'approved',
      invoice_no: d.invoice_no,
      pay_method: paid ? d.pay_method : '',
      line_id: null,
      merged_from: null,
    }
  })
  return { suppliers, fills: [...fills], expenses }
}
