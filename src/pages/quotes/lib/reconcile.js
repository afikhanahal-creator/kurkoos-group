import { newId } from './model.js'
import { formatMoney, formatNumber, lineTotal, sameMoney, sumLines } from './money.js'

/**
 * Turns one or two independent readings of a page into rows for the person to check.
 * Nothing is corrected here: the first reading is shown as it is, and every doubt becomes a visible flag.
 */

const normalize = (s) =>
  s
    .replace(/["'״׳.,\-–()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

/** Dice similarity of letter pairs: 1 = same text, 0 = nothing in common. */
export function similarity(a, b) {
  const x = normalize(a).replace(/ /g, '')
  const y = normalize(b).replace(/ /g, '')
  if (x === y) return 1
  if (x.length < 2 || y.length < 2) return 0
  const pairs = new Map()
  for (let i = 0; i < x.length - 1; i++) pairs.set(x.slice(i, i + 2), (pairs.get(x.slice(i, i + 2)) ?? 0) + 1)
  let shared = 0
  for (let i = 0; i < y.length - 1; i++) {
    const left = pairs.get(y.slice(i, i + 2)) ?? 0
    if (left > 0) {
      shared++
      pairs.set(y.slice(i, i + 2), left - 1)
    }
  }
  return (2 * shared) / (x.length + y.length - 2)
}

function rowScore(a, b) {
  let score = similarity(a.text, b.text) * 3
  for (const key of ['quantity', 'unit_price', 'written_total']) {
    if (a[key].value !== null && a[key].value === b[key].value) score += 0.6
  }
  if (a.kind !== b.kind) score -= 0.8
  if (Math.abs(a.position - b.position) > 120) score -= 1
  return score
}

/** Pairs the rows of two readings in order (longest best-scoring common path). */
export function alignRows(a, b) {
  const MIN = 1.1
  const best = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const score = rowScore(a[i], b[j])
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], score >= MIN ? score + best[i + 1][j + 1] : 0)
    }
  }
  const pairs = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const score = rowScore(a[i], b[j])
    if (score >= MIN && best[i][j] === score + best[i + 1][j + 1]) pairs.push([a[i++], b[j++]])
    else if (best[i][j] === best[i + 1][j]) pairs.push([a[i++], null])
    else pairs.push([null, b[j++]])
  }
  while (i < a.length) pairs.push([a[i++], null])
  while (j < b.length) pairs.push([null, b[j++]])
  return pairs
}

const UNSURE = 'כתב היד לא ברור'
const show = (n, kind) => (n === null ? 'לא זוהה מספר' : kind === 'qty' ? formatNumber(n, 3) : formatMoney(n))

function numberFlags(a, b, kind) {
  const flags = []
  if (a.confidence !== 'high') flags.push(UNSURE)
  if (b && a.value !== b.value) flags.push(`בקריאה השנייה: ${show(b.value, kind)}`)
  return flags
}

/** The written total against quantity × price, for the values as they stand now. */
export function totalMismatch(row) {
  if (row.kind !== 'item' || row.writtenTotal === null) return null
  const total = lineTotal(row)
  if (total === null) return `חסר מחיר. בכתב היד רשום סה"כ ${formatMoney(row.writtenTotal)}`
  return sameMoney(total, row.writtenTotal) ? null : `החישוב יוצא ${formatMoney(total)}, ובכתב היד רשום ${formatMoney(row.writtenTotal)}`
}

function toRow(main, other, compared) {
  const flags = { text: [], qty: [], price: [], row: [] }
  if (main.text_confidence === 'low') flags.text.push(UNSURE)
  if (other && similarity(main.text, other.text) < 0.8) flags.text.push(`בקריאה השנייה: ${other.text}`)
  if (compared && !other) flags.row.push('השורה הזו זוהתה רק באחת משתי הקריאות')
  if (other && other.kind !== main.kind) flags.row.push('שתי הקריאות לא הסכימו על סוג השורה')

  if (main.kind === 'item') {
    flags.qty = numberFlags(main.quantity, other?.quantity, 'qty')
    flags.price = numberFlags(main.unit_price, other?.unit_price, 'money')
    flags.row.push(...numberFlags(main.written_total, other?.written_total, 'money').map((f) => `סה"כ השורה: ${f}`))
  }
  let price = main.unit_price.value
  if (main.kind === 'item' && price === null) {
    if (main.quantity.value === null && main.written_total.value !== null) {
      price = main.written_total.value // one price for the whole job, written only once
    } else {
      flags.price.push('לא זוהה מחיר')
    }
  }
  return {
    id: newId(),
    kind: main.kind,
    text: main.text.trim(),
    qty: main.kind === 'item' ? main.quantity.value : null,
    price: main.kind === 'item' ? price : null,
    writtenTotal: main.kind === 'item' ? main.written_total.value : null,
    position: Math.min(1000, Math.max(0, main.position)),
    flags,
    confirmed: false,
  }
}

/** True when a person must look at the row before the document can be created. */
export function needsCheck(row) {
  const { text, qty, price, row: general } = row.flags
  return text.length + qty.length + price.length + general.length > 0 || totalMismatch(row) !== null
}

function textField(a, b) {
  const flags = []
  if (a.value && a.confidence !== 'high') flags.push(UNSURE)
  if (b?.value && normalize(b.value) !== normalize(a.value ?? '')) flags.push(`בקריאה השנייה: ${b.value}`)
  return { value: a.value?.trim() ?? '', flags }
}

const validDate = (s) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) ? s : null
}

export function reconcilePage(readings) {
  const [{ reading: a }, second] = readings
  const b = second?.reading
  const pairs = b ? alignRows(a.rows, b.rows) : a.rows.map((r) => [r, null])
  return {
    rows: pairs.map(([x, y]) => (x ? toRow(x, y ?? undefined, Boolean(b)) : toRow(y, undefined, true))),
    clientName: textField(a.client_name, b?.client_name),
    subject: textField(a.subject, b?.subject),
    date: textField({ value: validDate(a.date.iso), confidence: a.date.confidence }, b && { value: validDate(b.date.iso), confidence: b.date.confidence }),
    pageTotal: a.page_total.value ?? b?.page_total.value ?? null,
    pageTotalFlags: numberFlags(a.page_total, b?.page_total, 'money'),
    documentTotal: a.document_total.value ?? b?.document_total.value ?? null,
    beforeVat: a.total_is_before_vat || Boolean(b?.total_is_before_vat),
    engines: readings.map((r) => r.engine),
  }
}

/** Sum of the rows as they stand now, against the total written by hand. */
export function compareSum(rows, written) {
  const sum = sumLines(rows)
  return { sum, written, matches: written === null ? null : sameMoney(sum, written) }
}
