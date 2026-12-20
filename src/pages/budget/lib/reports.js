import { groupBy, isLive, isOpen, isWaiting, round2, sum } from './calc.js'
import { control, portfolio } from './control.js'

/* Every report is a title, its notes and tables: the screen, the print and the Excel file all read the same rows.
   f: how a column is shown. total: the columns that are added up */
export const REPORTS = [
  ['status', 'מצב פיננסי'],
  ['budget', 'תקציב מול ביצוע'],
  ['over', 'חריגות'],
  ['categories', 'הוצאות לפי קטגוריות'],
  ['suppliers', 'תשלומים לספקים'],
  ['forecast', 'תחזית עלות סופית'],
  ['compare', 'השוואה בין פרויקטים'],
]
const col = (h, f, w = f ? 17 : 28) => ({ h, f, w })
const share = (a, b) => (b > 0 ? a / b : null)

export function buildReport(kind, db, projects, today) {
  const all = projects.map((p) => ({ p, c: control(db, p, today) })),
    many = projects.length > 1,
    name = (p) => (many ? [p.name] : []),
    first = many ? [col('פרויקט')] : [],
    k = first.length,
    vat = new Set(projects.map((p) => p.budget_vat)),
    note = vat.size > 1 ? 'כל פרויקט מוצג לפי השיטה שבה נכתב התקציב שלו: לפני מע״מ או כולל.' : vat.has('incl') ? 'הסכומים כוללים מע״מ.' : 'הסכומים לפני מע״מ.'
  const t = (title, cols, rows, total = []) => ({ title, cols, rows, total })
  if (kind === 'status')
    return {
      note,
      tables: [
        ...all.map(({ p, c }) =>
          t(many ? p.name : 'תמונת מצב', [col('מדד'), col('סכום', 'money'), col('מהתקציב', 'pct', 12)], [
            [c.base ? `התקציב המקורי, גרסה ${c.base.version}` : 'תקציב', c.original, null],
            ...(c.base && Math.abs(c.budget - c.original) > 0.5 ? [['תקציב נוכחי, אחרי שינויים', c.budget, share(c.budget, c.original)]] : []),
            ['שולם', c.paid, share(c.paid, c.original)],
            ['התחייבויות פתוחות', c.pending, share(c.pending, c.original)],
            ...(c.waiting ? [['ממתין לאישור', c.waiting, share(c.waiting, c.original)]] : []),
            ['יתרה מהתקציב', c.unspent, share(c.unspent, c.original)],
            ['פנוי אחרי התחייבויות', c.free, share(c.free, c.original)],
            ['צפוי להמשך', c.remaining, share(c.remaining, c.original)],
            ['תחזית עלות סופית', c.forecast, share(c.forecast, c.original)],
            ['סטייה צפויה', c.deviation, share(c.deviation, c.original)],
            ...(c.physical !== null ? [['התקדמות הבנייה', null, c.physical / 100]] : []),
          ]),
        ),
      ],
    }
  if (kind === 'budget' || kind === 'forecast') {
    const list = all.flatMap(({ p, c }) => c.rows.map((r) => ({ p, r })))
    const tables = [
      t(
        kind === 'budget' ? 'לפי קטגוריה' : 'תחזית לפי קטגוריה',
        kind === 'budget'
          ? [...first, col('קבוצה'), col('קטגוריה'), col('תקציב מקורי', 'money'), col('שולם', 'money'), col('התחייבויות', 'money'), col('יתרה', 'money'), col('ניצול', 'pct', 11), col('תחזית סופית', 'money'), col('סטייה', 'money')]
          : [...first, col('קבוצה'), col('קטגוריה'), col('תקציב מקורי', 'money'), col('נרשם עד היום', 'money'), col('צפוי להמשך', 'money'), col('תחזית סופית', 'money'), col('סטייה', 'money'), col('סטייה באחוזים', 'pct', 13)],
        list.map(({ p, r }) =>
          kind === 'budget'
            ? [...name(p), r.group, r.name, r.original, r.paid, r.pending, round2(r.original - r.used), share(r.used, r.original), r.forecast, r.deviation]
            : [...name(p), r.group, r.name, r.original, r.registered, r.remaining, r.forecast, r.deviation, r.devPct === null ? null : r.devPct / 100],
        ),
        (kind === 'budget' ? [2, 3, 4, 5, 7, 8] : [2, 3, 4, 5, 6]).map((i) => i + k),
      ),
    ]
    if (kind === 'forecast')
      tables.unshift(
        t('תרחישים', [col('פרויקט'), col('תקציב מקורי', 'money'), col('אופטימי', 'money'), col('צפוי', 'money'), col('שמרני', 'money'), col('סטייה צפויה', 'money')], all.map(({ p, c }) => [p.name, c.original, c.scenarios.low, c.scenarios.mid, c.scenarios.high, c.deviation]), [1, 2, 3, 4, 5]),
      )
    return { note: kind === 'forecast' ? `${note} תחזית = שולם + התחייבויות + ממתין לאישור + אומדן העלויות שנותרו. זו הערכה, לא ודאות. כשהאומדן נקבע לפרויקט כולו, או שיש תקציב שלא חולק, סכום הקטגוריות יכול להיות שונה מהתחזית הכוללת.` : note, tables }
  }
  if (kind === 'over') {
    const list = all.flatMap(({ p, c }) => c.rows.filter((r) => r.used > r.original + 0.005 || r.deviation > 0.5).map((r) => ({ p, r }))).sort((a, b) => b.r.deviation - a.r.deviation)
    return { note, empty: 'אין קטגוריות בחריגה.', tables: [t('קטגוריות בחריגה או בדרך לשם', [...first, col('קטגוריה'), col('תקציב מקורי', 'money'), col('נוצל', 'money'), col('תחזית סופית', 'money'), col('חריגה צפויה', 'money'), col('חריגה באחוזים', 'pct', 13)], list.map(({ p, r }) => [...name(p), r.name, r.original, r.used, r.forecast, r.deviation, share(r.deviation, r.original)]), [1, 2, 3, 4].map((i) => i + k))] }
  }
  const rows = all.flatMap(({ p }) => db.bud_expenses.filter((e) => e.project_id === p.id && isLive(e)).map((e) => ({ p, e })))
  if (kind === 'categories') {
    const cats = new Map(db.bud_categories.map((c) => [c.id, c]))
    const list = [...groupBy(rows, (x) => `${x.p.id}|${x.e.category_id}`).values()].map((g) => ({ p: g[0].p, c: cats.get(g[0].e.category_id), es: g.map((x) => x.e) })).sort((a, b) => sum(b.es, (e) => e.net) - sum(a.es, (e) => e.net))
    return { note: 'כל ההוצאות שנרשמו, בלי הוצאות שבוטלו.', tables: [t('הוצאות לפי קטגוריה', [...first, col('קטגוריה'), col('קבוצה'), col('הוצאות', 'count', 10), col('לפני מע״מ', 'money'), col('מע״מ', 'money'), col('כולל מע״מ', 'money')], list.map((x) => [...name(x.p), x.c?.name ?? '', x.c?.group_name ?? '', x.es.length, sum(x.es, (e) => e.net), sum(x.es, (e) => e.vat), sum(x.es, (e) => e.gross)]), [2, 3, 4, 5].map((i) => i + k))] }
  }
  if (kind === 'suppliers') {
    const sup = new Map(db.bud_suppliers.map((s) => [s.id, s]))
    const list = [...groupBy(rows, (x) => `${x.p.id}|${x.e.supplier_id ?? ''}`).values()].map((g) => ({ p: g[0].p, s: sup.get(g[0].e.supplier_id), es: g.map((x) => x.e) })).sort((a, b) => sum(b.es, (e) => e.gross) - sum(a.es, (e) => e.gross))
    const gross = (e) => e.gross
    return { note: 'הסכומים כוללים מע״מ, כמו שיוצאים מהבנק.', tables: [t('תשלומים לספקים', [...first, col('ספק'), col('ח״פ', '', 14), col('חשבוניות', 'count', 11), col('סך הכול', 'money'), col('שולם', 'money'), col('עוד לא שולם', 'money'), col('ממתין לאישור', 'money')], list.map((x) => [...name(x.p), x.s?.name ?? 'בלי ספק', x.s?.vat_id ?? '', x.es.length, sum(x.es, gross), sum(x.es.filter((e) => e.status === 'paid'), gross), sum(x.es.filter(isOpen), gross), sum(x.es.filter(isWaiting), gross)]), [2, 3, 4, 5, 6].map((i) => i + k))] }
  }
  const s = portfolio(all.map((x) => x.c))
  return {
    note,
    tables: [
      t('השוואה בין פרויקטים', [col('פרויקט'), col('תקציב מקורי', 'money'), col('שולם', 'money'), col('התחייבויות', 'money'), col('פנוי', 'money'), col('ניצול', 'pct', 11), col('התקדמות הבנייה', 'pct', 14), col('תחזית סופית', 'money'), col('סטייה', 'money')], all.map(({ p, c }) => [p.name, c.original, c.paid, c.pending, c.free, c.usedPct / 100, c.physical === null ? null : c.physical / 100, c.forecast, c.deviation]), [1, 2, 3, 4, 7, 8]),
    ],
    sum: s,
  }
}
