import { sameSupplier } from './suppliers.js'
import { round2 } from './calc.js'
import { canonical } from './categories.js'
import { parseDay } from './day.js'
import { israelToday } from './format.js'
const text = (v) => (v == null ? '' : String(v)).trim()
const amount = (v) => {
  if (typeof v === 'number') return v
  const s = text(v).replace(/[₪,\s‎‏⁦-⁩]/g, '')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null
}
const NAME = /^(קטגוריה|סעיף|סוג עבודה|תיאור|category|work.?type|item)$/i,
  TOTAL = /^(סה["״']?כ|סך|total)/i,
  SUM = /^(סכום|תקציב|amount|budget)/i,
  COST = /^(עלות|מחיר|cost|price)/i,
  EACH = /ליחידה|ליח|למ["״]ר|unit/i,
  NOTE = /^(הערות|הערה|notes?)$/i,
  CAT = /^(קטגוריה|category)$/i,
  TITLE = /^(תיאור|פירוט|שם ההוצאה|description)$/i,
  QTY = /^(כמות|qty|quantity)$/i,
  UOM = /^(יחידת מידה|uom)$/i,
  PRICE = /^(מחיר ליח|מחיר יחידה|unit price)/i,
  FROM = /^(ספק|קבלן|supplier|vendor)$/i,
  WHEN = /^(תאריך|מועד|date)/i,
  GROUP = /^(קבוצה|group)$/i

/* a table made by people -> the amount of every category (items), and every row as a planned expense (lines). With headers they are used; without, the first text and the first number of the row. */
export function readItems(rows, today = israelToday()) {
  const head = rows.findIndex((r) => r.some((c) => NAME.test(text(c))) && [TOTAL, SUM, COST].some((re) => r.some((c) => re.test(text(c)))))
  const at = (re) => (head < 0 ? -1 : rows[head].findIndex((c) => re.test(text(c))))
  /* the total of the row, never the price of one unit; a price only when nothing else is there */
  const whole = (re) => (head < 0 ? -1 : rows[head].findIndex((c) => re.test(text(c)) && !EACH.test(text(c))))
  const n = at(CAT) >= 0 ? at(CAT) : at(NAME),
    s = [whole(TOTAL), whole(SUM), whole(COST)].find((i) => i >= 0) ?? -1,
    o = at(NOTE),
    more = [TITLE, QTY, UOM, PRICE, FROM, WHEN, GROUP].map(at).map((i) => (i === n ? -1 : i)),
    sums = new Map(),
    lines = [],
    skipped = []
  for (const r of rows.slice(head + 1)) {
    const name = head < 0 ? text(r.find((c) => text(c) && amount(c) === null)) : text(r[n]),
      [title, qty, uom, price, supplier, when, group] = more.map((i) => (i < 0 ? null : r[i])),
      q = amount(qty),
      each = amount(price),
      typed = head < 0 ? (r.map(amount).findLast((x) => x !== null) ?? null) : s < 0 ? null : amount(r[s]),
      made = q > 0 && each > 0 ? round2(q * each) : null,
      value = typed ?? (s >= 0 && head >= 0 && text(r[s]) ? null : made) // quantity times price, when the sum was left empty
    if (!name || TOTAL.test(name)) continue
    if (!value || value < 0) {
      if (value !== 0 && (head < 0 ? r.length > 1 : s >= 0 && text(r[s]))) skipped.push(name)
      continue
    }
    const key = canonical(name),
      had = sums.get(key),
      notes = o >= 0 ? text(r[o]) : '',
      fits = made !== null && Math.abs(made - value) < 0.011 // a sum typed by hand no longer comes from quantity times price
    lines.push({
      category: key, raw: name, group: text(group), title: text(title), amount: round2(value), qty: q > 0 ? q : null, uom: text(uom), unit_price: fits ? each : null, supplier: text(supplier), notes,
      planned_date: when instanceof Date ? when.toISOString().slice(0, 10) : when ? parseDay(text(when), today) : null,
    })
    sums.set(key, { name: key, amount: Math.round(((had?.amount ?? 0) + value) * 100) / 100, notes: [had?.notes, notes].filter(Boolean).join(', ') })
  }
  return { items: [...sums.values()], lines, skipped }
}

export function parseCsv(src) {
  const s = src.replace(/^﻿/, ''),
    first = s.split(/\r?\n/, 1)[0],
    sep = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ','
  const out = [[]]
  let cell = '',
    quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
    } else if (c === '"' && !cell) quoted = true
    else if (c === sep) {
      out[out.length - 1].push(cell)
      cell = ''
    } else if (c === '\n') {
      out[out.length - 1].push(cell.replace(/\r$/, ''))
      cell = ''
      out.push([])
    } else cell += c
  }
  out[out.length - 1].push(cell)
  return out.filter((r) => r.some((c) => c.trim()))
}

/* A backup from another installation (this computer -> the cloud) brings its own ids. Categories and suppliers with a name that
   already exists here are joined to it, so nothing is doubled and no unique name is broken. */
export function adopt(backup, here) {
  const out = { ...backup },
    map = new Map()
  const join = (theirs, ours, same) => {
    const mine = new Map(ours.map((r) => [r.name, r.id]))
    return theirs?.filter((r) => {
      const id = mine.get(r.name) ?? (same && !ours.some((x) => x.id === r.id) ? ours.find((x) => (x.fin_supplier_id && x.fin_supplier_id === r.fin_supplier_id) || same(x, r))?.id : undefined)
      if (!id || id === r.id) return true
      map.set(r.id, id)
      return false
    })
  }
  out.bud_categories = join(backup.bud_categories, here.bud_categories)
  out.bud_suppliers = join(backup.bud_suppliers, here.bud_suppliers, sameSupplier)
  const to = (id) => (id ? (map.get(id) ?? id) : id)
  out.bud_controls = backup.bud_controls?.map((c) => ({ ...c, category_id: to(c.category_id) }))
  out.bud_baselines = backup.bud_baselines?.map((b) => ({ ...b, rows: b.rows.map((r) => ({ ...r, category_id: to(r.category_id) })) }))
  out.bud_lines = backup.bud_lines?.map((l) => ({ ...l, category_id: to(l.category_id), supplier_id: to(l.supplier_id) }))
  out.bud_expenses = backup.bud_expenses?.map((e) => ({ ...e, category_id: to(e.category_id), supplier_id: to(e.supplier_id) }))
  return out
}
