/* The five materials of the trade. A chapter, its cards and its tools carry the material of what they are about, so a student knows the subject before reading (docs/academy/CARDS.md).
   The colours are in src/pages/academy/cards.css, by the same names */
export const TONES = { people: 'אנשים ועסקאות', land: 'קרקע', money: 'כסף', plan: 'תכנון וזכויות', build: 'בנייה ומסירה' }
const OF = ['people', 'land', 'money', 'people', 'plan', 'money', 'plan', 'money', 'build', 'people', 'build', 'land']
export const toneOf = (n) => OF[n] || 'plan'
/* the scale model of a chapter, by its film */
const MODEL = { glance: 'team', twoplots: 'plot', zero: 'profit', table: 'shake', brother: 'owner', partners: 'bank', permit: 'rules', wedding: 'calendar', wall: 'eyes', honest: 'price', tworoads: 'key', answer: 'roads' }
export const modelOf = (film) => MODEL[film] || 'plot'
/* a line of "what else today" has a model too, by its sign */
export const ART = { review: 'ask', learn: 'check', field: 'map', deal: 'owner', sim: 'crane' }
/* the scale models of the four parts of a chapter, and of a working sheet by the sign of its name (marks.js) */
export const UNIT_ART = ['learn', 'map', 'works', 'check']
const SHEET = { risk: 'storm', compare: 'scale', ask: 'ask', plan: 'rules', contract: 'sign', deal: 'owner', money: 'bank', price: 'price', sums: 'profit', diary: 'calendar', place: 'map', people: 'team', site: 'works', door: 'key', way: 'roads', checks: 'check' }
export const sheetArt = (mark) => SHEET[mark] || 'check'
