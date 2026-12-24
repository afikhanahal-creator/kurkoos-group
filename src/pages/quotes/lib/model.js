/**
 * Document types. To add invoices, receipts, work orders etc. later, add an entry here:
 * numbering, lists, filters, the editor and the exports all read from this table.
 */
export const DOC_TYPES = {
  quote: { label: 'הצעת מחיר', plural: 'הצעות מחיר', newLabel: 'הצעת מחיר חדשה', firstNumber: 1001 },
  work_account: { label: 'חשבון עבודה', plural: 'חשבונות עבודה', newLabel: 'חשבון עבודה חדש', firstNumber: 5001 },
}

export const FONTS = {
  plex: { label: 'פלקס – נקי ומודרני', family: 'IBM Plex Sans Hebrew', file: 'ibm-plex-sans-hebrew', word: 'Arial' },
  heebo: { label: 'חיבו – עגול וברור', family: 'Heebo', file: 'heebo', word: 'Arial' },
  assistant: { label: 'אסיסטנט – קליל', family: 'Assistant', file: 'assistant', word: 'Arial' },
  frank: { label: 'פרנק רוהל – קלאסי', family: 'Frank Ruhl Libre', file: 'frank-ruhl-libre', word: 'David' },
}

/* ---------- checking what is saved (the server runs these on every save) ----------
   Each check returns a clean copy with only the known fields, or throws InvalidData. */
export class InvalidData extends Error {}
const bad = () => { throw new InvalidData('חלק מהפרטים אינם תקינים.') }
const text = (max) => (v) => (typeof v === 'string' && v.length <= max ? v : bad())
const number = (min, max) => (v) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : bad())
const oneOf = (...list) => (v) => (list.includes(v) ? v : bad())
const match = (re) => (v) => (typeof v === 'string' && re.test(v) ? v : bad())
const orNull = (check) => (v) => (v === null ? null : check(v))
const list = (check, max) => (v) => (Array.isArray(v) && v.length <= max ? v.map(check) : bad())
const shape = (fields) => (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(fields).map(([k, check]) => [k, check(v[k])])) : bad())
const realDate = (v) => {
  const d = new Date(`${match(/^\d{4}-\d{2}-\d{2}$/)(v)}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : bad()
}

const checkLine = shape({
  id: match(/^.{1,40}$/),
  /** item = priced work, heading = group title, note = free text without a price */
  kind: oneOf('item', 'heading', 'note'),
  text: text(2000),
  /** null = no quantity was written; the price is then for the whole job */
  qty: orNull(number(0, 1_000_000)),
  price: orNull(number(-99_999_999, 99_999_999)),
})

/**
 * add    – VAT is added to the total
 * before – prices are before VAT; VAT is not calculated, and the document says so
 * none   – the document does not mention VAT
 */
const vatMode = oneOf('add', 'before', 'none')

export const checkName = (v) => (v === undefined ? '' : text(120)(v))

export const checkDoc = shape({
  /** What the staff call it in the lists. Not part of the printed document. */
  name: checkName,
  title: text(120),
  /** A number or a name the staff chose, in place of the running number. Empty = the running number. */
  ref: (v) => (v === undefined ? '' : text(40)(v)),
  date: realDate,
  clientName: text(160),
  clientPhone: text(40),
  projectAddress: text(240),
  subject: text(240),
  lines: list(checkLine, 400),
  vatMode,
  vatRate: number(0, 100),
  /** The VAT columns of the table (each row's VAT and its price with VAT). They show whenever VAT is added, unless this is 'off'.
   *  'before' or 'none': they were turned on from that VAT mode, and turning them off goes back to it. */
  vatColumn: (v) => (v === undefined ? null : orNull(oneOf('add', 'before', 'none', 'off'))(v)),
  notes: text(4000),
  paymentTerms: text(4000),
  showSignature: oneOf(true, false),
  /** true = only the quote itself (see asShown). Documents from before this choice are external. */
  internal: (v) => v === true,
})

const color = match(/^#[0-9a-fA-F]{6}$/)
const fileId = orNull(match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/))

export const checkBranding = shape({
  businessName: text(120),
  tagline: text(160),
  phone: text(40),
  email: text(160),
  address: text(240),
  taxId: text(40),
  footerText: text(240),
  primaryColor: color,
  accentColor: color,
  font: oneOf(...Object.keys(FONTS)),
  logoId: fileId,
  signatureId: fileId,
  stampId: fileId,
})

export const checkSettings = shape({
  branding: checkBranding,
  defaultTitle: text(120),
  paymentTerms: text(4000),
  vatMode,
  vatRate: number(0, 100),
})

/** The logo that comes with the system: a file of the site, not of the pictures bucket. */
export const BUILTIN_LOGO = '00000000-0000-4000-8000-000000000001'
export const BUILTIN_LOGO_URL = '/quotes/hyw-logo.png'

export const DEFAULT_SETTINGS = {
  branding: {
    businessName: "חאג' יחיא ואליד",
    tagline: 'תכנון וביצוע עבודות חשמל',
    phone: '052-2593675',
    email: 'waled.hajyahia@123gmail.com',
    address: '',
    taxId: '',
    footerText: '',
    primaryColor: '#16244d',
    accentColor: '#1f6aa5',
    font: 'plex',
    logoId: BUILTIN_LOGO,
    signatureId: null,
    stampId: null,
  },
  defaultTitle: 'הצעת מחיר',
  paymentTerms: '',
  vatMode: 'before',
  vatRate: 18,
}

export const GROUP_SUGGESTIONS = ['עבודות חשמל', 'הכנות לתשתיות', 'לוח חשמל', 'נקודות חשמל', 'תאורה', 'חומרים ואביזרים']

export function newId() {
  // crypto.randomUUID is missing on plain-http pages opened from a phone on the local network.
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function newLine(kind, text = '') {
  return { id: newId(), kind, text, qty: kind === 'item' ? 1 : null, price: null }
}

/**
 * One step up (-1) or down (1). A heading takes the rows under it along, past the whole neighbouring group.
 * Above it there may be rows with no heading of their own; then only the heading moves, one row at a time.
 */
export function moveLine(lines, id, by) {
  const from = lines.findIndex((l) => l.id === id)
  if (from < 0 || from + by < 0) return lines
  const groupEnd = (start) => {
    const next = lines.findIndex((l, i) => i > start && l.kind === 'heading')
    return next < 0 ? lines.length : next
  }
  if (lines[from].kind === 'heading') {
    const upper = by > 0 ? from : lines.slice(0, from).findLastIndex((l) => l.kind === 'heading')
    const lower = by > 0 ? groupEnd(from) : from
    if (lower >= lines.length) return lines
    if (upper >= 0) return [...lines.slice(0, upper), ...lines.slice(lower, groupEnd(lower)), ...lines.slice(upper, lower), ...lines.slice(groupEnd(lower))]
  }
  if (from + by >= lines.length) return lines
  const next = [...lines]
  ;[next[from], next[from + by]] = [next[from + by], next[from]]
  return next
}

/** To a place chosen by hand: before the row beforeId, or last when it is null. A heading takes the rows under it along. */
export function moveBefore(lines, id, beforeId) {
  const from = lines.findIndex((l) => l.id === id)
  if (from < 0) return lines
  let end = from + 1
  if (lines[from].kind === 'heading') while (end < lines.length && lines[end].kind !== 'heading') end++
  const to = beforeId === null ? lines.length : lines.findIndex((l) => l.id === beforeId)
  if (to < 0 || (to >= from && to <= end)) return lines
  const rest = [...lines.slice(0, from), ...lines.slice(end)]
  const at = to > from ? to - (end - from) : to
  return [...rest.slice(0, at), ...lines.slice(from, end), ...rest.slice(at)]
}

/** The number of the document as everyone sees it. The running number stays in the database, and is never used twice. */
export const docRef = (number, data) => (data.ref ?? '').trim() || String(number ?? '')
/** "מספר" is written before a number, not before a name. */
export const isNumbered = (ref) => /\d/.test(ref)
export const isHebrew = (text) => /[\u0590-\u05ff]/.test(text)

/** Prices with VAT in the rows and a total without it would contradict each other, so the column comes with VAT in the total. */
export const hasVatColumn = (data) => data.vatMode === 'add' && data.vatColumn !== 'off'
export function toggleVatColumn(data) {
  if (hasVatColumn(data)) return data.vatColumn === 'before' || data.vatColumn === 'none' ? { ...data, vatMode: data.vatColumn, vatColumn: null } : { ...data, vatColumn: 'off' }
  return data.vatMode === 'add' ? { ...data, vatColumn: null } : { ...data, vatMode: 'add', vatColumn: data.vatMode }
}

export function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
}

export function blankDoc(settings, type) {
  return {
    name: '',
    title: type === 'quote' ? settings.defaultTitle || DOC_TYPES.quote.label : DOC_TYPES[type].label,
    ref: '',
    date: todayIso(),
    clientName: '',
    clientPhone: '',
    projectAddress: '',
    subject: '',
    lines: [newLine('item')],
    vatMode: settings.vatMode,
    vatRate: settings.vatRate,
    vatColumn: null,
    notes: '',
    paymentTerms: settings.paymentTerms,
    showSignature: true,
    internal: false,
  }
}

/**
 * The document as it is shown, printed and sent. An internal one has the rows, the sums and the notes, and nothing about
 * who sends it, who gets it or which project it is. The details stay saved, and come back when it is external again.
 */
export function asShown(view) {
  if (!view.data.internal) return view
  return {
    ...view,
    data: { ...view.data, clientName: '', clientPhone: '', projectAddress: '', subject: '', paymentTerms: '', showSignature: false },
    branding: { ...view.branding, businessName: '', tagline: '', phone: '', email: '', address: '', taxId: '', footerText: '', logoId: null, signatureId: null, stampId: null },
  }
}
