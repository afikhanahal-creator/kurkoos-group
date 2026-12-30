/* ============================================================
   Prerender סטטי, רץ אחרי vite build.
   האתר הוא SPA: סורקים שלא מריצים JavaScript (חלק מסורקי ה-AI
   ומנועי חיפוש משניים) רואים עמוד ריק. הסקריפט מייצר עבור כל עמוד
   תוכן קובץ dist/<route>/index.html עם:
   - title / description / canonical / Open Graph נכונים לעמוד
   - Structured Data (Article / FAQPage / DefinedTermSet / Breadcrumb)
   - תוכן העמוד עצמו כ-HTML קריא בתוך #root
   Vercel מגיש קבצים מהדיסק לפני ה-rewrite ל-index.html, כך שהסורק
   מקבל HTML מלא, בעוד React מחליף את התוכן בגרסה החיה בטעינה.
   כל הנתונים נמשכים מקבצי המקור בזמן build, אפס תחזוקה ידנית.
   ============================================================ */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
/* כותרות, תיאורים, פירורי לחם ו-Article נלקחים מ-src/lib/seo.js, אותו מקור
   ש-Seo.jsx משתמש בו בזמן ריצה. כך ה-HTML הסטטי והעמוד החי זהים. */
const {
  SITE_URL: SITE, BRAND, HOME_CRUMB, COLUMNS, PAGE_META, PAGE_CRUMBS,
  composeTitle, clampDescription, breadcrumbLd, articleCrumbs, articleLd, videoLd,
  articleSeoTitle, articleSeoDescription, faqHubLd, articleFaqLd,
} = await import(pathToFileURL(join(root, 'src/lib/seo.js')).href)
const { ABOUT_VISION } = await import(pathToFileURL(join(root, 'src/data/aboutVision.js')).href)
const { srcOfResponsive } = await import(pathToFileURL(join(root, 'src/lib/responsiveImage.js')).href)
const { relatedArticles } = await import(pathToFileURL(join(root, 'src/lib/related.js')).href)
const FACTS = await import(pathToFileURL(join(root, 'src/data/pageFacts.js')).href)
/* כותרת ותיאור של עמוד קבוע, מהמקור המשותף */
const meta = (path) => {
  const m = PAGE_META[path]
  if (!m) throw new Error(`prerender: חסרים כותרת ותיאור ל-${path} ב-src/lib/seo.js`)
  return m
}
const crumbsFor = (path, name) => PAGE_CRUMBS[path] || [HOME_CRUMB, { name, path }]

if (!existsSync(join(dist, 'index.html'))) {
  console.error('prerender: dist/index.html לא נמצא, הריצו vite build קודם')
  process.exit(1)
}
/* dist/index.html משמש גם כעמוד הבית הסטטי. לכן את מעטפת ה-SPA הנקייה
   שומרים לפני הכול ב-dist/app-shell.html, ואליה מפנה ה-rewrite ב-vercel.json.
   בלי ההפרדה, כל כתובת שאין לה קובץ סטטי הייתה מקבלת את תוכן עמוד הבית.
   בהרצה חוזרת (check-routing מייבא את הקובץ הזה) קוראים מהמעטפת, כי
   index.html כבר מכיל את עמוד הבית. */
const SHELL = join(dist, 'app-shell.html')
/* המעטפת מוגשת לכל כתובת שאין לה קובץ סטטי, כולל כתובות שלא קיימות. אם
   היא נושאת את ה-canonical וה-og:url של עמוד הבית, כל כתובת שגויה אומרת
   לסורק "אני עותק של עמוד הבית" לפני שה-JavaScript רץ. לכן במעטפת שני
   התגים מוחלפים בסימון ריק. Seo.jsx כותב canonical נכון בזמן ריצה לכל עמוד
   אמיתי, ועמוד 404 נשאר בלי canonical. renderPage מחזיר את התגים לכל עמוד
   סטטי, כך שהעמודים המרונדרים לא משתנים. */
const CANON_SLOT = '<!--seo:canonical-->'
const OGURL_SLOT = '<!--seo:og-url-->'
const CANON_RE = /<link rel="canonical" href="[^"]*" \/>/
const OGURL_RE = /<meta property="og:url" content="[^"]*" \/>/
if (!existsSync(SHELL)) {
  const shell = readFileSync(join(dist, 'index.html'), 'utf8')
  if (!CANON_RE.test(shell) || !OGURL_RE.test(shell)) {
    console.error('prerender: לא נמצאו תגי canonical / og:url ב-index.html, המעטפת לא תנוקה')
    process.exit(1)
  }
  writeFileSync(SHELL, shell.replace(CANON_RE, CANON_SLOT).replace(OGURL_RE, OGURL_SLOT))
}
/* הנתונים המובנים של הארגון ב-index.html כתובים מרווחים, כדי שיהיה נוח לערוך
   אותם. כאן הם נדחסים לשורה אחת: אותו JSON בדיוק, בלי הרווחים. הבלוק הזה חוזר
   בכל אחד מהעמודים הסטטיים, והרווחים לבדם עלו כמגה וחצי בתוצר ה-build. */
const compactLd = (html) => html.replace(
  /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g,
  (all, open, body, close) => {
    try { return open + JSON.stringify(JSON.parse(body)).replace(/</g, '\\u003c') + close } catch { return all }
  },
)
const baseHtml = compactLd(readFileSync(SHELL, 'utf8'))
  .replace(CANON_SLOT, '<link rel="canonical" href="" />')
  .replace(OGURL_SLOT, '<meta property="og:url" content="" />')

/* כתבות עם תאריך עתידי מוסתרות באתר עד התאריך שלהן. גם כאן: בלי עמוד
   סטטי ובלי רשימה, אחרת הן נחשפות לסורקים בבנייה הראשונה. */
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })
const isLive = (a) => !a.date || String(a.date).slice(0, 10) <= TODAY

/* ---------- עזרים ---------- */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/* data-prerender מסמן את הבלוקים שנכתבו כאן. Seo.jsx מוחק אותם כשהוא מזריק
   את הנתונים המובנים של העמוד בזמן ריצה, כדי שגוגל לא יראה כל בלוק פעמיים. */
const ldJson = (obj) => `<script type="application/ld+json" data-prerender>${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`

/* המרת markdown מינימלית (##, ###, רשימות, רשימה ממוספרת, טבלה, מודגש) ל-HTML קריא.
   אותם כללים כמו src/lib/miniMarkdown.jsx, כדי שהסורק יקרא את מה שהקורא רואה. */
function mdToHtml(md) {
  const out = []
  let list = null
  let olist = null
  let table = null
  const inline = (s) => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, '<a href="$2">$1</a>')
    /* קישור למקור חיצוני (gov.il, בנק ישראל): נפתח בלשונית חדשה, כמו בעמוד החי */
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
  const flushList = () => {
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null }
    if (olist) { out.push(`<ol>${olist.join('')}</ol>`); olist = null }
    if (table) {
      const rows = table.filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)))
      if (rows.length) {
        out.push('<table><thead><tr>' + rows[0].map((c) => `<th scope="col">${inline(c)}</th>`).join('') + '</tr></thead><tbody>' +
          rows.slice(1).map((r) => '<tr>' + r.map((c, k) => k === 0 ? `<th scope="row">${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('') + '</tr>').join('') +
          '</tbody></table>')
      }
      table = null
    }
  }
  for (const rawBlock of String(md || '').split(/\n{2,}/)) {
    for (const line of rawBlock.split('\n')) {
      const l = line.trim()
      if (!l) continue
      const ol = l.match(/^\d+\.\s+(.*)$/)
      if (l.startsWith('### ')) { flushList(); out.push(`<h3>${inline(l.slice(4))}</h3>`) }
      else if (l.startsWith('## ')) { flushList(); out.push(`<h2>${inline(l.slice(3))}</h2>`) }
      else if (l.startsWith('- ') || l.startsWith('* ')) { if (olist || table) flushList(); (list ||= []).push(`<li>${inline(l.slice(2))}</li>`) }
      else if (ol) { if (list || table) flushList(); (olist ||= []).push(`<li>${inline(ol[1])}</li>`) }
      else if (l.startsWith('|') && l.endsWith('|')) { if (list || olist) flushList(); (table ||= []).push(l.slice(1, -1).split('|').map((c) => c.trim())) }
      else { flushList(); out.push(`<p>${inline(l)}</p>`) }
    }
    flushList()
  }
  return out.join('\n')
}

/* הפרויקטים המפורסמים ב-CMS, נשלפים פעם אחת ל-build: לעמודי הפרויקטים ולסטטוס
   שבסקשן "הפרויקטים בפירוט" ב-/projects. בלי משתני סביבה או בלי גישה, רשימה
   ריקה: עמודי הפרויקטים מדולגים, וב-/projects מוצג הסטטוס מ-villasPage.js. */
/* A list of project pages (name, place, status), linking each one. `skip` leaves out the page it appears on. */
function allProjectsHtml(projects, heading, skip) {
  const t = (v) => (v && typeof v === 'object' ? (v.he || v.en || '') : String(v || '')).trim()
  const items = (projects || [])
    .filter((p) => p && p.slug && p.slug !== skip && /^[A-Za-z0-9\u0590-\u05FF_-]+$/.test(String(p.slug)) && t(p.name))
    .map((p) => {
      const where = t(p.location)
      const st = FACTS.PROJECT_STATUS_HE?.[p.status]
      return `<li><a href="/projects/${esc(p.slug)}">${esc(t(p.name))}${where ? `, ${esc(where)}` : ''}</a>${st ? `: ${esc(st)}` : ''}</li>`
    })
  return items.length ? `<h2>${esc(heading)}</h2><ul>${items.join('')}</ul>` : ''
}

let cmsProjectsP = null
function loadCmsProjects() {
  if (cmsProjectsP) return cmsProjectsP
  cmsProjectsP = (async () => {
    const SB_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
    const SB_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
    if (!SB_URL || !SB_KEY) {
      console.warn('prerender: אין משתני סביבה של Supabase, מדלגים על עמודי הפרויקטים')
      return []
    }
    try {
      const r = await fetch(
        `${SB_URL.replace(/\/$/, '')}/rest/v1/projects?is_published=eq.true&is_archived=eq.false` +
        `&select=slug,name,location,subtitle,description,hero_image_url,status,address,seo_description,project_type,units,units_label,floors,floors_label,architects,year,amenities,environment&order=sort_order.asc`,
        { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } },
      )
      if (r.ok) return await r.json()
      console.warn(`prerender: שליפת הפרויקטים מה-CMS החזירה ${r.status}, מדלגים על עמודי הפרויקטים`)
    } catch (e) {
      console.warn('prerender: אין גישה ל-CMS, מדלגים על עמודי הפרויקטים:', e.message)
    }
    return []
  })()
  return cmsProjectsP
}

/* סקשני העובדות מ-src/data/pageFacts.js, באותו סדר ובאותו טקסט כמו
   ב-components/sections/FactsSection.jsx בעמוד החי */
const factsHtml = (blocks, cmsStatus = {}) => blocks.map((b) =>
  `<h2>${esc(b.title)}</h2>` +
  (b.paras || []).map((p) => `<p>${esc(p)}</p>`).join('') +
  ((b.items || []).length ? '<ul>' + b.items.map((it) => {
    /* סטטוס הפרויקט מה-CMS, כמו בעמוד החי, ובלעדיו מ-villasPage.js */
    const status = it.cms ? FACTS.statusOf(it, cmsStatus) : ''
    return `<li><strong>${esc(it.t)}${status ? `. ${esc(status)}.` : ''}</strong> ${esc(it.d)}${it.to ? ` <a href="${esc(it.to)}">${esc(it.link || it.t)}</a>` : ''}</li>`
  }).join('') + '</ul>' : '') +
  ((b.links || []).length ? '<ul>' + b.links.map((l) => `<li><a href="${esc(l.to)}">${esc(l.label)}</a></li>`).join('') + '</ul>' : '')
).join('')

const faqLd = (faqs, pick = (f) => [f.q, f.a]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => { const [q, a] = pick(f); return { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } } }),
})

/* מסיר את הבלוק הסטטי לפני הציור הראשון, כדי שלא תהיה קפיצת פריסה כש-React
   נכנס. ה-CSP של האתר לא מתיר סקריפטים inline, ולכן vercel.json נושא את
   ה-hash של המחרוזת הזו בדיוק. scripts/check-routing.mjs מוודא ששניהם
   תואמים, כך שכל שינוי כאן בלי עדכון ה-hash יפיל את הבנייה במקום את האתר. */
export const SSR_STRIP = "document.currentScript.parentNode.querySelector('.ssr').remove()"
export const ssrStripHash = () =>
  'sha256-' + createHash('sha256').update(SSR_STRIP, 'utf8').digest('base64')

/* בניית עמוד: החלפת ה-head והזרקת תוכן סטטי ל-#root */
/* קישורי הניווט של האתר, בתוך ה-HTML הסטטי.
   הפוטר האמיתי מרונדר ע"י React, ולכן סורק שלא מריץ JavaScript לא רואה
   אף קישור פנימי בעמודים האלה. עמוד ללא קישורים נכנסים נסרק לעתים רחוקות.
   הסדר כאן הוא סדר החשיבות המסחרית, זהה ל-SiteNavigationElement שב-index.html:
   העמודים שאנחנו רוצים שיופיעו כקישורי אתר בתוצאות החיפוש הם הראשונים. */
const SITE_LINKS =
  `<nav aria-label="ניווט באתר"><h2>עמודים באתר</h2><ul>` +
  [
    ['/', 'דף הבית'],
    ['/projects', 'פרויקטים חדשים בהוד השרון'],
    ['/villas-sharon', 'בניית וילות בהוד השרון'],
    ['/bniyat-bayit-prati', 'בניית בית פרטי בכל הארץ'],
    ['/migrashim-vekarkaot', 'מגרשים וקרקעות'],
    ['/kablan-bniya-bayit-prati', 'קבלן בנייה לבית פרטי'],
    ['/bniyat-vila-sharon', 'בניית וילה בשרון'],
    ['/vilot-lemchira-sharon', 'וילות למכירה בשרון'],
    ['/hod-hasharon/bniya-vepikuach', 'חברת בנייה ופיקוח בהוד השרון'],
    ['/real-estate-sharon', 'נדל"ן בהוד השרון ובאזור המרכז'],
    ['/divisions/development', 'יזמות נדל"ן'],
    ['/divisions/execution', 'ביצוע ובנייה'],
    ['/divisions/supervision', 'ניהול ופיקוח פרויקטים'],
    ['/divisions/brokerage', 'תיווך ושיווק נכסים'],
    ['/team', 'הצוות שמאחורי קורקוס'],
    ['/about', 'אודות הקבוצה'],
    ['/livy-yazamim', 'ליווי יזמי נדל"ן'],
    ['/real-estate-glossary', 'מילון מונחי נדל"ן'],
    ['/real-estate-calculators', 'מחשבוני נדל"ן'],
    ['/shelot-ve-tshuvot', 'שאלות ותשובות'],
    ['/divisions/residential', 'מגורים'],
    ['/blog', 'הבלוג'],
    ['/careers', 'דרושים'],
    ['/mapat-atar', 'מפת האתר'],
  ].map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('') +
  `</ul></nav>`

/* a local image path as a full URL, for og:image */
const absImg = (src) => (!src ? '' : /^https?:/.test(src) ? src : SITE + src)

/* הצילומים מהשטח (data/sitePhotos.js), כמו בעמוד החי. קורא בלי JavaScript מקבל תמונות עם תיאור */
const { photosOf, PHOTOS_TITLE, PHOTOS_LEAD } = await import(pathToFileURL(join(root, 'src/data/sitePhotos.js')).href)
const photosHtml = (path) => { const l = photosOf(path); return l.length ? `<h2>${esc(PHOTOS_TITLE)}</h2><p>${esc(PHOTOS_LEAD)}</p>` + l.map((x) => `<figure><img src="${esc(x.src)}" alt="${esc(x.alt)}" width="${x.w}" height="${x.h}" loading="lazy"><figcaption>${esc(x.cap)}</figcaption></figure>`).join('') : '' }
function renderPage({ path, title, description, ogType = 'website', jsonLd = [], bodyHtml = '', image = '' }) {
  const fullTitle = composeTitle(title)
  description = clampDescription(description)
  const url = SITE + path
  let html = baseHtml
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(fullTitle)}</title>`)
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${esc(url)}$2`)
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(fullTitle)}$2`)
  html = html.replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  html = html.replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${esc(url)}$2`)
  html = html.replace(/(<meta property="og:type" content=")[^"]*(")/, `$1${esc(ogType)}$2`)
  /* תמונת שיתוף של העמוד (כריכת הכתבה), במקום תמונת ברירת המחדל של האתר */
  if (image) {
    html = html.replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(image)}$2`)
    html = html.replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${esc(image)}$2`)
    // the default image's size and alt describe the logo, not this photo
    html = html.replace(/\s*<meta property="og:image:(width|height)" content="[^"]*" \/>/g, '')
    html = html.replace(/(<meta property="og:image:alt" content=")[^"]*(")/, `$1${esc(fullTitle)}$2`)
  }
  html = html.replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${esc(fullTitle)}$2`)
  html = html.replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  if (jsonLd.length) html = html.replace('</head>', jsonLd.map(ldJson).join('\n') + '\n</head>')
  if (bodyHtml) {
    /* תוכן סטטי קריא במקום מסך הפתיחה, React מחליף אותו בגרסה החיה.

       הסקריפט הזעיר שאחריו מסיר את הבלוק עוד לפני הציור הראשון. בלעדיו
       הדפדפן צייר את הטקסט הסטטי, ואז React החליף אותו בעמוד האמיתי,
       וזו קפיצה של המון פיקסלים: CLS נמדד 0.9 בעמודים האלה מול סף של 0.1
       אצל גוגל, כלומר כשל בליבת מדדי החוויה.

       סורק שלא מריץ JavaScript לא מריץ גם את השורה הזו, ולכן הוא מקבל את
       התוכן הסטטי במלואו, בדיוק כמו קודם. גוגל, שכן מריץ, רואה את העמוד
       האמיתי של React, וגם זה כמו קודם. */
    const staticBlock =
      `<style>.ssr{display:none;max-width:760px;margin:0 auto;padding:24px 20px;font-family:system-ui,sans-serif;line-height:1.75;color:#16202e}.ssr h1{font-size:1.7rem;line-height:1.3}.ssr h2{font-size:1.25rem;margin-top:1.6em}.ssr h3{font-size:1.05rem}.ssr a{color:#16688c}.ssr-hold{font-family:inherit;font-size:1.05rem;color:#07293a}.ssr-hold h1{color:#07293a;font-size:1.9rem}.ssr-hold nav{display:none}.ssr.ssr-show{display:block}</style>` +
      /* the static copy is for crawlers and for a browser without JavaScript. A browser that runs the site never paints it
         (that was the flash: the plain copy for a tenth of a second, then the real page), except on a very slow load (main.jsx). */
      `<noscript><style>.ssr{display:block!important}</style></noscript>` +
      `<div class="ssr" dir="rtl">${bodyHtml}${SITE_LINKS}</div>` +
      ''
    html = html.replace(/(<div id="root">)[\s\S]*?(<\/div>\s*<\/body>)/, `$1${staticBlock}$2`)
  }
  const dir = join(dist, ...path.split('/').filter(Boolean))
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), html)
  return path
}

const done = []

/* ---------- 1. כתבות הטורים ---------- */

/* הכתבות שפורסמו לפי טור, גם בשביל מפת האתר (/mapat-atar) */
const ARTICLES_BY_COL = {}

for (const [dirName, col] of Object.entries(COLUMNS)) {
  const colDir = join(root, 'src', 'content', dirName)
  let files = []
  try { files = readdirSync(colDir).filter((f) => f.endsWith('.js')) } catch { continue }
  const articles = []
  for (const f of files) {
    try {
      const mod = await import(pathToFileURL(join(colDir, f)).href)
      const a = mod.default
      if (a?.slug && a.published !== false && isLive(a)) articles.push(a)
    } catch { /* קובץ בעייתי, מדלגים */ }
  }
  articles.sort((a, b) => String(b.date).localeCompare(String(a.date)))
  ARTICLES_BY_COL[dirName] = articles

  for (const a of articles) {
    const path = `${col.route}/${a.slug}`
    const body =
      `<h1>${esc(a.title)}</h1>` +
      `<p><em>${esc(col.label)}${a.date ? ` · <time datetime="${esc(a.date)}">${esc(a.date)}</time>` : ''}` +
      /* תאריך עדכון גלוי, כמו בעמוד החי: רק כשיש updated מאוחר מתאריך הפרסום */
      `${a.updated && String(a.updated) > String(a.date) ? ` · עודכן לאחרונה: <time datetime="${esc(a.updated)}">${esc(a.updated)}</time>` : ''}` +
      `${a.readingTime ? ` · ${esc(a.readingTime)}` : ''}</em></p>` +
      (a.excerpt ? `<p><strong>${esc(a.excerpt)}</strong></p>` : '') +
      /* תמונת הכריכה ותמונות הגוף, כמו בעמוד החי (ArticleBody): צילומים אמיתיים מאתרי הקבוצה */
      (srcOfResponsive(a.cover) ? `<img src="${esc(srcOfResponsive(a.cover))}" alt="${esc(a.coverAlt || a.title)}" width="1200" height="675">` : '') +
      (a.video && a.video.src ? `<video src="${esc(a.video.src)}" poster="${esc(a.video.poster || '')}" controls preload="none" playsinline width="360" height="640" aria-label="${esc(a.video.title || a.title)}"></video>` : '') +
      mdToHtml(a.body) +
      (Array.isArray(a.images) ? a.images.filter((x) => x && x.url).map((x) => `<figure><img src="${esc(x.url)}" alt="${esc(x.alt || a.title)}" loading="lazy" width="1200" height="675">${x.alt ? `<figcaption>${esc(x.alt)}</figcaption>` : ''}</figure>`).join('') : '') +
      /* "עוד מהמדריך": אותה בחירה כמו בעמוד החי (src/lib/related.js) */
      (() => {
        const rel = relatedArticles(a, articles, 3)
        return rel.length ? `<h2>עוד מהמדריך</h2><ul>` + rel.map((r) => `<li><a href="${col.route}/${r.slug}">${esc(r.title)}</a></li>`).join('') + `</ul>` : ''
      })() +
      `<p><a href="${col.route}">לכל הכתבות ב${esc(col.index)}</a> · <a href="/">${BRAND}</a></p>`
    done.push(renderPage({
      path,
      title: articleSeoTitle(a, col.label),
      description: articleSeoDescription(a),
      ogType: 'article',
      image: srcOfResponsive(a.cover) || '',
      jsonLd: [
        articleLd(a, path, srcOfResponsive(a.cover) || undefined),
        breadcrumbLd(articleCrumbs(col, a)),
        videoLd(a),
        /* השאלות והתשובות שבסוף הכתבה, אותו טקסט שמופיע בגוף העמוד */
        articleFaqLd(a),
      ].filter(Boolean),
      bodyHtml: body,
    }))
  }

  /* עמוד האינדקס של הטור, רשימת כל הכתבות כקישורים קריאים */
  const listHtml =
    `<h1>${esc(col.index)}</h1>` +
    `<p>כתבות ומדריכים מקצועיים מבית ${BRAND}.</p>` +
    articles.map((a) =>
      `<h2><a href="${col.route}/${a.slug}">${esc(a.title)}</a></h2><p>${esc(a.excerpt || '')}</p>`
    ).join('\n')
  done.push(renderPage({
    path: col.route,
    title: meta(col.route).title,
    description: meta(col.route).description,
    jsonLd: [breadcrumbLd([HOME_CRUMB, col.parent, { name: col.index, path: col.route }])],
    bodyHtml: listHtml,
  }))
}

/* ---------- 2. מילון המונחים ---------- */
{
  const { glossaryGroups } = await import(pathToFileURL(join(root, 'src/data/glossary.js')).href)
  /* הכותרת והתיאור של המילון ב-seo.js נוקבים במספר המונחים (מספר בכותרת מעלה CTR).
     נוסף או הוסר מונח: הבנייה נכשלת כאן עד שמעדכנים את המספר ב-PAGE_META. */
  {
    const termCount = glossaryGroups.reduce((n, g) => n + (g.terms?.length || 0), 0)
    const gm = meta('/real-estate-glossary')
    if (!gm.title.includes(String(termCount)) || !gm.description.includes(String(termCount))) {
      console.error(`prerender: במילון ${termCount} מונחים, אבל הכותרת או התיאור ב-PAGE_META['/real-estate-glossary'] נוקבים במספר אחר`)
      process.exit(1)
    }
  }
  const terms = glossaryGroups.flatMap((g) => g.terms)
  const body =
    `<h1>מילון מונחי נדל"ן</h1>` +
    `<p>הגדרות ברורות למונחי המפתח בעולם הנדל"ן, התכנון והבנייה בישראל, מבית ${BRAND}.</p>` +
    glossaryGroups.map((g) =>
      `<h2>${esc(g.title)}</h2>` + g.terms.map((t) => `<h3 id="${t.id}">${esc(t.term)}</h3><p>${esc(t.def)}</p>`).join('\n')
    ).join('\n')
  done.push(renderPage({
    path: '/real-estate-glossary',
    ...meta('/real-estate-glossary'),
    jsonLd: [
      {
        '@context': 'https://schema.org', '@type': 'DefinedTermSet',
        name: 'מילון מונחי נדל"ן', url: `${SITE}/real-estate-glossary`,
        hasDefinedTerm: terms.map((t) => ({ '@type': 'DefinedTerm', name: t.term, description: t.def, url: `${SITE}/real-estate-glossary#${t.id}` })),
      },
      breadcrumbLd([HOME_CRUMB, { name: 'מילון מונחי נדל"ן', path: '/real-estate-glossary' }]),
    ],
    bodyHtml: body,
  }))
}

/* ---------- 3. עמודי הדיוויזיות (שירותים) ---------- */
{
  const { divisions } = await import(pathToFileURL(join(root, 'src/data/divisions.js')).href)
  const { SERVICE_AREA_LD } = await import(pathToFileURL(join(root, 'src/data/site.js')).href)
  for (const d of divisions) {
    const path = `/divisions/${d.slug}`
    const faqs = d.faqs || []
    const body =
      `<h1>${esc(d.hero?.title?.he || d.menuTitle.he)}</h1>` +
      (d.answer ? `<p><strong>${esc(d.answer.he)}</strong> <a href="${esc(d.answer.link.to)}">${esc(d.answer.link.label)}</a></p>` : '') +
      `<p>${esc(d.intro.he)}</p>` +
      (d.related?.length ? '<ul>' + d.related.map((r) => `<li><a href="${esc(r.to)}">${esc(r.label)}</a></li>`).join('') + '</ul>' : '') +
      (d.why?.length ? `<h2>למה ${esc(d.name.he)}</h2><ul>` + d.why.map((w) => `<li><strong>${esc(w.title.he)}</strong>: ${esc(w.desc.he)}</li>`).join('') + '</ul>' : '') +
      (faqs.length ? '<h2>שאלות נפוצות</h2>' + faqs.map((f) => `<h3>${esc(f.q.he)}</h3><p>${esc(f.a.he)}</p>`).join('\n') : '') +
      photosHtml(path) +
      `<p><a href="/contact">השארת פרטים</a> · <a href="/projects">הפרויקטים שלנו</a></p>`
    done.push(renderPage({
      path,
      image: absImg(d.hero?.image),
      title: d.seoTitle || d.menuTitle.he,
      description: d.seoDescription || d.intro.he,
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'Service', name: d.serviceName || d.menuTitle.he, serviceType: d.serviceName || d.menuTitle.he, description: d.intro.he, provider: { '@id': `${SITE}/#organization` }, areaServed: d.nationwide ? [...SERVICE_AREA_LD, { '@type': 'Country', name: 'ישראל' }] : SERVICE_AREA_LD, url: SITE + path },
        ...(faqs.length ? [faqLd(faqs, (f) => [f.q.he, f.a.he])] : []),
        breadcrumbLd([HOME_CRUMB, { name: d.menuTitle.he, path }]),
      ],
      bodyHtml: body,
    }))
  }
}

/* ---------- 4. עמוד השרון, מחשבונים, מנטורינג ---------- */
{
  const sharonFaqs = [
    ['אילו שירותי נדל"ן קורקוס גרופ מציעה באזור השרון?', 'קורקוס גרופ מאגדת ארבע זרועות פעילות: יזמות נדל"ן (קורקוס יזמות), ביצוע ובנייה (ראיתה), ניהול ופיקוח פרויקטים (שכינתא) ותיווך ושיווק נכסים (אפיק הנחל).'],
    ['איפה נמצא המשרד שלכם?', 'המשרד שלנו נמצא ברחוב הנגר 24 בהוד השרון, מגדלי Amy קומה 2. שעות הפעילות: ימים א׳ עד ה׳ בין 9:00 ל-18:00.'],
    ['באילו אזורים אתם פועלים?', 'הבסיס שלנו בהוד השרון והפעילות מתרכזת באזור השרון והמרכז, לצד פרויקטים נבחרים בשיווק ובליווי ברחבי הארץ.'],
  ]
  done.push(renderPage({
    path: '/real-estate-sharon',
    ...meta('/real-estate-sharon'),
    jsonLd: [faqLd(sharonFaqs, (f) => f), breadcrumbLd([HOME_CRUMB, { name: 'נדל"ן בהוד השרון ובאזור המרכז', path: '/real-estate-sharon' }])],
    bodyHtml:
      `<h1>נדל"ן בהוד השרון ובאזור המרכז</h1>` +
      `<p>קורקוס גרופ היא קבוצת נדל"ן שמשרדה ברחוב הנגר 24 בהוד השרון. הקבוצה פועלת בארבעה תחומים משלימים: יזמות נדל"ן, ביצוע ובנייה, ניהול ופיקוח פרויקטים, ותיווך ושיווק נכסים, עם פעילות באזור השרון והמרכז ופרויקטים נבחרים ברחבי הארץ.</p>` +
      `<p>מחפשים חברת בנייה ופיקוח בהוד השרון? ראיתה בונה ושכינתא מפקחת מטעם בעל הבית, בשתי זרועות נפרדות. <a href="/hod-hasharon/bniya-vepikuach">חברת בנייה ופיקוח בהוד השרון: כל הפרטים</a></p>` +
      `<ul><li><a href="/divisions/development">יזמות נדל"ן</a></li><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li><li><a href="/divisions/brokerage">תיווך ושיווק נכסים</a></li></ul>` +
      factsHtml(FACTS.SHARON_FACTS) +
      sharonFaqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n'),
  }))

  const { BUYER_FAQS } = await import(pathToFileURL(join(root, 'src/data/buyerFaqs.js')).href)
  const { PRIVATE_HOUSE_GUIDES } = await import(pathToFileURL(join(root, 'src/data/villasPage.js')).href)
  const { VILLAS_FAQS, VILLA_PATHS, VILLA_PATH_FAQS, VILLA_AREAS } = await import(pathToFileURL(join(root, 'src/data/villasPage.js')).href)
  const villaFaqs = [
    ...VILLA_PATH_FAQS.map((f) => [f.q, f.a]),
    ...VILLAS_FAQS.map((f) => [f.q, f.a]),
    ...BUYER_FAQS.map((f) => [f.q, f.a]),
  ]
  done.push(renderPage({
    path: '/villas-sharon',
    ...meta('/villas-sharon'),
    jsonLd: [faqLd(villaFaqs, (f) => f), breadcrumbLd([HOME_CRUMB, { name: 'בניית וילות ובתים פרטיים', path: '/villas-sharon' }])],
    bodyHtml:
      `<h1>בניית וילות ובתים פרטיים בהוד השרון</h1>` +
      `<p>קורקוס גרופ היא קבוצת נדל"ן מהוד השרון הבונה וילות ובתים פרטיים באזור השרון. הקבוצה מקימה כיום את יורדי הים 3 בשכונת גרינברג, את הנרייטה סאלד 22-24 במערב הוד השרון ואת חנקין 41 במגדיאל. הביצוע נעשה על ידי ראיתה, זרוע הביצוע של הקבוצה, והפיקוח על ידי שכינתא.</p>` +
      photosHtml('/villas-sharon') +
      `<h2>לקנות או לבנות וילה בהוד השרון?</h2>` +
      VILLA_PATHS.map((x) => `<h3>${esc(x.title)}</h3><p>${esc(x.desc)} <a href="${esc(x.to)}">${esc(x.cta)}</a></p>`).join('') +
      `<h2>${esc(VILLA_AREAS.title)}</h2><p>${esc(VILLA_AREAS.lead)}</p>` + VILLA_AREAS.items.map((x) => `<h3>${esc(x.h)}</h3><p>${esc(x.p)}${x.to ? ` <a href="${esc(x.to)}">${esc(x.label)}</a>` : ''}</p>`).join('') +
      `<h2>יורדי הים 3, שכונת גרינברג</h2>` +
      `<p>שתי וילות פרטיות על מגרשים של למעלה מחצי דונם לכל יחידה. כל בית כ-300 מ"ר בנוי בשלושה מפלסים, עם קומת מרתף הכוללת שתי סוויטות פרטיות, חדר גג, וגינה פרטית רחבה עם בריכת שחייה מאושרת 4x9 מטר. אדריכל: רמי שחר. סטטוס: בתכנון.</p>` +
      `<h2>הנרייטה סאלד 22-24, מערב הוד השרון</h2>` +
      `<p>מתחם אינטימי של ארבע יחידות דו משפחתיות לשמונה משפחות, עם כניסה פרטית ומאובטחת לדיירי המתחם בלבד. לכל יחידה מגרש 380 מ"ר הרשום בטאבו כבעלות פרטית, כ-300 מ"ר בנוי בשלושה מפלסים הכוללים 7 חדרים, 4 חדרי רחצה ו-2 מרפסות, כניסה נפרדת למפלס המרתף וחצר פרטית עם בריכת שחייה 3x6 מטר. מבוצע תחת היתרי בנייה מאושרים. אדריכל: בני נדלסטיצ\'ר. סטטוס: בבנייה, מסירה מתוכננת ל-2027.</p>` +
      `<h2>חנקין 41, שכונת מגדיאל</h2>` +
      `<p>פרויקט בוטיק אקסקלוסיבי של שש דירות יוקרה בבניין אחד, עם תכנון אדריכלי מוקפד, מרפסות מרווחות, שתי חניות נפרדות בחניון תת קרקעי לכל דירה וגינה פרטית בשטח כ-150 מ"ר. אדריכל: בני נדלסטיצ\'ר. סטטוס: בבנייה.</p>` +
      `<ul><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li><li><a href="/projects">כל הפרויקטים</a></li></ul>` +
      villaFaqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n') +
      /* אותה רשימת מדריכים שהעמוד החי מציג מתחת לשאלות (FaqCta) */
      `<h2>מדריכים שכדאי לקרוא לפני שמחליטים</h2><ul>` +
      PRIVATE_HOUSE_GUIDES.map((g) => `<li><a href="${esc(g.to)}">${esc(g.label)}</a></li>`).join('') + `</ul>`,
  }))

  const calcFaqs = [
    ['מה זה לוח שפיצר?', 'לוח שפיצר הוא שיטת ההחזר הנפוצה ביותר למשכנתאות בישראל: ההחזר החודשי קבוע לאורך התקופה, כאשר בתחילת הדרך רובו ריבית ומעט קרן, והיחס מתהפך בהדרגה עם השנים.'],
    ['איך מחשבים תשואה משכירות?', 'תשואה שנתית ברוטו היא סך שכר הדירה השנתי חלקי מחיר הנכס, כפול 100. לתשואה נטו מפחיתים מההכנסה השנתית את ההוצאות השוטפות.'],
    ['כמה הון עצמי צריך כדי לקנות דירה?', 'לפי הוראות בנק ישראל, לרוכשי דירה יחידה נדרש הון עצמי של 25% לפחות, למשפרי דיור 30%, ולמשקיעים 50%.'],
  ]
  done.push(renderPage({
    path: '/real-estate-calculators',
    ...meta('/real-estate-calculators'),
    jsonLd: [faqLd(calcFaqs, (f) => f), breadcrumbLd([HOME_CRUMB, { name: 'מחשבוני נדל"ן', path: '/real-estate-calculators' }])],
    bodyHtml:
      `<h1>מחשבון משכנתא ומחשבון תשואה לנדל"ן</h1><p>כמה תחזירו כל חודש, וכמה הנכס באמת מכניס. מחשבון החזר חודשי למשכנתא לפי לוח שפיצר ומחשבון תשואת שכירות ברוטו ונטו. החישוב מתבצע בדפדפן, להערכה ראשונית בלבד ואינו ייעוץ פיננסי.</p>` +
      `<h2>מחשבון החזר חודשי למשכנתא</h2><h2>מחשבון תשואת שכירות</h2>` +
      factsHtml(FACTS.CALC_FACTS) +
      calcFaqs.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n'),
  }))

  /* מרכז שאלות ותשובות. השאלות, התשובות וה-FAQPage מ-src/data/faqHub.js,
     אותו מקור שהעמוד החי מרנדר. כל שאלה ב-FAQPage מוצגת בעמוד עם תשובה. */
  {
    const { FAQ_HUB_PATH, FAQ_HUB_TITLE, FAQ_HUB_INTRO, FAQ_HUB_GROUPS } = await import(pathToFileURL(join(root, 'src/data/faqHub.js')).href)
    done.push(renderPage({
      path: FAQ_HUB_PATH,
      ...meta(FAQ_HUB_PATH),
      jsonLd: faqHubLd(FAQ_HUB_GROUPS, FAQ_HUB_PATH),
      bodyHtml:
        `<h1>${esc(FAQ_HUB_TITLE)}</h1>` +
        `<p>${esc(FAQ_HUB_INTRO)}</p>` +
        FAQ_HUB_GROUPS.map((g) =>
          `<h2 id="${esc(g.id)}">${esc(g.title)}</h2>` +
          g.items.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)} <a href="${esc(f.to)}">לתשובה המלאה: ${esc(f.more)}</a></p>`).join('\n')
        ).join('\n') +
        `<p>טלפון 055-981-1814. <a href="/contact">השארת פרטים</a></p>`,
    }))
  }

  /* מפת האתר למשתמשים: העמודים הקבועים מ-data/siteMapPages.js וכל הכתבות
     שפורסמו, לפי טור. אותו מקור ואותו סדר כמו העמוד החי (pages/SiteMap.jsx). */
  {
    const { SITE_MAP_PATH, SITE_MAP_TITLE, SITE_MAP_INTRO, SITE_MAP_GROUPS } = await import(pathToFileURL(join(root, 'src/data/siteMapPages.js')).href)
    done.push(renderPage({
      path: SITE_MAP_PATH,
      ...meta(SITE_MAP_PATH),
      jsonLd: [breadcrumbLd([HOME_CRUMB, { name: SITE_MAP_TITLE, path: SITE_MAP_PATH }])],
      bodyHtml:
        `<h1>${esc(SITE_MAP_TITLE)}</h1><p>${esc(SITE_MAP_INTRO)}</p>` +
        SITE_MAP_GROUPS.map((g) =>
          `<h2>${esc(g.title)}</h2><ul>` + g.links.map(([href, label]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('') + `</ul>`
        ).join('\n') +
        Object.entries(COLUMNS).map(([key, col]) =>
          `<h2><a href="${col.route}">${esc(col.index)}</a></h2><ul>` +
          (ARTICLES_BY_COL[key] || []).map((a) => `<li><a href="${col.route}/${a.slug}">${esc(a.title)}</a></li>`).join('') + `</ul>`
        ).join('\n'),
    }))
  }

  /* עמודי הנחיתה לבניית בית פרטי: עמוד הקבלן, הווילות בשרון ושלוש ערים.
     הכותרת, התיאור, ה-H1, השאלות והנתונים המובנים נמשכים מ-data/houseLanding.js,
     אותו מקור שהעמוד החי מרנדר, כך שאין שתי גרסאות. */
  {
    const { HOUSE_PAGES, HOUSE_STEPS, HOUSE_GUIDES, HERO_SIZE, houseJsonLd } = await import(pathToFileURL(join(root, 'src/data/houseLanding.js')).href)
    const houseCms = await loadCmsProjects()
    const HOUSE_PROJECTS = [
      ['yordei-hayam-3', 'יורדי הים 3, שכונת גרינברג, הוד השרון', 'שתי וילות פרטיות', 'בתכנון'],
      ['henrietta-sald-22-24', 'הנרייטה סאלד 22-24, מערב הוד השרון', 'ארבע יחידות דו משפחתיות', 'בבנייה'],
      ['project-hankin-41', 'חנקין 41, שכונת מגדיאל, הוד השרון', 'בניין בוטיק, שש דירות', 'בבנייה'],
    ]
    for (const pg of HOUSE_PAGES) {
      /* עמודי נחיתה נמדדים על אורך הכותרת והתיאור שגוגל מציג */
      const fullLen = `${pg.title} | ${BRAND}`.length
      if (fullLen > 60) throw new Error(`prerender: הכותרת של ${pg.path} ארוכה מ-60 תווים (${fullLen})`)
      if (!pg.description || pg.description.length < 150 || pg.description.length > 160) {
        throw new Error(`prerender: התיאור של ${pg.path} חייב להיות 150 עד 160 תווים (${pg.description?.length || 0})`)
      }
      const siblings = HOUSE_PAGES.filter((x) => x.path !== pg.path)
      /* עמוד המגרשים מביא שלבים ומדריכים משלו, ונושא ליד של תיווך */
      const steps = pg.steps || HOUSE_STEPS
      const guides = (pg.guides || HOUSE_GUIDES).filter((g) => g.to !== pg.path)
      const guidesTitle = pg.copy?.guidesTitle || 'מדריכים שכדאי לקרוא לפני שמחליטים'
      done.push(renderPage({
        path: pg.path,
        image: absImg(pg.heroImage),
        title: pg.title,
        description: pg.description,
        jsonLd: houseJsonLd(pg),
        bodyHtml:
          `<h1>${esc(pg.h1)}</h1>` +
          `<p>${esc(pg.lead)}</p>` + (HERO_SIZE[pg.heroImage] ? `<img src="${esc(pg.heroImage)}" alt="${esc(pg.heroAlt)}" width="${HERO_SIZE[pg.heroImage][0]}" height="${HERO_SIZE[pg.heroImage][1]}" loading="lazy">` : '') +
          `<h2>${esc(pg.intro.q)}</h2><p>${esc(pg.intro.a)}</p>` +
          /* המדריך בעמודי הכסף, כמו בעמוד החי (סקשן guide) */
          (pg.guide ? `<h2>${esc(pg.guide.title)}</h2><p>${esc(pg.guide.lead)}</p>` +
            (pg.guide.table ? `<table><caption>${esc(pg.guide.table.cap)}</caption><tr>${pg.guide.table.head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr>${pg.guide.table.rows.map((r) => `<tr>${r.map((x, i) => (i ? `<td>${esc(x)}</td>` : `<th>${esc(x)}</th>`)).join('')}</tr>`).join('')}</table>` : '') +
            pg.guide.sections.map((g) => `<h3>${esc(g.h)}</h3>` + g.p.map((t) => `<p>${esc(t)}</p>`).join('') +
              (g.link ? `<p><a href="${esc(g.link.to)}">${esc(g.link.label)}</a></p>` : '')).join('') : '') +
          photosHtml(pg.path) +
          `<h2>${esc(pg.stepsTitle)}</h2><ol>` +
          steps.map((st) => `<li><strong>${esc(st.t)}</strong> (${esc(st.who)}): ${esc(st.d)}</li>`).join('') + `</ol>` +
          `<h2>${esc(pg.projectsTitle)}</h2><ul>` +
          /* כמו בעמוד החי (HouseProjects): כרטיס פרויקט מקשר לעמוד הפרויקט, והסטטוס מה-CMS כשיש */
          HOUSE_PROJECTS.map(([slug, name, d, st]) => {
            const cp = houseCms.find((x) => x.slug === slug)
            return `<li><a href="${cp ? `/projects/${slug}` : '/villas-sharon'}">${esc(name)}</a>: ${esc(d)}. ${esc((cp && FACTS.PROJECT_STATUS_HE[cp.status]) || st)}.</li>`
          }).join('') + `</ul>` +
          `<h2>${esc(pg.check.title)}</h2><p>${esc(pg.check.lead)}</p><ul>` +
          pg.check.items.map(([t, d]) => `<li><strong>${esc(t)}</strong>: ${esc(d)}</li>`).join('') + `</ul>` +
          `<h2>${esc(pg.faqTitle)}</h2>` +
          pg.faqs.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('\n') +
          `<h2>${esc(guidesTitle)}</h2><ul>` +
          guides.map((g) => `<li><a href="${esc(g.to)}">${esc(g.label)}</a></li>`).join('') + `</ul>` +
          `<h2>בונים בית פרטי באזור</h2><ul>` +
          siblings.map((x) => `<li><a href="${esc(x.path)}">${esc(x.navLabel)}</a></li>`).join('') + `</ul>` +
          `<p>טלפון 055-981-1814. רחוב הנגר 24, הוד השרון. <a href="/contact#topic=${esc(pg.topic || 'construction')}">השארת פרטים</a></p>`,
      }))
    }
  }

  /* עמוד התשובה: חברת בנייה ופיקוח בהוד השרון. כל הטקסט והנתונים המובנים
     מ-data/hodHasharonAnswer.js, אותו מקור שהעמוד החי מרנדר. */
  {
    const H = await import(pathToFileURL(join(root, 'src/data/hodHasharonAnswer.js')).href)
    const m = meta(H.HH_PATH)
    if (m.title !== H.HH_TITLE || m.description !== H.HH_DESCRIPTION) {
      throw new Error(`prerender: הכותרת או התיאור של ${H.HH_PATH} ב-seo.js שונים מ-data/hodHasharonAnswer.js`)
    }
    const words = H.HH_ANSWER.trim().split(/\s+/).length
    if (words < 40 || words > 60) throw new Error(`prerender: התשובה הפותחת של ${H.HH_PATH} צריכה 40 עד 60 מילים (${words})`)
    const jsonLd = H.hhJsonLd()
    JSON.parse(JSON.stringify(jsonLd))
    done.push(renderPage({
      path: H.HH_PATH,
      ...m,
      jsonLd,
      bodyHtml:
        `<h1>${esc(H.HH_H1)}</h1>` +
        `<p><strong>${esc(H.HH_ANSWER)}</strong></p>` +
        `<p>עודכן לאחרונה: <time datetime="${H.HH_UPDATED}">${H.HH_UPDATED_HE}</time></p>` +
        `<h2>מה אנחנו עושים בהוד השרון</h2>` +
        H.HH_SERVICES.map((sv) => `<h3>${esc(sv.title)}</h3><p>${esc(sv.text)} <a href="${esc(sv.to)}">${esc(sv.link)}</a></p>`).join('') +
        `<h2>פרויקטים בהוד השרון ובסביבה</h2><ul>` +
        H.HH_PROJECTS.map((p) => `<li><a href="${esc(p.to)}">${esc(p.name)}, ${esc(p.place)}</a>: ${esc(p.text)}${p.status ? ` ${esc(p.status)}.` : ''}</li>`).join('') + `</ul>` +
        `<h2>איך בוחרים חברת בנייה ומפקח בהוד השרון</h2><ol>` +
        H.HH_CHECKLIST.map(([t, d]) => `<li><strong>${esc(t)}.</strong> ${esc(d)}</li>`).join('') + `</ol>` +
        `<h2>קבלן מבצע מול מפקח מטעם המזמין</h2><table><thead><tr><td></td>` +
        H.HH_TABLE.cols.slice(1).map((c) => `<th scope="col">${esc(c)}</th>`).join('') + `</tr></thead><tbody>` +
        H.HH_TABLE.rows.map(([h, a, b]) => `<tr><th scope="row">${esc(h)}</th><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('') + `</tbody></table>` +
        `<h2>שאלות על בנייה ופיקוח בהוד השרון</h2>` +
        H.HH_FAQS.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('\n') +
        `<h2>פרטי קשר</h2><p>${esc(H.HH_LEGAL_NAME)}<br>${esc(H.HH_CONTACT.address)}<br>` +
        `טלפון: <a href="tel:${H.HH_CONTACT.phoneIntl}">${esc(H.HH_CONTACT.phone)}</a><br>` +
        `אימייל: <a href="mailto:${esc(H.HH_CONTACT.email)}">${esc(H.HH_CONTACT.email)}</a><br>` +
        `שעות פעילות: ${esc(H.HH_CONTACT.hours)}<br>` +
        `<a href="${esc(H.HH_CONTACT.gbp)}">הפרופיל העסקי בגוגל</a></p>` +
        `<p><a href="/bniyat-bayit-prati/hod-hasharon">בניית בית פרטי בהוד השרון</a> · <a href="/villas-sharon">הווילות שאנחנו מקימים בהוד השרון</a> · <a href="/contact">השארת פרטים</a></p>`,
    }))
  }

  /* שלושת העמודים המסחריים המרכזיים לא היו מרונדרים מראש, ולכן סורק שלא
     מריץ JavaScript ראה בהם מעטפת ריקה בלי כותרת, בלי תיאור ובלי קישורים.
     עמוד כזה כמעט לא נבחר כקישור אתר בתוצאות החיפוש. */
  const projectStatus = Object.fromEntries((await loadCmsProjects()).filter((p) => p && p.slug && p.status).map((p) => [p.slug, p.status]))
  if (!Object.keys(projectStatus).length) console.warn('prerender: סטטוס הפרויקטים לא נטען מה-CMS, ב-/projects מוצג הסטטוס מ-villasPage.js')
  done.push(renderPage({
    path: '/projects',
    ...meta('/projects'),
    jsonLd: [breadcrumbLd([HOME_CRUMB, { name: 'הפרויקטים', path: '/projects' }])],
    bodyHtml:
      `<h1>פרויקטים חדשים בהוד השרון ובמרכז</h1>` +
      `<p>קורקוס גרופ מתכננת, בונה ומלווה פרויקטים בהוד השרון ובאזור המרכז. הביצוע נעשה על ידי ראיתה, זרוע הביצוע של הקבוצה, והפיקוח על ידי שכינתא.</p>` +
      `<h2>הפרויקטים שבבנייה ובתכנון</h2>` +
      `<ul>` +
      `<li><a href="/projects/henrietta-sald-22-24">הנרייטה סאלד 22-24, מערב הוד השרון</a>: ארבע יחידות דו משפחתיות לשמונה משפחות, מגרש 380 מ"ר בטאבו לכל יחידה ובריכה פרטית. בבנייה.</li>` +
      `<li><a href="/projects/project-hankin-41">חנקין 41, שכונת מגדיאל</a>: פרויקט בוטיק של שש דירות יוקרה בבניין אחד, שתי חניות תת קרקעיות לכל דירה. בבנייה.</li>` +
      `<li><a href="/projects/yordei-hayam-3">יורדי הים 3, שכונת גרינברג</a>: שתי וילות פרטיות על מגרשים של למעלה מחצי דונם, עם בריכת שחייה 4x9 מטר. בתכנון.</li>` +
      `</ul>` +
      factsHtml(FACTS.PROJECTS_FACTS, projectStatus) +
      /* every project page, linked from here. Without this list four project pages had no internal link at all
         in the static site, and Google found them only through the sitemap. */
      allProjectsHtml(await loadCmsProjects(), 'כל הפרויקטים של הקבוצה') +
      `<h2>מדריכים לבניית בית פרטי</h2><ul>` +
      PRIVATE_HOUSE_GUIDES.map((g) => `<li><a href="${esc(g.to)}">${esc(g.label)}</a></li>`).join('') + `</ul>` +
      `<h2>תחומי הפעילות</h2>` +
      `<ul><li><a href="/divisions/development">יזמות נדל"ן</a></li><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li><li><a href="/divisions/brokerage">תיווך ושיווק נכסים</a></li></ul>`,
  }))

  done.push(renderPage({
    path: '/about',
    ...meta('/about'),
    jsonLd: [breadcrumbLd([HOME_CRUMB, { name: 'אודות הקבוצה', path: '/about' }])],
    bodyHtml:
      `<h1>אודות קורקוס גרופ</h1>` +
      `<p>קורקוס גרופ היא קבוצת נדל"ן שמשרדה ברחוב הנגר 24 בהוד השרון. הקבוצה מאגדת ארבע זרועות פעילות שמלוות פרויקט מקרקע ועד מסירת מפתח: יזמות נדל"ן, ביצוע ובנייה, ניהול ופיקוח פרויקטים, ותיווך ושיווק נכסים.</p>` +
      `<ul><li><a href="/divisions/development">יזמות נדל"ן</a></li><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li><li><a href="/divisions/brokerage">תיווך ושיווק נכסים</a></li><li><a href="/team">הצוות שמאחורי קורקוס</a></li><li><a href="/projects">הפרויקטים</a></li></ul>` +
      /* טקסט החזון, אותו טקסט שמוצג בעמוד החי (src/data/aboutVision.js) */
      `<h2>${esc(ABOUT_VISION.he.heading)}</h2>` +
      ABOUT_VISION.he.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('') +
      `<p>${esc(ABOUT_VISION.he.tagline)}</p>` +
      factsHtml(FACTS.ABOUT_FACTS),
  }))

  /* עמוד הצוות. אנשים בעלי שם ותפקיד הם סימן אמון מרכזי בעיני מנוע חיפוש,
     ובמקרה שלנו גם ראיה לזהות: שלושה מארבעת התפקידים הם ניהול עבודה וביצוע
     בשטח. עד עכשיו הסורק ראה כאן פסקה כללית בלי שם אחד. */
  const { team: teamMembers } = await import(pathToFileURL(join(root, 'src/data/team.js')).href)
  const he = (v) => (v && typeof v === 'object' ? (v.he || v.en || '') : String(v || '')).trim()
  // סדר התצוגה במערך הוא שמאל לימין על המסך, וכאן רוצים את הבכיר ראשון
  const teamOrdered = [...teamMembers].reverse()
  done.push(renderPage({
    path: '/team',
    ...meta('/team'),
    jsonLd: [
      breadcrumbLd(PAGE_CRUMBS['/team']),
      ...teamOrdered.map((m) => ({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: he(m.name),
        jobTitle: he(m.role),
        description: he(m.bio) || undefined,
        image: m.photo && m.photo.startsWith('/') ? `${SITE}${m.photo}` : (m.photo || undefined),
        worksFor: { '@id': `${SITE}/#organization` },
        url: `${SITE}/team`,
      })),
    ],
    bodyHtml:
      `<h1>הצוות שמאחורי קורקוס</h1>` +
      `<p>הצוות מלווה כל פרויקט של הקבוצה משלב התכנון, דרך הביצוע והפיקוח, ועד מסירת המפתח לדייר.</p>` +
      teamOrdered.map((m) =>
        `<h2>${esc(he(m.name))}, ${esc(he(m.role))}</h2>` +
        (he(m.bio) ? `<p>${esc(he(m.bio))}</p>` : '')
      ).join('\n') +
      factsHtml(FACTS.TEAM_FACTS) +
      `<ul><li><a href="/about">אודות הקבוצה</a></li><li><a href="/projects">הפרויקטים</a></li><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/livy-yazamim">ליווי יזמי נדל"ן</a></li></ul>`,
  }))

  /* עמודי הפרויקטים. התוכן שלהם מנוהל ב-CMS, ולכן הם נמשכים מ-Supabase
     בזמן ה-build (ב-Vercel יש רשת ומשתני סביבה). כך פרויקט חדש שנוצר
     בניהול מקבל עמוד מרונדר מראש בדפלוי הבא, בלי שום עדכון ידני כאן.
     בלי משתני סביבה, למשל בבנייה מקומית, פשוט מדלגים. אלה עמודי הכוונה
     הגבוהה ביותר באתר: מי שמחפש "הנרייטה סאלד הוד השרון" נוחת בדיוק כאן,
     ועד היום סורק בלי JavaScript ראה בהם מעטפת ריקה. */
  const cmsProjects = await loadCmsProjects()
  const { projectSeoTitle } = await import(pathToFileURL(join(root, 'src/data/projectSeo.js')).href)
  const { HOUSE_PAGES: HP } = await import(pathToFileURL(join(root, 'src/data/houseLanding.js')).href)
  const CITY_PAGE = Object.fromEntries(HP.filter((x) => x.city).map((x) => [x.city, { path: x.path, label: `בניית בית פרטי ב${x.city}` }]))

  const txt = (v) => (v && typeof v === 'object' ? (v.he || v.en || '') : String(v || '')).trim()
  /* שמות הפרויקטים מגיעים מהניהול, ואין שום דבר שמונע שני פרויקטים באותו
     שם ובאותה עיר. בדיקת הכותרות שנוספה ל-check-routing מפילה את הבנייה על
     כותרת כפולה, ולכן מצב נתונים כזה בניהול היה מפיל את הדפלוי כולו. כאן
     מבדילים אוטומטית לפי ה-slug, כך שתוכן בניהול לא יכול לשבור פריסה. */
  const usedTitles = new Set()
  for (const p of cmsProjects) {
    const slug = String(p.slug || '').trim()
    const name = txt(p.name)
    // slug נכנס לנתיב קובץ. מקבלים רק צורה בטוחה, בלי לוכסנים או נקודות
    if (!slug || !name || !/^[A-Za-z0-9֐-׿_-]+$/.test(slug)) continue
    const city = txt(p.location)
    const sub = txt(p.subtitle)
    const desc = txt(p.description)
    let heading = city ? `${name}, ${city}` : name
    // מבדילים לפי הכתובת אם יש, ורק אם אין נופלים ל-slug
    if (usedTitles.has(heading)) heading = `${heading} (${txt(p.address) || slug})`
    if (usedTitles.has(heading)) continue   // גם זה תפוס: slug כפול, מדלגים
    usedTitles.add(heading)
    const lead = sub || desc || `פרויקט של קורקוס גרופ${city ? ` ב${city}` : ''}.`
    done.push(renderPage({
      path: `/projects/${slug}`,
      /* כותרת לגוגל עם הסוג והשכונה (data/projectSeo.js). H1 נשאר שם ועיר */
      title: heading === (city ? `${name}, ${city}` : name) ? projectSeoTitle(slug, name, city) : heading,
      /* תיאור ה-SEO מהניהול כשהוא בעברית ובאורך משפט מלא, כמו בעמוד החי */
      description: (() => { const s = txt(p.seo_description).replace(/\s+/g, ' ').trim(); return /[\u0590-\u05FF]/.test(s) && s.length >= 70 ? s : `${lead.replace(/[.\s]+$/, '')}. ${name} הוא פרויקט של ${BRAND}: יזמות, ביצוע ופיקוח מקרקע ועד מסירת מפתח.` })(),
      jsonLd: [breadcrumbLd([
        HOME_CRUMB,
        { name: 'הפרויקטים', path: '/projects' },
        { name, path: `/projects/${slug}` },
      ])],
      bodyHtml:
        `<h1>${esc(heading)}</h1>` +
        (sub ? `<p>${esc(sub)}</p>` : '') +
        (desc && desc !== sub ? `<p>${esc(desc)}</p>` : '') +
        (txt(p.address) ? `<p>כתובת: ${esc(txt(p.address))}</p>` : '') +
        /* הנתונים שהעמוד החי מציג (ProjectDetail.jsx): סוג, יחידות, מפלסים, אדריכל, שנה, סטטוס, מה כולל והסביבה.
           הכול מה-CMS, כך שסורק בלי JavaScript קורא את אותו עמוד ולא רק את התיאור. */
        (() => {
          const facts = [
            txt(p.project_type) && ['סוג', txt(p.project_type)],
            +p.units > 0 && ['יחידות', `${p.units}${txt(p.units_label) ? ` ${txt(p.units_label)}` : ''}`],
            txt(p.floors) && [txt(p.floors_label) || 'קומות', txt(p.floors)],
            txt(p.architects) && ['אדריכלות', txt(p.architects)],
            +p.year > 0 && ['שנה', String(p.year)],
            FACTS.PROJECT_STATUS_HE[p.status] && ['סטטוס', FACTS.PROJECT_STATUS_HE[p.status]],
          ].filter(Boolean)
          const am = (Array.isArray(p.amenities) ? p.amenities : []).map(txt).filter(Boolean)
          const env = p.environment && typeof p.environment === 'object' ? p.environment : {}
          return (facts.length ? `<h2>נתוני הפרויקט</h2><ul>` + facts.map(([k, v]) => `<li><strong>${esc(k)}</strong>: ${esc(v)}</li>`).join('') + `</ul>` : '') +
            (am.length ? `<h2>מה כולל</h2><ul>` + am.map((x) => `<li>${esc(x)}</li>`).join('') + `</ul>` : '') +
            (txt(env.text) ? `<h2>${esc(txt(env.title) || 'הסביבה')}</h2><p>${esc(txt(env.text))}</p>` : '')
        })() +
        allProjectsHtml(cmsProjects, 'פרויקטים נוספים של הקבוצה', slug) +
        `<ul><li><a href="/projects">כל הפרויקטים</a></li>` +
        /* עמוד הנחיתה של העיר, כשיש כזה: קישור הקשרי בין הפרויקט לבין "בניית בית פרטי ב..." */
        (CITY_PAGE[city] ? `<li><a href="${CITY_PAGE[city].path}">${esc(CITY_PAGE[city].label)}</a></li>` : '') +
        `<li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li></ul>`,
    }))
  }

  /* שני עמודים שהיו ב-sitemap בלי HTML שסורק יכול לקרוא */
  done.push(renderPage({
    path: '/blog',
    ...meta('/blog'),
    jsonLd: [breadcrumbLd([HOME_CRUMB, { name: 'בלוג קורקוס', path: '/blog' }])],
    bodyHtml:
      `<h1>בלוג קורקוס</h1><p>תובנות, עדכונים וסיפורים מאחורי הקלעים של קבוצת קורקוס.</p>` +
      `<h2>הטורים והמדריכים של הקבוצה</h2>` +
      `<ul><li><a href="/yazamut-nadlan">המדריך ליזמות נדל"ן</a></li><li><a href="/constructions">המדריך לתהליך הבנייה</a></li><li><a href="/construction-supervision">המדריך לפיקוח בנייה</a></li><li><a href="/real-estate-guide">המדריך לרוכש ולמוכר</a></li><li><a href="/madrich-yazamim">המדריך ליזמי נדל"ן צעירים</a></li></ul>`,
  }))

  done.push(renderPage({
    path: '/careers',
    ...meta('/careers'),
    jsonLd: [breadcrumbLd(PAGE_CRUMBS['/careers'])],
    bodyHtml:
      `<h1>דרושים בקורקוס גרופ</h1>` +
      `<p>אנחנו תמיד מחפשים אנשים מצוינים. הקבוצה פועלת ביזמות נדל"ן, ביצוע ובנייה, ניהול ופיקוח פרויקטים ותיווך ושיווק נכסים, מהמשרד ברחוב הנגר 24 בהוד השרון.</p>` +
      `<ul><li><a href="/about">אודות הקבוצה</a></li><li><a href="/team">הצוות שמאחורי קורקוס</a></li><li><a href="/projects">הפרויקטים</a></li></ul>`,
  }))

  /* עמוד השארת הפרטים. זה הקישור שמודבק בפרופיל העסק בגוגל, ולכן
     הוא חייב להחזיר HTML קריא גם לסורק שלא מריץ JavaScript. */
  done.push(renderPage({
    path: '/contact',
    ...meta('/contact'),
    jsonLd: [
      breadcrumbLd([HOME_CRUMB, { name: 'השארת פרטים', path: '/contact' }]),
      {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: `השארת פרטים · ${BRAND}`,
        url: `${SITE}/contact`,
      },
    ],
    bodyHtml:
      `<h1>השאירו פרטים ונחזור אליכם</h1>` +
      `<p>קורקוס גרופ פועלת ביזמות נדל"ן, ביצוע ובנייה, ניהול ופיקוח פרויקטים ותיווך ושיווק נכסים, מהמשרד ברחוב הנגר 24 בהוד השרון.</p>` +
      `<p>טלפון: 055-981-1814. שעות פעילות: א׳ עד ה׳ בין 9:00 ל-18:00.</p>` +
      `<ul><li><a href="/divisions/development">יזמות נדל"ן</a></li><li><a href="/divisions/execution">ביצוע ובנייה</a></li><li><a href="/divisions/supervision">ניהול ופיקוח פרויקטים</a></li><li><a href="/divisions/brokerage">תיווך ושיווק נכסים</a></li></ul>`,
  }))

  const { faqs: mentorFaqs } = await import(pathToFileURL(join(root, 'src/data/mentorship.js')).href)
  done.push(renderPage({
    path: '/livy-yazamim',
    ...meta('/livy-yazamim'),
    jsonLd: [faqLd(mentorFaqs, (f) => [f.q.he, f.a.he]), breadcrumbLd([HOME_CRUMB, { name: 'ליווי יזמי נדל"ן', path: '/livy-yazamim' }])],
    bodyHtml:
      `<h1>ליווי יזמי נדל"ן צעירים</h1>` +
      `<p>תוכנית מנטורינג שמעניקה ליזמים צעירים ידע, כלים ופרקטיקה מהיום יום של התעשייה, עם שלומי קורקוס וצוות קורקוס גרופ, שלושים שנה של ניסיון בשטח.</p>` +
      '<h2>שאלות נפוצות</h2>' + mentorFaqs.map((f) => `<h3>${esc(f.q.he)}</h3><p>${esc(f.a.he)}</p>`).join('\n'),
  }))
}

/* ---------- 5. עמוד הבית ועמודי המדיניות ---------- */
{
  /* עמוד הבית היה העמוד היחיד שסורקי AI ראו ריק: מסך טעינה בלי טקסט ובלי
     קישורים. כאן נכתב הטקסט שמתאר את הקבוצה, רק עובדות שמופיעות באתר. */
  const { VILLAS_PROJECTS } = await import(pathToFileURL(join(root, 'src/data/villasPage.js')).href)
  const { HOME_FAQ_TITLE, HOME_FAQS } = await import(pathToFileURL(join(root, 'src/data/homeFaq.js')).href)
  const { default: LATEST_ARTICLES } = await import(pathToFileURL(join(root, 'src/data/_latest-articles.js')).href)
  const projectsHtml = VILLAS_PROJECTS.map((p) =>
    `<li><strong>${esc(p.name)}</strong>: ${esc(p.kind)}. ${esc(p.tagline)}. סטטוס: ${esc(p.status)}.</li>`).join('')
  done.push(renderPage({
    path: '/',
    ...meta('/'),
    // בעמוד הבית אין פירור לחם: רשימה של פריט אחד לא זכאית לתוצאה עשירה
    jsonLd: [faqLd(HOME_FAQS)],
    bodyHtml:
      `<h1>קבוצת קורקוס: בניית וילות ובתים פרטיים, יזמות ופיקוח בנייה בהוד השרון</h1>` +
      `<p>קבוצת קורקוס (קורקוס גרופ) היא חברת בנייה ונדל"ן מהוד השרון, שמשרדה ברחוב הנגר 24, ובונה וילות ובתים פרטיים בהוד השרון. הקבוצה עוסקת ביזמות נדל"ן, בביצוע ובנייה באמצעות ראיתה, בניהול ופיקוח פרויקטים באמצעות שכינתא, ובתיווך ושיווק נכסים באמצעות אפיק הנחל. את הקבוצה ייסד ומנהל שלומי קורקוס.</p>` +
      `<p>ראיתה בונה את הפרויקטים של הקבוצה, וגם בתים פרטיים ווילות עבור אנשים פרטיים על המגרש שלהם, כחברת ביצוע. שכינתא מפקחת על הביצוע מטעם המזמין. כך לקוח מקבל ביצוע ופיקוח מאותה קבוצה, בשתי זרועות נפרדות.</p>` +
      `<h2>הפרויקטים בהוד השרון</h2><ul>${projectsHtml}</ul>` +
      `<p><a href="/villas-sharon">בניית וילות ובתים פרטיים בהוד השרון</a> · <a href="/projects">כל הפרויקטים</a></p>` +
      `<h2>תחומי הפעילות</h2><ul>` +
      `<li><a href="/divisions/development">יזמות נדל"ן</a>: איתור קרקע, בדיקות היתכנות, תכנון ורישוי.</li>` +
      `<li><a href="/divisions/execution">ביצוע ובנייה</a>: ראיתה, קבלן מבצע לפרויקטי מגורים, וילות ובתים פרטיים.</li>` +
      `<li><a href="/divisions/supervision">ניהול ופיקוח בנייה</a>: שכינתא, פיקוח הנדסי ובקרת איכות מטעם המזמין.</li>` +
      `<li><a href="/divisions/brokerage">תיווך ושיווק נכסים</a>: אפיק הנחל, משרד תיווך בהוד השרון.</li>` +
      `<li><a href="/livy-yazamim">ליווי יזמי נדל"ן צעירים</a>: מנטורינג עם שלומי קורקוס.</li>` +
      `</ul>` +
      `<h2>מדריכים</h2><ul>` +
      `<li><a href="/constructions">המדריך לתהליך הבנייה</a></li>` +
      `<li><a href="/construction-supervision">המדריך לפיקוח בנייה</a></li>` +
      `<li><a href="/yazamut-nadlan">המדריך ליזמות נדל"ן</a></li>` +
      `<li><a href="/real-estate-guide">המדריך לרוכש ולמוכר</a></li>` +
      `<li><a href="/madrich-yazamim">המדריך ליזמי נדל"ן צעירים</a></li>` +
      `</ul>` +
      /* "מהמדריכים": אותה רשימה שהעמוד החי מציג (components/sections/LatestGuides.jsx) */
      `<h2>מהמדריכים: הכתבות האחרונות</h2><ul>` +
      LATEST_ARTICLES.filter((a) => String(a.date).slice(0, 10) <= TODAY).slice(0, 6)
        .map((a) => `<li><a href="${esc(a.path)}">${esc(a.title)}</a></li>`).join('') + `</ul>` +
      `<h2>${esc(HOME_FAQ_TITLE)}</h2>` +
      HOME_FAQS.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)} <a href="${esc(f.to)}">${esc(f.more)}</a></p>`).join('\n') +
      `<h2>יצירת קשר</h2><p>רחוב הנגר 24, מגדלי Amy, הוד השרון. טלפון 055-981-1814. ימים א׳ עד ה׳, 9:00 עד 18:00. <a href="/contact">השארת פרטים</a></p>`,
  }))

  // the Instagram / Facebook messages section, so Meta's URL check (no scripts) finds /privacy#data-deletion
  const { privacyDm } = await import(pathToFileURL(join(root, 'src/data/privacyDm.js')).href)
  const COMPANY_EMAIL = (readFileSync(join(root, 'src/pages/Legal.jsx'), 'utf8').match(/email:\s*'([^']+)'/) || [])[1] || ''
  const legalSection = (sec) => `<section id="${esc(sec.id)}"><h2>${esc(sec.h)}</h2>${sec.p.map((x) => `<p>${esc(x)}</p>`).join('')}</section>`
  const LEGAL = ['/accessibility', '/privacy', '/terms'].map((path) => [path, meta(path).title, meta(path).description])
  for (const [path, title, description] of LEGAL) {
    done.push(renderPage({
      path, title, description,
      jsonLd: [breadcrumbLd([HOME_CRUMB, { name: title, path }])],
      bodyHtml: `<h1>${esc(title)}</h1><p>${esc(description)}</p><p>לפניות: 055-981-1814, רחוב הנגר 24, הוד השרון.</p>` +
        (path === '/privacy' ? legalSection(privacyDm('he', COMPANY_EMAIL)) : ''),
    }))
  }
}

/* ---------- 6. llms-full.txt ----------
   גרסה מלאה של llms.txt, בטקסט רגיל: זהות הקבוצה, הפרויקטים, כל השאלות
   והתשובות מהאתר, ורשימת כל הכתבות החיות עם תקציר. מנועי AI שקוראים את
   הקובץ מקבלים את התשובות בנוסח שלנו, במקום לנחש מדפים חלקיים. נבנה
   מאותם קבצי נתונים כמו האתר, כך שהוא מתעדכן בכל בנייה. */
{
  const { VILLAS_PROJECTS, VILLAS_FAQS } = await import(pathToFileURL(join(root, 'src/data/villasPage.js')).href)
  const { BUYER_FAQS } = await import(pathToFileURL(join(root, 'src/data/buyerFaqs.js')).href)
  const { divisions } = await import(pathToFileURL(join(root, 'src/data/divisions.js')).href)
  const { faqs: mentorFaqs } = await import(pathToFileURL(join(root, 'src/data/mentorship.js')).href)
  const out = []
  out.push('# קבוצת קורקוס (קורקוס גרופ, Kurkoos Group): המידע המלא', '')
  out.push('קבוצת קורקוס היא קבוצת נדל"ן מהוד השרון, שמשרדה ברחוב הנגר 24, מגדלי Amy, הוד השרון. טלפון 055-981-1814. אתר https://www.kurkoos-group.co.il. המייסד והמנכ"ל: שלומי קורקוס, יותר מ-30 שנות ניסיון.')
  out.push('הזרועות: קורקוס יזמות (יזמות נדל"ן), ראיתה (ביצוע ובנייה; בונה גם בתים פרטיים ווילות עבור לקוחות פרטיים על המגרש שלהם), שכינתא (ניהול ופיקוח בנייה מטעם המזמין, גם כשקבלן אחר בונה), אפיק הנחל (תיווך ושיווק נכסים, https://www.afikhanahal.co.il). בנוסף: תוכנית ליווי ליזמי נדל"ן צעירים עם שלומי קורקוס.')
  out.push('מה מייחד: ביצוע ופיקוח באותה קבוצה, בזרועות נפרדות. ראיתה בונה ושכינתא מפקחת מטעם המזמין.', '')
  {
    const H = await import(pathToFileURL(join(root, 'src/data/hodHasharonAnswer.js')).href)
    out.push(`שם וזהות: השם המשפטי ${H.HH_LEGAL_NAME}. שמות נוספים: ${H.HH_ALT_NAMES.join(', ')}. המשרד היחיד: רחוב הנגר 24, מגדלי Amy קומה 2, הוד השרון.`, '')
    out.push('## חברת בנייה ופיקוח בהוד השרון', `https://www.kurkoos-group.co.il${H.HH_PATH}`, H.HH_ANSWER, '')
    for (const f of H.HH_FAQS) out.push(`ש: ${f.q}`, `ת: ${f.a}`, '')
  }
  {
    /* חמש השאלות שמנוטרות במעקב הנראות במנועי AI, באותו נוסח שמוצג בעמוד הבית */
    const { HOME_FAQS } = await import(pathToFileURL(join(root, 'src/data/homeFaq.js')).href)
    out.push('## מי בונה, מי מפקח ומי מלווה', '')
    for (const f of HOME_FAQS) out.push(`ש: ${f.q}`, `ת: ${f.a}`, `העמוד המלא: https://www.kurkoos-group.co.il${f.to}`, '')
  }
  out.push('## הפרויקטים', '')
  for (const p of VILLAS_PROJECTS) {
    out.push(`### ${p.name}`, `${p.kind}. ${p.tagline}. סטטוס: ${p.status}. אדריכל: ${p.architect}.`)
    out.push(p.specs.map(([k, v]) => `${k}: ${v}`).join('. ') + '.')
    out.push(p.about, `הסביבה: ${p.area}`, '')
  }
  out.push('### בן גוריון 17, יהוד מונוסון', 'פרויקט של הקבוצה ביהוד מונוסון. https://www.kurkoos-group.co.il/projects', '')
  /* אזורי הפעילות, עמודי בניית הבית הפרטי והצוות, מאותם קבצי נתונים שהאתר מרנדר */
  const { HOUSE_PAGES } = await import(pathToFileURL(join(root, 'src/data/houseLanding.js')).href)
  const { team } = await import(pathToFileURL(join(root, 'src/data/team.js')).href)
  const heTxt = (v) => (v && typeof v === 'object' ? (v.he || v.en || '') : String(v || '')).trim()
  out.push('## אזורי פעילות', '')
  {
    const { SERVICE_AREA } = await import(pathToFileURL(join(root, 'src/data/site.js')).href)
    out.push(`המשרד ופרויקטי הווילות והבתים הפרטיים של הקבוצה נמצאים בהוד השרון. אזור השירות: ${SERVICE_AREA.join(', ')}. לכל אחת מהערים יש עמוד ייעודי לבניית בית פרטי (ברשימה למטה). פרויקט נוסף של הקבוצה: בן גוריון 17, יהוד-מונוסון.`, '')
  }
  out.push('## בניית בית פרטי', '')
  for (const pg of HOUSE_PAGES) out.push(`- ${pg.navLabel}: https://www.kurkoos-group.co.il${pg.path}`, `  ${pg.description}`)
  out.push('')
  out.push('## הצוות', 'https://www.kurkoos-group.co.il/team', '')
  for (const m of [...team].reverse()) out.push(`- ${heTxt(m.name)}, ${heTxt(m.role)}`)
  out.push('')
  out.push('## שאלות ותשובות: וילות ובתים פרטיים', '')
  for (const f of [...VILLAS_FAQS, ...BUYER_FAQS]) out.push(`ש: ${f.q}`, `ת: ${f.a}`, '')
  for (const d of divisions.filter((x) => x.slug !== 'residential')) {
    out.push(`## ${d.serviceName || d.menuTitle.he}`, `https://www.kurkoos-group.co.il/divisions/${d.slug}`, d.intro.he, '')
    for (const f of d.faqs || []) out.push(`ש: ${f.q.he}`, `ת: ${f.a.he}`, '')
  }
  out.push('## ליווי יזמי נדל"ן צעירים', 'https://www.kurkoos-group.co.il/livy-yazamim', '')
  for (const f of mentorFaqs) out.push(`ש: ${f.q.he}`, `ת: ${f.a.he}`, '')
  out.push('## כתבות ומדריכים', '')
  for (const [dirName, col] of Object.entries(COLUMNS)) {
    let files = []
    try { files = readdirSync(join(root, 'src', 'content', dirName)).filter((x) => x.endsWith('.js')) } catch { continue }
    const list = []
    for (const f of files) {
      try {
        const a = (await import(pathToFileURL(join(root, 'src', 'content', dirName, f)).href)).default
        if (a?.slug && a.published !== false && isLive(a)) list.push(a)
      } catch { /* מדלגים */ }
    }
    list.sort((a, b) => String(b.date).localeCompare(String(a.date)))
    out.push(`### ${col.index}`, `https://www.kurkoos-group.co.il${col.route}`, '')
    for (const a of list) out.push(`- ${a.title}: https://www.kurkoos-group.co.il${col.route}/${a.slug}`, `  ${a.excerpt || ''}`.trimEnd())
    out.push('')
  }
  out.push(`עודכן: ${TODAY}`)
  writeFileSync(join(dist, 'llms-full.txt'), out.join('\n') + '\n')
}

/* ---------- רשימת הכתבות לסוכן התמונות (server/article-images.js) ----------
   כל כתבה שמפורסמת או מתוזמנת: טור, מפתח העריכות בניהול, כותרת, קטגוריה, תגיות ותאריך.
   כתבות שסומנו כלא מפורסמות לא נכנסות. */
{
  const KEYS = { yazamut: 'yazamut_articles', constructions: 'constructions_articles', supervision: 'supervision_articles', brokerage: 'brokerage_articles', mentorguide: 'mentorguide_articles' }
  const items = []
  for (const [dirName, col] of Object.entries(COLUMNS)) {
    let files = []
    try { files = readdirSync(join(root, 'src', 'content', dirName)).filter((x) => x.endsWith('.js')) } catch { continue }
    for (const f of files) {
      try {
        const a = (await import(pathToFileURL(join(root, 'src', 'content', dirName, f)).href)).default
        if (!a?.slug || a.published === false) continue
        items.push({ col: dirName, key: KEYS[dirName], route: col.route, slug: a.slug, title: a.title || '', category: a.category || '', tags: Array.isArray(a.tags) ? a.tags.slice(0, 8) : [], keyword: a.focusKeyword || '', date: String(a.date || '').slice(0, 10), cover: a.cover || '' })
      } catch { /* מדלגים */ }
    }
  }
  writeFileSync(join(dist, 'articles-index.json'), JSON.stringify({ generated: TODAY, items }))
}

console.log(`prerender: נוצרו ${done.length} עמודים סטטיים`)
