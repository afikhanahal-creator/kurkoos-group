/* The supplier list's own rules (pure, tested in scripts/finance-suppliers-tests.mjs): which suppliers may be one,
   which letter a name files under, how the list is sorted, and which record stays when two are merged.
   Owner, 2026-12-10: "sort and filter by the alphabet, merge two suppliers with the same name, sort by the highest and
   lowest amount". Nothing here changes data: the screen asks before every merge. */

// legal forms and filler that do not tell two suppliers apart
const FORMS = /(בע["״'׳]?מ|בעמ|\bltd\b\.?|\blimited\b|\binc\b\.?|\bllc\b|\bpte\b\.?|\bgmbh\b|\bcorp\b\.?|ושות['׳]?|\(\d{4}\))/gi
const FILLER = new Set(['חברת', 'חברה', 'the', 'co', 'company'])
// the first words of many unrelated suppliers: "משרד המשפטים - X" and "משרד המשפטים - Y" are two offices
const GENERIC = new Set(['משרד', 'עיריית', 'עירייה', 'מועצה', 'מועצת', 'רשות', 'רשת', 'קבוצת', 'מרכז', 'שירותי', 'אגודת', 'group', 'ministry'])

/* the words of a name, for comparing: lower case, no legal form, no punctuation, a leading ה dropped from a long word
   ("הרשות" = "רשות"), no filler words */
export function nameWords(name) {
  return String(name || '').toLowerCase().replace(FORMS, ' ').replace(/[^a-z0-9א-ת\s]/g, ' ').split(/\s+/)
    .filter(Boolean).map((w) => (w.length >= 4 && w[0] === 'ה' ? w.slice(1) : w)).filter((w) => !FILLER.has(w))
}
export const nameKey = (name) => nameWords(name).join('')
const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^0+/, '')

/* why two suppliers may be one: { sure, why } or null. Two different printed company numbers are never the same supplier. */
export function sameSupplier(a, b) {
  const va = [digits(a.vat_id), digits(a.vat_number)].filter(Boolean); const vb = [digits(b.vat_id), digits(b.vat_number)].filter(Boolean)
  if (va.some((x) => vb.includes(x))) return { sure: true, why: 'אותו ח.פ' }
  if (va.length && vb.length) return null
  const ka = nameKey(a.name); const kb = nameKey(b.name)
  if (!ka || !kb) return null
  if (ka === kb) return { sure: true, why: 'אותו שם' }
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka]
  if (short.length >= 5 && long.includes(short)) return { sure: false, why: 'שם דומה' }
  const wa = nameWords(a.name); const wb = nameWords(b.name)
  if (wa.length >= 2 && wb.length >= 2 && wa[0] === wb[0] && wa[1] === wb[1] && !GENERIC.has(wa[0]) && (wa[0] + wa[1]).length >= 6) return { sure: false, why: 'שם דומה' }
  return null
}

/* the suppliers that may be one, joined into groups (three spellings of one supplier are one suggestion). `skip` holds
   "id|id" pairs the office said are different. Sure groups first. */
export function supplierGroups(list, skip = []) {
  const live = list.filter((s) => s.status !== 'archived')
  const sure = []; const maybe = []
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]; const b = live[j]
      if (skip.includes([a.id, b.id].sort().join('|'))) continue
      const m = sameSupplier(a, b)
      if (m) (m.sure ? sure : maybe).push({ a, b, why: m.why })
    }
  }
  // a sure match joins a group; a "maybe" never pulls a sure group into doubt, it stays a pair of its own
  const groups = []
  for (const { a, b, why } of sure) {
    const g = groups.find((x) => x.items.some((s) => s.id === a.id || s.id === b.id))
    if (g) { for (const s of [a, b]) if (!g.items.some((x) => x.id === s.id)) g.items.push(s); if (!g.why.includes(why)) g.why.push(why) }
    else groups.push({ items: [a, b], why: [why], sure: true })
  }
  for (const { a, b, why } of maybe) {
    if (groups.some((g) => g.items.some((s) => s.id === a.id) && g.items.some((s) => s.id === b.id))) continue
    groups.push({ items: [a, b], why: [why], sure: false })
  }
  return groups
}

/* the record that stays: an approved supplier, then one with a company number, then the one with more documents */
export function keeperOf(items, stats = {}) {
  const score = (s) => [s.status === 'active' ? 1 : 0, s.vat_id ? 1 : 0, stats[s.id]?.docs || 0, -Date.parse(s.created_at || 0) || 0]
  return [...items].sort((a, b) => { const x = score(a); const y = score(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0 })[0]
}

/* the details the record that stays is missing and a merged one has (never overwrites a value) */
const FILL = ['vat_id', 'vat_number', 'trading_name', 'contact_person', 'phone', 'email', 'website', 'address', 'default_category', 'default_business_id', 'email_domain', 'supplier_type']
export function fillFrom(keep, drops) {
  const out = {}
  for (const k of FILL) if (!keep[k]) { const v = drops.map((d) => d[k]).find(Boolean); if (v) out[k] = v }
  return out
}

/* the letter a name files under: its first Hebrew letter, "A–Z" for a Latin name, "#" for anything else */
export const HEB_LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'.split('')
export const LATIN = 'A–Z'
export function letterOf(name) {
  const c = String(name || '').replace(/^[^A-Za-z0-9א-ת]+/, '')[0] || ''
  if (/[א-ת]/.test(c)) return { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }[c] || c
  if (/[A-Za-z]/.test(c)) return LATIN
  return '#'
}

/* how the list is ordered */
export const SORTS = {
  'total-desc': { label: 'הוצאות: מהגבוה לנמוך', short: 'גבוה ← נמוך' },
  'total-asc': { label: 'הוצאות: מהנמוך לגבוה', short: 'נמוך ← גבוה' },
  'name-asc': { label: 'אלף־בית: א עד ת', short: 'א–ת' },
  'name-desc': { label: 'אלף־בית: ת עד א', short: 'ת–א' },
  'docs-desc': { label: 'הכי הרבה מסמכים', short: 'מסמכים' },
  'last-desc': { label: 'מסמך אחרון', short: 'אחרון' },
}
const collator = typeof Intl !== 'undefined' ? new Intl.Collator('he', { sensitivity: 'base', numeric: true }) : null
const byName = (a, b) => (collator ? collator.compare(String(a.name || ''), String(b.name || '')) : String(a.name || '').localeCompare(String(b.name || '')))
export function sortSuppliers(rows, mode = 'total-desc') {
  const [key, dir] = String(mode).split('-'); const d = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    if (key === 'name') return byName(a, b) * (dir === 'desc' ? -1 : 1)
    const x = key === 'last' ? Date.parse(a.last || 0) || 0 : Number(a[key]) || 0
    const y = key === 'last' ? Date.parse(b.last || 0) || 0 : Number(b[key]) || 0
    return (x - y) * d || byName(a, b)
  })
}
