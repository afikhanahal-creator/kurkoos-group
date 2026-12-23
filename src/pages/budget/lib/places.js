/* Which project a document belongs to. Everything here is a proposal with a reason; a person approves it.
   sure = written on the paper (or it was approved before for the same writing). Not sure = only a hint, and it is asked about. */
const SMALL = new Set(['פרויקט', 'פרוייקט', 'רחוב', 'רח', 'אתר', 'שד', 'שדרות', 'project', 'site'])
const tokens = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/["'׳״`]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SMALL.has(w))
export const placeKey = (t) => tokens(t).join(' ')
export const sameName = (a, b) => !!placeKey(a) && placeKey(a) === placeKey(b)

/* the words of `what` one after the other inside `text`. Whole words, so חנקין 4 is not חנקין 41; the first may have a prefix: בחנקין */
function inside(text, what) {
  const a = tokens(text),
    b = tokens(what)
  if (!b.length || b.join('').length < 3) return false
  return a.some((_, i) => b.every((w, k) => a[i + k] === w || (!k && w.length > 2 && a[i]?.length === w.length + 1 && 'בלמהו'.includes(a[i][0]) && a[i].slice(1) === w)))
}
/* the one project that the text names. Two that are named = not known, unless one name is inside the other: the longer is meant */
function named(text, projects) {
  if (!text) return null
  const hits = projects.flatMap((p) => [p.name, String(p.address ?? '').split(',')[0]].filter((x) => inside(text, x)).map((x) => ({ p, size: placeKey(x).length, x })))
  const long = hits.filter((h) => !hits.some((o) => o.p !== h.p && o.size > h.size && inside(o.x, h.x)))
  return new Set(long.map((h) => h.p.id)).size === 1 ? long[0].p : null
}

export const WHY = { before: 'שויך כך בעבר', place: 'כתוב במסמך', ai: 'זוהה במסמך', text: 'כתוב בתיאור', site: 'הכתובת במסמך', supplier: 'הספק עובד רק בפרויקט הזה' }

/* memory: what was written on documents that were approved -> their project (see remember) */
export function projectOf(reading, who, db, memory = new Map()) {
  const r = reading ?? {},
    active = db.bud_projects.filter((p) => p.status === 'active'),
    found = (p, why, sure, text = '') => p && { id: p.id, why, sure, text }
  const before = memory.get(placeKey(r.place))
  const only = () => {
    if (!who || who === 'new' || active.length < 2) return null
    const his = db.bud_expenses.filter((e) => e.supplier_id === who && e.approval !== 'cancelled')
    return his.length >= 2 && his.every((e) => e.project_id === his[0].project_id) ? active.find((p) => p.id === his[0].project_id) : null
  }
  return (
    found(before && active.find((p) => p.id === before), 'before', true, r.place) ||
    found(named(r.place, active), 'place', true, r.place) ||
    found(active.find((p) => p.id === r.project), 'ai', true, r.place) ||
    found(named(r.description, active), 'text', true, r.description) ||
    found(named(r.site, active), 'site', false, r.site) || // it may be the address of our office, which is on every invoice
    found(only(), 'supplier', false) ||
    null
  )
}
/* [{ id, place }] of documents that became expenses -> a map. The same writing in two projects teaches nothing */
export function remember(docs, expenses) {
  const at = new Map(expenses.map((e) => [e.id, e.project_id])),
    out = new Map()
  for (const d of docs) {
    const k = placeKey(d.place),
      p = at.get(d.id)
    if (k && p) out.set(k, out.has(k) && out.get(k) !== p ? null : p)
  }
  return out
}

/* a project that was opened from the side, with the same defaults as the full form. The budget is filled in when there is one */
export const newProject = (id, created_at, x) => ({ id, name: x.name.trim(), address: x.address?.trim() ?? '', budget: x.budget ?? 0, budget_vat: 'excl', contingency_pct: 5, status: 'active', start_date: null, end_date: null, notes: '', near_pct: null, legacy_id: null, final_cost: null, low_pct: 5, high_pct: 10, created_at })
export const nameTaken = (name, projects, except) => {
  const p = projects.find((o) => o.id !== except && sameName(o.name, name))
  return !p ? '' : p.status === 'active' ? `כבר יש פרויקט בשם ${p.name}` : `כבר יש פרויקט בשם ${p.name}, והוא לא פעיל. אפשר להחזיר אותו לפעיל בדף הבית`
}
