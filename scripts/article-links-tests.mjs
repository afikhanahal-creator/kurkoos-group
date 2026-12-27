// The weekly agents may not invent an address of ours (scripts/article-guard.mjs). Run: node scripts/article-links-tests.mjs
import assert from 'node:assert/strict'
import { linksLine, safeLinks } from './article-guard.mjs'
const root = new URL('..', import.meta.url).pathname; console.warn = () => {}
const f = (x) => safeLinks(root, x)
assert.equal(await f('ראו [וילות](/villas-sharon) ו[פרויקט](/projects/x) ו[אתר](https://a.b/c)'), 'ראו [וילות](/villas-sharon) ו[פרויקט](/projects/x) ו[אתר](https://a.b/c)')
assert.equal(await f('[טקסט כלשהו לגמרי](/real-estate-guide/no-such-page) סוף'), 'טקסט כלשהו לגמרי סוף')
assert.equal(await f('[האם זכרון דברים מחייב](/real-estate-guide/invented)'), '[האם זכרון דברים מחייב](/real-estate-guide/zichron-dvarim-real-estate)')
assert.match(linksLine(root), /\/constructions\/bniyat-vila-mah-kolel \(בניית וילה/); assert.ok(!linksLine(root).includes('/constructions/service-after-handover ('))
console.log('4/4 passed')
