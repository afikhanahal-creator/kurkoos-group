// node scripts/shlomi/test.mjs : the rules of the daily Shlomi reel, without a key and without a network
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chooseArticle, scriptProblems, wordTimes, matchWords, tempoFor, shotTimes, actionSeconds, costOf, words } from './lib.mjs'
const C = JSON.parse(readFileSync(new URL('./config.json', import.meta.url))), S = JSON.parse(readFileSync(new URL('./sample.json', import.meta.url)))
const A = [{ slug: 'a1', column: 'a', date: '2026-01-01' }, { slug: 'a2', column: 'a', date: '2026-02-01' }, { slug: 'b1', column: 'b', date: '2026-01-05' }]
assert.equal(chooseArticle(A, []).slug, 'a2')
assert.equal(chooseArticle(A, [{ slug: 'a2', column: 'a', date: '2026-12-01' }]).slug, 'b1')
assert.equal(chooseArticle(A, [{ slug: 'a2', column: 'a', date: '1' }, { slug: 'b1', column: 'b', date: '2' }]).slug, 'a1')
assert.equal(chooseArticle(A, [{ slug: 'a2', column: 'a', date: '3' }, { slug: 'b1', column: 'b', date: '2' }, { slug: 'a1', column: 'a', date: '4' }]).slug, 'b1')
let ep = [], seen = new Set(); for (let i = 0; i < 3; i++) { const x = chooseArticle(A, ep); seen.add(x.slug); ep.push({ ...x, date: String(i) }) } assert.equal(seen.size, 3)
assert.deepEqual(scriptProblems(S, C.speech.words), [])
const br = (f) => { const x = structuredClone(S); f(x); return scriptProblems(x, C.speech.words).length }
assert.ok(br((x) => x.shots.pop())); assert.ok(br((x) => { x.shots[1].say += ' 28 ימים' })); assert.ok(br((x) => { x.moral = 'אנחנו הכי טוב' })); assert.ok(br((x) => { x.shots[0].kind = 'action' }))
// both shapes the voice may answer with
const chars = [...'שלום לכם'], al = { characters: chars, character_start_times_seconds: chars.map((_, i) => i / 10), character_end_times_seconds: chars.map((_, i) => (i + 1) / 10) }
assert.deepEqual(wordTimes([al]).map((w) => [w.text, w.start]), [['שלום', 0], ['לכם', 0.5]])
assert.deepEqual(wordTimes([{ text: 'שלום', start: 0, end: 0.4 }]), [{ text: 'שלום', start: 0, end: 0.4 }])
const all = S.shots.flatMap((s) => words(s.say)); const t = all.map((text, i) => ({ text, start: i * 0.4 + 0.1, end: i * 0.4 + 0.42 }))
const ws = matchWords(S.shots, t); assert.equal(ws.length, all.length); assert.throws(() => matchWords(S.shots, t.slice(1)))
assert.throws(() => matchWords(S.shots, t.map((w, i) => (i === 3 ? { ...w, text: 'אחר' } : w))))
const T = shotTimes(ws, 7); assert.equal(T[0].start, 0); T.slice(1).forEach((x, i) => assert.equal(x.start, T[i].end)); ws.forEach((w) => assert.ok(w.start >= T[w.shot].start - 0.03 && w.start < T[w.shot].end))
assert.equal(tempoFor(36, C.speech), 1); assert.ok(Math.abs(39 / tempoFor(39, C.speech) - 37.5) < 0.01); assert.equal(tempoFor(50, C.speech), null); assert.equal(tempoFor(25, C.speech), null)
assert.equal(actionSeconds(2), 3); assert.equal(actionSeconds(5), 6)
const c = costOf(S.shots, T, C.prices, 500); assert.ok(c > 4 && c < C.maxCostPerVideo, String(c)); assert.ok(costOf(S.shots, T, C.prices, 500, 21) < 9)
console.log(`shlomi: ok (sample ${all.length} words, estimated $${c})`)
