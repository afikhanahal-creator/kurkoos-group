/* Which sign goes with what. The pictures themselves are chosen in scripts/icons/map.mjs and made into src/lib/icons/icons.js (docs/academy/ICONS.md) */
import { MARKS } from '../icons/icons.js'
export { MARKS }
/* a tool finds its sign by the first rule that fits its name; the course file does not know about pictures */
const FOR = [['risk', /סיכונ|אזהרה|קשות/], ['compare', /משווים|השווא/], ['ask', /שאלות/], ['plan', /תב"ע|אדריכל|ההיתר/], ['contract', /חוזה|הסכם|חתימה/], ['deal', /^תיק (העסקה|היזם)/], ['money', /בנק|מימון|כסף/], ['price', /הצעת מחיר|למכור|שיווק|תוספת/], ['sums', /דוח אפס|עלויות|שומה|חשבון/], ['diary', /יומן|חודש|מעקב/], ['place', /שכונה|מקום/], ['people', /אנשים|בעל |מתווך|עורך דין|קונה|פגישה/], ['site', /באתר|קבלן|פיקוח/], ['door', /מסירה|המפתח|לקחים/], ['way', /עומד|Go|התמחות/]]
export const markOf = (title) => FOR.find(([, r]) => r.test(title || ''))?.[0] || 'checks'
export const chapterMark = (n) => (MARKS[`c${n}`] ? `c${n}` : 'chapters')
export const UNIT = ['learn', 'field', 'practice', 'test']
