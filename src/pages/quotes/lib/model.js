import { z } from 'zod'
import { ruleOn } from '../../finance/taxRules.js'

/**
 * Document types. To add invoices, receipts, work orders etc. later, add an entry here:
 * numbering, lists, filters, the editor and the exports all read from this table.
 */
export const DOC_TYPES = {
  quote: { label: 'הצעת מחיר', plural: 'הצעות מחיר', newLabel: 'הצעת מחיר חדשה', firstNumber: 1001 },
  work_account: { label: 'חשבון עבודה', plural: 'חשבונות עבודה', newLabel: 'חשבון עבודה חדש', firstNumber: 5001 },
}
export const docTypeSchema = z.enum(Object.keys(DOC_TYPES))

export const FONTS = {
  plex: { label: 'פלקס – נקי ומודרני', family: 'IBM Plex Sans Hebrew', file: 'ibm-plex-sans-hebrew', word: 'Arial' },
  heebo: { label: 'חיבו – עגול וברור', family: 'Heebo', file: 'heebo', word: 'Arial' },
  assistant: { label: 'אסיסטנט – קליל', family: 'Assistant', file: 'assistant', word: 'Arial' },
  frank: { label: 'פרנק רוהל – קלאסי', family: 'Frank Ruhl Libre', file: 'frank-ruhl-libre', word: 'David' },
}

const text = (max) => z.string().max(max)
const money = z.number().finite().min(-99_999_999).max(99_999_999)

export const lineSchema = z.object({
  id: z.string().min(1).max(40),
  /** item = priced work, heading = group title, note = free text without a price */
  kind: z.enum(['item', 'heading', 'note']),
  text: text(2000),
  /** null = no quantity was written; the price is then for the whole job */
  qty: z.number().finite().min(0).max(1_000_000).nullable(),
  price: money.nullable(),
})

/**
 * add    – VAT is added to the total
 * before – prices are before VAT; VAT is not calculated, and the document says so
 * none   – the document does not mention VAT
 */
export const vatModeSchema = z.enum(['add', 'before', 'none'])

export const docDataSchema = z.object({
  title: text(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  clientName: text(160),
  clientPhone: text(40),
  projectAddress: text(240),
  subject: text(240),
  lines: z.array(lineSchema).max(400),
  vatMode: vatModeSchema,
  vatRate: z.number().min(0).max(100),
  notes: text(4000),
  paymentTerms: text(4000),
  showSignature: z.boolean(),
})

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const fileId = z.string().uuid().nullable()

export const brandingSchema = z.object({
  businessName: text(120),
  tagline: text(160),
  phone: text(40),
  email: text(160),
  address: text(240),
  taxId: text(40),
  /** what the letterhead calls the registration number: a company (ח.פ.) or a licensed dealer (עוסק מורשה) */
  taxLabel: z.enum(['ח.פ.', 'עוסק מורשה']).catch('ח.פ.'),
  footerText: text(240),
  primaryColor: color,
  accentColor: color,
  font: z.enum(Object.keys(FONTS)),
  logoId: fileId,
  signatureId: fileId,
  stampId: fileId,
})

export const settingsSchema = z.object({
  branding: brandingSchema,
  defaultTitle: text(120),
  paymentTerms: text(4000),
  vatMode: vatModeSchema,
  vatRate: z.number().min(0).max(100),
})

/**
 * The VAT rate in force on a day, in percent. It comes from the one table of tax rules (src/pages/finance/taxRules.js,
 * dated versions with a source), never from a number typed here: CLAUDE.md, "Tax rules".
 */
export function legalVatRate(day) {
  const v = ruleOn('vat_rate', day)
  return v ? Math.round(v.value * 10000) / 100 : 18
}

/** Kurkoos Group's details. Every one of them can be changed in the settings screen. */
export const DEFAULT_SETTINGS = {
  branding: {
    businessName: 'קבוצת קורקוס',
    tagline: 'יזמות, בנייה, פיקוח ותיווך נדל״ן',
    phone: '055-981-1814',
    email: 'kurkoosgroup.sales@gmail.com',
    address: '',
    taxId: '',
    taxLabel: 'ח.פ.',
    footerText: '',
    primaryColor: '#07293a',
    accentColor: '#105572',
    font: 'heebo',
    logoId: null,
    signatureId: null,
    stampId: null,
  },
  defaultTitle: 'הצעת מחיר',
  paymentTerms: '',
  vatMode: 'add',
  vatRate: legalVatRate(),
}

export const GROUP_SUGGESTIONS = [
  'עבודות שלד',
  'עבודות עפר ופיתוח',
  'איטום',
  'עבודות חשמל',
  'אינסטלציה',
  'טיח וגבס',
  'ריצוף וחיפוי',
  'עבודות גמר',
  'חומרים',
  'פיקוח וניהול',
]

export function newId() {
  // crypto.randomUUID is missing on plain-http pages opened from a phone on the local network.
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function newLine(kind, text = '') {
  return { id: newId(), kind, text, qty: kind === 'item' ? 1 : null, price: null }
}

export function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
}

export function blankDoc(settings, type) {
  return {
    title: type === 'quote' ? settings.defaultTitle || DOC_TYPES.quote.label : DOC_TYPES[type].label,
    date: todayIso(),
    clientName: '',
    clientPhone: '',
    projectAddress: '',
    subject: '',
    lines: [newLine('item')],
    vatMode: settings.vatMode,
    vatRate: legalVatRate(todayIso()),
    notes: '',
    paymentTerms: settings.paymentTerms,
    showSignature: true,
  }
}
