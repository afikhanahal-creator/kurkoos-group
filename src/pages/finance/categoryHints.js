// Which category a document belongs to, from what it IS: the supplier's name and the items on it. Pure (no React, no
// network), shared by the reading (server/finance/assign.js, server/finance/extract.js) and the document screen.
// Tested in scripts/finance-category-tests.mjs.
//
// Owner, 2026-12-20: "a garage or a car goes to the vehicle category, never to building materials; printing goes to
// printing". Every family below names the categories it may land in (the first ACTIVE one wins, so the office's own name
// for it decides) and the words that prove it. Words match whole words only, with the Hebrew prefixes ו ה ב ל מ ש כ
// ("במוסך", "והדפסה"), never inside another word ("סופר 7" is glue, not a supermarket). `parts` are the few stems that
// count inside a longer word too ("סטופמרקט", "מכרני העתקות").
//
// `against` lists the categories a family rules out: a document of a garage is never "חומרי בניין", even when the reading
// said so.

const BUILD = ['חומרי בניין', 'ציוד בנייה', 'ציוד וכלים', 'עבודות שלד', 'קבלני משנה']

export const FAMILIES = [
  {
    id: 'vehicle', cats: ['רכב ודלק', 'תחבורה ורכב'], against: [...BUILD, 'הדפסות', 'כיבוד ואירוח'],
    words: ['מוסך', 'מוסכים', 'דלק', 'תדלוק', 'סולר', 'בנזין', 'צמיג', 'צמיגים', 'פנצ׳ר', 'פנצר', 'טסט', 'רישוי רכב', 'אגרת רישוי',
      'טיפול רכב', 'טיפול תקופתי', 'מכונאות', 'פחחות', 'מצבר', 'מצברים', 'שמן מנוע', 'ליסינג', 'השכרת רכב', 'רכב', 'חניון', 'חניה',
      'כביש 6', 'כביש אגרה', 'נתיבי איילון', 'פנגו', 'סלופארק', 'דור אלון', 'סונול', 'paz', 'garage', 'fuel', 'parking'],
    parts: ['מוסך'],
  },
  {
    id: 'printing', cats: ['הדפסות'], against: [...BUILD, 'רכב ודלק', 'תחבורה ורכב', 'ציוד משרדי', 'משרד וציוד משרדי'],
    words: ['הדפסה', 'הדפסת', 'הדפסות', 'הדפס', 'העתקת', 'העתקה', 'העתקות', 'מכון העתקות', 'צילום מסמכים', 'צילומי מסמכים', 'דפוס', 'בית דפוס',
      'תווין', 'תווינים', 'פלוטר', 'פלוטרים', 'צילומי אור', 'כריכה', 'printing', 'print', 'copies'],
    parts: ['העתקות', 'הדפסה', 'הדפסות'],
  },
  {
    id: 'food', cats: ['כיבוד ואירוח'], against: [...BUILD, 'הדפסות', 'רכב ודלק', 'תחבורה ורכב'],
    words: ['סופרמרקט', 'מרקט', 'מינימרקט', 'מכולת', 'מסעדה', 'מסעדת', 'בית קפה', 'קפה', 'מאפייה', 'מאפה', 'קונדיטוריה', 'כיבוד',
      'ארוחה', 'ארוחת', 'קייטרינג', 'שופרסל', 'רמי לוי', 'ויקטורי', 'יוחננוף', 'אושר עד', 'יינות ביתן', 'פיצה', 'פיצרייה', 'שווארמה',
      'פלאפל', 'סושי', 'המבורגר', 'restaurant', 'cafe', 'coffee'],
    parts: ['מרקט', 'market'],
  },
  {
    id: 'telecom', cats: ['תקשורת ואינטרנט', 'תקשורת'], against: BUILD,
    words: ['פרטנר', 'סלקום', 'בזק', 'בזק בינלאומי', 'הוט', 'הוט מובייל', 'גולן טלקום', 'פלאפון', 'וואלה מובייל', 'רמי לוי תקשורת',
      'אינטרנט', 'סלולר', 'סלולרי', 'קו טלפון', 'תמסורת', 'סיב אופטי'],
  },
  {
    id: 'interest', cats: ['מימון וריבית'], against: BUILD,
    words: ['ריבית', 'ריבית הלוואה', 'הלוואה', 'הלוואות', 'מימון', 'פרעון', 'פירעון'],
  },
  {
    id: 'bank', cats: ['עמלות בנק', 'מימון וריבית'], against: BUILD,
    words: ['עמלת בנק', 'עמלות בנק', 'עמלת העברה', 'דמי ניהול חשבון', 'עמלת כרטיס'],
  },
  {
    id: 'insurance', cats: ['ביטוחים', 'ביטוח'], against: BUILD,
    words: ['ביטוח', 'ביטוחים', 'פוליסה', 'פוליסת', 'סוכנות לביטוח', 'insurance'],
  },
  {
    id: 'utilities', cats: ['חשמל, מים וארנונה'], against: BUILD,
    words: ['חברת החשמל', 'חשבון חשמל', 'תאגיד מים', 'תאגיד המים', 'חשבון מים', 'ארנונה', 'מי הוד השרון', 'מי רעננה', 'מי כפר סבא'],
  },
  {
    id: 'legal', cats: ['ייעוץ משפטי'], against: BUILD,
    words: ['עורך דין', 'עורכי דין', 'משרד עורכי דין', 'ייעוץ משפטי', 'שכר טרחה'],
  },
  {
    id: 'accounting', cats: ['הנהלת חשבונות'], against: BUILD,
    words: ['רואה חשבון', 'רואי חשבון', 'רו״ח', 'הנהלת חשבונות', 'הנה״ח', 'ביקורת דוחות', 'דוח שנתי'],
  },
  {
    id: 'ads', cats: ['פרסום ושיווק'], against: BUILD,
    words: ['meta', 'facebook', 'instagram', 'google ads', 'יד2', 'פרסום', 'קמפיין', 'מודעה', 'מודעות', 'שיווק דיגיטלי'],
  },
  {
    id: 'software', cats: ['תוכנה ומנויים', 'תוכנות ומערכות'], against: BUILD,
    words: ['מנוי חודשי', 'מנוי שנתי', 'רישיון תוכנה', 'תוכנה', 'subscription', 'saas', 'license', 'software', 'דומיין', 'אחסון אתר'],
  },
]

const PREFIX = 'וּהבלמשכ'
// the same letters for "the same word": gershayim, quotes, punctuation and spaces out; final letters as their regular form
export const normText = (s) => String(s ?? '').toLowerCase()
  .replace(/[֑-ׇ]/g, '')
  .replace(/["'`׳״’]/g, '')
  .replace(/[.,;:()[\]{}\-_/\\|!?*+=<>#&%$@~]/g, ' ')
  .replace(/ך/g, 'כ').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ף/g, 'פ').replace(/ץ/g, 'צ')
  .replace(/\s+/g, ' ').trim()

/** is `word` in `text` as a whole word (Hebrew prefixes ו ה ב ל מ ש כ allowed, at most two)? both normalised */
export function hasWord(text, word) {
  const t = ` ${text} `; const w = normText(word); if (!w) return false
  let from = 0
  for (;;) {
    const i = t.indexOf(w, from); if (i < 0) return false
    const after = t[i + w.length]
    let j = i - 1; let pre = 0
    while (j >= 0 && PREFIX.includes(t[j]) && pre < 2) { j--; pre++ }
    if (t[j] === ' ' && (after === ' ' || after === undefined)) return true
    from = i + 1
  }
}

const activeNames = (categories) => (categories || []).filter((c) => c && c.active !== false).map((c) => (typeof c === 'string' ? c : c.name))

/** the first category of a family that the office has (active), or null */
export function familyCategory(f, categories) {
  const names = activeNames(categories)
  return f.cats.find((c) => names.includes(c)) || null
}

/**
 * What the document is, by its words → [{ family, category, where: 'supplier' | 'items', words: [...] }], strongest first.
 * `supplier` = the supplier's name (and trading name); `items` = the description and the items' text.
 */
export function categoryHints({ supplier = '', items = '' } = {}, categories = []) {
  const sup = normText(supplier); const itm = normText(items)
  const out = []
  for (const f of FAMILIES) {
    const category = familyCategory(f, categories); if (!category) continue
    const hit = (t) => [...f.words.filter((w) => hasWord(t, w)), ...(f.parts || []).filter((p) => t.includes(normText(p)))]
    const inSup = hit(sup)
    const inItm = hit(itm)
    if (!inSup.length && !inItm.length) continue
    out.push({ family: f.id, category, where: inSup.length ? 'supplier' : 'items', words: [...new Set([...inSup, ...inItm])], against: f.against })
  }
  // the supplier's own name says the most; then the number of different words that agree
  return out.sort((a, b) => (a.where === 'supplier' ? 0 : 1) - (b.where === 'supplier' ? 0 : 1) || b.words.length - a.words.length)
}

/**
 * The category to set by itself → { category, confidence, reason, ruled_out } | null.
 *   ai — the category the reading chose (a name from the list) and how sure it was that the items fit it.
 * A family found in the supplier's name decides (0.93); found only in the items, 0.88 when nothing else contradicts it.
 * The reading's own choice agreeing with a family → 0.94 (what people decided for the supplier, 0.95, still wins). Two families that disagree, both only in the items → no answer.
 * `ruled_out` = the categories this document can never be (a garage is never building materials).
 */
export function categoryFromHints(input, categories = [], ai = null) {
  const hints = categoryHints(input, categories)
  const ruled = new Set(hints.flatMap((h) => h.against || []))
  if (!hints.length) return null
  const top = hints[0]
  const rival = hints.find((h) => h.category !== top.category)
  const aiAgrees = ai?.category && hints.some((h) => h.category === ai.category)
  if (aiAgrees) {
    const h = hints.find((x) => x.category === ai.category)
    return { category: h.category, confidence: 0.94, reason: `${h.where === 'supplier' ? 'שם הספק' : 'פריטי המסמך'}: ${h.words.slice(0, 3).join(', ')}, וגם Claude`, ruled_out: [...ruled].filter((c) => c !== h.category) }
  }
  if (top.where === 'supplier' && !(rival && rival.where === 'supplier')) {
    return { category: top.category, confidence: 0.93, reason: `שם הספק: ${top.words.slice(0, 3).join(', ')}`, ruled_out: [...ruled].filter((c) => c !== top.category) }
  }
  if (rival) return { category: null, confidence: 0, reason: 'המסמך מתאים ליותר מקטגוריה אחת', ruled_out: [] }
  return { category: top.category, confidence: 0.88, reason: `פריטי המסמך: ${top.words.slice(0, 3).join(', ')}`, ruled_out: [...ruled].filter((c) => c !== top.category) }
}

// What each category means, for the reading's instructions. Only the categories the office has are listed.
const GUIDE = {
  'רכב ודלק': 'vehicles: garage / repairs, fuel, tyres, car test and licence, leasing, car rental, parking, toll roads (כביש 6)',
  'תחבורה ורכב': 'vehicles: garage / repairs, fuel, tyres, car test and licence, leasing, car rental, parking, toll roads (כביש 6)',
  'הדפסות': 'printing and copying: print shops, copies, plotting / blueprints (תווינים), scanning, binding',
  'כיבוד ואירוח': 'food and drink: supermarket, restaurant, cafe, bakery, catering, refreshments for the office or guests',
  'חומרי בניין': 'materials that become part of a building: iron / rebar, concrete, cement, blocks, plaster, pipes, windows, frames, paint for a site. NEVER vehicles, printing or food',
  'ציוד בנייה': 'tools and equipment used on a site: drills, scaffolding, work clothes, brushes, rollers',
  'ציוד וכלים': 'tools and equipment (not building materials)',
  'עבודות שלד': 'structural and earth works: excavation, loader / shovel days, pouring, formwork, the skeleton',
  'קבלני משנה': 'a subcontractor’s work on a project (not materials)',
  'ציוד משרדי': 'office supplies: paper, toner, stationery, small office devices (NOT a print shop’s service)',
  'משרד': 'running the office',
  'משרד וציוד משרדי': 'office supplies: paper, toner, stationery, small office devices (NOT a print shop’s service)',
  'תוכנה ומנויים': 'software, apps, online subscriptions, domains, website hosting',
  'תוכנות ומערכות': 'software, apps, online subscriptions, domains, website hosting',
  'תקשורת ואינטרנט': 'phone lines, cellular, internet (Partner, Cellcom, Bezeq, HOT)',
  'פרסום ושיווק': 'advertising: Meta / Facebook / Instagram / Google ads, Yad2 listings, campaigns, marketing',
  'מימון וריבית': 'loan interest and financing costs',
  'עמלות בנק': 'bank fees and charges',
  'ביטוחים': 'insurance premiums and insurance agency fees',
  'חשמל, מים וארנונה': 'electricity, water, municipal tax (ארנונה)',
  'שכירות ואחזקה': 'rent, building management fees (דמי ניהול), maintenance and cleaning of a place',
  'ייעוץ משפטי': 'lawyers and legal fees',
  'הנהלת חשבונות': 'accountant and bookkeeping',
  'שירותים מקצועיים': 'professional services: architects, engineers, surveyors, consultants',
  'ייעוץ ושירותים מקצועיים': 'professional services: architects, engineers, surveyors, consultants',
  'אגרות והיטלים': 'government and municipal fees and levies (land registry, permits)',
  'נסיעות': 'travel: flights, hotels, taxis, public transport',
  'אירוע עסקי': 'a business event',
  'רכישת פריט': 'buying a single item / asset',
}

/** the category lines for the reading's instructions: "name: what goes in it" for every active category */
export function categoryGuide(categories = []) {
  return activeNames(categories).map((n) => (GUIDE[n] ? `- ${n}: ${GUIDE[n]}` : `- ${n}`)).join('\n')
}
