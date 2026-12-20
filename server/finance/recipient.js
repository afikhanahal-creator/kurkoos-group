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
/* a given name and the name people call him by are one name (owner, 2026-12-18: four invoices to "שלמה קורקוס" waited
   because the company is "שלומי קורקוס"). As words() spells them; only pairs that can't be read as anything else. */
const NICK = { 'שלמה': 'שלמ' }
const nick = (w) => NICK[w] || w
export function words(text) {
  return String(text || '')
    .replace(/\$\d/g, '')                           // "בע$1מ" from a broken template
    .replace(/["'״׳`’.,()\-/\\:]/g, ' ')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(hebWord)
    .map(nick)
    .filter((w) => w && !GENERIC.has(w))
}
export const nameKey = (text) => words(text).join(' ')
/** one ID number, however it was printed: 059591412 = 59591412 = 059-591-412 (an Israeli ID loses its leading zero on many invoices) */
export function sameId(a, b) {
  const n = (s) => String(s || '').replace(/\D/g, '').replace(/^0+/, '')
  const x = n(a), y = n(b)
  return x.length >= 7 && x === y
}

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
  // a printed name that names two of our companies is a question for a person
  const hit = findCompanies(printed, companies)
  if (hit.length > 1) return null
  // 2. the company's own words, all of them, in the printed name; exactly one company may fit
  const have = new Set(words(printed))
  const fits = companies.filter((c) => c.active !== false && [c.name, c.commercial_name, c.name_en].some((n) => {
    const w = own(n)
    // one word alone must be long enough to be a name ("ראיתה"), not a fragment
    return w.length > 0 && (w.length > 1 || w[0].length >= 4) && w.every((x) => have.has(x))
  }))
  if (fits.length === 1) return { id: fits[0].id, confidence: 0.95, source: 'name', reason: `שם הנמען במסמך: "${String(printed).trim()}"` }
  // 3. one of the words that only this company has (owner, 2026-12-16: "הנרייטה, רוניר, ראיתה, אפיק, שלומי קורקוס")
  if (hit.length === 1) return { id: hit[0].c.id, confidence: 0.95, source: 'name', reason: `"${hit[0].word}" בשם הנמען במסמך` }
  return null
}

const COMPANY_WORD = /בע["'״׳$\d]{0,3}מ|בעמ|חברה|חברת|\bltd\b|limited|company|\binc\b/i
// a company with no company word in any of its names is a person ("שלומי קורקוס"): only the full name counts
export const isPerson = (c) => ![c.name, c.commercial_name, c.name_en].some((n) => n && COMPANY_WORD.test(n))
const PREFIX = /^[בכלמהש]/
/** the words that belong to one company only: "ראיתה", "רוניר", "הנרייטה", "סאלד", "אפיק", "הנחל". Shared ones ("קורקוס") never count. */
export function markers(companies = []) {
  const owners = new Map()
  for (const c of companies) {
    if (c.active === false || isPerson(c)) continue
    const mine = new Set([c.name, c.commercial_name, c.name_en].flatMap((n) => own(n)).filter((w) => w.length >= (/[\u05d0-\u05ea]/.test(w) ? 3 : 4)))
    for (const w of mine) owners.set(w, [...(owners.get(w) || []), c])
  }
  // a word of a person's name is not a company marker either ("קורקוס")
  const personWords = new Set(companies.filter((c) => c.active !== false && isPerson(c)).flatMap((c) => [c.name, c.name_en].flatMap((n) => own(n))))
  const out = new Map()
  for (const [w, cs] of owners) if (cs.length === 1 && !personWords.has(w)) out.set(w, cs[0])
  return out
}
/** every company named in a text: by its own marker words (a ב/ל/ה… before the word is fine), or a person by the whole name in a row */
export function findCompanies(text, companies = [], { skip = '' } = {}) {
  const ws = words(text)
  if (!ws.length) return []
  const skipW = new Set(words(skip))
  const m = markers(companies)
  const found = new Map()
  for (const w of ws) {
    if (skipW.has(w)) continue
    const c = m.get(w) || (PREFIX.test(w) && m.get(w.slice(1)))
    if (c && !found.has(c.id)) found.set(c.id, { c, word: w })
  }
  const flat = ` ${ws.join(' ')} `
  for (const c of companies) {
    if (c.active === false || !isPerson(c) || found.has(c.id)) continue
    for (const n of [c.name, c.name_en]) {
      const k = own(n).join(' ')
      if (k.includes(' ') && flat.includes(` ${k} `) && !own(n).every((x) => skipW.has(x))) { found.set(c.id, { c, word: String(n).trim() }); break }
    }
  }
  return [...found.values()]
}

/** the company named in the document's own text (a Meta receipt says "חשבון: הנרייטה סאלד 22-24" without a recipient line):
    exactly one company, never a word that is part of the supplier's name. Likely (assigned and flagged), not certain. */
export function matchInText(text, companies = [], supplierName = '') {
  const hit = findCompanies(String(text || '').slice(0, 20000), companies, { skip: supplierName })
  if (hit.length !== 1) return null
  return { id: hit[0].c.id, confidence: 0.9, source: 'text', reason: `"${hit[0].word}" מופיע במסמך` }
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

/** An invoice one of our companies issued to someone outside the group (owner, 2026-12-17: four of these waited as expenses,
    ₪1.39M in all): money in, not an expense. The issuer is ours by its printed ID or its own name; the customer is named or
    numbered and is none of our companies (an invoice from Ronir to Raita is Raita's expense and stays one). → { id, name, to } */
export function issuedByGroup(x = {}, companies = []) {
  const live = companies.filter((c) => c.active !== false)
  const dig = (s) => String(s || '').replace(/\D/g, '')
  const ours = (vat) => { const v = dig(vat); return v.length >= 8 ? live.find((c) => sameId(c.vat_id, v) || sameId(c.reg_number, v)) : null }
  let issuer = ours(x.supplier_vat_id)
  if (!issuer && !dig(x.supplier_vat_id)) {
    const hit = findCompanies(x.supplier_name, live)
    if (hit.length === 1) issuer = hit[0].c
    else if (!hit.length) {
      // a person by every word of the name, in any order ("שלומי וחלי קורקוס")
      const have = new Set(words(x.supplier_name))
      const ps = live.filter((c) => isPerson(c) && own(c.name).length > 1 && own(c.name).every((w) => have.has(w)))
      if (ps.length === 1) issuer = ps[0]
    }
  }
  if (!issuer) return null
  const to = String(x.customer_name || '').trim()
  const toVat = dig(x.customer_vat_id)
  if (!to && toVat.length < 8) return null                     // no customer printed: maybe our own copy of a bill, ask a person
  if (ours(toVat)) return null                                  // within the group: the customer's expense
  if (to && (findCompanies(to, live).length || matchRecipient(to, live))) return null
  return { id: issuer.id, name: issuer.name, to: to || toVat }
}
