import { applySync, maybeSame, planSync, supplierKey } from './suppliers.js'

/* How to reach a supplier, from everything the finance system knows: the supplier's card, then the approved invoices
   (the phone and mail printed on them), and for our own companies the company's card. */
const digits = (t) => String(t ?? '').replace(/\D/g, '')
const idOf = (t) => digits(t).replace(/^0+/, '')
/* 03-1234567, +972 3 1234567 and 031234567 are one number */
export const phoneKey = (p) => digits(String(p).replace(/^\s*(\+|00)?972[-\s]?/, '')).replace(/^0+/, '')
export const phonesOf = (t) =>
  String(t ?? '')
    .split(/[,;/|\n]+/)
    .map((p) => p.trim())
    .filter((p) => digits(p).length >= 8 || /^\*\d{3,5}$/.test(p))
export const isMobile = (p) => /^5\d{8}$/.test(phoneKey(p))
export const telHref = (p) => `tel:${String(p).replace(/[^\d+*]/g, '')}`

const NOT_THEIRS = /(invoice-one|greeninvoice|morning\.co|icount|rivhit|ezcount|sumit|payper|hashavshevet|priority|docusign|paypal)/i // the service that sent the invoice, not the supplier
export const goodMail = (m) => /^\S+@\S+\.\S+$/.test(m) && !/^(no-?reply|donotreply|mailer-daemon)/i.test(m) && !NOT_THEIRS.test(m.split('@')[1])

/* the one that repeats most comes first, and between equals the latest */
function ranked(docs, read, key) {
  const m = new Map()
  for (const d of docs)
    for (const x of read(d)) {
      const k = key(x),
        had = m.get(k) ?? { x, n: 0, at: '' }
      m.set(k, { x: had.x, n: had.n + 1, at: had.at > (d.date ?? '') ? had.at : (d.date ?? '') })
    }
  return [...m.values()].sort((a, b) => b.n - a.n || b.at.localeCompare(a.at)).map((v) => v.x)
}

/* suppliers: fin_suppliers, docs: approved documents {supplier_id, supplier_name, supplier_vat_id, phone, mail, date}, companies: fin_businesses.
   list   every supplier of the finance system with the best phone and mail, and `more`: other numbers on its invoices
   extra  who is on an invoice but has no card there */
export function directory(suppliers, docs = [], companies = []) {
  const ours = new Set(companies.flatMap((b) => phonesOf(b.phone).map(phoneKey))),
    company = (s) => companies.find((b) => idOf(b.vat_id) && idOf(b.vat_id) === idOf(s.vat_number || s.vat_id))
  const known = new Set(suppliers.map((s) => s.id)),
    byId = new Map(),
    loose = new Map()
  const vats = new Map(suppliers.map((s) => [idOf(s.vat_number || s.vat_id), s.id]))
  for (const d of docs) {
    const id = known.has(d.supplier_id) ? d.supplier_id : vats.get(idOf(d.supplier_vat_id) || '-')
    const [m, k] = id ? [byId, id] : [loose, idOf(d.supplier_vat_id) || supplierKey(d.supplier_name)]
    if (k) m.set(k, [...(m.get(k) ?? []), d])
  }
  const reach = (s, mine) => {
    const b = company(s),
      fits = (p) => !!b || !ours.has(phoneKey(p)) // our own phone on somebody's invoice is the customer's, not theirs
    const card = phonesOf(s.phone).filter(fits),
      seen = ranked(mine, (d) => phonesOf(d.phone).filter(fits), phoneKey),
      all = [...card, ...seen, ...phonesOf(b?.phone)].filter((p, i, l) => l.findIndex((x) => phoneKey(x) === phoneKey(p)) === i)
    const phone = card.length ? card.join(', ') : (all[0] ?? ''),
      main = new Set(phonesOf(phone).map(phoneKey))
    return {
      phone,
      more: all.filter((p) => !main.has(phoneKey(p))),
      email: s.email || ranked(mine, (d) => [String(d.mail ?? '').trim().toLowerCase()].filter(goodMail), (x) => x)[0] || b?.email || '',
    }
  }
  return {
    list: suppliers.map((s) => ({ ...s, ...reach(s, byId.get(s.id) ?? []), paid: (byId.get(s.id) ?? []).length, bills: (byId.get(s.id) ?? []).map((d) => ({ date: d.date, pay: d.pay, total: Number(d.total) })).filter((b) => b.total > 0) })),
    extra: [...loose.values()].map((mine) => {
      const s = { id: null, name: mine[0].supplier_name ?? '', vat_id: mine.find((d) => d.supplier_vat_id)?.supplier_vat_id ?? '' }
      return { ...s, ...reach(s, mine) }
    }),
  }
}

/* everyone the import can bring: the cards, and who is only on an approved invoice. Those have no card to stay connected to */
export const importable = ({ list, extra }) => [...list, ...extra.filter((x) => x.name?.trim()).map((x) => ({ ...x, id: `doc:${idOf(x.vat_id) || supplierKey(x.name)}`, loose: true, paid: 1 }))]

/* The suppliers that enter by themselves: the card was approved in the finance system, or one of its invoices was.
   Only who is certainly new. A name that looks like someone who is here waits for a person, and so does a card nobody approved yet.
   skip: what a person answered before (not this one, deleted here) */
export function autoAdd(dir, ours, skip, make) {
  const sure = importable(dir).filter((f) => f.loose || f.status === 'active' || f.paid > 0),
    plan = planSync(sure, ours, { skip }),
    fresh = plan.fresh.filter((f) => !skip.has(f.id))
  return { ids: fresh.map((f) => f.id), rows: applySync({ ...plan, fresh, ask: [], link: [] }, ours, { make }).rows }
}

/* the record of a supplier in the finance system: the connection, the company number, or exactly the same name when only one has it */
export function bookOf(s, { list, extra }) {
  const linked = s.fin_supplier_id && list.find((f) => f.id === s.fin_supplier_id)
  if (linked) return linked
  const all = [...list, ...extra],
    vat = idOf(s.vat_id),
    vatOf = (f) => idOf(f.vat_number || f.vat_id)
  const byVat = vat && all.find((f) => vatOf(f) === vat)
  if (byVat) return byVat
  const key = supplierKey(s.name),
    named = key ? all.filter((f) => supplierKey(f.name) === key && !(vat && vatOf(f))) : []
  return new Set(named.map((f) => vatOf(f) || f.id || 'x')).size === 1 ? named[0] : undefined
}

/* A similar name alone is not enough to say two records are one supplier. An invoice is: the card there has an invoice of the same day
   and the same sum as an expense of this supplier here. Only when one card fits, and no other supplier here fits that card. */
const paidBy = (e, b) => Math.abs(Number(e.gross) - b.total) <= 1 && [e.date, e.paid_date].some((d) => d && (d === b.date || d === b.pay))
function proven(s, dir, ours, spent) {
  if (s.fin_supplier_id || !spent.length) return undefined
  const held = new Set(ours.map((o) => o.fin_supplier_id).filter(Boolean)),
    vatOf = (f) => idOf(f.vat_number || f.vat_id),
    shown = (o, f) => spent.some((e) => e.supplier_id === o.id && (f.bills ?? []).some((b) => paidBy(e, b))),
    fits = (o, f) => !o.fin_supplier_id && maybeSame(o, f) && !(idOf(o.vat_id) && vatOf(f) && idOf(o.vat_id) !== vatOf(f)) && shown(o, f)
  const hits = dir.list.filter((f) => f.id && !held.has(f.id) && fits(s, f))
  return hits.length === 1 && !ours.some((o) => o.id !== s.id && fits(o, hits[0])) ? hits[0] : undefined
}

/* what is missing here and is known there. Nothing that is written here is ever replaced.
   done: "fill:<supplier>:<field>" that was filled before, so what a person emptied stays empty */
export function fillPlan(dir, ours, done = new Set(), spent = []) {
  const taken = new Set(ours.map((s) => s.fin_supplier_id).filter(Boolean)),
    out = []
  for (const s of ours) {
    const f = bookOf(s, dir) ?? proven(s, dir, ours, spent)
    if (!f) continue
    const c = {}
    for (const [k, v] of [['phone', f.phone], ['email', f.email], ['vat_id', f.vat_number || f.vat_id]]) if (!s[k] && v && !done.has(fillKey(s, k))) c[k] = v
    if (f.id && !s.fin_supplier_id && !taken.has(f.id) && !done.has(fillKey(s, 'fin_supplier_id'))) {
      c.fin_supplier_id = f.id
      taken.add(f.id)
    }
    if (Object.keys(c).length) out.push({ s, c })
  }
  return out
}
export const fillKey = (s, k) => `fill:${s.id}:${k}`

/* same: the phone here is the one in the books. other: the books have another one, and a person decides */
export function checkPhone(s, f) {
  if (!f?.phone || !s.phone) return null
  const mine = new Set(phonesOf(s.phone).map(phoneKey))
  return phonesOf(f.phone).some((p) => mine.has(phoneKey(p))) ? { same: true } : { other: f.phone }
}
