// Reading an invoice that was attached to an expense in the budget: who it is from (company number, phone, mail), its number,
// date and sums. The reading itself is the finance system's (server/finance/extract.js): the small model first, and the
// stronger one only when that reading does not pass its checks.
import { Buffer } from 'node:buffer'
import { sb } from './finance/db.js'
import { env } from './finance/env.js'
import { extract, firstReadOk } from './finance/extract.js'
import { goodMail } from '../src/pages/budget/lib/contacts.js'
import { theirPhones, validVat } from '../src/pages/budget/lib/docs.js'

const KINDS = { '%PDF': 'application/pdf', '\u0089PNG': 'image/png', 'ÿØÿ': 'image/jpeg', RIFF: 'image/webp' }
const mimeOf = (buf) => Object.entries(KINDS).find(([head]) => buf.subarray(0, head.length).toString('latin1') === head)?.[1] // by the file itself, not by what was said about it
const LIMIT_MS = 52_000 // the function itself stops at 60 seconds
const day = (t) => (/^\d{4}-\d{2}-\d{2}$/.test(t ?? '') && !Number.isNaN(Date.parse(t)) ? t : '')
const number = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : null)

export class ReadError extends Error {
  constructor(status, code) {
    super(code)
    this.status = status
  }
}

/* only what the form needs, and only values that hold */
export function keep(x, { ours = [], categories = [] } = {}) {
  const vat = validVat(x.supplier_vat_id),
    phone = theirPhones(x.supplier_phone, ours),
    email = String(x.supplier_email ?? '').trim().toLowerCase()
  return {
    supplier: { name: String(x.supplier_trading_name || x.supplier_name || '').trim().slice(0, 120), vat_id: vat, phone, email: goodMail(email) ? email : '' },
    invoice_no: String(x.doc_number ?? '').trim().slice(0, 60),
    date: day(x.issue_date) || day(x.payment_date),
    due_date: day(x.due_date),
    paid_date: day(x.payment_date),
    net: number(x.amount_before_vat),
    vat: number(x.vat_amount),
    gross: number(x.total_amount),
    credit: x.doc_type === 'credit' || x.document_class === 'credit_note',
    paid: ['invoice_receipt', 'receipt', 'payment_confirmation'].includes(x.document_class),
    foreign: !!x.currency && !/^(ILS|NIS|₪)$/i.test(x.currency),
    category: categories.find((c) => c === x.category) ?? '',
    description: String(x.description ?? '').trim().slice(0, 200),
    invoice: x.is_financial_document !== false,
    unsure: ['total_amount', 'supplier_name'].some((k) => (x.field_confidence?.[k] ?? 1) < 0.7) || !!x.quality?.blurry || !!x.quality?.cropped,
  }
}

export async function readInvoice(data) {
  if (!env.anthropicKey()) throw new ReadError(503, 'off')
  if (typeof data !== 'string' || !data || data.length > 4_400_000) throw new ReadError(413, 'size')
  const buf = Buffer.from(data, 'base64'),
    mime = mimeOf(buf)
  if (!mime) throw new ReadError(415, 'type')
  const [cats, companies] = await Promise.all([sb('bud_categories?select=name&order=sort&limit=400'), sb('fin_businesses?select=phone').catch(() => [])])
  const categories = cats.map((c) => c.name),
    ask = { buf, mime, categories }
  let timer
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new ReadError(504, 'late')), LIMIT_MS)
  })
  const read = async () => {
    if (env.tiered()) {
      const first = await extract(ask, { model: env.modelFirst() }).catch((e) => {
        console.error('budget read, first', e.message)
        return null
      })
      if (first && firstReadOk(first).ok) return first
    }
    return extract(ask, { model: env.modelExtract() })
  }
  try {
    return keep(await Promise.race([read(), late]), { ours: companies.map((b) => b.phone), categories })
  } finally {
    clearTimeout(timer)
  }
}
