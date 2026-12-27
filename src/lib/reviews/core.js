/* בקשות ביקורת בוואטסאפ: הנוסחים, קריאת רשימות, מי יכול לקבל ומתי שולחים. פונקציות טהורות, משותפות למסך (ReviewsPanel.jsx),
   לשרת (server/reviews.js) ולבדיקות (node scripts/reviews-tests.mjs).
   כללי גוגל: מבקשים מכל לקוח אמיתי, בלי תמורה, בלי לבקש דירוג ובלי לסנן לקוחות לא מרוצים.
   כללי הקו: הודעה אחת בכל פעם, רווח אקראי, מכסה יומית ושעות שליחה, כמו בשליחה המרובה של אפיק הנחל. */

export const KINDS = [['project', 'קנו בית בפרויקט'], ['build', 'בנינו להם'], ['watch', 'פיקחנו'], ['deal', 'קנו או מכרו דרך אפיק הנחל'], ['other', 'אחר']]
export const kindLabel = (k) => KINDS.find((x) => x[0] === k)?.[1] || 'אחר'
export const LINK = '{קישור}', NAME = '{שם}', PROJECT = '{פרויקט}'
export const FOOTER = 'לא מתאים? כתבו "הסר" ולא נפנה שוב.'
const SIGN = 'תודה, קבוצת קורקוס'

/* kind: למי הנוסח מתאים. any = לכולם, reminder = פנייה שנייה בלבד */
export const TEMPLATES = [
  ['short', 'any', 'קצר וישיר', `היי {שם}, נשמח אם תכתבו לנו ביקורת בגוגל, במילים שלכם. זה לוקח דקה:\n{קישור}\n${SIGN}`],
  ['warm', 'any', 'חם ואישי', `היי {שם}, היה לנו נעים לעבוד איתכם.\nאם יש לכם דקה, ספרו בגוגל איך זה היה מהצד שלכם: מה היה טוב, ומה אפשר לשפר.\n{קישור}\n${SIGN}`],
  ['help', 'any', 'עוזר למי שמתלבט', `היי {שם}, לפני שבוחרים עם מי לבנות או לקנות, קוראים ביקורות.\nכמה מילים מהניסיון שלכם יעזרו מאוד למי שמתלבט עכשיו:\n{קישור}\n${SIGN}`],
  ['question', 'any', 'פותח בשאלה', `היי {שם}, מה הייתם מספרים עלינו לחבר?\nנשמח אם תכתבו את זה בגוגל, בדיוק כמו שהייתם אומרים לו:\n{קישור}\n${SIGN}`],
  ['formal', 'any', 'רשמי', `שלום {שם},\nתודה שבחרתם בקבוצת קורקוס. נודה לכם אם תשתפו בגוגל את חוות דעתכם על השירות והליווי:\n{קישור}\nבברכה, קבוצת קורקוס`],
  ['improve', 'any', 'רוצים להשתפר', `היי {שם}, אנחנו רוצים לדעת איך היינו, גם אם לא הכול היה מושלם.\nאפשר לכתוב בגוגל בכנות, ואנחנו קוראים כל מילה:\n{קישור}\n${SIGN}`],
  ['project-home', 'project', 'אחרי הכניסה לבית', `היי {שם}, מקווים שאתם נהנים מהבית.\nנשמח אם תכתבו בגוגל איך היה התהליך, מהפגישה הראשונה ועד המפתח:\n{קישור}\n${SIGN}`],
  ['project-choice', 'project', 'למה בחרתם בפרויקט', `היי {שם}, מה גרם לכם לבחור ב{פרויקט}, ואיך הייתה המסירה?\nכמה מילים בגוגל יעזרו למשפחה הבאה שמתלבטת:\n{קישור}\n${SIGN}`],
  ['build-done', 'build', 'סיימנו לבנות', `היי {שם}, תודה שבניתם איתנו.\nנשמח אם תספרו בגוגל איך התנהלה הבנייה: לוח הזמנים, הסדר באתר ואיכות העבודה.\n{קישור}\n${SIGN}`],
  ['build-advice', 'build', 'עצה למי שבונה', `היי {שם}, עברתם בנייה של בית מההתחלה ועד הסוף.\nמה הייתם אומרים למי שרק מתחיל? נשמח שתכתבו את זה בגוגל:\n{קישור}\n${SIGN}`],
  ['watch-found', 'watch', 'מה הפיקוח נתן', `היי {שם}, תודה שסמכתם עלינו בפיקוח.\nנשמח אם תכתבו בגוגל מה הפיקוח נתן לכם בפועל, ומה היה פחות טוב:\n{קישור}\n${SIGN}`],
  ['watch-worth', 'watch', 'האם היה שווה', `היי {שם}, הרבה בעלי בתים מתלבטים אם לקחת מפקח.\nאתם כבר יודעים. נשמח אם תכתבו בגוגל אם זה היה שווה, ולמה:\n{קישור}\n${SIGN}`],
  ['deal-done', 'deal', 'אחרי העסקה', `היי {שם}, תודה שעשיתם איתנו את העסקה.\nנשמח אם תספרו בגוגל איך היה הליווי, מהפנייה הראשונה ועד החתימה:\n{קישור}\nתודה, אפיק הנחל מקבוצת קורקוס`],
  ['deal-area', 'deal', 'עוזר לקונים באזור', `היי {שם}, מי שמחפש עכשיו בית באזור רוצה לדעת עם מי הוא מדבר.\nכמה מילים שלכם בגוגל על הליווי שקיבלתם יעזרו לו:\n{קישור}\nתודה, אפיק הנחל מקבוצת קורקוס`],
  ['remind-soft', 'reminder', 'תזכורת עדינה', `היי {שם}, רק מזכירים. אם תמצאו דקה, נשמח לביקורת בגוגל:\n{קישור}\nואם לא מתאים, הכול בסדר. ${SIGN}`],
  ['remind-short', 'reminder', 'תזכורת קצרה', `היי {שם}, הקישור לביקורת בגוגל, למקרה שההודעה הקודמת התפספסה:\n{קישור}\n${SIGN}`],
].map(([id, kind, label, text]) => ({ id, kind, label, text }))

/** What is wrong with a text someone wrote, or '' */
export function textProblem(text) {
  const t = String(text || '')
  if (t.trim().length < 20) return 'הנוסח קצר מדי'
  if (t.length > 900) return 'הנוסח ארוך מדי. עד 900 תווים'
  if (!t.includes(LINK)) return `חסר {קישור} בנוסח. בלעדיו אין ללקוח איפה לכתוב`
  if (/כוכב|⭐|★|ביקורת (חיובית|טובה|מעולה)|דירוג (גבוה|מקסימלי)/.test(t)) return 'אסור לבקש דירוג או ביקורת חיובית. גוגל מוחק ביקורות כאלה'
  if (/הנחה|מתנה|הטבה|שובר|זיכוי|פרס|הגרלה|בתמורה/.test(t)) return 'אסור להציע תמורה על ביקורת. גוגל מוחק ביקורות כאלה'
  return ''
}

/** A mobile number in any form -> 9725XXXXXXXX (or a foreign number), else '' */
export function phoneOf(raw) {
  let s = String(raw ?? '').trim()
  if (/^\d(\.\d+)?E\+?\d+$/i.test(s)) s = String(Math.round(Number(s)))
  if (/\p{L}/u.test(s)) return ''
  const plus = /^(\+|00)/.test(s)
  let d = s.replace(/\D/g, '').replace(/^00/, '')
  if (d.startsWith('9720')) d = '972' + d.slice(4)
  if (/^05\d{8}$/.test(d)) return '972' + d.slice(1)
  if (/^5\d{8}$/.test(d)) return '972' + d
  if (/^9725\d{8}$/.test(d)) return d
  return plus && !d.startsWith('972') && d.length >= 10 && d.length <= 15 ? d : ''
}
export const phoneText = (p) => (/^9725\d{8}$/.test(p) ? `0${p.slice(3, 5)}-${p.slice(5, 8)}-${p.slice(8)}` : `+${p}`)

/** Rows of cells (a pasted list, CSV, Excel) -> people. A title row, when there is one, says which column is which */
export function peopleOf(rows) {
  const clean = rows.map((r) => r.map((c) => String(c ?? '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim())).filter((r) => r.some(Boolean))
  const out = [], bad = [], seen = new Set(); let twice = 0
  let head = null
  if (clean[0] && !clean[0].some((c) => phoneOf(c)) && clean[0].some((c) => /טלפון|נייד|פלאפון|סלולרי|phone|mobile/i.test(c))) head = clean.shift()
  const col = (re) => (head ? head.map((h, i) => (re.test(h) ? i : -1)).filter((i) => i >= 0) : [])
  const names = col(/שם|name/i).filter((i) => !/פרויקט|project|חברה|company/i.test(head[i])), projects = col(/פרויקט|project|נכס/i), phones = col(/טלפון|נייד|פלאפון|סלולרי|phone|mobile/i)
  for (const r of clean) {
    let phone = phones.map((i) => phoneOf(r[i])).find(Boolean) || r.map(phoneOf).find(Boolean) || ''
    let cells = r
    if (!phone) { const m = /(?:\+?972|0)?[\s-]?5\d(?:[\s-]?\d){7}/.exec(r.join(' ')); if (m) { phone = phoneOf(m[0]); cells = r.map((c) => c.replace(m[0].trim(), ' ').trim()) } }
    const name = (names.length ? names.map((i) => r[i]).filter(Boolean).join(' ') : cells.find((c) => /\p{L}/u.test(c) && !/@/.test(c)) || '').replace(/[:,;|–-]+\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!phone) { bad.push(r.filter(Boolean).join(' ').slice(0, 60)); continue }
    if (seen.has(phone)) { twice++; continue }
    seen.add(phone); out.push({ phone, name, project: projects.map((i) => r[i]).find(Boolean)?.slice(0, 60) || '' })
  }
  return { people: out, bad, twice }
}
export function parseText(text) {
  const t = String(text || '').replace(/\r/g, '')
  if (/BEGIN:VCARD/i.test(t)) return peopleOf(t.replace(/\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1).map((c) => [(/^FN[^:]*:(.*)$/im.exec(c) || [])[1] || '', (/^(?:item\d+\.)?TEL[^:]*:(?:tel:)?(.*)$/im.exec(c) || [])[1] || '']))
  const lines = t.split('\n'), sep = lines.some((l) => l.includes('\t')) ? '\t' : lines.filter((l) => l.includes(';')).length > lines.length / 2 ? ';' : ','
  return peopleOf(lines.map((l) => (sep === '\t' ? l.split('\t') : (l.match(new RegExp(`("([^"]|"")*"|[^${sep}]*)(${sep}|$)`, 'g')) || []).map((c) => c.replace(new RegExp(`${sep}$`), '').replace(/^"([\s\S]*)"$/, '$1').replace(/""/g, '"')))))
}

/* ---------- מי יכול לקבל ---------- */
export const WAIT_DAYS = 7, MOST = 2
const daysSince = (iso, now) => (now - new Date(iso).getTime()) / 86400e3
/** Why this person may not get a message now, or '' */
export function blocked(c, now = Date.now()) {
  if (c.optout) return 'ביקשו לא לקבל'
  if (c.wrote) return 'כבר כתבו ביקורת'
  if (c.status === 'queued') return 'כבר בתור'
  if (c.status === 'sending' || c.status === 'unclear') return 'לא ברור אם ההודעה הקודמת יצאה'
  if (c.status === 'nowa') return 'אין וואטסאפ במספר הזה'
  if ((c.count || 0) >= MOST) return `כבר נשלחו ${MOST} הודעות`
  if (c.asked && daysSince(c.asked, now) < WAIT_DAYS) return `נשלח לפני פחות מ-${WAIT_DAYS} ימים`
  return ''
}
/** The template for a person: the chosen one, or in 'auto' one that suits what was done together, varied between people */
export function templateFor(c, choice = 'auto', own = []) {
  if (c.count) { const r = TEMPLATES.filter((t) => t.kind === 'reminder'), chosen = r.find((t) => t.id === choice); return chosen || r[Number(String(c.phone).slice(-2)) % r.length] }
  const all = [...TEMPLATES, ...own], one = all.find((t) => t.id === choice)
  if (one) return one
  const fit = TEMPLATES.filter((t) => t.kind === c.kind), any = TEMPLATES.filter((t) => t.kind === 'any'), list = fit.length ? [...fit, any[0], any[1]] : any
  return list[Number(String(c.phone).slice(-3)) % list.length]
}
export function render(text, c, url) {
  const words = String(c.name || '').trim().split(/\s+/), first = /^(משפחת|ד"ר|דר'?|עו"ד|מר|גב'?|אדון|גברת)$/.test(words[0]) ? words.join(' ') : words[0] || ''
  return `${String(text).replaceAll(NAME, first).replaceAll(PROJECT, String(c.project || '').trim() || 'פרויקט שלנו').replaceAll(LINK, url).replace(/(היי|שלום) +,/g, '$1,')}\n\n${FOOTER}`
}
/** Did they ask to stop */
export const wantsOut = (text) => /(^|\s)(הסר|להסיר|תסירו|הסירו|stop|unsubscribe)(\s|[.!,]|$)|(אל|לא) (תשלחו|לשלוח|תפנו)/i.test(String(text || ''))

/* ---------- מתי שולחים ---------- */
export const CAPS = [5, 10, 20, 30], DEFAULT_CAP = 10, GAP_SEC = 90
const IL = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
export const dayOf = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(t))
/** Sunday to Thursday 9:30 to 20:00, Friday until 13:00, never on Saturday */
export function open(t) {
  const p = Object.fromEntries(IL.formatToParts(new Date(t)).map((x) => [x.type, x.value])), m = (+p.hour % 24) * 60 + +p.minute
  return p.weekday !== 'Sat' && m >= 570 && m < (p.weekday === 'Fri' ? 780 : 1200)
}
export function nextOpen(t) {
  let x = t
  for (let i = 0; i < 400 && !open(x); i++) x = Math.floor(x / 600e3) * 600e3 + 600e3
  return x
}
export const nextDay = (t) => { const d = dayOf(t); let x = t; while (dayOf(x) === d) x = Math.floor(x / 600e3) * 600e3 + 600e3; return nextOpen(x) }
export const gapMs = (rnd = Math.random) => Math.round(GAP_SEC * 1000 * (0.7 + rnd() * 0.8))
/** Working days until a queue of n is sent */
export const daysFor = (n, cap, already = 0) => (n <= 0 ? 0 : n <= cap - already ? 1 : 1 + Math.ceil((n - Math.max(0, cap - already)) / cap))
