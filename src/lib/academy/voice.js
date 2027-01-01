/* The recordings of a lesson. One file for one part of a chapter, `voice-<chapter>-<part>.mp3`, kept in the knowledge center like any document of the course: private, given to its chapter.
   Its description says where each card begins and ends, in seconds: "זמנים: open 0-12.4, idea0 12.8-30.1" */
const NAME = /^voice-(\d{1,3})-([0-3])\.mp3$/
/** the parts of a chapter that are read aloud. The third one is practice: there is nothing in it to listen to */
export const SPOKEN = [[0, 'לומדים'], [1, 'בשטח'], [3, 'מסכמים']]
export const isVoice = (d) => d?.kind === 'audio' && NAME.test(d.name || '')
export const partOf = (name) => { const m = NAME.exec(name || ''); return m && { n: +m[1], u: +m[2] } }
export const cuesOf = (desc) => Object.fromEntries([...String(desc || '').split('זמנים:')[1]?.matchAll(/([a-z]+\d{0,2}) (\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/g) || []].map(([, k, a, b]) => [k, [+a, +b]]).filter(([, [a, b]]) => b > a))
/** What a student gets of a recording: its number, the part and the times. A file with another name, of another chapter or without times is not a recording of a lesson */
export function voiceOf(id, d) {
  const m = d?.kind === 'audio' && NAME.exec(d.name || ''); if (!m || +m[1] !== d.module) return null
  const cues = cuesOf(d.desc); return Object.keys(cues).length ? { id, n: +m[1], u: +m[2], cues } : null
}
/** Listening on: cards that are only read, so the lesson may move on from them by itself. Any other card asks something of the student, and waits */
export const goesOn = (card) => /^(open|idea\d|step\d|say|take)$/.test(card || '')
/** A chapter as one listening: its recordings in the order of the lesson, each with its pieces in the order they are read. `len` is where the last piece ends */
export const hearOf = (voice, n) => (voice || []).filter((v, i, all) => v.n === n && all.findIndex((x) => x.n === n && x.u === v.u) === i).sort((a, b) => a.u - b.u).map((v) => { const items = Object.entries(v.cues).map(([k, [a, b]]) => ({ k, a, b })).sort((x, y) => x.a - y.a); return { id: v.id, u: v.u, name: SPOKEN.find((x) => x[0] === v.u)?.[1] || '', items, len: Math.max(...items.map((x) => x.b)) } }).filter((p) => p.items.length)
const HEAR = { open: 'פתיחה', say: 'משפט לפגישה', traps: 'טעויות נפוצות', take: 'מה נשאר איתכם', terms: 'המילים של הפרק', scene: 'הסיפור של הפרק', case: 'מה אתם הייתם עושים?', study: 'מקרה לניתוח', deep: 'להעמקה', qa: 'שאלות ששואלים' }
/** The name of a piece, from the lesson's own headings. Before the lesson arrived, a plain name */
export const hearTitle = (l, k) => { const m = /^(idea|step)(\d+)$/.exec(k || ''); return m ? (m[1] === 'idea' ? l?.ideas?.[+m[2]]?.[0] : l?.field?.steps?.[+m[2]]?.[0]) || (m[1] === 'idea' ? `רעיון ${+m[2] + 1}` : `צעד ${+m[2] + 1}`) : HEAR[k] || 'קטע' }
/** What the home page offers to hear: what was stopped in the middle, if that chapter is still open to them; otherwise the chapter they are in. `kept`: { n, pi, t } from this device */
export function hearNext(voice, order, now, kept) {
  const list = (n) => (order.includes(n) ? hearOf(voice, n) : []), len = (l) => l.reduce((a, p) => a + p.len, 0), k = kept && list(kept.n)
  if (k?.[kept.pi]) { const at = len(k.slice(0, kept.pi)) + kept.t; if (kept.t >= 0 && at > 15 && at < len(k) - 5) return { n: kept.n, at, left: len(k) - at } }
  const l = list(now); return l.length ? { n: now, at: 0, left: len(l) } : null
}
