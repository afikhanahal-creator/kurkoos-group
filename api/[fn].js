// ============================================================
// שער ה-API היחיד של האתר.
//
// למה קובץ אחד ולא חמישה: Vercel אורזת כל קובץ בתיקיית api לחבילת
// פונקציה נפרדת, וכל חבילה נשמרת מחדש בכל deployment ונספרת במכסת
// ה-Function Storage. חמישה קבצים = פי חמישה אחסון על כל גרסה
// שעולה לאוויר. כאן יש נתיב דינמי אחד, [fn], שמנתב פנימה אל
// המטפלים שיושבים בתיקיית server. הכתובות הציבוריות לא השתנו:
//   POST /api/notify-lead
//   POST /api/newsletter-subscribe
//   POST /api/analytics
//   POST /api/generate-image
//   POST /api/claude         (מנוע התוכן: Claude)
//   POST /api/engine-image   (מנוע התוכן: סטודיו התמונות)
//   POST /api/metricool      (מנוע התוכן: תזמון לערוצים דרך Metricool, תמיד כטיוטה)
//   POST /api/video-gen      (מנוע התוכן: יצירת וידאו מפרומפט, משימה אסינכרונית)
//   GET  /api/status         (מנוע התוכן: אילו שירותים מחוברים, בלי סודות)
//   POST /api/finance       (מערכת החשבוניות: Gmail, סריקה, קריאת חשבוניות ע"י Claude)
//   GET  /api/finance-oauth (חזרה מחלון ההרשאה של Google)
//   *    /api/quotes        (הצעות מחיר: מסמכים, קישורים ללקוח, קריאת כתב יד ע"י Claude)
//   *    /api/budget        (תקציב פרויקטים: תזכורות וואטסאפ יומיות, הודעת בדיקה, דוח לקישור שיתוף)
//   GET  /api/sitemap        (וגם /sitemap.xml דרך rewrite)
//   GET  /api/indexnow       (cron יומי, מודיע ל-Bing על עמודים חדשים)
//   POST /api/social-videos  (סרטונים לסושיאל: מה פורסם ברשתות ומתי, קריאה בלבד)
//   POST /api/search-console (אדמין: דירוגים, חשיפות וקליקים מ-Google Search Console, קריאה בלבד)
//   POST /api/wa-lead       (ממערכת אפיק הנחל: פנייה מכפתור וואטסאפ באתר נכנסת ללוח הלידים)
//   POST /api/library       (אדמין: מרכז הידע, מסמכים וקורסים; type open: מסמך אחד לפי קישור שיתוף)
//   POST /api/academy       (Kurkoos Academy: פורטל הסטודנטים וניהולו. עוגייה משלו, הרשאות בשרת לכל פעולה)
//   POST /api/course-invites (אדמין: עשרת מפגשי הקורס עם שלומי, נשלחים מהיומן של אפיק הנחל דרך Google Calendar)
//   POST /api/reviews       (אדמין: בקשות ביקורת בגוגל בוואטסאפ, אחת בכל פעם, בקצב ובשעות)
//   POST /api/ops            (אדמין: אחסון, פרסומים, עלות AI וכתבות, ללוח "מאחורי הקלעים")
//   *    /api/ai-control     (מרכז הבקרה של AI: צריכה, תדירות, תקציב, המלצות; קליטת שימוש ממערכות אחרות)
//
// בונוס: כל המטפלים חולקים עכשיו instance אחד, כך שהמטמון בזיכרון
// של האנליטיקס נשמר בין קריאות במקום להתפזר בין חמש פונקציות.
// ============================================================

const ROUTES = {
  'notify-lead': () => import('../server/notify-lead.js'),
  'newsletter-subscribe': () => import('../server/newsletter-subscribe.js'),
  analytics: () => import('../server/analytics.js'),
  'generate-image': () => import('../server/generate-image.js'),
  claude: () => import('../server/claude.js'),
  'engine-image': () => import('../server/engine-image.js'),
  metricool: () => import('../server/metricool.js'),
  sitemap: () => import('../server/sitemap.js'),
  indexnow: () => import('../server/indexnow.js'),
  'article-images': () => import('../server/article-images.js'),
  transcribe: () => import('../server/transcribe.js'),
  tts: () => import('../server/tts.js'),
  'video-gen': () => import('../server/video-gen.js'),
  status: () => import('../server/status.js'),
  'fetch-url': () => import('../server/fetch-url.js'),
  finance: () => import('../server/finance.js'),
  'finance-oauth': () => import('../server/finance.js'),
  'finance-whatsapp': () => import('../server/finance.js'),
  'finance-drive-hook': () => import('../server/finance.js'),
  quotes: () => import('../server/quotes.js'),
  budget: () => import('../server/budget.js'),
  'ai-control': () => import('../server/ai-control.js'),
  'social-videos': () => import('../server/social-videos.js'),
  'search-console': () => import('../server/search-console.js'),
  ops: () => import('../server/ops.js'),
  reviews: () => import('../server/reviews.js'),
  library: () => import('../server/library.js'),
  academy: () => import('../server/academy.js'),
  'course-invites': () => import('../server/course-invites.js'),
  'wa-lead': () => import('../server/wa-lead.js'),
}

/* Every request runs inside the job of its route (src/lib/aiControl/registry.js), so each AI call it makes is recorded
   under that job in the control center (server/_ai-usage.js). Loaded lazily: a public page view pays nothing for it. */
async function inJob(route, req, run) {
  const { jobForRequest } = await import('../src/lib/aiControl/registry.js')
  const url = new URL(String(req?.url || '/'), 'http://x')
  const job = jobForRequest(route, { action: url.searchParams.get('action'), method: req?.method })
  if (!job) return run()
  const { withJob } = await import('../server/_ai-usage.js')
  return withJob(job, run)
}

/* שם המטפל מגיע מהסגמנט הדינמי של הנתיב. יש גיבוי לקריאה מתוך
   req.url כדי שהניתוב יעבוד גם אם ה-query לא אוכלס משום סיבה. */
export function resolveRoute(req) {
  const fromQuery = req?.query?.fn
  const direct = Array.isArray(fromQuery) ? fromQuery[0] : fromQuery
  if (direct && Object.hasOwn(ROUTES, direct)) return direct

  const path = String(req?.url || '').split('?')[0]
  const last = decodeURIComponent(path.split('/').filter(Boolean).pop() || '')
  return Object.hasOwn(ROUTES, last) ? last : null
}

/* Members of the finance system other than admins (accountant, employee, finance manager) have a
   Supabase account, and the site's handlers trust any signed-in user. They are kept to /api/finance.
   Public routes (lead form, newsletter, sitemap) and cron calls are not affected. */
const FINANCE_ONLY_OK = new Set(['finance', 'finance-oauth', 'finance-whatsapp', 'finance-drive-hook', 'notify-lead', 'newsletter-subscribe', 'sitemap', 'indexnow'])
// ai-control is NOT here: a finance-only account never reaches the control center (it changes schedules of the site's jobs)
async function financeOnly(req) {
  const auth = String(req.headers?.authorization || '')
  const token = auth.replace(/^Bearer\s+/i, '').trim()
  if (!token || token.split('.').length !== 3) return false   // no user token (public call, or a cron secret)
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return false
  // fin_is_external: a finance member who is not a finance admin; is_finance_only: a finance member (admins too) who is
  // not on the site staff list (supabase/site_staff.sql). Either one keeps the account to /api/finance.
  const ask = (fn) => fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' })
    .then((r) => (r.ok ? r.json() : false)).catch(() => false)   // function not installed yet, or not a user token
  const [ext, only] = await Promise.all([ask('fin_is_external'), ask('is_finance_only')])
  return ext === true || only === true
}

export default async function handler(req, res) {
  const route = resolveRoute(req)
  if (!route) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  if (!FINANCE_ONLY_OK.has(route) && await financeOnly(req)) {
    res.status(403).json({ error: 'החשבון הזה מורשה למערכת הנהלת החשבונות בלבד' })
    return
  }

  // one registered Google return address serves two systems: a state that starts with "gsc." belongs to the search rankings
  if (route === 'finance-oauth' && /[?&]state=gsc\./.test(String(req.url || ''))) {
    return (await import('../server/search-console.js')).signInReturn(req, res)
  }
  // ...and "cal." to the course invites (the calendar of the Afik Hanahal account)
  if (route === 'finance-oauth' && /[?&]state=cal\./.test(String(req.url || ''))) {
    return (await import('../server/course-invites.js')).signInReturn(req, res)
  }

  // ...and "mail." to the summaries of the lessons, which are sent from the mail of Afik Hanahal
  if (route === 'finance-oauth' && /[?&]state=mail\./.test(String(req.url || ''))) {
    return (await import('../server/_recap-mail.js')).signInReturn(req, res)
  }

  const mod = await ROUTES[route]()
  return inJob(route, req, () => mod.default(req, res))
}
