import { BRAND, MONEY, norm } from './core.js'

/* The engine behind the recommendations of "דירוגים בגוגל": once a day it reads the numbers, decides what is worth doing next, and measures what was
   already done. Rules only, no model and no cost. The agent that changes pages takes its work from here, and a kind of change that helped before comes
   first next time. It never promises a place in Google, and never calls a change the reason for a move */
const DAY = 864e5
export const HOLD = 21   // days a changed page is left alone, and days it is measured
const LAG = 3            // Google's numbers are final after about three days
const BUSINESS = /בני|בונ|בית|וילה|וילות|קבלן|פיקוח|מפקח|מגרש|היתר|שלד|פרויקט|דירות|יזמ|תיווך/
export const KINDS = {
  title: ['רואים ולא לוחצים', 'כותרת ותיאור חדשים, שעונים במילים של החיפוש'],
  near: ['קרוב לעמוד הראשון', 'תשובה מלאה יותר בעמוד, וקישורים אליו מכתבות שכבר מדורגות'],
  fight: ['שני עמודים על אותו חיפוש', 'עמוד אחד מוביל. השני מקבל זווית אחרת וקישור אליו'],
  fell: ['ירד במקומות', 'בודקים מי עקף ומה יש אצלו, ומעדכנים את העמוד'],
  answer: ['לא מצוטט בתשובות ה-AI', 'תשובה ישירה של שתי שורות בראש העמוד, ועובדות שאפשר לצטט'],
  content: ['תוכן מקומי', 'סעיף שאין באתרים אחרים'],
}
const day = (t) => new Date(t).toISOString().slice(0, 10)
/** the last change of a page, and until when it is left alone */
export function holdOf(path, changes, now) {
  const c = changes.filter((x) => x.path === path).sort((a, b) => b.day.localeCompare(a.day))[0], until = c && Date.parse(c.day) + HOLD * DAY
  return until > now ? day(until) : null
}
/** how much a kind is worth, by what it did before: each page that rose adds, each that fell takes off, and never more than half */
export const learned = (results, kind) => { const r = (results || []).filter((x) => x.kind === kind), n = r.filter((x) => x.verdict === 'up').length - r.filter((x) => x.verdict === 'down').length; return 1 + Math.max(-0.5, Math.min(0.5, n * 0.15)) }

/** What to do next, the most useful first. D: the dashboard of 28 days; scan: the pages of the last index scan; ranks: the ten searches */
export function plan({ D, scan = [], ranks = {}, changes = [], results = [], now = Date.now() }) {
  const found = new Map(), target = new Map(MONEY.map(([q, p]) => [norm(q), p])), pageOf = new Map(D.queries.map((q) => [norm(q.key), q.page]))
  const add = (kind, path, q, weight) => {
    if (!path || BRAND.test(q.key)) return
    const k = norm(q.key), score = q.impressions * weight * (target.has(k) ? 3 : BUSINESS.test(k) ? 1.5 : 0.5) * learned(results, kind), id = `${kind} ${path}`, x = found.get(id) || { kind, path, score: 0, searches: [] }
    if (x.searches.some((s) => norm(s.q) === k)) return
    x.score += score; x.searches.push({ q: q.key, position: q.position ?? null, impressions: q.impressions }); found.set(id, x)
  }
  for (const q of D.unclicked) add('title', pageOf.get(norm(q.key)), q, 1.4)
  for (const q of D.near) add('near', pageOf.get(norm(q.key)), q, 1.2)
  for (const q of D.movers.down) if (q.moved <= -3) add('fell', pageOf.get(norm(q.key)), q, 1)
  for (const x of D.competing) add('fight', target.get(norm(x.query)) || x.pages[0].path, { key: x.query, impressions: x.impressions, position: x.pages[0].position }, 0.9)
  for (const m of D.money) if (m.wrongPage) add('fight', m.target, { ...m.hit, key: m.query }, 1)
  const cited = D.ai && new Set(D.ai.pages.map((p) => p.key))
  if (cited?.size) for (const q of D.queries) if (q.position <= 10 && q.impressions >= 30 && q.page && !cited.has(q.page)) add('answer', q.page, q, 0.6)
  // one thing for a page: the strongest. The home page, the projects and the pages about the company are not rewritten for a search
  const best = new Map(); for (const x of [...found.values()].sort((a, b) => b.score - a.score)) if (!best.has(x.path) && !/^\/($|projects\/|(team|about|contact|terms|privacy|accessibility|academy)(\/|$))/.test(x.path)) best.set(x.path, x)
  const agent = [...best.values()].slice(0, 12).map((x) => ({ who: 'agent', kind: x.kind, path: x.path, searches: x.searches.sort((a, b) => b.impressions - a.impressions).slice(0, 3), hold: holdOf(x.path, changes, now) }))
  const you = [], missing = scan.filter((p) => !p.error && p.verdict && p.verdict !== 'PASS' && p.path !== '/terms'), r = Object.values(ranks), first = r.filter((x) => x && x[0] <= 10).length
  if (missing.length) you.push({ who: 'you', kind: 'index', n: missing.length })
  if (r.length && first < r.length / 2) you.push({ who: 'you', kind: 'reviews', n: first, of: r.length }, { who: 'you', kind: 'links', n: r.filter((x) => !x).length, of: r.length })
  return { agent, you }
}

/** the two periods a change is measured by, or null when it is too early. The same length before and after, and the day of the change in neither */
export function windowsOf(change, now = Date.now()) {
  const t = Date.parse(change.day); if (now < t + (HOLD + LAG + 1) * DAY) return null
  return { before: [day(t - HOLD * DAY), day(t - DAY)], after: [day(t + DAY), day(t + HOLD * DAY)] }
}
/** what happened to a page since it was changed. Too few impressions is said as such, and is never a success */
export function judge(before, after) {
  if (before.impressions < 30 && after.impressions < 30) return 'few'
  if (before.impressions < 10) return 'up'
  const place = (before.position ?? 100) - (after.position ?? 100), seen = after.impressions / before.impressions
  return place >= 1 || (place > -1 && seen >= 1.25) ? 'up' : place <= -1 || seen <= 0.75 ? 'down' : 'same'
}
