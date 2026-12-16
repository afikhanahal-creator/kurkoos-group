/* the same rule as fin_norm() in supabase/finance.sql: company endings, brackets, spaces and punctuation do not make another supplier */
export const supplierKey = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/בע["״'׳]{0,2}מ|ושות[׳']?|ש\.ת\.פ|\(\d+\)/g, ' ')
    .replace(/(^|[^\p{L}\p{N}])(ltd|inc|llc|limited|co)\.?(?=$|[^\p{L}\p{N}])/gu, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
const digits = (t) => String(t ?? '').replace(/\D/g, '').replace(/^0+/, '')
const COMMON = new Set(['חברת', 'חברה', 'קבוצת', 'שירותי', 'שירותים', 'עבודות', 'הנדסה', 'הנדסת', 'פתרונות', 'לבניין', 'בניין', 'בנין', 'והשקעות', 'משרד', 'the', 'group'])
const words = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/בע["״'׳]{0,2}מ/g, ' ')
    .split(/[^\p{L}\p{N}.]+/u)
    .map((w) => w.replace(/\./g, '').replace(/^ה(?=\p{L}{3})/u, ''))
    .filter((w) => w.length > 1 && !COMMON.has(w) && !/^\d+$/.test(w))

export const sameSupplier = (a, b) => (!!digits(a.vat_id) && digits(a.vat_id) === digits(b.vat_id)) || (!!supplierKey(a.name) && supplierKey(a.name) === supplierKey(b.name))
/* not certain: one name inside the other, or a shared word that is not a general one. A person decides */
export function maybeSame(a, b) {
  if (digits(a.vat_id) && digits(b.vat_id)) return false // two different company numbers are two companies
  const x = supplierKey(a.name),
    y = supplierKey(b.name),
    [short, long] = x.length < y.length ? [x, y] : [y, x]
  if (short.length >= 4 && long.includes(short)) return true
  const mine = words(a.name),
    theirs = words(b.name),
    shared = mine.filter((w) => theirs.includes(w))
  return shared.some((w) => w.length >= 3) && shared.length >= Math.min(mine.length, theirs.length) / 2
}

/* what a sync would do: who is new, who is already here, and who might be.
   link   certain matches that are not connected yet; they get the details that are missing here, and nothing is written over */
export function planSync(theirs, ours) {
  const fresh = [],
    link = [],
    ask = [],
    known = new Set(ours.map((s) => s.fin_supplier_id).filter(Boolean))
  let here = 0
  for (const f of theirs) {
    if (!f.name?.trim() || !supplierKey(f.name)) continue
    const t = { id: f.id, name: f.name.trim(), vat_id: f.vat_number || f.vat_id || '', phone: f.phone || '', email: f.email || '' }
    if (known.has(t.id)) {
      here++
      continue
    }
    const same = ours.find((s) => sameSupplier(s, t))
    if (same) {
      here++
      if (!same.fin_supplier_id && !link.some((l) => l.into.id === same.id)) link.push({ from: t, into: same })
      continue
    }
    if (fresh.some((x) => sameSupplier(x, t)) || ask.some((x) => sameSupplier(x.from, t))) continue // the same company twice in the finance system
    const near = ours.filter((s) => !s.fin_supplier_id && maybeSame(s, t))
    if (near.length) ask.push({ from: t, near })
    else fresh.push(t)
  }
  return { fresh, link, ask, here }
}
export const missingDetails = (from, into) => ({ fin_supplier_id: from.id, ...Object.fromEntries(['vat_id', 'phone', 'email'].filter((k) => !into[k] && from[k]).map((k) => [k, from[k]])) })
