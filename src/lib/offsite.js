/* ביקורות וקישורים מאתרים אחרים: מה שמחזק את האתר בחיפוש מקומי ולא נעשה בתוך האתר (docs/seo/growth-plan-10x.md, שלב 3).
   הנתונים נשמרים ב-engine_docs, אוסף offsite: רק צוות האתר קורא אותם, כי יש בהם שמות וטלפונים של לקוחות. בלי טיימרים.
   כללי גוגל: מבקשים מכל לקוח אמיתי, בלי תמורה, בלי לבקש "חמישה כוכבים" ובלי לסנן לקוחות לא מרוצים. */
import { supabase } from './supabase.js'
import { site } from '../data/site.js'

const SITE = site.url
export const REVIEW_KINDS = [['project', 'קנו בית בפרויקט'], ['build', 'בנינו להם'], ['watch', 'פיקחנו'], ['deal', 'קנו או מכרו דרך אפיק הנחל']]
const OPEN = {
  project: 'מקווים שאתם נהנים מהבית.',
  build: 'תודה שבניתם איתנו.',
  watch: 'תודה שסמכתם עלינו בפיקוח.',
  deal: 'תודה שעשיתם איתנו את העסקה.',
}
export function reviewText({ name = '', kind = 'project' }, url) {
  const first = String(name).trim().split(/\s+/)[0]
  return `היי${first ? ` ${first}` : ''}, ${OPEN[kind] || OPEN.project}\nנשמח אם תכתבו בגוגל, במילים שלכם, איך הייתה העבודה איתנו: מה היה טוב ומה פחות. זה עוזר למי שמתלבט עכשיו, וגם לנו.\n${url}\nתודה, קבוצת קורקוס`
}
export const waLink = (phone, text) => {
  const d = String(phone || '').replace(/\D/g, '').replace(/^972/, '').replace(/^0/, '')
  return d.length >= 8 && d.length <= 9 ? `https://wa.me/972${d}?text=${encodeURIComponent(text)}` : ''
}
/* קישור ביקורת אמיתי של גוגל, ולא סתם כתובת: אחרת לקוחות יקבלו קישור שלא עובד */
export const isReviewUrl = (u) => /^https:\/\/(g\.page\/r\/[\w-]+(\/review)?|search\.google\.com\/local\/writereview\?placeid=[\w-]+|maps\.app\.goo\.gl\/[\w-]+|share\.google\/[\w-]+)\/?$/i.test(String(u || '').trim())

/* אותם פרטים בדיוק בכל מקום: גוגל משווה שם, כתובת וטלפון בין אתרים */
export const CARD = [
  ['שם העסק', 'קבוצת קורקוס'],
  ['כתובת', 'הנגר 24, מגדלי Amy קומה 2, הוד השרון'],
  ['טלפון', site.contact.phone],
  ['אתר', SITE],
  ['מייל', site.contact.email],
  ['שעות', 'ראשון עד חמישי, 9:00 עד 18:00'],
  ['תחומים', 'חברת בנייה, קבלן בנייה, בניית וילות ובתים פרטיים, פיקוח בנייה, יזמות נדל"ן, תיווך'],
  ['תיאור קצר', 'קבוצת קורקוס בונה וילות ובתים פרטיים בהוד השרון ובאזור השרון, מפקחת על בנייה מטעם בעל הבית, ומוכרת בתים בפרויקטים שלה.'],
]
export const cardText = () => CARD.map(([k, v]) => `${k}: ${v}`).join('\n')

export const PLACES = [
  { id: 'google', name: 'Google Business Profile', to: 'https://business.google.com/', why: 'הכי חשוב: המפה והחיפושים המקומיים', todo: 'קטגוריה ראשית "חברת בנייה" או "קבלן בנייה", קישור לאתר, תמונות של הפרויקטים' },
  { id: 'easy', name: 'Easy', to: 'https://easy.co.il/', why: 'העסק כבר מופיע שם, עם הכתובת', todo: 'לבקש בעלות על הדף, ולהשלים טלפון, אתר ותמונות' },
  { id: 'b144', name: 'B144 של בזק', to: 'https://www.b144.co.il/selfRegister/', why: 'מדורג בגוגל על "קבלני בניין בהוד השרון"', todo: 'רישום עצמי חינם. האישור לוקח עד שני ימי עסקים' },
  { id: 'midrag', name: 'מידרג', to: 'https://biz.midrag.co.il/', why: 'מופיע בעמוד הראשון על פיקוח ועל קבלנים', todo: 'לבדוק את תנאי ההצטרפות והעלות לפני שמתחייבים' },
  { id: 'd', name: 'דפי זהב', to: 'https://www.d.co.il/', why: 'אינדקס ותיק שגוגל מכיר', todo: 'לבדוק אם העסק כבר רשום, ולעדכן פרטים' },
  { id: 'bing', name: 'Bing Places', to: 'https://www.bingplaces.com/', why: 'גם בשביל התשובות של ChatGPT', todo: 'אפשר לייבא ישר מפרופיל גוגל' },
  { id: 'apple', name: 'Apple Business Connect', to: 'https://businessconnect.apple.com/', why: 'המפות של אייפון', todo: 'להוסיף את המשרד עם אותם פרטים' },
  { id: 'theindex', name: 'THE INDEX', to: 'https://theindex.co.il/for-business/', why: 'אינדקס עסקים ישראלי', todo: 'דף חינם, אימות בקוד SMS' },
]

const PAGES = { szold: ['הנרייטה סאלד 22-24', '/projects/henrietta-sald-22-24'], hankin: ['חנקין 41', '/projects/project-hankin-41'], yordei: ['יורדי הים 3', '/projects/yordei-hayam-3'], group: ['', '/villas-sharon'] }
export const PARTNER_PAGES = [['szold', 'הנרייטה סאלד 22-24'], ['hankin', 'חנקין 41'], ['yordei', 'יורדי הים 3'], ['group', 'כמה פרויקטים, או כללי']]
/* שותפים שכבר כתובים באתר ליד הפרויקטים (villasPage.js) */
export const PARTNERS = [
  { id: 'nadelstitzer', name: "בני נדלסטיצ'ר", role: 'אדריכל', page: 'szold' },
  { id: 'shahar', name: 'רמי שחר', role: 'אדריכל', page: 'yordei' },
]
export function partnerText({ name = '', page = 'group' }) {
  const [project, path] = PAGES[page] || PAGES.group
  const first = String(name).trim().split(/\s+/)[0]
  return `היי${first ? ` ${first}` : ''}, כאן קבוצת קורקוס.\n${project ? `${project} מופיע אצלנו באתר. אם הוא מופיע גם אצלכם` : 'אם פרויקט משותף שלנו מופיע אצלכם באתר'}, נשמח שתוסיפו קישור לעמוד שלנו:\n${SITE}${path}\nואם חסר אצלנו קרדיט או פרט שלכם, כתבו לי ונתקן.\nתודה!`
}

/* ---------- שמירה (רק צוות האתר, לפי ה-RLS) ---------- */
const T = () => supabase.from('engine_docs')
export async function loadOffsite() {
  const { data, error } = await T().select('id,data').eq('collection', 'offsite').limit(1000)
  if (error) throw new Error('הרשימה לא נטענה. בודקים את החיבור ומנסים שוב')
  return Object.fromEntries((data || []).map((r) => [r.id, r.data]))
}
export async function saveOffsite(id, data) {
  const { data: out, error } = await T().upsert({ collection: 'offsite', id, data }, { onConflict: 'collection,id' }).select('id')
  if (error || !out?.length) throw new Error('השינוי לא נשמר. מנסים שוב')
}
export async function removeOffsite(id) {
  const { data: out, error } = await T().delete().eq('collection', 'offsite').eq('id', id).select('id')
  if (error || !out?.length) throw new Error('לא נמחק. מנסים שוב')
}
