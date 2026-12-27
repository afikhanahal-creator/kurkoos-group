// The texts and rules of "ביקורות וקישורים" (src/lib/offsite.js). Run: node scripts/offsite-tests.mjs
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
// the module without its database client (vite only)
const src = readFileSync(new URL('../src/lib/offsite.js', import.meta.url), 'utf8').replace(/import \{ supabase \}.*\n/, 'const supabase = null\n')
const tmp = new URL('../src/lib/_offsite.tmp.mjs', import.meta.url).pathname
writeFileSync(tmp, src); let M; try { M = await import(pathToFileURL(tmp).href) } finally { rmSync(tmp) }
const { site } = await import('../src/data/site.js')
const { STATIC } = await import('../server/sitemap.js')
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name) }
t('O1 a phone in any form opens WhatsApp, a bad one does not', () => {
  for (const p of ['055-981-1814', '+972 55 981 1814', '972559811814', '0559811814']) assert.ok(M.waLink(p, 'x').startsWith('https://wa.me/972559811814?'), p)
  for (const p of ['', '123', 'abc', null]) assert.equal(M.waLink(p, 'x'), '')
})
t('O2 only a real Google review link is accepted', () => {
  assert.ok(M.isReviewUrl(site.googleReviewUrl))
  for (const u of ['https://g.page/r/CabC-1/review', 'https://search.google.com/local/writereview?placeid=ChIJx_1']) assert.ok(M.isReviewUrl(u), u)
  for (const u of ['', 'g.page/r/x', 'https://evil.com/g.page/r/x/review', 'http://g.page/r/x', 'javascript:alert(1)']) assert.ok(!M.isReviewUrl(u), u)
})
t('O3 a review request offers nothing, asks for no rating and invites criticism too', () => {
  for (const [kind] of M.REVIEW_KINDS) { const x = M.reviewText({ name: 'דנה לוי', kind }, 'URL'); assert.ok(x.startsWith('היי דנה,') && x.includes('URL') && x.includes('ומה פחות')); assert.ok(!/כוכב|הנחה|מתנה|הטבה|מעולה/.test(x)); assert.ok(!/\s[-–—]\s/.test(x)) }
})
t('O4 a partner gets a page that exists', () => { for (const [page] of M.PARTNER_PAGES) { const p = /kurkoos-group\.co\.il(\/\S+)/.exec(M.partnerText({ name: 'א', page }))[1]; assert.ok(p.startsWith('/projects/') || STATIC.some((s) => s.path === p), p) } })
console.log(`${n}/4 passed`)
