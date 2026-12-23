// Kurkoos social strategy engine: content categories, monthly planning, anti generic copy,
// platform adaptation, carousel outlines, image matching, copy QA and performance learning.
// Pure logic, no invented facts: every generated line is built only from facts the user typed,
// or from Claude through the site route with the same rule in the prompt.

export const BRAND = {
  navy: '#07293a', teal: '#105572', mist: '#8fb6c8', paper: '#f7f8fa', red: '#a90b0c',
  font: 'Almoni', logo: '/kurkoos-logo-h.svg', logoWhite: '/kurkoos-logo-h-white.svg',
}

export const CATEGORIES = [
  { id: 'project', he: 'שיווק פרויקט', share: 0.22, audience: 'קונים ומשקיעים', kinds: ['exterior', 'finish', 'interior', 'aerial', 'render'], directions: ['realestate', 'launch', 'editorial'], formats: ['feed', 'carousel', 'facebook'], goal: 'פניות על פרויקט ספציפי', need: 'שם פרויקט, מיקום, פרט אחד אמיתי' },
  { id: 'behind', he: 'מאחורי הקלעים', share: 0.16, audience: 'בעלי מגרשים ולקוחות בתהליך', kinds: ['site', 'detail', 'people'], directions: ['progress', 'fullbleed', 'editorial'], formats: ['feed', 'story', 'facebook'], goal: 'אמון וקרבה', need: 'מה קורה בשטח היום, בלי להבטיח מועד' },
  { id: 'authority', he: 'סמכות מקצועית', share: 0.14, audience: 'בעלי מגרשים, יזמים', kinds: ['site', 'detail', 'drawing'], directions: ['authority', 'corporate', 'typographic'], formats: ['feed', 'linkedin', 'carousel'], goal: 'מיצוב כמומחים', need: 'החלטה מקצועית אחת והנימוק שלה' },
  { id: 'education', he: 'תוכן מלמד', share: 0.16, audience: 'קונים ובעלי קרקע', kinds: ['drawing', 'detail', 'env'], directions: ['edu', 'authority', 'corporate'], formats: ['carousel', 'feed', 'linkedin'], goal: 'שמירות ושיתופים', need: 'שאלה אמיתית של לקוח ותשובה קצרה' },
  { id: 'people', he: 'אנשים וחברה', share: 0.08, audience: 'כלל העוקבים', kinds: ['people', 'brand', 'atmo'], directions: ['lifestyle', 'editorial', 'corporate'], formats: ['feed', 'story', 'linkedin'], goal: 'אותנטיות של היזם והצוות', need: 'אדם אחד, תפקיד, משפט שלו' },
  { id: 'success', he: 'סיפור הצלחה', share: 0.08, audience: 'קונים ובעלי מגרשים', kinds: ['finish', 'interior', 'exterior'], directions: ['beforeafter', 'editorial', 'lifestyle'], formats: ['carousel', 'feed', 'facebook'], goal: 'הוכחה חברתית', need: 'מה היה, מה נעשה, מה התוצאה הנראית' },
  { id: 'market', he: 'תובנות שוק', share: 0.08, audience: 'משקיעים ובעלי קרקע', kinds: ['aerial', 'env', 'drawing'], directions: ['authority', 'specs', 'corporate'], formats: ['linkedin', 'feed', 'facebook'], goal: 'סמכות אזורית בשרון', need: 'מקור לנתון, אחרת רק תצפית בלי מספר' },
  { id: 'creative', he: 'קריאייטיב ומעורבות', share: 0.08, audience: 'כלל העוקבים', kinds: ['interior', 'detail', 'atmo', 'exterior'], directions: ['typographic', 'fullbleed', 'lifestyle'], formats: ['feed', 'story', 'carousel'], goal: 'תגובות ושיחה', need: 'שאלה שיש לה שתי תשובות לגיטימיות' },
]
export const categoryById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0]

export const ANGLES = [
  { id: 'professional', he: 'מקצועית', rule: 'החלטה אחת, נימוק אחד, בלי סופרלטיבים' },
  { id: 'story', he: 'סיפורית', rule: 'רגע אחד מהשטח, זמן ומקום, סוף פתוח' },
  { id: 'marketing', he: 'שיווקית', rule: 'פרט אמיתי אחד וקריאה לפעולה אחת' },
  { id: 'creative', he: 'יצירתית', rule: 'שאלה או ניגוד שמזמין תגובה, בלי קליקבייט' },
]

// 18 template types from the brief, each mapped to real studio directions that already render.
export const TEMPLATES = [
  ['luxury-project', 'פרויקט יוקרה', ['launch', 'editorial']],
  ['villa', 'הצגת וילה', ['realestate', 'fullbleed', 'editorial']],
  ['apartment', 'הצגת דירה', ['realestate', 'specs']],
  ['land', 'קרקע ומגרשים', ['specs', 'authority']],
  ['progress', 'התקדמות בנייה', ['progress', 'fullbleed']],
  ['before-after', 'לפני ואחרי', ['beforeafter']],
  ['tip', 'טיפ מקצועי', ['authority', 'typographic']],
  ['data', 'נתון מעניין', ['specs', 'typographic']],
  ['carousel-info', 'קרוסלה אינפורמטיבית', ['edu']],
  ['quote', 'ציטוט או מסר', ['typographic', 'corporate']],
  ['people', 'אנשי החברה', ['lifestyle', 'editorial']],
  ['success', 'סיפור הצלחה', ['beforeafter', 'editorial']],
  ['news', 'חדשות נדלן', ['authority', 'corporate']],
  ['faq', 'שאלות ותשובות', ['edu', 'authority']],
  ['tour', 'הזמנה לסיור', ['launch', 'realestate']],
  ['sale', 'מודעת מכירה', ['realestate', 'specs']],
  ['brand', 'מיתוג חברה', ['corporate', 'typographic']],
  ['behind', 'מאחורי הקלעים', ['progress', 'fullbleed']],
].map(([id, he, directions]) => ({ id, he, directions }))

export const PLATFORMS = {
  instagram: { he: 'אינסטגרם', formats: ['feed', 'carousel', 'story', 'square'], captionMax: 900, firstLineMax: 90, hashtags: [3, 6], cta: 'שמרו את הפוסט או שלחו הודעה', rule: 'שורה ראשונה חזקה, פסקאות קצרות, בלי קישור בגוף' },
  facebook: { he: 'פייסבוק', formats: ['facebook', 'feed', 'carousel'], captionMax: 1600, firstLineMax: 120, hashtags: [0, 3], cta: 'כתבו לנו בתגובות או בהודעה', rule: 'אפשר להרחיב, קישור מותר, שאלה בסוף' },
  linkedin: { he: 'לינקדאין', formats: ['linkedin', 'feed', 'carousel'], captionMax: 1300, firstLineMax: 110, hashtags: [2, 4], cta: 'מוזמנים לשיחה מקצועית', rule: 'טון מקצועי, תובנה לפני מכירה, בלי אימוגי' },
}

export const BANNED = [
  'החלום שלכם מתחיל כאן', 'החלום מתחיל כאן', 'בית החלומות', 'הזדמנות שלא תחזור', 'איכות ללא פשרות',
  'סטנדרט חדש', 'חוויית מגורים', 'יוקרה אמיתית', 'הכי טוב', 'מספר אחת', 'מובילים בתחום',
  'בלב הפועם', 'שילוב מושלם', 'תכנון מוקפד', 'מפרט עשיר', 'אל תפספסו', 'מהרו', 'RAITA', 'החומש',
]
const UNVERIFIED_FIGURES = [/\b80\s*(פרויקטים|יחידות)/, /1[,.]?500\s*משפחות/, /10\s*שנות\s*אחריות/]

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const words = (s) => clean(s).split(' ').filter(Boolean)
const firstSentence = (s) => clean(s).split(/(?<=[.!?])\s/)[0] || clean(s)

// ---------------------------------------------------------------- monthly plan
// Balanced by category share, never the same category twice in a row, formats rotate,
// and categories that underperformed or were overused in history lose slots.
export function monthlyPlan({ year, month, perWeek = 4, history = [], performance = null } = {}) {
  const total = Math.max(4, Math.round(perWeek * 4.33))
  const recentCount = {}
  for (const h of history.slice(-40)) if (h && h.category) recentCount[h.category] = (recentCount[h.category] || 0) + 1
  const weights = CATEGORIES.map((c) => {
    let w = c.share
    if (performance && performance.byCategory && performance.byCategory[c.id] != null) w *= 0.7 + Math.min(0.9, performance.byCategory[c.id])
    w *= Math.max(0.45, 1 - (recentCount[c.id] || 0) * 0.06)
    return { c, w }
  })
  const sum = weights.reduce((a, x) => a + x.w, 0)
  const quota = weights.map(({ c, w }) => ({ c, left: Math.max(1, Math.round((w / sum) * total)) }))
  const plan = []
  const start = new Date(year, month - 1, 1)
  const dayStep = 28 / total
  let day = 1 + ((8 - start.getDay()) % 7 === 0 ? 0 : 0)
  let prev = ''
  const fmtUse = {}
  while (plan.length < total) {
    quota.sort((a, b) => b.left - a.left)
    const pick = quota.find((q) => q.left > 0 && q.c.id !== prev) || quota.find((q) => q.left > 0)
    if (!pick) break
    pick.left--; prev = pick.c.id
    const formats = [...pick.c.formats].sort((a, b) => (fmtUse[a] || 0) - (fmtUse[b] || 0))
    const format = formats[0]; fmtUse[format] = (fmtUse[format] || 0) + 1
    const date = new Date(year, month - 1, Math.min(28, day))
    plan.push({
      date: date.toISOString().slice(0, 10), category: pick.c.id, categoryHe: pick.c.he,
      format, audience: pick.c.audience, goal: pick.c.goal, need: pick.c.need,
      directions: pick.c.directions, imageKinds: pick.c.kinds, status: 'idea',
    })
    day += dayStep
  }
  return plan
}

// ---------------------------------------------------------------- copy angles, local fallback
// Built only from the facts typed in the brief. If a fact is missing the line stays a prompt, not a claim.
export function localAngles(brief) {
  const topic = clean(brief.topic), fact = clean(brief.fact), place = clean(brief.place)
  const subject = topic || 'הפרויקט'
  const where = place ? ` ב${place}` : ''
  const factLine = fact || 'כאן נכנס פרט אחד אמיתי מהשטח'
  return [
    { angle: 'professional', headline: `מה מחליטים לפני שמתקדמים עם ${subject}`, caption: `${factLine}.\nזו בדיוק ההחלטה שמשפיעה על כל מה שיבוא אחר כך${where}.\nאצלנו ההחלטות האלה מתועדות, לא נשארות באוויר.`, cta: 'שאלה על התהליך? כתבו לנו' },
    { angle: 'story', headline: `רגע אחד מתוך ${subject}`, caption: `היום${where} עצרנו לרגע על ${factLine}.\nמבחוץ זה נראה פרט קטן. מבפנים זה ההבדל בין בית שעובד לבית שמצטלם טוב.`, cta: 'רוצים לראות מקרוב? קבעו סיור' },
    { angle: 'marketing', headline: `${subject}${where}`, caption: `${factLine}.\nמי שמחפש לבנות${where} עם גורם אחד שאחראי מהיסודות ועד המפתח, זה הזמן לדבר.`, cta: 'שלחו הודעה ונקבע שיחה' },
    { angle: 'creative', headline: `מה הייתם בוחרים כאן`, caption: `${factLine}.\nיש מי שיראה בזה פרט טכני, ויש מי שיראה את כל הבית.\nאיך אתם רואים את זה?`, cta: 'כתבו בתגובות' },
  ]
}

export function copyPrompt(brief, history = []) {
  const cat = categoryById(brief.category)
  const recent = history.slice(-12).map((h) => clean(h.headline || h.hook || '')).filter(Boolean)
  return `אתה מנהל סושיאל וקריאייטיב של קבוצת קורקוס: יזמות, בניית וילות פרטיות, פיקוח ותיווך בשרון, בעיקר הוד השרון.
כתוב בעברית טבעית של אדם, לא של מודעה. בלי מקפים כפיסוק. בלי אימוגי. בלי המשפטים האלה: ${BANNED.join(' | ')}.
אסור להמציא עובדות, מחירים, מועדים, מספרים או הבטחות. מותר להשתמש רק בעובדות שבבריף. אם חסר פרט, כתוב סביב מה שיש.
קטגוריה: ${cat.he}. קהל: ${cat.audience}. מטרה: ${cat.goal}.
נושא: ${clean(brief.topic) || 'לא צוין'}
עובדה אמיתית אחת: ${clean(brief.fact) || 'לא צוינה'}
מקום: ${clean(brief.place) || 'לא צוין'}
פרטים נוספים מהמשתמש: ${clean(brief.details) || 'אין'}
כותרות אחרונות שאסור לחזור עליהן או על מבנה שלהן: ${recent.join(' | ') || 'אין'}
החזר JSON בלבד במבנה:
{"angles":[{"angle":"professional","headline":"עד 8 מילים","caption":"2 עד 4 שורות קצרות","cta":"קריאה אחת"},{"angle":"story","headline":"...","caption":"...","cta":"..."},{"angle":"marketing","headline":"...","caption":"...","cta":"..."},{"angle":"creative","headline":"...","caption":"...","cta":"..."}]}
ארבע הזוויות חייבות להיות שונות באמת במבנה ובפתיחה, לא ניסוח מחדש.`
}

// ---------------------------------------------------------------- platform adaptation
export function adaptForPlatform(angle, platformId, brief = {}) {
  const p = PLATFORMS[platformId] || PLATFORMS.instagram
  let caption = clean(angle.caption).replace(/\. /g, '.\n')
  if (platformId === 'linkedin') caption = caption.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim()
  const tags = []
  if (brief.place) tags.push('#' + clean(brief.place).replace(/\s+/g, '_'))
  tags.push('#קבוצת_קורקוס')
  if (platformId !== 'facebook') tags.push('#בנייה_בשרון')
  const out = `${caption}\n\n${clean(angle.cta)}${tags.length && p.hashtags[1] ? '\n' + tags.slice(0, p.hashtags[1]).join(' ') : ''}`
  return { platform: platformId, platformHe: p.he, headline: clean(angle.headline), caption: out.slice(0, p.captionMax), formats: p.formats, rule: p.rule }
}

// ---------------------------------------------------------------- carousel outline
export function carouselOutline(brief, points = []) {
  const topic = clean(brief.topic) || 'הנושא'
  const pts = points.map(clean).filter(Boolean).slice(0, 6)
  const slides = [{ kind: 'cover', title: topic, sub: clean(brief.fact) || 'מה שחשוב לדעת לפני שמחליטים', direction: 'edu' }]
  pts.forEach((pt, i) => slides.push({ kind: 'point', n: i + 1, title: firstSentence(pt), body: pt, direction: i % 2 ? 'authority' : 'edu' }))
  if (!pts.length) slides.push({ kind: 'point', n: 1, title: 'הוסיפו נקודות אמיתיות', body: 'כל שקף הוא נקודה אחת מהשטח או מהתכנון, בלי מספרים שלא אומתו.', direction: 'edu' })
  slides.push({ kind: 'close', title: 'שאלה לפני שמתחילים', sub: 'כתבו לנו ונענה מהניסיון בשטח', direction: 'corporate' })
  return slides
}

// ---------------------------------------------------------------- image matching
// Real photos first, kind matched to the category, recently used and duplicate names pushed down,
// renders always labelled, and the Humash project never recommended for ads.
export function rankImages(photos, brief, usedKeys = []) {
  const cat = categoryById(brief.category)
  const used = new Set(usedKeys)
  const seenName = new Set()
  return (photos || []).map((ph) => {
    const name = clean(ph.name || ph.url)
    let score = 0; const why = []
    if (cat.kinds.includes(ph.kind)) { score += 40; why.push('סוג תמונה מתאים לקטגוריה') }
    if (brief.place && name.includes(clean(brief.place).split(' ')[0])) { score += 25; why.push('אותו פרויקט או מקום') }
    if (ph.kind === 'render') { score -= 18; why.push('הדמיה, חובה לסמן הדמיה') }
    if (/החומש|humash/i.test(name + ' ' + (ph.project || ''))) { score -= 100; why.push('לא לשימוש במודעות') }
    if (used.has(ph.key) || used.has(ph.id) || used.has(ph.url)) { score -= 45; why.push('שימשה לאחרונה') }
    if (seenName.has(name)) { score -= 30; why.push('כפילות שם') }
    seenName.add(name)
    if ((ph.w || 0) >= 1600) { score += 8; why.push('רזולוציה טובה') }
    return { photo: ph, score, why, isRender: ph.kind === 'render' }
  }).filter((x) => x.score > -60).sort((a, b) => b.score - a.score)
}

// ---------------------------------------------------------------- copy QA, scored from defined checks
export function qaCopy(angle, brief = {}, history = [], platformId = 'instagram') {
  const p = PLATFORMS[platformId] || PLATFORMS.instagram
  const headline = clean(angle.headline), caption = clean(angle.caption), all = headline + ' ' + caption + ' ' + clean(angle.cta)
  const checks = []
  const add = (id, he, ok, weight, fix) => checks.push({ id, he, ok: !!ok, weight, fix: ok ? '' : fix })
  add('banned', 'בלי משפטים גנריים', !BANNED.some((b) => all.includes(b)), 18, 'החליפו את המשפט הגנרי בפרט אמיתי אחד')
  add('figures', 'בלי נתונים שלא אושרו', !UNVERIFIED_FIGURES.some((r) => r.test(all)), 16, 'הסירו את הנתון או הביאו מקור מאושר')
  add('fact', 'יש פרט אמיתי אחד', !!clean(brief.fact) && caption.includes(clean(brief.fact).split(' ').slice(0, 3).join(' ')), 14, 'הכניסו את העובדה מהבריף לתוך הטקסט')
  add('headline', 'כותרת קצרה וברורה', words(headline).length >= 2 && words(headline).length <= 9, 10, 'קצרו את הכותרת לעד 9 מילים')
  add('repeat', 'לא חוזר על פוסט קודם', !history.slice(-20).some((h) => clean(h.headline || h.hook) && clean(h.headline || h.hook) === headline), 12, 'שנו פתיחה ומבנה, לא רק מילה')
  add('hyphen', 'בלי מקפים כפיסוק', !/\s[-–—]\s/.test(all), 6, 'החליפו מקף בפסיק או בנקודה')
  add('emoji', 'אימוגי במידה', (all.match(/[\u{1F300}-\u{1FAFF}]/gu) || []).length <= (platformId === 'linkedin' ? 0 : 1), 5, 'הורידו אימוגי')
  add('length', 'אורך מתאים לפלטפורמה', caption.length <= p.captionMax && caption.length >= 40, 9, `כוונו לאורך של ${p.he}`)
  add('cta', 'קריאה לפעולה אחת', !!clean(angle.cta) && words(angle.cta).length <= 8, 10, 'קריאה אחת קצרה וברורה')
  const total = checks.reduce((a, c) => a + c.weight, 0)
  const got = checks.filter((c) => c.ok).reduce((a, c) => a + c.weight, 0)
  return { score: Math.round((got / total) * 100) / 10, checks, fixes: checks.filter((c) => !c.ok).map((c) => c.fix) }
}

// ---------------------------------------------------------------- performance learning, real data only
export function learnFromPerformance(posts = []) {
  const withMetrics = posts.filter((p) => p && p.metrics && (p.metrics.reach || p.metrics.engagement || p.metrics.saves || p.metrics.leads))
  if (withMetrics.length < 5) return { enough: false, count: withMetrics.length, note: 'אין מספיק נתוני ביצועים אמיתיים עדיין. המערכת לא ממציאה נתונים.', byCategory: null, insights: [] }
  const agg = {}
  for (const p of withMetrics) {
    const cat = p.category || 'unknown'
    const rate = ((p.metrics.engagement || 0) + (p.metrics.saves || 0) * 2 + (p.metrics.leads || 0) * 10) / Math.max(1, p.metrics.reach || 1)
    agg[cat] = agg[cat] || { n: 0, sum: 0 }
    agg[cat].n++; agg[cat].sum += rate
  }
  const byCategory = {}
  const insights = []
  for (const [cat, v] of Object.entries(agg)) {
    byCategory[cat] = Math.round((v.sum / v.n) * 1000) / 1000
    insights.push({ category: cat, posts: v.n, rate: byCategory[cat] })
  }
  insights.sort((a, b) => b.rate - a.rate)
  return { enough: true, count: withMetrics.length, byCategory, insights, note: 'מבוסס רק על מדדים שהוזנו או נמשכו בפועל.' }
}
