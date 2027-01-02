/* Google Search Console: what the rows mean. Pure functions, used by server/search-console.js and by the tests
   (node scripts/search-console-tests.mjs). A position is better when it is lower; 1 to 10 is the first page. */

export const SITE_HOST = 'kurkoos-group.co.il'

/* The searches the business wants, and the one page that should answer each (docs/seo/sprint-log.md, sprints 14 to 21).
   One page per search: when Google shows another page of ours, the two compete and the table says so. */
export const MONEY = [
  ['וילות בהוד השרון', '/villas-sharon'],
  ['בניית וילה בהוד השרון', '/villas-sharon'],
  ['וילות למכירה בהוד השרון', '/vilot-lemchira-sharon'],
  ['וילות למכירה בשרון', '/vilot-lemchira-sharon'],
  ['בניית וילות בהוד השרון', '/villas-sharon'],
  ['בניית וילה בשרון', '/bniyat-vila-sharon'],
  ['בניית בית בהוד השרון', '/bniyat-bayit-prati/hod-hasharon'],
  ['בניית בית פרטי', '/bniyat-bayit-prati'],
  ['בניית וילה', '/constructions/bniyat-vila-mah-kolel'],
  ['קבלן לבניית בית פרטי', '/kablan-bniya-bayit-prati'],
  ['קבלן בית פרטי', '/kablan-bniya-bayit-prati'],
  ['קבלן וילות', '/divisions/execution'],
  ['חברה לבניית וילות', '/bniyat-vila-sharon'],
  ['פרויקטים בהוד השרון', '/projects'],
  ['פיקוח בנייה', '/divisions/supervision'],
  ['חברת פיקוח בנייה', '/divisions/supervision'],
  ['פרויקטים חדשים בהוד השרון', '/projects'],
  ['דירות חדשות בהוד השרון', '/projects'],
]

export const norm = (q) => String(q || '').trim().replace(/\s+/g, ' ').toLowerCase()
export const pathOf = (url) => { try { return decodeURIComponent(new URL(url).pathname).replace(/(.)\/$/, '$1') } catch { return String(url || '') } }

/* The property to read: the site's own, as a domain or as an address, that this account may really open */
export function pickSite(entries) {
  const ok = (entries || []).filter((e) => e && e.permissionLevel !== 'siteUnverifiedUser' && String(e.siteUrl).includes(SITE_HOST))
  const score = (u) => (u.startsWith('sc-domain:') ? 3 : u.startsWith('https://www.') ? 2 : u.startsWith('https://') ? 1 : 0)
  return ok.map((e) => e.siteUrl).sort((a, b) => score(b) - score(a))[0] || null
}

const iso = (d) => d.toISOString().slice(0, 10)
/* Google's days are Pacific time and final after about three days, so a range ends three days ago */
export function rangeOf(days, now = Date.now()) {
  const day = 86400000, end = now - 3 * day
  return {
    start: iso(new Date(end - (days - 1) * day)), end: iso(new Date(end)),
    prevStart: iso(new Date(end - (2 * days - 1) * day)), prevEnd: iso(new Date(end - days * day)),
  }
}

export const one = (r) => ({ clicks: r?.clicks || 0, impressions: r?.impressions || 0, ctr: r?.ctr || 0, position: r?.position || null })

/* This period next to the one before, by key. prev is null when the key did not appear then (not zero) */
export function compare(cur, prev, keyOf = (r) => r.keys[0]) {
  const before = new Map((prev || []).map((r) => [keyOf(r), one(r)]))
  return (cur || []).map((r) => ({ key: keyOf(r), ...one(r), prev: before.get(keyOf(r)) || null }))
    .sort((a, b) => b.impressions - a.impressions)
}

/* Which page of ours Google shows for each search: Map(query -> [{ path, impressions, clicks, position }]) */
export function pagesByQuery(rows) {
  const m = new Map()
  for (const r of rows || []) {
    const q = norm(r.keys[0]); if (!m.has(q)) m.set(q, [])
    m.get(q).push({ path: pathOf(r.keys[1]), ...one(r) })
  }
  for (const l of m.values()) l.sort((a, b) => b.impressions - a.impressions)
  return m
}

export function moneyRows(queries, byQuery) {
  const q = new Map(queries.map((x) => [norm(x.key), x]))
  return MONEY.map(([query, target]) => {
    const hit = q.get(norm(query)) || null
    const page = byQuery.get(norm(query))?.[0]?.path || null
    return { query, target, page, wrongPage: !!page && page !== target, hit }
  })
}

/* Just under the first page: the cheapest places to gain clicks */
export const nearFirstPage = (queries) => queries.filter((x) => x.position > 10 && x.position <= 20 && x.impressions >= 10).slice(0, 15)
/* On the first page, seen a lot, hardly clicked: the title or the description, or an AI answer above it */
export const seenNotClicked = (queries) => queries.filter((x) => x.position <= 10 && x.impressions >= 30 && x.ctr < 0.015).slice(0, 10)

/* Moved by two places or more, on searches with enough impressions in both periods to mean something */
export function movers(queries) {
  const l = queries.filter((x) => x.prev && x.impressions >= 10 && x.prev.impressions >= 10)
    .map((x) => ({ ...x, moved: x.prev.position - x.position })).filter((x) => Math.abs(x.moved) >= 2)
  return {
    up: l.filter((x) => x.moved > 0).sort((a, b) => b.moved - a.moved).slice(0, 8),
    down: l.filter((x) => x.moved < 0).sort((a, b) => a.moved - b.moved).slice(0, 8),
  }
}

/* Two pages of ours that split one search: each has at least a quarter of the impressions */
export function competing(byQuery) {
  const out = []
  for (const [query, list] of byQuery) {
    const total = list.reduce((a, x) => a + x.impressions, 0)
    if (total < 20) continue
    const big = list.filter((x) => x.impressions / total >= 0.25)
    if (big.length > 1) out.push({ query, impressions: total, pages: big.slice(0, 3) })
  }
  return out.sort((a, b) => b.impressions - a.impressions).slice(0, 10)
}

/** How many searches stand at each place: 1 to 3, the rest of the first page, the second page, further. prev is null when there is no earlier period */
export function bandsOf(raw) {
  const count = (rows) => { const o = { top: 0, first: 0, second: 0, far: 0 }; for (const r of rows || []) o[r.position <= 3 ? 'top' : r.position <= 10 ? 'first' : r.position <= 20 ? 'second' : 'far']++; return o }
  // the ruler: how many searches stand at each place, 1 to 40, and the last number is everything after it. 10.1 is already the second page, as in the bands
  const places = Array(41).fill(0); for (const r of raw.queries || []) places[Math.min(41, Math.max(1, Math.ceil(r.position))) - 1]++
  return { cur: count(raw.queries), prev: raw.queriesPrev?.length ? count(raw.queriesPrev) : null, places }
}
/** Searches by the name of the company apart from searches for a service. Only the second kind is what SEO brings.
    Google's own split when it answers with numbers; otherwise by the words of the searches it shows, and then the rare searches it hides are missing (`by: 'words'`) */
export function brandSplit(raw) {
  const has = (r) => +r?.[0]?.impressions > 0
  if (has(raw.brand) || has(raw.service)) return { by: 'google', brand: { cur: one(raw.brand?.[0]), prev: raw.brandPrev?.[0] ? one(raw.brandPrev[0]) : null }, service: { cur: one(raw.service?.[0]), prev: raw.servicePrev?.[0] ? one(raw.servicePrev[0]) : null } }
  const sum = (rows, yes) => { const l = (rows || []).filter((r) => BRAND.test(r.keys[0]) === yes), clicks = l.reduce((a, r) => a + r.clicks, 0), impressions = l.reduce((a, r) => a + r.impressions, 0); return impressions ? { clicks, impressions, ctr: clicks / impressions, position: l.reduce((a, r) => a + r.position * r.impressions, 0) / impressions } : null }
  const side = (yes) => ({ cur: sum(raw.queries, yes) || one(null), prev: sum(raw.queriesPrev, yes) })
  return raw.queries?.length ? { by: 'words', brand: side(true), service: side(false) } : null
}
export function build(raw) {
  const queries = compare(raw.queries, raw.queriesPrev)
  const pages = compare(raw.pages, raw.pagesPrev, (r) => pathOf(r.keys[0]))
  const byQuery = pagesByQuery(raw.queryPages)
  const series = (rows) => (rows || []).map((r) => ({ date: r.keys[0], ...one(r) }))
  return {
    totals: { cur: one(raw.totals?.[0]), prev: raw.totalsPrev?.[0] ? one(raw.totalsPrev[0]) : null },
    series: series(raw.days), seriesPrev: series(raw.daysPrev),
    firstPage: { cur: queries.filter((x) => x.position <= 10).length, prev: (raw.queriesPrev || []).filter((r) => r.position <= 10).length, all: queries.length },
    money: moneyRows(queries, byQuery), topics: demand(queries, byQuery),
    near: nearFirstPage(queries), unclicked: seenNotClicked(queries), movers: movers(queries), competing: competing(byQuery),
    queries: queries.slice(0, 200).map((x) => ({ ...x, page: byQuery.get(norm(x.key))?.[0]?.path || null })),
    pages: pages.slice(0, 100),
    devices: (raw.devices || []).map((r) => ({ key: r.keys[0], ...one(r) })),
    // null = Google did not answer this question for the property; it is not zero
    ai: raw.ai ? { cur: one(raw.ai[0]), prev: raw.aiPrev?.[0] ? one(raw.aiPrev[0]) : null, pages: (raw.aiPages || []).map((r) => ({ key: pathOf(r.keys[0]), ...one(r) })).slice(0, 15) } : null,
    split: brandSplit(raw), bands: bandsOf(raw),
    sitemaps: (raw.sitemaps || []).map((s) => ({ path: s.path, read: s.lastDownloaded || null, pending: !!s.isPending, errors: +s.errors || 0, warnings: +s.warnings || 0 })),
  }
}

/* Demand for the article agents and the admin: searches where the site shows but far from the first page, and which column
   they belong to. 'write' = no article of ours answers it (another kind of page shows); 'improve' = an article does, too low */
const ARTICLE = /^\/(yazamut-nadlan|constructions|construction-supervision|real-estate-guide|madrich-yazamim)\/[^/]+$/
export const BRAND = /קורקוס|kurkoos|kurkus|ראיתה|שכינתא|אפיק הנחל/i
export const COLUMN_HE = { constructions: 'ביצוע ובנייה', supervision: 'פיקוח בנייה', brokerage: 'רוכש ומוכר', yazamut: 'יזמות נדל"ן', mentorguide: 'יזמים צעירים' }
export function columnOf(query) {
  const q = norm(query)
  if (/פיקוח|מפקח|ליקוי|(^| )בדק( |$)|פרוטוקול/.test(q)) return 'supervision'
  if (/יזם|יזמ|דוח אפס|היטל השבחה|קומבינציה/.test(q)) return 'mentorguide'
  if (/תיווך|מתווך|למכירה|למכור|מכירת|לקנות|קניית|רכיש|שכירות|שוכר|דירה|דירות/.test(q)) return 'brokerage'
  if (/תמ"?א|פינוי|התחדשות|רמ"?י( |$)|מכרז|ריבית|מחירי/.test(q)) return 'yazamut'
  return 'constructions'
}
export function demand(queries, byQuery) {
  const money = new Set(MONEY.map((m) => norm(m[0]))), seen = new Set(), out = []
  for (const x of queries) {   // most impressions first
    const q = norm(x.key), same = q.replace(/["'״׳]/g, '').replace(/בנייה/g, 'בניה').split(' ').sort().join(' ')
    if (x.impressions < 8 || x.position <= 15 || money.has(q) || BRAND.test(q) || seen.has(same)) continue
    seen.add(same)
    const page = byQuery.get(q)?.[0]?.path || null
    out.push({ query: x.key, impressions: x.impressions, position: x.position, page, column: columnOf(q), action: page && ARTICLE.test(page) ? 'improve' : 'write' })
  }
  return out.slice(0, 40)
}

/* The screen as plain text, to paste into a chat instead of a long screenshot (the button "העתקת הנתונים") */
export function reportText(D) {
  const n = (v) => Math.round(v || 0).toLocaleString('en-US'), at = (v) => Number(v).toFixed(1), c = D.totals.cur
  const line = (q, page) => `${q.key} | מיקום ${at(q.position)}${q.prev ? ` (היה ${at(q.prev.position)})` : ''} | ${n(q.impressions)} חשיפות | ${n(q.clicks)} קליקים${page ? ` | ${page}` : ''}`
  const pageOf = (k) => D.queries.find((x) => x.key === k)?.page
  const parts = [
    ['החיפושים החשובים', D.money.map((m) => (m.hit ? `${line({ ...m.hit, key: m.query }, m.page)}${m.wrongPage ? ` (אמור להיות ${m.target})` : ''}` : `${m.query} | אין חשיפות`))],
    ['קרובים לעמוד הראשון', D.near.map((q) => line(q, pageOf(q.key)))],
    ['רואים ולא לוחצים', D.unclicked.map((q) => line(q, pageOf(q.key)))],
    ['ירדו', D.movers.down.map((q) => line(q))],
    ['עמודים שמתחרים', D.competing.map((x) => `${x.query}: ${x.pages.map((p) => `${p.path} (${at(p.position)}, ${n(p.impressions)})`).join(', ')}`)],
    ['כל החיפושים', D.queries.slice(0, 80).map((q) => line(q, q.page))],
    ['עמודים', D.pages.slice(0, 40).map((q) => line(q))],
  ]
  return [`דירוגים בגוגל, ${D.range.start} עד ${D.range.end}`, `${n(c.clicks)} קליקים, ${n(c.impressions)} חשיפות, מיקום ${at(c.position)}`,
    ...parts.filter(([, l]) => l.length).map(([t, l]) => `\n${t}\n${l.join('\n')}`)].join('\n')
}
