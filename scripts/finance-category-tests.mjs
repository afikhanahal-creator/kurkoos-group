// What the document IS → its category (src/pages/finance/categoryHints.js). The suppliers and items are the ones read
// from real documents. Run: node scripts/finance-category-tests.mjs
import { categoryFromHints, categoryGuide, categoryHints, hasWord, normText } from '../src/pages/finance/categoryHints.js'
let pass = 0; let fail = 0
const ok = (c, name, got = '') => { if (c) { pass++; console.log('ok', name) } else { fail++; console.log('FAIL', name, got) } }

// the office's categories as they are in the system (two vehicle names: the first active one wins)
const CATS = ['פרסום ושיווק', 'אגרות והיטלים', 'חשמל, מים וארנונה', 'תוכנה ומנויים', 'כיבוד ואירוח', 'שכירות ואחזקה', 'ייעוץ משפטי',
  'מימון וריבית', 'עבודות שלד', 'אחר', 'הדפסות', 'אירוע עסקי', 'הוצאות כלליות', 'חומרי בניין', 'משרד', 'רכישת פריט', 'הנהלת חשבונות',
  'רכב ודלק', 'תקשורת ואינטרנט', 'ייעוץ ושירותים מקצועיים', 'נסיעות', 'עמלות בנק', 'ציוד משרדי', 'תוכנות ומערכות', 'שירותים מקצועיים',
  'ציוד וכלים', 'ציוד בנייה', 'תחבורה ורכב', 'ביטוחים', 'קבלני משנה'].map((name) => ({ name }))
const pick = (supplier, items = '', ai = null) => categoryFromHints({ supplier, items }, CATS, ai ? { category: ai } : null)

// ---- the owner's own examples, 2026-12-20 ----
const garage = pick('מוסך א.א.א ברק 2007', 'טיפול 30,000 ק"מ, החלפת שמן מנוע ומסנן', 'חומרי בניין')
ok(garage?.category === 'רכב ודלק' && garage.confidence >= 0.9, 'a garage → vehicles, set by itself', JSON.stringify(garage))
ok(garage?.ruled_out.includes('חומרי בניין'), 'a garage can never be building materials', JSON.stringify(garage?.ruled_out))
const print = pick('לייזר מכרני העתקות')
ok(print?.category === 'הדפסות' && print.confidence >= 0.9, 'a copy shop → printing, set by itself', JSON.stringify(print))
const plot = pick('אור סריקה ותווינים בע"מ', 'שירותי הדפסה והעתקה (פריט ח"ע 291898)', 'ציוד משרדי')
ok(plot?.category === 'הדפסות' && plot.ruled_out.includes('ציוד משרדי'), 'plotting / blueprints → printing, not office supplies', JSON.stringify(plot))

// ---- more real suppliers ----
ok(pick('סטופמרקט הוד השרון', 'ביסקוויטים')?.category === 'כיבוד ואירוח', 'a supermarket → refreshments')
ok(pick('פרי רנט אנד ליס בע"מ', 'נסיעות כבישי אגרה כביש 6')?.category === 'רכב ודלק', 'toll road (כביש 6) → vehicles')
ok(pick('חברת פרטנר תקשורת בע"מ', 'אינטרנט תמסורת')?.category === 'תקשורת ואינטרנט', 'Partner → telecom')
const ampa = pick('אמפא קפיטל בע"מ', 'ריבית הלוואה 212314014', 'מימון וריבית')
ok(ampa?.category === 'מימון וריבית' && ampa.confidence >= 0.9, 'loan interest + the reading agrees → interest', JSON.stringify(ampa))
ok(pick('שקל סוכנות לביטוח (2008) בע"מ')?.category === 'ביטוחים', 'an insurance agency → insurance')
ok(pick('דלק חברת הדלק הישראלית')?.category === 'רכב ודלק', 'Delek fuel → vehicles')
ok(pick('תחנת דלק פז', 'תדלוק סולר')?.category === 'רכב ודלק', 'a fuel station → vehicles')

// ---- never a false hit ----
ok(pick('י.ש. גבריאלי סחר בע"מ', 'סופר 7 לבן - 80 מ"ל') === null, '"סופר 7" (glue) is not a supermarket')
ok(pick('אביאלי טייג 2008 בע"מ', 'ברזל בנייה וקשירה, הובלה ומנוף') === null, 'rebar: no family guesses, the reading decides')
ok(pick('שקל וחצי ועוד משהו', 'הפתעות ופרסים ומוצרים כלליים') === null, '"ועוד" is not a lawyer (עו"ד)')
ok(pick('אשר עידן עבודות עפר ופתוח בע"מ', 'חפירה ברחוב חנקין') === null, 'earthworks: nothing invented')
ok(pick('') === null && pick('', '') === null, 'nothing written → nothing')
ok(!hasWord(normText('מרכבה'), 'רכב') && hasWord(normText('ברכב החברה'), 'רכב') && hasWord(normText('והמוסך'), 'מוסך'), 'whole words with Hebrew prefixes only')

// ---- two families in the items only: no guess ----
const mixed = pick('ספק כללי בע"מ', 'הדפסת שלטים ותדלוק')
ok(mixed && !mixed.category, 'printing AND fuel in the items, nothing in the name → no category', JSON.stringify(mixed))
// the supplier's name beats the items
ok(pick('מוסך הדר', 'הדפסת חשבונית')?.category === 'רכב ודלק', 'the supplier name decides over a word in the items')

// ---- the office's own category names: the first active one ----
const noVeh = CATS.filter((c) => c.name !== 'רכב ודלק')
ok(categoryFromHints({ supplier: 'מוסך הדר' }, noVeh)?.category === 'תחבורה ורכב', 'with "רכב ודלק" gone, the other vehicle category')
ok(categoryFromHints({ supplier: 'מוסך הדר' }, CATS.map((c) => (c.name === 'רכב ודלק' ? { ...c, active: false } : c)))?.category === 'תחבורה ורכב', 'an inactive category is never chosen')
ok(categoryFromHints({ supplier: 'מוסך הדר' }, [{ name: 'אחר' }]) === null, 'a family with no category at the office → nothing')

// ---- the guide the reading gets ----
const g = categoryGuide(CATS)
ok(/רכב ודלק: vehicles: garage/.test(g) && /הדפסות: printing/.test(g) && /חומרי בניין: .*NEVER vehicles/.test(g), 'the reading is told what each category means')
ok(g.split('\n').length === CATS.length, 'every category is in the guide, once')
ok(categoryHints({ supplier: 'מוסך', items: '' }, CATS)[0].where === 'supplier', 'a hit names where it was found')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
