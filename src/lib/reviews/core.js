/* בקשות ביקורת בוואטסאפ: הנוסחים, קריאת רשימות, מי יכול לקבל ומתי שולחים. פונקציות טהורות, משותפות למסך (ReviewsPanel.jsx),
   לשרת (server/reviews.js) ולבדיקות (node scripts/reviews-tests.mjs).
   כללי גוגל: מבקשים מכל לקוח אמיתי, בלי תמורה, בלי לבקש דירוג ובלי לסנן לקוחות לא מרוצים.
   כללי הקו: הודעה אחת בכל פעם, רווח אקראי, מכסה יומית ושעות שליחה, כמו בשליחה המרובה של אפיק הנחל. */

import { TEMPLATES } from './texts.js'
export { STYLES } from './light.js'
export { TEMPLATES }

/* מי מקבל. client: מי שקיבל מאיתנו שירות, ומתאימים לו גם הנוסחים הכלליים */
export const KINDS = [['project', 'קנו בית בפרויקט'], ['build', 'בנינו להם'], ['watch', 'פיקחנו'], ['deal', 'קנו או מכרו דרך אפיק הנחל'], ['land', 'בעלי קרקע'], ['mentor', 'יזמים שליווינו'], ['investor', 'שותפים ומשקיעים'], ['partner', 'קולגות ואנשי מקצוע'], ['supplier', 'ספקים וקבלני משנה'], ['shlomi', 'מכירים את שלומי'], ['friend', 'חברים'], ['other', 'אחר']]
const CLIENT = ['project', 'build', 'watch', 'deal', 'land', 'other']
/** The groups of texts on the screen: everyone, by who they are, a recommendation for the site, and reminders */
export const TEXT_GROUPS = [['any', 'לכולם'], ...KINDS.filter(([k]) => k !== 'other'), ['site', 'המלצה לאתר'], ['reminder', 'תזכורת']]
export const kindLabel = (k) => KINDS.find((x) => x[0] === k)?.[1] || 'אחר'
export const LINK = '{קישור}', NAME = '{שם}', PROJECT = '{פרויקט}'
export const REPLY = 'כאן בוואטסאפ'

/** What is wrong with a text someone wrote, or '' */
export function textProblem(text) {
  const t = String(text || '')
  if (t.trim().length < 20) return 'הנוסח קצר מדי'
  if (t.length > 900) return 'הנוסח ארוך מדי. עד 900 תווים'
  if (!t.includes(LINK) && !t.includes(REPLY)) return `חסר {קישור} בנוסח, או בקשה להשיב ${REPLY}. בלעדיהם אין איפה לכתוב`
  if (/כוכב|⭐|★|ביקורת (חיובית|טובה|מעולה)|דירוג (גבוה|מקסימלי)/.test(t)) return 'אסור לבקש דירוג או ביקורת חיובית. גוגל מוחק ביקורות כאלה'
  // whole words: "נפרסם" and "מתנהל" are not a prize or a gift
  if (/(?<!\p{L})[ובלהמש]?(הנחה|מתנה|הטבה|שובר|זיכוי|פרס|הגרלה|תמורה)(?!\p{L})/u.test(t)) return 'אסור להציע תמורה על ביקורת. גוגל מוחק ביקורות כאלה'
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
  const pick = (list) => list[Number(String(c.phone).slice(-3)) % list.length]
  if (c.count) {
    if (String(c.sentTpl || '').startsWith('site-')) return TEMPLATES.find((t) => t.kind === 'site-reminder')
    const r = TEMPLATES.filter((t) => t.kind === 'reminder')
    return r.find((t) => t.id === choice) || pick(r)
  }
  const one = [...TEMPLATES, ...own].find((t) => t.id === choice)
  if (one) return one
  const fit = TEMPLATES.filter((t) => t.kind === c.kind), any = TEMPLATES.filter((t) => t.kind === 'any')
  return pick(!fit.length ? any : CLIENT.includes(c.kind) ? [...fit, any[0], any[1]] : fit)
}
/* ---------- עריכה בלחיצה, מעל כל נוסח ---------- */
export const HELLOS = [['', 'כמו בנוסח'], ['היי', 'היי'], ['שלום', 'שלום'], ['אהלן', 'אהלן'], ['בוקר טוב', 'בוקר טוב']]
export const SIGNS = [['', 'כמו בנוסח'], ['group', 'קבוצת קורקוס'], ['shlomi', 'שלומי קורקוס'], ['afik', 'אפיק הנחל']]
const SIGN_TEXT = { group: 'תודה, קבוצת קורקוס', shlomi: 'תודה, שלומי קורקוס', afik: 'תודה, אפיק הנחל מקבוצת קורקוס' }
export const EXTRAS = [['line', 'גם שורה אחת מספיקה', 'גם שורה אחת מספיקה.'], ['voice', 'אפשר להקליט', 'אפשר גם להקליט במקום להקליד.'], ['photo', 'לצרף תמונה', 'אם יש לכם תמונה, אפשר לצרף אותה לביקורת.'], ['honest', 'גם מה פחות טוב', 'חשוב לנו לשמוע גם מה היה פחות טוב.'], ['google', 'צריך חשבון Google', 'כדי לכתוב צריך להיות מחוברים לחשבון Google.'], ['norush', 'בלי לחץ', 'בלי שום לחץ, מתי שנוח לכם.']]
/** Only what the screen offers, whatever was sent */
export function cleanTweak(t) {
  const x = t && typeof t === 'object' ? t : {}, one = (list, v) => (list.some((i) => i[0] === v) ? v : '')
  const out = { hello: one(HELLOS, x.hello), sign: one(SIGNS, x.sign), extras: EXTRAS.map((e) => e[0]).filter((k) => (Array.isArray(x.extras) ? x.extras : []).includes(k)), note: String(x.note || '').replace(/[\u0000-\u001f\u007f{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240) }
  return out.hello || out.sign || out.extras.length || out.note ? out : null
}
/** A text with the changes: another greeting, a personal line before the request, extra lines, another signature */
export function tweaked(text, tweak) {
  const t = cleanTweak(tweak)
  if (!t) return text
  let lines = String(text).split('\n')
  if (t.hello) lines[0] = lines[0].replace(/^(היי|שלום|אהלן|בוקר טוב)(?= )/, t.hello)
  const last = lines.findLastIndex((l) => /^(תודה, |בברכה, |ואם לא מתאים, )/.test(l)), isSign = last > 0
  const add = t.extras.map((k) => EXTRAS.find((e) => e[0] === k)[2])
  // before the signature
  if (add.length) lines.splice(isSign ? last : lines.length, 0, add.join(' '))
  if (t.sign) { const i = lines.findLastIndex((l) => /(תודה|בברכה), /.test(l)); if (i > 0) lines[i] = lines[i].replace(/(תודה|בברכה), .*$/, SIGN_TEXT[t.sign]); else lines.push(SIGN_TEXT[t.sign]) }
  if (t.note) lines = [lines[0].replace(new RegExp(`^(\\S+(?: טוב)? \\{שם\\},)\\s*(.*)$`), (_, hi, rest) => `${hi} ${t.note}${rest ? `\n${rest}` : ''}`), ...lines.slice(1)]
  return lines.join('\n')
}
export function render(text, c, url) {
  const words = String(c.name || '').trim().split(/\s+/), first = /^(משפחת|ד"ר|דר'?|עו"ד|מר|גב'?|אדון|גברת)$/.test(words[0]) ? words.join(' ') : words[0] || ''
  return `${String(text).replaceAll(NAME, first).replaceAll(PROJECT, String(c.project || '').trim() || 'פרויקט שלנו').replaceAll(LINK, url).replace(/(היי|שלום) +,/g, '$1,')}`
}
/** Did they ask to stop, in any words: the message no longer tells them to write "הסר" (owner, 2026-12-27) */
export const wantsOut = (text) => /(^|\s)(הסר|להסיר|תסירו|הסירו|stop|unsubscribe)(\s|[.!,]|$)|(אל|לא) (תשלחו|לשלוח|תפנו|מעוניי?נ|מעוניין)|תורידו אותי|תפסיקו/i.test(String(text || ''))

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
