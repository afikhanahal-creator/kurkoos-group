/* ============================================================
   מחולל נתיבי תוכן ל-sitemap — רץ אוטומטית לפני כל build.
   סורק את כל קבצי המאמרים ב-src/content/<טור>/ ומחלץ slug + תאריך,
   וכותב את הרשימה ל-server/_content-paths.js שממנו פונקציית ה-sitemap
   קוראת. כך כל מאמר חדש נכנס ל-sitemap בלי תחזוקה ידנית.
   ============================================================ */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/* טור → נתיב העמוד באתר (תואם ל-Routes ב-App.jsx) */
const COLUMN_ROUTE = {
  yazamut: '/yazamut-nadlan',
  constructions: '/constructions',
  supervision: '/construction-supervision',
  brokerage: '/real-estate-guide',
  mentorguide: '/madrich-yazamim',
}

/* כתובת ש-vercel.json מפנה הלאה לא נכנסת למפה: הכתבה שעליה לא נגישה, וגוגל היה מקבל הפניה במקום עמוד */
const moved = new Set(JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).redirects.map((r) => r.source))

const out = []
for (const [dir, route] of Object.entries(COLUMN_ROUTE)) {
  const full = join(root, 'src', 'content', dir)
  let files = []
  try { files = readdirSync(full).filter((f) => f.endsWith('.js')) } catch { continue }
  for (const f of files) {
    const src = readFileSync(join(full, f), 'utf8')
    /* תומך בשני סגנונות הקבצים: slug: '...' וגם "slug": "..." */
    const slug = /["']?slug["']?\s*:\s*["']([^"']+)["']/.exec(src)?.[1]
    const date = /["']?date["']?\s*:\s*["']([^"']+)["']/.exec(src)?.[1]
    /* lastmod הוא תאריך העדכון (updated) כשהוא מאוחר מהפרסום, כמו dateModified
       ב-Article. תאריך הפרסום נשמר בנפרד, כי כתבה מתוזמנת נכנסת למפה רק ביום שלה */
    const updated = /["']?updated["']?\s*:\s*["']([^"']+)["']/.exec(src)?.[1]
    const published = !/["']?published["']?\s*:\s*false/.test(src)
    const lastmod = date && updated && updated > date ? updated : date || null
    /* הכותרת, בשביל "הכתבות האחרונות" בעמוד הבית. \btitle לא תופס metaTitle */
    const tm = /\btitle["']?\s*:\s*(['"])((?:\\.|(?!\1).)*)\1/.exec(src)
    const title = tm ? tm[2].replace(/\\(["'\\])/g, '$1') : null
    /* the article's photos (cover and in-body images), for the image sitemap: full URLs only */
    const cover = /["']?cover["']?\s*:\s*["'](https?:\/\/[^"']+)["']/.exec(src)?.[1]
    const imagesBlock = /["']?images["']?\s*:\s*\[([\s\S]*?)\]/.exec(src)?.[1] || ''
    const bodyImgs = [...imagesBlock.matchAll(/["']?url["']?\s*:\s*["'](https?:\/\/[^"']+)["']/g)].map((m) => m[1])
    const images = [...new Set([cover, ...bodyImgs].filter(Boolean))]
    if (slug && published && moved.has(`${route}/${slug}`)) { console.warn(`! ${dir}/${f}: הכתובת מפנה לעמוד אחר, הכתבה לא במפה`); continue }
    if (slug && published) out.push({ path: `${route}/${slug}`, lastmod, date: date || null, file: `${dir}/${f}`, title, column: dir, images })
  }
}
/* שתי כתבות עם אותו slug = כתובת אחת, והשנייה פשוט לא נגישה באתר
   וגם מופיעה כפול ב-sitemap. זה קרה בפועל לחמש כתבות שנוצרו
   אוטומטית, ולכן ה-build נעצר כאן במקום לפרסם תוכן שאי אפשר להגיע אליו. */
const seen = new Map()
const clashes = []
for (const item of out) {
  if (seen.has(item.path)) clashes.push(`${item.path}  (${seen.get(item.path)} ו-${item.file})`)
  else seen.set(item.path, item.file)
}
if (clashes.length) {
  console.error(`\n✗ נמצאו כתובות כפולות של כתבות:\n   ${clashes.join('\n   ')}\n  שתי כתבות עם אותו slug חולקות כתובת, והשנייה לא נגישה באתר.\n  תנו slug ייחודי לכל כתבה ב-src/content.\n`)
  process.exit(1)
}

out.sort((a, b) => a.path.localeCompare(b.path))

const banner = '/* קובץ שנוצר אוטומטית ע"י scripts/generate-sitemap-paths.mjs — אל תערכו ידנית */\n'
const emitted = out.map(({ path, lastmod, date, images }) => (images.length ? { path, lastmod, date, images } : { path, lastmod, date }))
writeFileSync(join(root, 'server', '_content-paths.js'), `${banner}export default ${JSON.stringify(emitted, null, 2)}\n`)
console.log(`sitemap paths: ${out.length} article urls written to server/_content-paths.js`)

/* 12 הכתבות האחרונות לפי תאריך, לסקשן "מהמדריכים" בעמוד הבית (צ'קליסט האינדוקס:
   קישורים מדף הבית לפוסטים האחרונים). הרכיב מסנן כתבות עם תאריך עתידי בזמן ריצה,
   ולכן נשמרות כאן 12 ולא 6. */
const latest = out
  .filter((a) => a.title && a.date)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)))
  .slice(0, 12)
  .map(({ path, date, title, column }) => ({ path, date, title, column }))
writeFileSync(join(root, 'src', 'data', '_latest-articles.js'), `${banner}export default ${JSON.stringify(latest, null, 2)}\n`)
