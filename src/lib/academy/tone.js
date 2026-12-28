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
/* every working sheet has a drawing of its own, by the words of its name. The first rule that fits */
const OWN = [['gate', /Go או/], ['journey', /איפה אני עומד/], ['map', /מקום חדש/], ['street', /שכונה/], ['phone', /^רשת/], ['owner', /^פרטי/], ['filter', /מעקב הזדמנויות/], ['costs', /העלויות/], ['value', /שומה/], ['scale', /שתי עסקאות/], ['storm', /סיכונים והזדמנויות/], ['limit', /הכנה לפגישה/], ['tied', /לפני חוזה/], ['comps', /הצעת מחיר/], ['coffee', /פגישה ראשונה/], ['nego', /משא ומתן/], ['ask', /לעורך הדין/], ['lawyer', /בוחרים עורך/], ['matrix', /נאותות/], ['sign', /הסכם הרכישה/], ['file', /המסמכים שמבקשים/], ['bank', /לפגישה בבנק/], ['release', /תיק בנקאי/], ['loan', /הצעות מימון/], ['partners', /שותפים/], ['board', /ההיתר השבועית/], ['rules', /תב"ע/], ['plot', /לאדריכל/], ['stuck', /סיכוני רישוי/], ['calendar', /תחילת כל חודש/], ['budget', /חשבון קבלן/], ['cash', /אזהרה/], ['extra', /תוספת/], ['helmet', /ביקור באתר/], ['eyes', /דוח פיקוח/], ['order', /בחוזה עם קבלן/], ['stages', /הצעות של קבלנים/], ['works', /בוחרים קבלן/], ['flaw', /יוצאים למכור/], ['page', /תוכנית שיווק/], ['shake', /מתווך/], ['buyer', /ליווי קונה/], ['shield', /שמים כסף/], ['rooms', /מסירה/], ['lesson', /לקחים/], ['service', /אחרי המפתח/], ['doors', /התמחות/], ['binder', /תיק העסקה/], ['say', /ועדת/], ['team', /מפת האנשים/], ['zero', /דוח אפס/]]
export const sheetArt = (mark, title = '') => OWN.find(([, r]) => r.test(title))?.[0] || SHEET[mark] || 'check'
/** The drawing of a chapter's live tool */
export const picOf = (l) => (l.n === 11 && l.live === 'zero' ? 'gate' : l.live === 'plan' ? 'ahead' : l.live)
