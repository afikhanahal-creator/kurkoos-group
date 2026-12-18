/* the same rule as fin_norm() in supabase/finance.sql: company endings, brackets, spaces and punctuation do not make another supplier */
export const supplierKey = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/בע["״'׳]{0,2}מ|ושות[׳']?|ש\.ת\.פ|\(\d+\)/g, ' ')
    .replace(/(^|[^\p{L}\p{N}])(ltd|inc|llc|limited|co)\.?(?=$|[^\p{L}\p{N}])/gu, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
const digits = (t) => String(t ?? '').replace(/\D/g, '').replace(/^0+/, '')
const COMMON = new Set(['חברת', 'חברה', 'קבוצת', 'שירותי', 'שירותים', 'עבודות', 'הנדסה', 'הנדסת', 'פתרונות', 'לבניין', 'בניין', 'בנין', 'והשקעות', 'משרד', 'the', 'group', 'משאבות', 'אינסטלציה', 'הובלות', 'קידוחים', 'דפוס', 'מדידות', 'ושות', 'inc', 'ltd', 'limited', 'llc', 'הוד', 'שרון', 'משפטים', 'עיריית', 'צפון', 'דרום', 'מרכז', 'גליל', 'נגב', 'עמק', 'ירושלים', 'חיפה'])
const words = (t) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/בע["״'׳]{0,2}מ/g, ' ')
    .split(/[^\p{L}\p{N}.]+/u)
    .map((w) => w.replace(/\./g, '').replace(/^ה(?=\p{L}{3})/u, ''))
    .filter((w) => w.length > 1 && !COMMON.has(w) && !/^\d+$/.test(w))

export const sameSupplier = (a, b) => (!!digits(a.vat_id) && digits(a.vat_id) === digits(b.vat_id)) || (!!supplierKey(a.name) && supplierKey(a.name) === supplierKey(b.name))
const clash = (a, b) => !!digits(a.vat_id) && !!digits(b.vat_id) && digits(a.vat_id) !== digits(b.vat_id)
const reach = (s) => [...String(s.phone ?? '').split(/[,;/]/).map((p) => digits(p.replace(/^\s*\+?972/, ''))).filter((p) => p.length >= 8), String(s.email ?? '').trim().toLowerCase()].filter(Boolean)
/* not certain: one name inside the other, or a shared word that is not a general one. A person decides */
export function maybeSame(a, b) {
  if (clash(a, b)) return false // two different company numbers are two companies
  if (reach(a).some((x) => reach(b).includes(x))) return true // the same phone or mail
  const x = supplierKey(a.name),
    y = supplierKey(b.name),
    [short, long] = x.length < y.length ? [x, y] : [y, x]
  if (short.length >= 5 && long.includes(short)) return true
  const mine = words(a.name),
    theirs = words(b.name),
    shared = mine.filter((w) => theirs.includes(w))
  return shared.some((w) => w.length >= 3) && shared.length >= Math.min(mine.length, theirs.length) / 2
}

/* what a sync would do: who is new, who is already here, and who might be.
   link   certain matches with something to add: the connection, or details that are missing here. Nothing is written over
   ask    looks like someone who is here, or like another one of the same list (then its id starts with "new:"). A person decides
   skip   ids that were answered before: not to add, or the same as a supplier that is connected to another record
   file   the list came from a file, so there is nothing to stay connected to. The same for one of `theirs` that is `loose`:
          a supplier that is only on an approved invoice and has no card there */
export function planSync(theirs, ours, { skip = new Set(), file = false } = {}) {
  const fresh = [],
    link = [],
    ask = [],
    live = new Set(theirs.map((f) => f.id)),
    taken = new Set(ours.map((s) => s.fin_supplier_id).filter((id) => live.has(id))) // a record that was merged or archived there no longer holds ours
  let here = 0,
    twice = 0
  const open = (s) => !file && !taken.has(s.fin_supplier_id)
  const fill = (into, t) => KEYS.forEach((k) => (into[k] ||= t[k]))
  for (const f of theirs) {
    if (!f.name?.trim() || !supplierKey(f.name)) continue
    const t = { id: f.id, name: f.name.trim(), vat_id: f.vat_number || f.vat_id || '', phone: f.phone || '', email: f.email || '', trade: f.trade || '', notes: f.notes || '', file: file || !!f.loose }
    const same = (list, of = (x) => x) =>
      list.find((x) => digits(t.vat_id) && digits(of(x).vat_id) === digits(t.vat_id)) ?? list.find((x) => supplierKey(of(x).name) === supplierKey(t.name) && !clash(of(x), t))
    const mine = ours.find((s) => !file && s.fin_supplier_id === t.id) ?? same(ours)
    if (mine) {
      here++
      const had = link.find((l) => l.into.id === mine.id)
      if (had) fill(had.from, t)
      else if (open(mine) || KEYS.some((k) => !mine[k] && t[k])) link.push({ from: t, into: mine, join: open(mine) && !t.file })
      continue
    }
    const double = same(fresh) ?? same(ask, (a) => a.from)
    if (double) {
      twice++
      fill(double.from ?? double, t) // the same company twice in the list
      continue
    }
    const like = (s) => maybeSame(s, t) || supplierKey(s.name) === supplierKey(t.name)
    const near = [...ours.filter(like), ...fresh.filter(like).map((x) => ({ id: `new:${x.id}`, name: x.name }))]
    if (!near.length) fresh.push(t)
    else if (skip.has(t.id)) here++
    else ask.push({ from: t, near })
  }
  return { fresh, link, ask, here, twice, taken }
}
const KEYS = ['vat_id', 'phone', 'email', 'trade', 'notes']
export const missingDetails = (from, into, join = !from.file) => ({ ...(join && { fin_supplier_id: from.id }), ...Object.fromEntries(KEYS.filter((k) => !into[k] && from[k]).map((k) => [k, from[k]])) })

/* what pressing the button writes. answer: id -> "new", the id of a supplier here, or "new:" + the id of another new one */
export function applySync(plan, ours, { off = new Set(), answer = {}, make }) {
  const asked = plan.ask.filter((a) => answer[a.from.id]),
    rows = [],
    changes = new Map(),
    skip = plan.fresh.filter((f) => off.has(f.id)).map((f) => f.id),
    names = new Set(ours.map((s) => s.name)),
    byNew = new Map()
  for (const f of [...plan.fresh.filter((x) => !off.has(x.id)), ...asked.filter((a) => answer[a.from.id] === 'new').map((a) => a.from)]) {
    let name = f.name
    for (let n = 2; names.has(name); n++) name = `${f.name} (${n === 2 && f.vat_id ? f.vat_id : n})` // two companies with one name
    names.add(name)
    const row = { ...make(), name, ...Object.fromEntries(KEYS.map((k) => [k, f[k]])), fin_supplier_id: f.file ? null : f.id }
    rows.push(row)
    byNew.set(`new:${f.id}`, row)
  }
  const into = (s, from, join) => changes.set(s.id, { s, c: { ...missingDetails(from, { ...s, ...changes.get(s.id)?.c }, join), ...changes.get(s.id)?.c } })
  for (const l of plan.link) into(l.into, l.from, l.join)
  for (const { from } of asked) {
    const to = answer[from.id]
    if (to === 'new') continue
    const row = byNew.get(to),
      s = ours.find((x) => x.id === to)
    if (row) KEYS.forEach((k) => (row[k] ||= from[k]))
    if (s) {
      const held = changes.get(s.id)?.c.fin_supplier_id || plan.taken.has(s.fin_supplier_id)
      into(s, from, !from.file && !held)
      if (changes.get(s.id).c.fin_supplier_id === from.id) continue
    }
    skip.push(from.id) // already connected to another record of the same supplier: remembered, so it is not asked again
  }
  return { rows, changes: [...changes.values()].filter((x) => Object.keys(x.c).length), skip }
}

/* suppliers that are here and may be one, each pair once */
export function doubles(list, skip = new Set()) {
  const out = []
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => (sameSupplier(a, b) || maybeSame(a, b)) && !skip.has(pairKey(a, b)) && out.push([a, b])))
  return out
}
export const pairKey = (a, b) => [a.id, b.id].sort().join('|')

/* the supplier list that an accounting program exports -> rows for planSync */
const text = (v) => (v == null || v instanceof Date ? '' : String(v)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()
const plainHead = (v) => text(v).toLowerCase().replace(/["״'׳.:*]/g, '')
const HEAD = {
  name: [/^שם (ה)?(ספק|חברה|עסק|חשבון|מוטב)/, /^(supplier|vendor|company|account)( name)?$/, /^(שם|שם מלא|ספק|ספקים|name|שם לקוח\/ספק|שם לקוח|שם משפחה)$/],
  first: [/^שם פרטי$/],
  vat_id: [/^(מספר |מס |מס)?(חפ|ח פ|עוסק|עמ|חברה)(?!.*שם)/, /חפ|עוסק מורשה|תיק מעמ|תעודת זהות|^תז|^(vat|tax|company)[ _-]?(id|no|number)/],
  phone: [/^(טלפון|טל|מספר טלפון|phone|telephone)/, /^(נייד|טלפון נייד|סלולרי|mobile|cell)/, /טלפון|נייד/],
  email: [/מייל|דואל|דוא ל|דואר אלק|e-?mail/],
  trade: [/^(תחום|סוג ספק|ענף|מקצוע|trade|category)/],
  notes: [/^(הערה|הערות|notes?|remarks?)$/],
}
export function readSuppliers(rows) {
  const at = (r, k) => HEAD[k].map((re) => r.findIndex((c) => re.test(plainHead(c)))).find((i) => i >= 0) ?? -1
  let head = -1,
    best = 0
  rows.slice(0, 20).forEach((r, i) => {
    if (at(r, 'name') < 0) return
    const n = Object.keys(HEAD).filter((k) => at(r, k) >= 0).length
    if (n > best) [head, best] = [i, n]
  })
  if (head < 0) return []
  const col = Object.fromEntries(Object.keys(HEAD).map((k) => [k, at(rows[head], k)]))
  if (col.vat_id === col.name) col.vat_id = -1
  return rows.slice(head + 1).flatMap((r, i) => {
    const get = (k) => (col[k] < 0 ? '' : text(r[col[k]]))
    const name = [get('name'), get('first')].filter(Boolean).join(' ')
    if (!/\p{L}/u.test(name) || /^(סה["״']*כ|סך הכל|total)/i.test(name)) return []
    const vat = get('vat_id').replace(/\D/g, '').replace(/^0+/, ''),
      phone = get('phone')
    return [{
      id: `file:${i}`,
      name,
      vat_id: vat.length >= 5 && !/^(\d)\1+$/.test(vat) ? vat.padStart(9, '0') : '',
      phone: /^[2-9]\d{7,8}$/.test(phone) ? `0${phone}` : /\d{3}/.test(phone) ? phone : '', // a spreadsheet drops the first zero
      email: /\S@\S/.test(get('email')) ? get('email') : '',
      trade: get('trade'),
      notes: get('notes'),
    }]
  })
}
