// The daily index agent: asks Google about every address in the sitemap, keeps the answer for the admin screen "דירוגים בגוגל",
// and hands Google the sitemap again. Through the live site with AI_CONTROL_SECRET; no model, no cost. Google allows 2,000 checks
// a day and has no API that requests indexing of an ordinary page. The log is public: public addresses only.
const secret = process.env.AI_CONTROL_SECRET, API = 'https://www.kurkoos-group.co.il/api/search-console'
if (!secret) { console.error('AI_CONTROL_SECRET is not set'); process.exit(1) }
const headers = { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' }
const ask = async (url, init = {}) => {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(58_000), ...init }), d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return d
}
const pages = []
for (let from = 0; from != null;) {
  const d = await ask(`${API}?topics=scan&from=${from}`)
  if (!d.configured || !d.pages) { console.error('Google did not answer:', String(d.reason || '').replace(/[^\w ]/g, ''), Number(d.google) || ''); process.exit(1) }
  pages.push(...d.pages); from = d.next
}
const failed = pages.filter((p) => p.error), missing = pages.filter((p) => !p.error && p.verdict !== 'PASS')
console.log(`checked: ${pages.length}, in the index: ${pages.length - failed.length - missing.length}, not yet: ${missing.length}, no answer: ${failed.length}`)
for (const p of missing) console.log(`missing: ${p.path} | ${p.state} | ${String(p.crawled || 'never').slice(0, 10)}`)
const saved = await ask(API, { method: 'POST', body: JSON.stringify({ type: 'agent-save', pages }) })
console.log(`saved: ${saved.saved}, sitemap: ${saved.sitemap}`)
if (saved.sitemap !== 'submitted') process.exitCode = 1
// The agent of the ten searches (src/lib/searchConsole/focus.js): where each one stands today and what to do next. The log gets counts only
const ranks = await ask(API, { method: 'POST', body: JSON.stringify({ type: 'rank-run' }) }).catch((e) => ({ error: String(e.message).replace(/[^\w ]/g, '') }))
console.log(ranks.error ? `ranks: ${ranks.error}` : `ranks: ${Number(ranks.shown)} of ${Number(ranks.searches)} shown, ${Number(ranks.first)} on the first page, ${Number(ranks.top)} in the top three, pages read: ${Number(ranks.read)} of ${Number(ranks.pages)}`)
// The engine (src/lib/searchConsole/engine.js): the pages the working agent takes next. Public addresses and the kind of work, no searches and no numbers of theirs
if (!ranks.error) {
  const clean = (v) => String(v || '').replace(/[^\w/.-]/g, '').slice(0, 160)
  for (const x of ranks.work || []) console.log(`work: ${clean(x.path)} | ${clean(x.kind)}`)
  console.log(`engine: ${(ranks.work || []).length} to do, ${Number(ranks.held) || 0} left alone after a change, ${Number(ranks.measured) || 0} measured, ${Number(ranks.rose) || 0} rose`)
}
