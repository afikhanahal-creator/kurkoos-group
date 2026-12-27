// ============================================================
// טור יזמות נדל"ן — מחולל הכתבה השבועית.
// קורא ל-Claude עם פרומפט הסוכן (yazamut_nadlan/prompt.md), מקבל MDX,
// וממיר אותו לקובץ מודול תחת src/content/yazamut/<date>-<slug>.js —
// בדיוק המבנה ש-getArticles() (src/lib/yazamut.js) טוען אוטומטית.
//
// הרצה:  ANTHROPIC_API_KEY=... node yazamut_nadlan/scripts/generate-article.mjs
// (ה-GitHub Action מריץ את זה כל יום ראשון; ראו AUTOMATION.md)
// ============================================================
import Anthropic from '@anthropic-ai/sdk'
import { guardOrRetry, avoidLine, linksLine, safeLinks } from '../../scripts/article-guard.mjs'
import { demandLine } from '../../scripts/search-demand.mjs'
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const root = join(__dir, '..', '..')
const SYSTEM = readFileSync(join(__dir, '..', 'prompt.md'), 'utf8')
const contentDir = join(root, 'src', 'content', 'yazamut')
if (!existsSync(contentDir)) mkdirSync(contentDir, { recursive: true })

// נושאים אחרונים (להימנע מחזרה)
const existing = readdirSync(contentDir).filter((f) => f.endsWith('.js')).sort()
/* כל הכתבות שכבר פורסמו בטור, עם הכותרת ומילת המפתח. בעבר הסוכן ראה רק
   שש שמות קבצים, וכתב שש כתבות על אותו נושא שהתחרו זו בזו בגוגל. */
const pick = (src, key) => (new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"'\\n]+)["']`).exec(src) || [])[1] || ''
const covered = existing.map((f) => {
  const src = readFileSync(join(contentDir, f), 'utf8')
  if (/["']?published["']?\s*:\s*false/.test(src)) return null
  const title = pick(src, 'title')
  const kw = pick(src, 'focusKeyword')
  return title ? `- ${title}${kw ? ` (מילת מפתח: ${kw})` : ''}` : null
}).filter(Boolean)
const recent = covered.length ? '\n' + covered.join('\n') : 'אין עדיין'

const today = new Date().toISOString().slice(0, 10)
const calendar = readFileSync(join(__dir, '..', 'content-calendar.md'), 'utf8')

const demand = await demandLine('yazamut')
const client = new Anthropic() // לוקח ANTHROPIC_API_KEY מהסביבה
/* Opus 5.5: newer and a fifth cheaper than Opus 4.8. Its thinking is always on and counts toward max_tokens, so the
   ceiling is higher; effort "low" keeps the thinking short (a weekly article does not need deep reasoning). */
const msg = await client.messages.create({
  model: 'claude-opus-5-5',
  max_tokens: 12000,
  output_config: { effort: 'low' },
  system: SYSTEM,
  messages: [{
    role: 'user',
    content:
      `כתוב את כתבת יום ראשון הקרוב. התאריך: ${today}.\n` +
      `הכתבות שכבר קיימות בטור הזה: ${recent}\nאסור לכתוב כתבה על נושא או מילת מפתח שכבר מופיעים ברשימה, גם לא בזווית אחרת או בכותרת דומה. שתי כתבות על אותה מילת מפתח מתחרות זו בזו בגוגל ומחלישות את שתיהן. בחר נושא שעוד לא כוסה.\n` +
      `לוח הנושאים לבחירה:\n${calendar}\n` +
      demand +
      avoidLine() +
      `אסור לכתוב מחירים של בנייה, פיקוח, שיפוץ או נכס: לא סכום, לא טווח ולא מחיר למ"ר, גם לא כהערכה או כדוגמה. מסבירים ממה המחיר בנוי. מותר רק סכום שקבוע בחוק, כמו מדרגת מס.\n` +
      linksLine(root) +
      `אין כלים זמינים בריצה זו — כתוב מתוך הידע שלך, אל תנסה לחפש.\n` +
      `התחל את התשובה מיד בשורת "---" (ה-frontmatter), בלי שום טקסט לפני, בלי code fences, ובלי טקסט אחרי.`,
  }],
})

const u = msg.usage || {}
console.log(`שימוש: ${u.input_tokens || 0} טוקנים נכנסים, ${u.output_tokens || 0} יוצאים, כ-$${(((u.input_tokens || 0) * 4 + (u.output_tokens || 0) * 20) / 1e6).toFixed(3)}`)
if (msg.stop_reason === 'max_tokens') { console.error('הכתבה נקטעה באמצע (max_tokens). לא נשמרת.'); process.exit(1) }
const text = (msg.content.find((b) => b.type === 'text') || {}).text || ''
// פענוח עמיד: נרמול שורות, הסרת code-fence עם כל שפה, ואיתור בלוק ה-frontmatter
// גם אם יש רווח/שורה לפניו (--- ... ---) — כך הפלט לא נכשל על עיטוף/רווחים/CRLF.
let mdx = text.replace(/\r\n/g, '\n').trim()
mdx = mdx.replace(/^```[^\n]*\n/, '').replace(/\n?```\s*$/, '').trim()

const m = mdx.match(/^\s*---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/)
if (!m) { console.error('לא נמצא frontmatter תקין בפלט. תחילת הפלט:\n' + mdx.slice(0, 300)); process.exit(1) }

const fm = {}
for (const line of m[1].split('\n')) {
  const i = line.indexOf(':')
  if (i === -1) continue
  const k = line.slice(0, i).trim()
  let v = line.slice(i + 1).trim()
  if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/\\"/g, '"')
  fm[k] = v
}
const body = await safeLinks(root, m[2].trim())

let tags = []
try { tags = JSON.parse(fm.tags) }
catch { tags = String(fm.tags || '').replace(/[[\]"]/g, '').split(',').map((s) => s.trim()).filter(Boolean) }

const slug = (fm.slug || today).trim().replace(/[^a-z0-9-]/gi, '-').replace(/-+/g, '-').slice(0, 80)
/* תאריך הפרסום הוא היום שבו הסוכן רץ, תמיד. תאריך שהמודל כותב בעצמו
   יכול להיות עתידי, והאתר מסתיר כתבה עד התאריך שלה: כך כתבות נכתבו
   ונשארו מוסתרות שבוע, וקישורים אליהן הובילו לעמוד 404. */
const date = today

const obj = {
  slug,
  title: fm.title || '',
  date,
  author: fm.author || 'המערכת, טור יזמות נדל"ן',
  authorTitle: fm.authorTitle || 'פרשנות נדל"ן · קבוצת קורקוס',
  category: fm.category || 'מגמות שוק',
  tags,
  cover: fm.coverImage || fm.cover || '',
  coverAlt: fm.coverAlt || '',
  excerpt: fm.excerpt || '',
  readingTime: fm.readingTime || '',
  published: true,
  body,
}

const file = `// נוצר אוטומטית — טור יזמות נדל"ן · ${date}\nexport default ${JSON.stringify(obj, null, 2)}\n`
const outPath = join(contentDir, `${date}-${slug}.js`)
if (!outPath.startsWith(contentDir + '/')) throw new Error(`Path traversal detected: ${outPath}`)
/* לפני שמירה: לא כפילות של כתבה קיימת באף טור (scripts/article-guard.mjs). */
await guardOrRetry({
  client,
  model: 'claude-haiku-5-5', // a yes/no check: the small model is a fortieth of the price and enough for it
  root,
  candidate: { title: obj.title, focusKeyword: obj.focusKeyword, slug: obj.slug, excerpt: obj.excerpt },
  scriptPath: fileURLToPath(import.meta.url),
})
writeFileSync(outPath, file)
console.log('נכתבה כתבה:', `${date}-${slug}.js`)
if (!obj.cover) console.warn('⚠️ אין coverImage — יש להוסיף תמונה ידנית לכתבה.')
