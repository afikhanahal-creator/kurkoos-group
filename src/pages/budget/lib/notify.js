import { projectStats, round2 } from './calc.js'
import { addDays, moneyExact, pct, relativeDay, showDate } from './format.js'

/* what every dated payment gets unless changed: the day before and the day itself */
export const REMIND_DAYS = [0, 1]

const clean = (s) => s.replace(/[\u0000-\u001f*_~`]/g, ' ').trim()

/* Everything WhatsApp should say today. `sent` holds the keys that already went out.
   A day the server missed is caught up: the closest reminder that is due is sent, until the payment day passes. */
export function notices(db, today, sent) {
  const out = []
  const projects = new Map(db.bud_projects.map((p) => [p.id, p]))
  const suppliers = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    categories = new Map(db.bud_categories.map((c) => [c.id, c.name]))
  for (const e of db.bud_expenses) {
    if (!e.wa_remind || e.approval === 'cancelled' || e.status !== 'pending' || !e.due_date || e.due_date < today) continue
    const day = [...e.remind_days].sort((a, b) => a - b).find((d) => addDays(e.due_date, -d) <= today)
    if (day === undefined) continue
    const who = clean(suppliers.get(e.supplier_id ?? '') ?? ''),
      what = clean(categories.get(e.category_id) ?? '')
    const isToday = e.due_date === today
    out.push({
      key: `expense:${e.id}:${e.due_date}:${day}`,
      section: isToday ? 'today' : 'soon',
      amount: e.gross,
      text: `${moneyExact(e.gross)} ${who ? `ל${who}, ${what}` : `על ${what}`} (${clean(projects.get(e.project_id)?.name ?? '')})${isToday ? '' : `, ${relativeDay(e.due_date, today)}, ${showDate(e.due_date)}`}`,
    })
  }
  for (const r of db.bud_reminders) {
    if (!r.wa || r.done || r.remind_on > today) continue
    const p = r.project_id ? projects.get(r.project_id) : undefined
    out.push({ key: `reminder:${r.id}:${r.remind_on}`, section: 'reminder', amount: 0, text: `${clean(r.title)}${p ? ` (${clean(p.name)})` : ''}` })
  }
  if (db.bud_settings[0]?.wa_overrun) {
    for (const p of db.bud_projects) {
      if (p.status !== 'active') continue
      for (const r of projectStats(db, p, today).over) {
        out.push({
          key: `over:${p.id}:${r.id}:${r.planned}`,
          section: 'over',
          amount: -r.left,
          text: `${clean(r.name)}, ${clean(p.name)}: ${moneyExact(-r.left)} מעל התקציב (${pct(r.pct)})`,
        })
      }
    }
  }
  return out.filter((n) => !sent.has(n.key))
}

const TITLES = { today: '💸 *היום יורד כסף*', soon: '📅 *תשלומים קרובים*', reminder: '🔔 *תזכורות*', over: '⚠️ *חריגה מהתקציב*' }
export function message(list, url = '') {
  const parts = Object.keys(TITLES).flatMap((s) => {
    const rows = list.filter((n) => n.section === s)
    if (!rows.length) return []
    const total = s === 'today' && rows.length > 1 ? [`סה״כ היום: *${moneyExact(round2(rows.reduce((t, n) => t + n.amount, 0)))}*`] : []
    return [[TITLES[s], ...rows.map((n) => `• ${n.text}`), ...total].join('\n')]
  })
  return parts.length ? [...parts, `קבוצת קורקוס, ניהול תקציב${url ? `\n${url}` : ''}`].join('\n\n') : ''
}

/* a reminder about one payment, to send by hand; an expense divided between units is one payment */
export function paymentText(db, parts, today) {
  const e = parts[0],
    name = (list, id) => clean(list.find((x) => x.id === id)?.name ?? '')
  const who = name(db.bud_suppliers, e.supplier_id),
    due = e.due_date ?? e.date,
    late = due < today
  return [
    `💸 *תזכורת תשלום: ${moneyExact(round2(parts.reduce((t, x) => t + x.gross, 0)))}*`,
    who && `לספק: ${who}`,
    `עבור: ${name(db.bud_categories, e.category_id)}, ${name(db.bud_projects, e.project_id)}`,
    `${late ? 'היה צריך לרדת' : 'יורד'} ב-${showDate(due)} (${relativeDay(due, today)})`,
    '',
    'קבוצת קורקוס, ניהול תקציב',
  ]
    .filter((x, i) => x || i === 4)
    .join('\n')
}
