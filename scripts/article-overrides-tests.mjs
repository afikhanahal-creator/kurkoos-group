// Admin edits of articles over the code's files (src/lib/articleOverrides.js). Run: node scripts/article-overrides-tests.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mergeOverrides as merge, onlyChanges, print } from '../src/lib/articleOverrides.js'
import { OLD_COPIES } from '../src/lib/articleOldCopies.js'
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name) }
const seed = [{ slug: 'a', title: 'A', body: 'one', images: [] }, { slug: 'b', title: 'B', body: 'two' }]
t('A1 an edit wins, and what was not edited follows the code', () => { const [a, b] = merge(seed, JSON.stringify([{ slug: 'a', title: 'edited' }])); assert.deepEqual([a.title, a.body, b.title], ['edited', 'one', 'B']) })
t('A2 saving keeps only what differs: opening the tab and saving changes nothing on the site', () => {
  assert.deepEqual(onlyChanges(merge(seed, null), seed), [])
  const next = merge(seed, null).map((x) => (x.slug === 'a' ? { ...x, body: 'mine' } : x)), saved = onlyChanges(next, seed)
  assert.deepEqual(saved, [{ slug: 'a', body: 'mine' }]); assert.equal(merge([{ ...seed[0], title: 'newer' }, seed[1]], saved)[0].title, 'newer')
})
t('A3 an article written in the admin, a draft and a deleted one are kept', () => {
  const list = [...seed, { slug: 'new', title: 'N', body: 'x' }].map((x) => (x.slug === 'b' ? { ...x, deleted: true, published: false } : x)), s = onlyChanges(list, seed)
  assert.deepEqual(s, [{ slug: 'b', deleted: true, published: false }, { slug: 'new', title: 'N', body: 'x' }]); assert.equal(merge(seed, s).length, 3)
})
t('A4 an old copy of the code text is not an edit; a new edit of the same article is', () => {
  const slug = 'zz-test', code = [{ slug, title: 'T', body: 'new text' }]; OLD_COPIES[slug] = [print('old text')]
  assert.equal(merge(code, [{ slug, body: 'old text\r\n', cover: 'c' }])[0].body, 'new text'); assert.equal(merge(code, [{ slug, body: 'old text', cover: 'c' }])[0].cover, 'c')
  assert.equal(merge(code, [{ slug, body: 'edited' }])[0].body, 'edited'); delete OLD_COPIES[slug]
})
t('A5 broken data is no data', () => { for (const x of ['{', 'null', '5', undefined, [null, {}]]) assert.equal(merge(seed, x).length, 2) })
t('A6 every column uses it', () => { for (const c of ['constructions', 'supervision', 'brokerage', 'yazamut', 'mentorguide']) assert.match(readFileSync(new URL(`../src/lib/${c}.js`, import.meta.url), 'utf8'), /return mergeOverrides\(seed\(\), overridesRaw\)/) })
console.log(`${n}/6 passed`)
