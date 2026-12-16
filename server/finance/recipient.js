/* Who the document is made out to, from the recipient's printed name (owner, 2026-12-16: "the company is written on every
   invoice; fill it in, we only approve"). Two signals, both from the paper:
   1. the words that make a company itself ("ראיתה", "רוניר קורקוס", "הנרייטה סאלד", "אפיק הנחל"), never the generic
      ones ("חברה לבניין והשקעות בע״מ"), in any spelling: בנין / בניין, יזום / ייזום, בע״מ / בעמ / בע'מ;
   2. what people decided before: a printed name the office already assigned to one company ("הנרייטה סאלד 22-24" →
      הנרייטה סאלד 24 יזמות) is that company again.
   A name that fits two companies, or a person's name ("חלי קורקוס"), assigns nothing. Pure; tested in
   scripts/finance-recipient-tests.mjs. */

// generic words, as words() spells them (no ו / י, no final letters): they say what kind of company, not which one
const GENERIC = new Set(['חברה', 'חברת', 'חב', 'לבננ', 'בננ', 'השקעת', 'זמת', 'זמ', 'שק', 'תכ', 'נדלנ', 'נדל', 'בעמ', 'בע', 'מ', 'ע',
  'ltd', 'limited', 'inc', 'co', 'llc', 'company', 'building', 'investment', 'investments', 'and', 'the', 'real', 'estate', 'development', 'marketing', 'brokerage'])

/* one spelling for Hebrew words: the vowel letters ו and י go (בניין = בנין, ייזום = יזום), final letters become regular */
const FINAL = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }
const hebWord = (w) => (/[\u05d0-\u05ea]/.test(w) ? w.replace(/[ךםןףץ]/g, (c) => FINAL[c]).replace(/[וי]/g, '') : w)
export function words(text) {
  return String(text || '')
    .replace(/\$\d/g, '')                           // "בע$1מ" from a broken template
    .replace(/["'״׳`’.,()\-/\\:]/g, ' ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(hebWord)
    .filter((w) => w && !GENERIC.has(w))
}
export const nameKey = (text) => words(text).join(' ')

// the words that are this company's own (numbers are kept for the key, not required for a match)
const own = (name) => words(name).filter((w) => !/^\d+$/.test(w))

/** companies: [{ id, name, commercial_name, name_en, active }]; aliases: Map(nameKey → Map(businessId → count)) */
export function matchRecipient(printed, companies = [], aliases = new Map()) {
  const key = nameKey(printed)
  if (!key) return null
  const byId = new Map(companies.map((c) => [c.id, c]))
  // 1. what people decided for this very printed name
  const seen = aliases.get(key)
  if (seen && seen.size === 1) {
    const [[id, n]] = [...seen.entries()]
    const c = byId.get(id)
    if (c && c.active !== false) return { id, confidence: n >= 2 ? 0.96 : 0.9, source: 'name', reason: `השם "${String(printed).trim()}" שויך ${n === 1 ? 'פעם אחת' : `${n} פעמים`} ל${c.name}` }
  }
  // 2. the company's own words, all of them, in the printed name; exactly one company may fit
  const have = new Set(words(printed))
  const fits = companies.filter((c) => c.active !== false && [c.name, c.commercial_name, c.name_en].some((n) => {
    const w = own(n)
    // one word alone must be long enough to be a name ("ראיתה"), not a fragment
    return w.length > 0 && (w.length > 1 || w[0].length >= 4) && w.every((x) => have.has(x))
  }))
  if (fits.length === 1) return { id: fits[0].id, confidence: 0.95, source: 'name', reason: `שם הנמען במסמך: "${String(printed).trim()}"` }
  return null
}

/** rows: [{ business_id, cust }] decided by people → Map(nameKey → Map(businessId → count)) */
export function aliasMap(rows = []) {
  const m = new Map()
  for (const r of rows) {
    const k = nameKey(r.cust)
    if (!k || !r.business_id) continue
    if (!m.has(k)) m.set(k, new Map())
    const by = m.get(k); by.set(r.business_id, (by.get(r.business_id) || 0) + 1)
  }
  return m
}
