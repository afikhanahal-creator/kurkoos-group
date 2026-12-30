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
