import { divide, groupBy, isOpen, isWaiting, lineTotal, round2, sum, vatRateFor } from './calc.js'
import { alertsOf, monthJump } from './control.js'
import { hasDates, planLine } from './evm.js'
import { addDays, addMonths, daysBetween, money, pct } from './format.js'

/* What the dashboards say about the numbers of control.js and evm.js. Nothing is counted here twice: every figure comes from there. */

/* ---------- are we on track? four questions, one colour each ---------- */
export const TRACK = { ok: 'במסלול', warn: 'במעקב', bad: 'דורש טיפול', idle: 'חסרים נתונים' }
const agorot = (n) => n.toFixed(2)
export function track(c, p) {
  const x = c.evm,
    dims = [],
    say = (key, title, level, text, href, fix) => dims.push({ key, title, level, text, href: `/projects/${p.id}?tab=${href}`, fix })
  if (!c.original) say('budget', 'תקציב', 'idle', 'עוד לא הוכנס תקציב.', 'budget', 'הכנסת תקציב')
  else if (c.used > c.original + 0.005) say('budget', 'תקציב', 'bad', `ההוצאות עברו את התקציב ב-${money(c.used - c.original)}.`, 'budget')
  else {
    const n = c.over.length + c.unplanned.length
    if (n) say('budget', 'תקציב', 'warn', `${n === 1 ? 'קטגוריה אחת' : `${n} קטגוריות`} בחריגה או בלי תקציב.`, 'budget')
    else say('budget', 'תקציב', c.level === 'near' && c.deviation <= 0.5 ? 'warn' : 'ok', `${pct(c.usedPct)} מהתקציב נוצלו או חויבו.`, 'budget')
  }
  // the same two numbers as in the chart: land and fees are paid up front and would look like a fast pace
  const ahead = x.pv > 0 ? (x.ac / x.pv - 1) * 100 : null,
    paced = ahead === null ? '' : Math.abs(ahead) < 5 ? 'קצב התשלומים כמו בתוכנית.' : `שולמו ${pct(Math.abs(ahead))} ${ahead > 0 ? 'יותר' : 'פחות'} מהמתוכנן עד היום.`
  if (x.cpi !== null) say('pace', 'קצב ההוצאות', x.cpi >= 0.95 ? 'ok' : x.cpi >= 0.85 ? 'warn' : 'bad', `כל שקל ששולם הניב עבודה בשווי ₪${agorot(x.cpi)}. ${paced}`.trim(), 'forecast')
  else if (ahead !== null) say('pace', 'קצב ההוצאות', ahead > 30 ? 'bad' : ahead > 15 ? 'warn' : 'ok', paced, 'forecast')
  else say('pace', 'קצב ההוצאות', 'idle', 'צריך תאריכי התחלה וסיום, או שלבי בנייה.', 'progress', 'השלמה')
  if (x.spi !== null) say('work', 'התקדמות הבנייה', x.spi >= 0.95 ? 'ok' : x.spi >= 0.85 ? 'warn' : 'bad', `בוצעו ${pct(c.physical)}, ולפי ${x.mode === 'stages' ? 'לוח הזמנים' : 'פריסת התקציב'} היו אמורים ${pct(x.planPct)}.`, 'progress')
  else if (c.physical !== null && x.pv === 0) say('work', 'התקדמות הבנייה', 'ok', 'לפי לוח הזמנים העבודה עוד לא אמורה להתחיל.', 'progress')
  else say('work', 'התקדמות הבנייה', 'idle', c.physical === null ? 'עוד לא הוגדרו שלבי בנייה.' : 'חסרים תאריכים כדי להשוות ללוח הזמנים.', 'progress', 'השלמה')
  if (!c.original) say('end', 'תחזית לסיום', 'idle', 'בלי תקציב אין למה להשוות.', 'forecast')
  else say('end', 'תחזית לסיום', c.deviation <= 0.5 ? 'ok' : c.devPct < 3 ? 'warn' : 'bad', c.deviation > 0.5 ? `צפויה חריגה של ${money(c.deviation)} (${c.devPct.toFixed(1)}%).` : c.deviation < -0.5 ? `צפוי לסיים ${money(-c.deviation)} מתחת לתקציב.` : 'צפוי לסיים בדיוק בתקציב.', 'forecast')
  const known = dims.filter((d) => d.level !== 'idle'),
    has = (l) => known.some((d) => d.level === l)
  return { dims, known: known.length, good: known.filter((d) => d.level === 'ok').length, level: has('bad') ? 'bad' : known.length < 2 ? 'idle' : has('warn') ? 'warn' : 'ok' }
}

/* ---------- cash: what leaves the bank each month, VAT included ---------- */
/* paid and dated bills stand on their own month. What is late falls on this month. The cost that was not recorded yet goes to the
   dates of the budget lines, and the rest evenly to the months that are left. Bills without a date are reported beside the chart */
export function cashflow(c, p, today, ahead = 6, back = 3) {
  const now = today.slice(0, 7),
    rate = p.budget_vat === 'incl' ? 1 : 1 + vatRateFor(today) / 100,
    left = round2(c.remaining * rate),
    put = new Map(),
    add = (m, k, n) => {
      const r = put.get(m) ?? { paid: 0, open: 0, waiting: 0, expected: 0 }
      r[k] = round2(r[k] + n)
      put.set(m, r)
    },
    shift = (n) => addMonths(`${now}-01`, n).slice(0, 7)
  let undated = 0
  for (const e of c.expenses) {
    if (e.status === 'paid') add((e.paid_date ?? e.date).slice(0, 7), 'paid', e.gross)
    else if (!e.due_date) undated = round2(undated + e.gross)
    else add(e.due_date < today ? now : e.due_date.slice(0, 7), isWaiting(e) ? 'waiting' : 'open', e.gross)
  }
  const end = p.end_date?.slice(0, 7),
    spread = left > 0 && !!end && p.end_date >= today
  if (spread) {
    const units = new Map(c.units.map((u) => [u.id, u])),
      lines = []
    for (const r of c.rows) {
      if (!(r.remaining > 0)) continue
      const mine = r.lines.filter((l) => l.planned_date && l.planned_date.slice(0, 7) > now).map((l) => [l.planned_date.slice(0, 7), lineTotal(l, units) * rate]),
        all = mine.reduce((s, l) => s + l[1], 0),
        k = all > 0 ? Math.min(1, (r.remaining * rate) / all) : 0
      for (const [m, n] of mine) lines.push([m, n * k])
    }
    const dated = lines.reduce((s, l) => s + l[1], 0),
      k = dated > left ? left / dated : 1
    let placed = 0
    for (const [m, n] of lines) {
      const v = Math.min(round2(n * k), round2(left - placed))
      placed = round2(placed + v)
      add(m, 'expected', v)
    }
    const months = []
    for (let m = end > now ? shift(1) : now; m <= end && months.length < 240; m = addMonths(`${m}-01`, 1).slice(0, 7)) months.push(m)
    divide(round2(left - placed), months.map(() => 1)).forEach((n, i) => add(months[i], 'expected', n))
  }
  const rows = []
  for (let i = -back; i <= ahead; i++) {
    const month = shift(i),
      r = put.get(month) ?? { paid: 0, open: 0, waiting: 0, expected: 0 }
    rows.push({ month, ...r, future: i > 0, now: i === 0, due: round2(r.open + r.waiting + r.expected), total: round2(r.paid + r.open + r.waiting + r.expected) })
  }
  return { ...seal(rows), undated, left, spread, why: left <= 0 || spread ? '' : !end ? 'none' : 'past', all: put }
}
/* a heavy month asks for at least half as much again as the average of the months ahead */
function seal(rows) {
  const next = rows.filter((r) => r.future || r.now),
    avg = next.length ? sum(next, (r) => r.due) / next.length : 0
  for (const r of rows) r.heavy = (r.future || r.now) && next.length >= 3 && r.due > 0 && r.due >= avg * 1.5
  return { rows, need: sum(next, (r) => r.due), avg: round2(avg) }
}
export function cashTogether(list) {
  if (!list.length) return null
  const keys = ['paid', 'open', 'waiting', 'expected', 'due', 'total']
  return {
    ...seal(list[0].rows.map((r, i) => ({ month: r.month, future: r.future, now: r.now, ...Object.fromEntries(keys.map((k) => [k, sum(list, (f) => f.rows[i][k])])) }))),
    undated: sum(list, (f) => f.undated), spread: list.some((f) => f.spread), why: list.some((f) => f.why) ? 'some' : '',
  }
}

/* ---------- budget health: the riskiest first ---------- */
const STEP = { over: 4, unplanned: 3, near: 2, ok: 1, full: 1, idle: 0 }
export const byRisk = (c) =>
  c.rows
    .filter((r) => r.original || r.planned || r.registered)
    .map((r) => {
      const level = r.health === 'over' ? 'over' : r.health === 'unplanned' ? 'unplanned' : r.deviation <= 0.5 && Math.abs(r.original - r.paid) <= 0.5 ? 'full' : r.deviation > 0.5 || r.health === 'near' ? 'near' : r.used > 0 ? 'ok' : 'idle'
      return { ...r, risk: level, share: r.original > 0 ? (r.used / r.original) * 100 : r.used > 0 ? 100 : 0 }
    })
    .sort((a, b) => STEP[b.risk] - STEP[a.risk] || Math.max(0, b.deviation) - Math.max(0, a.deviation) || b.share - a.share || b.original - a.original)

/* ---------- insights: what was found, the number behind it, what it means and what to check ---------- */
export const SURE = { high: ['גבוהה', 'מחושב ישירות מסכומים שנרשמו במערכת.'], mid: ['בינונית', 'נשען גם על אומדן, תאריכים או אחוזי ביצוע שהוזנו.'], low: ['נמוכה', 'דפוס בנתונים בלבד. יכול להיות לו הסבר פשוט.'] }
const MORE = {
  total: ['high', 'כל הוצאה נוספת מגדילה את החריגה.', 'אילו קטגוריות גרמו לחריגה, ואם צריך לאשר תקציב חדש.'],
  forecast: ['mid', 'אם לא ישתנה כלום, זה הסכום שיחסר בסוף הפרויקט.', 'את האומדן לעבודות שנותרו, קטגוריה אחרי קטגוריה.'],
  over: ['high', 'הכסף כבר יצא או חויב, ולכן החריגה תישאר גם בתחזית.', 'אם יש הוצאה ששויכה לכאן בטעות, או תוספת שלא תוקצבה.'],
  unplanned: ['high', 'ההוצאות האלה לא היו בתוכנית ומקטינות את מה שנשאר לשאר העבודות.', 'אם לשייך אותן לקטגוריה קיימת או להוסיף להן תקציב.'],
  near: ['high', 'נשאר מעט כסף לעבודות שעוד לא חויבו בקטגוריה.', 'כמה עבודה נשארה, ואם מה שנותר מספיק לה.'],
  full: ['high', 'כל חשבונית נוספת בקטגוריה תהיה חריגה.', 'אם העבודה הסתיימה או שצפויים עוד חיובים.'],
  line: ['high', 'כל חשבונית נוספת בסעיף תהיה חריגה ממנו.', 'אם העבודה בסעיף הסתיימה.'],
  late: ['high', 'ספקים מחכים לכסף, והתזרים של החודש צפוף ממה שנראה.', 'אם התשלום יצא ורק לא סומן, או שצריך לשלם.'],
  waiting: ['high', 'אם יאושרו, הסכום יעבור להתחייבויות ויקטין את היתרה הפנויה.', 'את החשבוניות, ולאשר או לבטל אותן.'],
  undated: ['high', 'הסכום לא מופיע בתזרים החודשי, ולכן החודשים הקרובים נראים קלים מדי.', 'מתי כל תשלום צפוי לצאת.'],
  slow: ['mid', 'עיכוב בדרך כלל מאריך את ההוצאות הקבועות של הפרויקט.', 'אילו שלבים מאחור, ואם אחוזי הביצוע מעודכנים.'],
  cpi: ['mid', 'אם הפער ימשיך, שאר העבודה תעלה יותר מהתקציב שנותר לה.', 'אם שולמו מקדמות או חומרים מראש, ואם אחוזי הביצוע מעודכנים.'],
  jump: ['high', 'קצב כזה מקצר את הזמן שהתקציב יספיק לו.', 'את החשבוניות הגדולות של אותו חודש.'],
  base: ['high', 'אי אפשר לדעת אם הפרויקט חרג, כי התקציב שמולו משווים יכול להשתנות.', 'שהתקציב סופי, ואז לנעול אותו.'],
}
const ORDER = { bad: 0, warn: 1, info: 2, good: 3 }
const seen = new WeakMap() // control() returns the same object until the data changes
export function insightsOf(db, p, c, today, value) {
  if (!seen.has(c)) seen.set(c, findAll(db, p, c, today, value))
  return seen.get(c)
}
function findAll(db, p, c, today, value) {
  const found = alertsOf(db, p, c, today, value).map((a) => {
    const [sure, means, check] = MORE[a.kind.startsWith('line') ? 'line' : a.kind]
    return { ...a, sure, means, check }
  })
  const say = (level, kind, key, title, why, tab, sure, means, check, n = 0, o = {}) => found.push({ id: `${p.id}:${kind}:${key}`, level, kind, title, why, project: p, href: `/projects/${p.id}?tab=${tab}`, n, sure, means, check, ...o })
  const x = c.evm
  if (x.eacByPace && x.eacByPace > c.forecast * 1.05 && x.eacByPace - c.forecast > c.original * 0.02)
    say('warn', 'eac', '', `אם הקצב הנוכחי יימשך, העלות הסופית תהיה ${money(x.eacByPace)}`, `כל שקל ששולם הניב עד היום עבודה בשווי ₪${agorot(x.cpi)}. התחזית הרשמית היא ${money(c.forecast)}.`, 'forecast', 'mid', `${money(x.eacByPace - c.forecast)} מעל התחזית שמוצגת כאן.`, 'אם האומדן לעבודות שנותרו עדיין ריאלי.', x.eacByPace - c.forecast)
  /* the three full months behind us against the plan for the same months */
  if (hasDates(p) && !monthJump(c, value, today)) {
    const from = addMonths(`${today.slice(0, 7)}-01`, -3),
      to = addDays(`${today.slice(0, 7)}-01`, -1),
      line = planLine(p, c),
      plan = round2(line(to) - line(addDays(from, -1))),
      real = sum(c.expenses.filter((e) => e.status === 'paid' && (e.paid_date ?? e.date) >= from && (e.paid_date ?? e.date) <= to), value)
    if (plan > 0 && real > plan * 1.15 && real - plan > c.original * 0.02)
      say(x.spi !== null && x.spi >= 1 ? 'info' : 'warn', 'rate', '', `קצב ההוצאות גבוה ב-${pct((real / plan - 1) * 100)} מהתכנון`, `בשלושת החודשים האחרונים שולמו ${money(real)}, ולפי התוכנית היו אמורים ${money(plan)}.`, 'forecast', 'mid', x.spi !== null && x.spi >= 1 ? 'גם הבנייה מקדימה את התוכנית, ולכן ייתכן שזה תקין.' : 'הכסף יוצא מהר מהתוכנית, והתזרים יילחץ מוקדם יותר.', 'את החשבוניות של החודשים האחרונים.', real - plan)
  }
  const names = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    units = new Map(c.units.map((u) => [u.id, u])),
    planned = groupBy(c.lines.filter((l) => l.supplier_id), (l) => l.supplier_id)
  for (const [id, es] of groupBy(c.expenses.filter((e) => e.supplier_id), (e) => e.supplier_id)) {
    const name = names.get(id)
    if (!name) continue
    const all = sum(es, value),
      plan = sum(planned.get(id) ?? [], (l) => lineTotal(l, units)),
      tab = `expenses&sup=${id}`
    /* when the whole overrun is already told by the supplier's category, it is not told again */
    if (plan > 0 && all > plan * 1.02 && !es.every((e) => c.over.some((r) => r.id === e.category_id))) say('warn', 'supplier', id, `${name}: ${money(all - plan)} מעל מה שתוכנן`, `נרשמו ${money(all)}, ובתקציב הוקצו לספק ${money(plan)}.`, tab, 'high', 'עלות הספק גדלה מאז שהתקציב נבנה.', 'אם היו תוספות מאושרות, ואם כל החשבוניות שייכות לפרויקט הזה.', all - plan)
    for (const [cat, list] of groupBy(es.filter((e) => !e.split_group && !e.series_group && !e.merged_from), (e) => e.category_id)) {
      if (list.length < 4) continue
      const s = [...list].sort((a, b) => (a.date < b.date ? -1 : 1)),
        late = sum(s.slice(-2), value) / 2,
        early = sum(s.slice(0, -2), value) / (s.length - 2)
      if (early > 0 && late > early * 1.3 && late - early > 1000)
        say('info', 'dearer', `${id}${cat}`, `${name}: החשבוניות גדלות`, `שתי האחרונות בממוצע ${money(late)}, ולפניהן ${money(early)}. עלייה של ${pct((late / early - 1) * 100)}.`, tab, 'low', 'אולי התייקרות, ואולי רק שלב גדול יותר בעבודה.', 'את המחיר ליחידה בחשבוניות האחרונות.', late - early)
    }
  }
  const room = c.rows.filter((r) => r.manual && r.deviation < -1000).sort((a, b) => a.deviation - b.deviation),
    quiet = c.rows
      .filter((r) => !r.manual && r.planned > 0 && r.left > 5000 && r.pct >= 60 && r.health === 'ok' && !r.lines.some((l) => l.planned_date && l.planned_date > today) && r.expenses.every((e) => !isOpen(e) && !isWaiting(e) && daysBetween(e.paid_date ?? e.date, today) > 120))
      .sort((a, b) => b.left - a.left)
  for (const r of room.slice(0, 2)) say('good', 'room', r.id, `${r.name}: צפויים להישאר ${money(-r.deviation)}`, `התחזית ${money(r.forecast)} מול תקציב של ${money(r.original)}.`, 'forecast', 'mid', 'הסכום יכול לכסות חריגה בקטגוריה אחרת, אחרי אישור.', 'שהאומדן שהזנתם כולל את כל מה שנשאר לעשות.', -r.deviation)
  for (const r of quiet.slice(0, 2)) say('good', 'quiet', r.id, `${r.name}: אולי נשארו ${money(r.left)}`, `נוצלו ${pct(r.pct)} מהתקציב, ואין הוצאה חדשה כבר יותר מארבעה חודשים.`, `expenses&cat=${r.id}`, 'low', 'אם העבודה הסתיימה, היתרה פנויה לקטגוריות אחרות.', 'אם נשארה עבודה או חשבונית סופית. אם לא, אפסו את הצפוי להמשך במסך התחזית.', r.left)
  return found.sort((a, b) => ORDER[a.level] - ORDER[b.level] || b.n - a.n)
}
