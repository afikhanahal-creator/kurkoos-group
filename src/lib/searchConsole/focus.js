/* The agent of the ten searches (owner, 2026-12-30): the pages that matter most and are not ranked yet. Once a day it keeps where each search stands,
   reads our page the way a search engine does, and says what to do next. Rules only: no model, no cost. It never writes to the site */
import { MONEY, norm } from './core.js'
export const FOCUS = MONEY.slice(0, 10)
const text = (h) => String(h || '').replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()
const bare = (w) => w.replace(/["'״׳.,:]/g, '').replace(/^[בלהמו](?=[א-ת]{4,})/, '')
/** does a line hold all the words of a search, whatever their order and prefix */
export const holds = (line, query) => { const has = new Set(norm(text(line)).split(' ').map(bare)); return norm(query).split(' ').map(bare).every((w) => has.has(w)) }
export function readPage(html, queries) {
  const s = String(html || ''), title = text(/<title>([\s\S]*?)<\/title>/i.exec(s)?.[1]), h1 = text(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(s)?.[1]), body = /<div class="ssr"[\s\S]*$/i.exec(s)?.[0] || s, img = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0])
  return { title, words: text(body).split(' ').length, photos: img.filter((x) => /alt="[^"]{8,}"/.test(x)).length, missing: queries.filter((q) => !holds(`${title} ${h1}`, q)) }
}
const DAY = 864e5
/** what to do next for one page, the most useful first. row: { query, target, page, wrongPage, hit } */
export function nextSteps(rows, page, index, now = Date.now()) {
  const out = [], seen = rows.filter((r) => r.hit), best = seen.map((r) => r.hit.position).sort((a, b) => a - b)[0]
  if (index && index.verdict && index.verdict !== 'PASS') out.push('העמוד לא באינדקס של גוגל. מבקשים אינדוקס ב-Search Console')
  for (const r of rows) if (r.wrongPage) out.push(`בחיפוש "${r.query}" גוגל מציג את ${r.page}. מוסיפים משם קישור לעמוד הזה, במילים של החיפוש`)
  if (page?.missing?.length) out.push(`הכותרת לא עונה במילים של החיפוש: ${page.missing.join(', ')}`)
  if (page && !page.photos) out.push('אין בעמוד תמונה עם תיאור. מוסיפים צילומים אמיתיים')
  if (page && page.words < 1200) out.push(`יש בעמוד ${page.words} מילים. מוסיפים תשובות מקומיות שאין באתרים אחרים`)
  if (index?.crawled && now - Date.parse(index.crawled) > 30 * DAY) out.push('גוגל לא ביקר בעמוד יותר מ-30 יום. מבקשים אינדוקס מחדש')
  if (!seen.length) out.push('גוגל עוד לא מציג את העמוד בחיפושים האלה. מה שמקדם עכשיו: קישורים מאתרים אחרים, וביקורות בפרופיל העסק בגוגל')
  else if (best > 10) out.push('מתחת לעמוד הראשון. מרחיבים את התשובה, ומוסיפים קישורים פנימיים מכתבות שכבר מדורגות')
  else if (best > 3) out.push('בעמוד הראשון. משפרים כותרת ותיאור, ומבקשים קישור מאתר נוסף')
  else out.push('בין שלושת הראשונים. לא נוגעים, ורק עוקבים')
  return out
}
/** one day's record: the ten searches, and the pages behind them */
export function record({ money, html, index, at }) {
  const rows = money.filter((m) => FOCUS.some(([q]) => q === m.query)), targets = [...new Set(rows.map((r) => r.target))]
  return { at, ranks: Object.fromEntries(rows.map((r) => [r.query, r.hit ? [Math.round(r.hit.position * 10) / 10, r.hit.impressions, r.hit.clicks] : null])),
    pages: targets.map((path) => { const mine = rows.filter((r) => r.target === path), page = html[path] ? readPage(html[path], mine.map((r) => r.query)) : null, ix = index[path] || null; return { path, page, index: ix, searches: mine.map((r) => r.query), steps: nextSteps(mine, page, ix, Date.parse(at)) } }) }
}
/** the history keeps one short line a day, for four months */
export const remember = (old, rec) => { const day = rec.at.slice(0, 10), days = [...(old?.days || []).filter((d) => d.day !== day), { day, ranks: rec.ranks }].slice(-120); return { ...rec, days } }
/** how a search moved since about n days ago: places up (+) or down (-), 'new' when it was not shown then, null when nothing is known */
export function trend(days, query, n = 7) { const last = days?.at(-1), then = days?.filter((d) => Date.parse(last.day) - Date.parse(d.day) >= n * DAY).at(-1); if (!last || !then) return null; const a = then.ranks[query], b = last.ranks[query]; return !b ? null : !a ? 'new' : Math.round((a[0] - b[0]) * 10) / 10 }
