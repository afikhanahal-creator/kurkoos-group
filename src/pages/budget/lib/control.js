import { cents, groupBy, isLive, isOpen, isWaiting, lineTotal, months, projectStats, round2, sum } from './calc.js'
import { addDays, addMonths, daysBetween, money, monthName, pct } from './format.js'

export const GAP = 15 // points between the money and the construction that are worth a look

/* what a fresh project starts from; the weights are a rule of thumb the manager can change */
export const STAGES = [
  ['עבודות עפר', 5],
  ['יסודות', 10],
  ['שלד', 25],
  ['איטום', 4],
  ['מערכות', 12],
  ['טיח', 8],
  ['ריצוף', 8],
  ['אלומיניום', 8],
  ['עבודות גמר', 12],
  ['פיתוח חוץ', 6],
  ['מסירה', 2],
]

const clamp = (n, a = 0, b = 100) => Math.min(b, Math.max(a, n))
/* how much of a stage should be done by now: what the manager wrote, or the part of its dates that has passed */
export const stagePlan = (g, today) => {
  if (g.planned_pct !== null && g.planned_pct !== undefined) return g.planned_pct
  if (!g.planned_end) return null
  if (today >= g.planned_end) return 100
  if (!g.planned_start || today < g.planned_start) return 0
  return clamp((daysBetween(g.planned_start, today) / Math.max(1, daysBetween(g.planned_start, g.planned_end))) * 100)
}
const weighted = (list, f) => {
  const all = list.reduce((s, g) => s + g.weight, 0)
  return all ? list.reduce((s, g) => s + g.weight * f(g), 0) / all : null
}

export const baselinesOf = (db, p) => db.bud_baselines.filter((b) => b.project_id === p.id).sort((a, b) => b.version - a.version)

/* Everything the control screens show about one project.
   original   the locked budget (or today's budget, while nothing was locked)
   paid       money that left. open = approved and not paid. waiting = recorded, not approved. No amount is in two of them.
   remaining  what is still expected beyond all three
   forecast   paid + open + waiting + remaining */
export function projectControl(db, p, today) {
  const s = projectStats(db, p, today),
    versions = baselinesOf(db, p),
    base = versions[0] ?? null
  const was = new Map()
  for (const r of base?.rows ?? []) was.set(r.category_id, { amount: round2((was.get(r.category_id)?.amount ?? 0) + r.amount), name: r.name })
  const manual = p.final_cost !== null && p.final_cost !== undefined
  const rows = s.rows.map((r) => {
    const registered = round2(r.used + r.waiting),
      set = r.control?.final_cost ?? null,
      final = Math.max(registered, set ?? r.planned),
      original = base ? (was.get(r.id)?.amount ?? 0) : r.planned
    return { ...r, registered, original, remaining: round2(final - registered), forecast: round2(final), manual: set !== null, deviation: round2(final - original), devPct: original > 0 ? ((final - original) / original) * 100 : null }
  })
  /* a locked category that nothing points at today still belongs to the comparison */
  const here = new Set(rows.map((r) => r.id)),
    names = new Map(db.bud_categories.map((c) => [c.id, c]))
  for (const [id, b] of was)
    if (!here.has(id) && b.amount > 0)
      rows.push({
        id, name: names.get(id)?.name ?? b.name, group: names.get(id)?.group_name ?? 'קטגוריות שאוחדו', sort: names.get(id)?.sort ?? 99999, control: null, gone: !names.has(id),
        planned: 0, paid: 0, pending: 0, waiting: 0, used: 0, registered: 0, left: 0, pct: 0, vat: 0, gross: 0, health: 'idle', lines: [], expenses: [],
        original: b.amount, remaining: 0, forecast: 0, manual: false, deviation: -b.amount, devPct: -100,
      })
  const original = base ? base.total : s.budget,
    registered = round2(s.used + s.waiting)
  /* budget that was never divided is still expected to be spent, less what already went to categories without a budget */
  const spare = s.allocated > 0 ? Math.max(0, round2(s.unallocated - sum(rows.filter((r) => !r.planned), (r) => r.forecast))) : Math.max(0, round2(s.budget - sum(rows, (r) => r.forecast)))
  const auto = round2(sum(rows, (r) => r.remaining) + spare)
  const remaining = manual ? Math.max(0, round2(p.final_cost - registered)) : auto,
    forecast = round2(registered + remaining)
  const low = p.low_pct ?? 5,
    high = p.high_pct ?? 10,
    scenario = (k) => round2(registered + remaining * (1 + k / 100))
  const stages = db.bud_stages.filter((g) => g.project_id === p.id).sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1))
  const physical = weighted(stages, (g) => g.progress),
    dated = stages.filter((g) => stagePlan(g, today) !== null),
    physicalPlan = dated.length ? weighted(dated, (g) => stagePlan(g, today)) : null,
    physicalDated = dated.length ? weighted(dated, (g) => g.progress) : null
  const part = (n) => (original > 0 ? (n / original) * 100 : 0),
    paidPct = part(s.paid),
    deviation = round2(forecast - original)
  const near = p.near_pct ?? db.bud_settings[0]?.near_pct ?? 85
  return {
    ...s, rows, base, versions, original, registered, remaining, forecast, manual, auto, spare, deviation,
    devPct: part(deviation),
    paidPct, openPct: part(s.pending), waitingPct: part(s.waiting), usedPct: part(s.used),
    unspent: round2(original - s.paid), // against the locked budget, before commitments
    free: round2(original - s.used), // after commitments
    over: rows.filter((r) => r.health === 'over'), near: rows.filter((r) => r.health === 'near'), unplanned: rows.filter((r) => r.health === 'unplanned'),
    scenarios: { low: scenario(-low), mid: forecast, high: scenario(high), lowPct: low, highPct: high },
    stages, physical, physicalPlan, physicalDated,
    gap: physical === null || !original ? null : paidPct - physical,
    /* green, orange, red: where the money stands against the locked budget */
    level: original <= 0 ? 'idle' : s.used > original + 0.005 ? 'over' : deviation > 0.5 || part(s.used) >= near ? 'near' : 'ok',
  }
}

const cache = new WeakMap()
/* the same answer for every screen that asks about the same data */
export function control(db, p, today) {
  let m = cache.get(db)
  if (!m) cache.set(db, (m = new Map()))
  const k = `${p.id}|${today}`
  if (!m.has(k)) m.set(k, projectControl(db, p, today))
  return m.get(k)
}
export function portfolio(list) {
  const of = (f) => sum(list, f),
    original = of((c) => c.original),
    used = of((c) => c.used)
  return { original, paid: of((c) => c.paid), open: of((c) => c.pending), waiting: of((c) => c.waiting), free: of((c) => c.free), unspent: of((c) => c.unspent), over: of((c) => Math.max(0, c.deviation)), forecast: of((c) => c.forecast), usedPct: original ? (used / original) * 100 : 0 }
}

/* ---------- money over time: what was spent, what was planned, where it is going ---------- */
export function curve(c, p, value, today) {
  const now = today.slice(0, 7),
    start = p.start_date,
    end = p.end_date && p.start_date && p.end_date > p.start_date ? p.end_date : null
  const spent = months(c.expenses.filter((e) => e.status === 'paid'), value)
  const first = [spent[0]?.month, start?.slice(0, 7), now].filter(Boolean).sort()[0]
  const ahead = c.remaining + c.pending + c.waiting > 0 && end && end.slice(0, 7) > now ? end.slice(0, 7) : null
  const last = [spent.at(-1)?.month, end?.slice(0, 7), now].filter(Boolean).sort().at(-1),
    keys = []
  for (let m = first; m <= last && keys.length < 180; m = addMonths(`${m}-01`, 1).slice(0, 7)) keys.push(m)
  /* planned: lines with a date fall on it, the rest of the budget is spread evenly over the schedule */
  const dated = c.lines.filter((l) => l.planned_date),
    units = new Map(c.units.map((u) => [u.id, u])),
    scale = c.allocated > 0 && c.original > 0 ? Math.min(1, c.original / c.allocated) : 1,
    fixed = round2(sum(dated, (l) => lineTotal(l, units)) * scale),
    rest = Math.max(0, c.original - fixed)
  const plan = (m) => {
    if (!end) return null
    const at = addDays(addMonths(`${m}-01`, 1), -1),
      done = clamp(daysBetween(start, at) / daysBetween(start, end), 0, 1)
    return round2(sum(dated.filter((l) => l.planned_date <= at), (l) => lineTotal(l, units)) * scale + rest * done)
  }
  const run = new Map(spent.map((m) => [m.month, m.running]))
  let acc = 0
  const toGo = ahead ? keys.filter((m) => m > now).length : 0,
    paidNow = c.paid
  return {
    end: !!end, late: !!end && end.slice(0, 7) <= now && c.forecast > c.paid,
    rows: keys.map((m) => {
      if (m <= now || run.has(m)) acc = run.get(m) ?? acc
      const i = toGo ? keys.filter((k) => k > now && k <= m).length : 0
      return { month: m, actual: m <= now ? acc : null, plan: plan(m), forecast: toGo && m >= now ? round2(paidNow + ((c.forecast - paidNow) * i) / toGo) : null }
    }),
  }
}

/* ---------- alerts: few, ordered, and each one says why ---------- */
const RANK = { bad: 0, warn: 1, info: 2 }
export function alertsOf(db, p, c, today, value) {
  const out = [],
    say = (level, kind, title, why, tab, o = {}) => out.push({ id: `${p.id}:${kind}:${o.row?.id ?? ''}`, level, kind, title, why, project: p, href: `/projects/${p.id}${tab ? `?tab=${tab}` : ''}`, n: 0, ...o })
  const than = c.base ? 'תקציב הבסיס' : 'התקציב'
  if (c.original > 0 && c.used > c.original + 0.005) say('bad', 'total', `ההוצאות עברו את ${than} ב-${money(c.used - c.original)}`, `שולמו ${money(c.paid)} ועוד ${money(c.pending)} מחויבים, מול ${money(c.original)}.`, 'forecast', { n: c.used - c.original })
  else if (c.original > 0 && c.deviation > 0.5)
    say(c.devPct >= 3 ? 'bad' : 'warn', 'forecast', `התחזית גבוהה מ${than} ב-${money(c.deviation)} (${c.devPct.toFixed(1)}%)`, `${money(c.registered)} כבר נרשמו ועוד ${money(c.remaining)} צפויים, ${c.manual ? 'לפי האומדן שהזנתם' : 'לפי התקציב שנותר בקטגוריות'}.`, 'forecast', { n: c.deviation })
  for (const r of c.over) say('bad', 'over', `${r.name}: חריגה של ${money(-r.left)}`, `${money(r.used)} מתוך ${money(r.planned)}, ${pct(r.pct)} מהתקציב.`, `expenses&cat=${r.id}`, { row: r, n: -r.left })
  for (const r of c.unplanned) say('warn', 'unplanned', `${r.name}: ${money(r.used)} בלי תקציב`, 'נרשמו הוצאות בקטגוריה שאין לה תקציב. אפשר להוסיף תקציב או להעביר אותן לקטגוריה אחרת.', `expenses&cat=${r.id}`, { row: r, n: r.used })
  for (const r of c.near)
    say('warn', r.left <= 0.5 ? 'full' : 'near', r.left <= 0.5 ? `${r.name}: התקציב נוצל במלואו` : `${r.name}: נשארו ${money(r.left)}`, `נוצלו ${pct(r.pct)} מתוך ${money(r.planned)}.`, `expenses&cat=${r.id}`, { row: r, n: r.used * 0.01 })
  for (const l of c.lines) {
    if (!l.title) continue
    const used = sum(c.expenses.filter((e) => e.line_id === l.id && !isWaiting(e)), value),
      total = lineTotal(l, new Map(c.units.map((u) => [u.id, u])))
    if (total > 0 && used >= total && !c.over.some((r) => r.id === l.category_id) && !c.near.some((r) => r.id === l.category_id))
      say('warn', `line${l.id}`, `הסעיף ״${l.title}״ נוצל במלואו`, `${money(used)} מתוך ${money(total)}.`, 'budget', { n: used - total })
  }
  if (c.overdue.length) say('bad', 'late', `${c.overdue.length === 1 ? 'תשלום אחד באיחור' : `${c.overdue.length} תשלומים באיחור`}`, `בסך ${money(sum(c.overdue, (e) => e.gross))} כולל מע״מ. המועד הישן ביותר עבר לפני ${Math.max(...c.overdue.map((e) => daysBetween(e.due_date, today)))} ימים.`, 'expenses&status=late', { n: sum(c.overdue, (e) => e.gross) })
  const waiting = c.expenses.filter(isWaiting)
  if (waiting.length) say('info', 'waiting', `${waiting.length === 1 ? 'חשבונית אחת ממתינה' : `${waiting.length} חשבוניות ממתינות`} לאישור`, `בסך ${money(sum(waiting, (e) => e.gross))} כולל מע״מ. הן נכללות בתחזית, ועוד לא בהתחייבויות.`, 'expenses&status=waiting')
  const undated = c.expenses.filter((e) => isOpen(e) && !e.due_date)
  if (undated.length) say('info', 'undated', `${undated.length === 1 ? 'התחייבות אחת' : `${undated.length} התחייבויות`} בלי מועד תשלום`, `בסך ${money(sum(undated, (e) => e.gross))} כולל מע״מ. בלי מועד אין תזכורת.`, 'expenses&status=pending')
  if (c.physicalPlan !== null && c.physicalPlan - c.physicalDated > 10)
    say('warn', 'slow', `הבנייה מאחור ב-${Math.round(c.physicalPlan - c.physicalDated)} נקודות`, `בוצעו ${pct(c.physicalDated)}, ולפי לוח הזמנים היו אמורים להיות ${pct(c.physicalPlan)}.`, 'progress')
  if (c.gap !== null && c.gap > GAP) say('warn', 'gap', 'הכסף מתקדם מהר מהבנייה', `שולמו ${pct(c.paidPct)} מהתקציב והבנייה עומדת על ${pct(c.physical)}. זה לא בהכרח חריגה, אבל כדאי לבדוק.`, 'progress')
  const jump = monthJump(c, value, today)
  if (jump) say('warn', 'jump', `קפיצה בהוצאות ב${monthName(jump.month, true)}`, `${money(jump.total)} שולמו, מול ממוצע של ${money(jump.avg)} בשלושת החודשים שלפניו.`, `expenses&month=${jump.month}`)
  if (!c.base && c.original > 0) say('info', 'base', 'עוד לא ננעל תקציב בסיס', 'בלי תקציב נעול, כל שינוי בתקציב משנה גם את נקודת ההשוואה.', '', { lock: true })
  return out.sort((a, b) => RANK[a.level] - RANK[b.level] || b.n - a.n)
}
/* this month, or the one before it, far above the three before that */
export function monthJump(c, value, today) {
  const by = groupBy(c.expenses.filter((e) => e.status === 'paid'), (e) => (e.paid_date ?? e.date).slice(0, 7)),
    total = (m) => sum(by.get(m) ?? [], value),
    back = (m, n) => addMonths(`${m}-01`, -n).slice(0, 7),
    now = today.slice(0, 7)
  for (const m of [now, back(now, 1)]) {
    const avg = round2((total(back(m, 1)) + total(back(m, 2)) + total(back(m, 3))) / 3),
      t = total(m)
    if (avg > 0 && t > avg * 1.5 && t - avg > c.original * 0.02) return { month: m, total: t, avg }
  }
  return null
}

/* ---------- merging expenses ---------- */
/* why these cannot become one, or '' */
export function cannotMerge(list) {
  if (list.length < 2) return 'בחרו לפחות שתי הוצאות.'
  const same = (f) => list.every((e) => f(e) === f(list[0]))
  if (!same((e) => e.project_id)) return 'ההוצאות שייכות לפרויקטים שונים.'
  if (!list.every(isLive)) return 'יש ביניהן הוצאה שבוטלה.'
  if (!same((e) => e.status)) return 'חלק מההוצאות שולמו וחלק לא. מיזוג היה מציג כסף שעוד לא יצא כאילו שולם.'
  if (!same((e) => isWaiting(e))) return 'חלק מההוצאות מאושרות וחלק מחכות לאישור. אשרו אותן קודם.'
  return ''
}
export function mergeExpenses(list, pick, id, at) {
  const net = sum(list, (e) => e.net),
    vat = sum(list, (e) => e.vat),
    one = (k) => (list.every((e) => (e[k] ?? null) === (list[0][k] ?? null)) ? (list[0][k] ?? null) : null),
    texts = (k) => [...new Set(list.map((e) => e[k]).filter(Boolean))],
    dates = (k) => list.map((e) => e[k]).filter(Boolean).sort(),
    doc = list.find((e) => e.doc_path || e.doc_url) ?? list[0],
    fin = [...new Set(list.map((e) => e.fin_document_id).filter(Boolean))]
  return {
    id, project_id: list[0].project_id, unit_id: one('unit_id'), net, vat, gross: round2(net + vat),
    vat_rate: one('vat_rate') ?? (net ? clamp(Math.round((vat / net) * 10000) / 100) : 0),
    due_date: dates('due_date')[0] ?? null, status: list[0].status, paid_date: dates('paid_date').at(-1) ?? null, approval: list[0].approval ?? 'approved',
    doc_path: doc.doc_path ?? '', doc_url: doc.doc_url ?? '', wa_remind: list.some((e) => e.wa_remind), remind_days: (list.find((e) => e.wa_remind) ?? list[0]).remind_days,
    split_group: null, series_group: null, fin_document_id: fin.length === 1 ? fin[0] : null, legacy_id: null, created_at: at,
    invoice_no: texts('invoice_no').join(', '), pay_method: one('pay_method') ?? '', line_id: null, merged_from: list,
    ...pick, // category, supplier, date, notes
  }
}
/* the original rows again, in the state the merged one reached meanwhile. null = the amount was changed, so they no longer add up */
export function unmerge(db, e) {
  const parts = e.merged_from ?? []
  if (!parts.length || sum(parts, (x) => x.gross) !== cents(e.gross) / 100) return null
  const has = (t, id) => id && db[t].some((x) => x.id === id)
  return parts.map((x) => ({
    ...x,
    category_id: has('bud_categories', x.category_id) ? x.category_id : e.category_id,
    supplier_id: has('bud_suppliers', x.supplier_id) ? x.supplier_id : e.supplier_id,
    unit_id: has('bud_units', x.unit_id) ? x.unit_id : null,
    line_id: has('bud_lines', x.line_id) ? x.line_id : null,
    ...(x.status !== e.status || (x.approval ?? 'approved') !== (e.approval ?? 'approved') ? { status: e.status, paid_date: e.paid_date, approval: e.approval ?? 'approved' } : {}),
  }))
}
/* invoices of the finance system that are already here, also inside merged expenses */
export const financeIds = (list) => new Set(list.flatMap(function ids(e) { return [e.fin_document_id, ...(e.merged_from ?? []).flatMap(ids)] }).filter(Boolean))

/* an invoice that was paid in part: its parts share split_group, so its balance is known */
export function invoiceParts(list) {
  const out = new Map()
  for (const [g, parts] of groupBy(list.filter((e) => e.split_group && isLive(e)), (e) => e.split_group)) {
    const paid = sum(parts.filter((e) => e.status === 'paid'), (e) => e.gross),
      total = sum(parts, (e) => e.gross)
    if (paid && paid !== total) out.set(g, { paid, total, left: round2(total - paid) })
  }
  return out
}
