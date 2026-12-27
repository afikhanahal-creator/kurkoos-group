// ============================================================
// שומר כפילויות לסוכני הכתיבה השבועיים (כל חמשת הטורים).
//
// למה: ב-6.12.2026 שני סוכנים כתבו כתבות על נושאים שכבר היו באתר
// ("לוח זמנים בניית בית" מול "כמה זמן לוקח לבנות בית פרטי", ובדק דירה
// לפני מסירה פעמיים), למרות שקיבלו את רשימת הכתבות בהנחיה. שתי כתבות על
// אותה כוונת חיפוש מתחרות זו בזו בגוגל, והן אוחדו ידנית ב-7.12.
//
// מה: לפני שהכתבה נשמרת, בודקים אותה מול כל הכתבות בכל הטורים:
// 1. בדיקה מילולית: אותה מילת מפתח, או slug כמעט זהה.
// 2. בדיקת כוונה: קריאה קצרה למודל, שמחזירה אם הכתבה עונה על אותה
//    שאלה כמו כתבה קיימת.
// אם נמצאה כפילות, המחולל רץ שוב פעם אחת עם הנושא שנחסם. אם גם אז יש
// כפילות, לא נכתבת כתבה השבוע (עדיף שבוע בלי כתבה על פני קניבליזציה).
// ============================================================
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const pick = (src, key) =>
  (new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"'\\n]+)["']`).exec(src) || [])[1] || ''

const PREFIX = /^[והבלמשכ](?=[א-ת]{3,})/
const STOP = new Set(['של', 'את', 'על', 'עם', 'או', 'גם', 'לא', 'מה', 'איך', 'למה', 'כמה', 'מי', 'זה', 'כל', 'אם', 'הוא', 'היא', 'אחרי', 'לפני', 'בין'])

export function tokens(text) {
  return String(text || '')
    .replace(/[֑-ׇ]/g, '')
    .replace(/[״"׳'`]/g, '')
    .split(/[^א-תa-z0-9]+/i)
    .map((w) => w.toLowerCase().replace(PREFIX, ''))
    .filter((w) => w.length > 1 && !STOP.has(w))
}

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/* כל הכתבות שמפורסמות באתר, מכל הטורים. */
export function allArticles(root) {
  const base = join(root, 'src', 'content')
  if (!existsSync(base)) return []
  const out = []
  for (const col of readdirSync(base)) {
    const dir = join(base, col)
    let files = []
    try { files = readdirSync(dir).filter((f) => f.endsWith('.js')) } catch { continue }
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8')
      if (/["']?published["']?\s*:\s*false/.test(src)) continue
      out.push({
        column: col,
        file: f,
        slug: pick(src, 'slug') || f.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.js$/, ''),
        title: pick(src, 'title'),
        focusKeyword: pick(src, 'focusKeyword'),
      })
    }
  }
  return out
}

/* כתובות שאוחדו לכתבה אחרת (vercel.json). כתבה חדשה עליהן לא נגישה: הדפדפן מופנה הלאה. ב-22.11.2026 הסוכן כתב מחדש
   על כתובת שאוחדה חמישה ימים קודם, כי הכתבה הישנה כבר לא "מפורסמת" ולכן לא הייתה ברשימה. */
export function retired(root, slug) {
  try {
    const r = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).redirects.find((x) => slug && x.source.split('/').pop() === slug)
    return r ? { slug: r.destination.split('/').pop(), title: '', why: 'הכתובת הזו כבר אוחדה לכתבה אחרת' } : null
  } catch { return null }
}

/* בדיקה מילולית בלבד, בלי מודל. מוחזרת הכתבה הקיימת או null. */
export function lexicalDuplicate(candidate, articles) {
  const kw = tokens(candidate.focusKeyword).join(' ')
  const slug = String(candidate.slug || '').toLowerCase()
  for (const a of articles) {
    if (kw && kw === tokens(a.focusKeyword).join(' ')) return { ...a, why: 'אותה מילת מפתח' }
    const s = String(a.slug || '').toLowerCase()
    if (slug && s && slug.length > 8 && editDistance(slug, s) <= 3) return { ...a, why: 'slug כמעט זהה' }
  }
  return null
}

/* בדיקת כוונת חיפוש עם המודל. כשל ברשת או בתשובה לא עוצר את הפרסום. */
export async function intentDuplicate(client, model, candidate, articles) {
  const list = articles.map((a) => `${a.slug} | ${a.title} | ${a.focusKeyword}`).join('\n')
  try {
    const msg = await client.messages.create({
      model,
      // the small model thinks by default and the thinking counts here: room for it, and low effort to keep it short
      max_tokens: 1500,
      output_config: { effort: 'low' },
      messages: [{
        role: 'user',
        content:
          'אתה בודק קניבליזציה באתר תוכן. הנה כתבה חדשה וכל הכתבות שכבר באתר.\n' +
          `הכתבה החדשה: ${candidate.title} | מילת מפתח: ${candidate.focusKeyword} | תקציר: ${candidate.excerpt || ''}\n\n` +
          `הכתבות הקיימות (slug | כותרת | מילת מפתח):\n${list}\n\n` +
          'האם הכתבה החדשה עונה על אותה כוונת חיפוש כמו כתבה קיימת, כך שמי שמחפש בגוגל היה מסתפק בכתבה הקיימת? ' +
          'נושא קרוב בזווית אחרת באמת (קהל אחר, שלב אחר, שאלה אחרת) הוא לא כפילות. ' +
          'ענה רק ב-JSON בשורה אחת: {"duplicate": true|false, "slug": "<slug של הכתבה הקיימת או ריק>", "why": "<משפט קצר>"}',
      }],
    })
    const text = (msg.content.find((b) => b.type === 'text') || {}).text || ''
    const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    if (!j.duplicate) return null
    return articles.find((a) => a.slug === j.slug) ? { ...articles.find((a) => a.slug === j.slug), why: j.why } : { slug: j.slug, title: '', why: j.why }
  } catch (e) {
    console.warn('בדיקת הכפילות במודל נכשלה, ממשיכים עם הבדיקה המילולית בלבד:', e.message)
    return null
  }
}

/* נקרא מהמחולל לפני writeFileSync. אם יש כפילות: מריץ את המחולל שוב פעם
   אחת עם הנושא החסום, ויוצא. אם אין: חוזר והמחולל שומר את הכתבה. */
export async function guardOrRetry({ client, model, root, candidate, scriptPath }) {
  const articles = allArticles(root)
  const dup = retired(root, candidate.slug) || lexicalDuplicate(candidate, articles) || (await intentDuplicate(client, model, candidate, articles))
  if (!dup) return
  const blocked = `${candidate.title} (כפילות של /${dup.slug}${dup.title ? `, "${dup.title}"` : ''}: ${dup.why})`
  console.warn('נחסמה כתבה כפולה:', blocked)
  const prev = process.env.AVOID_TOPICS || ''
  if (prev) {
    console.warn('גם הניסיון השני היה כפול. לא נכתבת כתבה השבוע.')
    process.exit(0)
  }
  const r = spawnSync(process.execPath, [scriptPath], { stdio: 'inherit', env: { ...process.env, AVOID_TOPICS: blocked } })
  process.exit(r.status ?? 1)
}

/* שורה להוספה להנחיה כשמריצים שוב אחרי כפילות. */
export function avoidLine() {
  const t = process.env.AVOID_TOPICS
  return t ? `\nהנושא הזה נחסם כי הוא כפילות של כתבה קיימת, אל תכתוב עליו ולא על שום נושא קרוב: ${t}\n` : ''
}

/* ---------- קישורים פנימיים ----------
   ב-27.12.2026 שני סוכנים המציאו עשר כתובות של כתבות שלא קיימות, והקישורים הובילו ל-404. עכשיו הם מקבלים את הכתובות האמיתיות,
   ולפני השמירה קישור לכתובת שלא קיימת עובר לכתבה המתאימה, או נשאר טקסט רגיל. */
const ROUTE = { yazamut: '/yazamut-nadlan', constructions: '/constructions', supervision: '/construction-supervision', brokerage: '/real-estate-guide', mentorguide: '/madrich-yazamim' }
const liveArticles = (root) => allArticles(root).filter((a) => ROUTE[a.column] && !retired(root, a.slug)).map((a) => ({ ...a, path: `${ROUTE[a.column]}/${a.slug}` }))
/** For the prompt: the addresses an article may link to */
export function linksLine(root) {
  return `קישורים פנימיים: מותר לקשר רק לכתובות שברשימה הזו, בדיוק כמו שהן כתובות. אסור להמציא כתובת.\n${liveArticles(root).map((a) => `${a.path} (${a.title})`).join('\n')}\n`
}
export async function safeLinks(root, body) {
  const { STATIC } = await import('../server/sitemap.js')
  const list = liveArticles(root), ok = new Set([...STATIC.map((p) => p.path), ...list.map((a) => a.path)])
  return String(body).replace(/\[([^\]]+)\]\((\/[^)\s]*)\)/g, (all, text, to) => {
    const path = to.split(/[#?]/)[0].replace(/(.)\/$/, '$1')
    if (ok.has(path) || path.startsWith('/projects/')) return all
    const words = tokens(text), best = list.map((a) => { const t = new Set(tokens(a.title)); return [words.filter((w) => t.has(w)).length / Math.max(words.length, 1), a.path] }).sort((x, y) => y[0] - x[0])[0]
    const found = words.length > 1 && best && best[0] >= 0.75 ? best[1] : null
    console.warn(`קישור לכתובת שלא קיימת: ${path} -> ${found || 'טקסט רגיל'}`)
    return found ? `[${text}](${found})` : text
  })
}
