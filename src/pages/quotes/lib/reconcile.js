import { newId } from './model.js'
import { formatMoney, formatNumber, lineTotal, parseNumber, sameMoney, sumLines } from './money.js'

/**
 * Turns the readings of a page into rows for the person to check.
 * Nothing is calculated here and no value is made up: what most readings saw is shown, and every doubt becomes a visible flag.
 * The sums written by hand are the judge: rows that add up exactly to them need no second look at their numbers.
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
  return score
}

/** For rows left between two agreed ones: any two of the same kind can be the same row; the likeness and the height on the page decide which. */
const leftoverScore = (a, b) => (a.kind === b.kind ? 10 : 0) + rowScore(a, b) - Math.abs(a.position - b.position) / 1000

/** Pairs the rows of two readings in order (longest best-scoring common path). */
function pairUp(a, b, min, scoreOf) {
  const best = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const score = scoreOf(a[i], b[j])
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], score >= min ? score + best[i + 1][j + 1] : 0)
    }
  }
  const pairs = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const score = scoreOf(a[i], b[j])
    if (score >= min && best[i][j] === score + best[i + 1][j + 1]) pairs.push([a[i++], b[j++]])
    else if (best[i][j] === best[i + 1][j]) pairs.push([a[i++], null])
    else pairs.push([null, b[j++]])
  }
  while (i < a.length) pairs.push([a[i++], null])
  while (j < b.length) pairs.push([null, b[j++]])
  return pairs
}

/**
 * Between two rows that both readings agree on, what is left over is usually the same row read in two very different ways.
 * It is one row with a doubt, never two rows: counted twice, it would also be charged twice.
 */
export function alignRows(a, b) {
  const out = []
  let left = []
  let right = []
  const close = () => {
    out.push(...pairUp(left, right, 1.1, leftoverScore))
    left = []
    right = []
  }
  for (const [x, y] of pairUp(a, b, 1.1, rowScore)) {
    if (x && y) {
      close()
      out.push([x, y])
    } else if (x) left.push(x)
    else right.push(y)
  }
  close()
  return out
}

const UNSURE = 'כתב היד לא ברור'
const show = (n, kind) => (n === null ? 'לא זוהה מספר' : kind === 'qty' ? formatNumber(n, 3) : formatMoney(n))

/** What the third look saw: the characters on the paper. undefined = it could not read them, which is not a vote. */
function inkNumber(text) {
  if (text === null || text === undefined || text.trim() === '') return null
  return parseNumber(text) ?? undefined
}

/** The value most readings saw (the first of them when there is no majority), and the values the others saw. */
function vote(values) {
  const seen = values.filter((v) => v !== undefined)
  const count = (v) => seen.filter((x) => x === v).length
  const value = seen.reduce((best, v) => (count(v) > count(best) ? v : best), seen[0] ?? null)
  return { value, votes: count(value), others: [...new Set(seen.filter((v) => v !== value))] }
}

function numberVote(fields, look, kind) {
  const result = vote([...fields.map((f) => f.value), look])
  const unsure = result.votes < 2 && fields.some((f) => f.confidence !== 'high')
  return { ...result, flags: [...(unsure ? [UNSURE] : []), ...result.others.map((v) => `בקריאה אחרת: ${show(v, kind)}`)] }
}

/** The reading closest to all the others, and the ones that differ from it. */
function textVote(texts) {
  const closeness = (t) => texts.reduce((sum, x) => sum + similarity(t, x), 0)
  const value = texts.reduce((best, t) => (closeness(t) > closeness(best) + 1e-9 ? t : best), texts[0])
  return { value, agree: texts.filter((t) => similarity(t, value) >= 0.9).length, others: [...new Set(texts.filter((t) => similarity(t, value) < 0.8))] }
}

/** The written total against quantity × price, for the values as they stand now. */
export function totalMismatch(row) {
  if (row.kind !== 'item' || row.writtenTotal === null) return null
  const total = lineTotal(row)
  if (total === null) return `חסר מחיר. בכתב היד רשום סה"כ ${formatMoney(row.writtenTotal)}`
  return sameMoney(total, row.writtenTotal) ? null : `החישוב יוצא ${formatMoney(total)}, ובכתב היד רשום ${formatMoney(row.writtenTotal)}`
}

function toRow(pair, look, compared) {
  const both = pair.filter(Boolean)
  const main = both[0]
  const seen = look?.found ? look : null
  const flags = { text: [], qty: [], price: [], total: [], row: [] }

  const text = textVote([...both.map((r) => r.text.trim()), ...(seen?.text.trim() ? [seen.text.trim()] : [])])
  if (main.text_confidence === 'low' && text.agree < 2) flags.text.push(UNSURE)
  flags.text.push(...text.others.map((t) => `בקריאה אחרת: ${t}`))
  if (compared && both.length === 1 && !seen) flags.row.push('השורה הזו זוהתה רק באחת הקריאות')
  if (both.length === 2 && both[0].kind !== both[1].kind) flags.row.push('הקריאות לא הסכימו על סוג השורה')

  const row = { id: newId(), kind: main.kind, text: text.value, qty: null, price: null, writtenTotal: null, position: main.position, flags, seenPrices: [], confirmed: false }
  if (main.kind !== 'item') return row

  const items = both.filter((r) => r.kind === 'item')
  const field = (key, kind) => numberVote(items.map((r) => r[key]), seen ? inkNumber(seen[key]) : undefined, kind)
  const qty = field('quantity', 'qty')
  const price = field('unit_price', 'money')
  const total = field('written_total', 'money')
  Object.assign(row, { qty: qty.value, price: price.value, writtenTotal: total.value, seenPrices: price.others.filter((v) => v !== null) })
  Object.assign(flags, { qty: qty.flags, price: price.flags, total: total.flags.map((f) => `סה"כ השורה: ${f}`) })
  if (row.price === null) {
    if (row.qty === null && row.writtenTotal !== null) row.price = row.writtenTotal // one price for the whole job, written only once
    else flags.price.push('לא זוהה מחיר')
  }
  return row
}

/**
 * The reasons a person must look at the row. When the page adds up exactly to the sum written on it, its numbers are
 * proven: doubts about them disappear, and only the words are left to check.
 */
export function reasons(row, proven) {
  const { text, qty, price, total = [], row: general } = row.flags
  const mismatch = totalMismatch(row)
  const numbers = proven && !mismatch && (row.kind !== 'item' || row.price !== null) ? [] : [...qty.map((f) => `כמות: ${f}`), ...price.map((f) => `מחיר: ${f}`), ...total]
  return [...text.map((f) => `תיאור: ${f}`), ...numbers, ...general, ...(mismatch ? [mismatch] : [])]
}

const validDate = (s) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s) ? s : null
}

/** Positions are thousandths of the page. A value below the page's bottom edge means the whole list came on another scale. */
function scaled(rows) {
  const lowest = Math.max(0, ...rows.map((r) => r.position))
  const factor = lowest <= 1000 ? 1 : 950 / lowest
  return rows.map((r) => ({ ...r, position: Math.max(0, r.position * factor) }))
}

const pagePairs = (readings) => {
  const [a, b] = readings.map((r) => scaled(r.reading.rows))
  return b ? alignRows(a, b) : a.map((r) => [r, null])
}

/** The rows as the third look gets them: descriptions only, so that it reads the numbers by itself. */
export const rowsToCheck = (readings) => pagePairs(readings).map(([x, y]) => [(x ?? y).text, x && y && similarity(x.text, y.text) < 0.9 ? y.text : null])

export function reconcilePage(readings, look = null) {
  const looks = new Map((look?.rows ?? []).map((r) => [r.row, r]))
  const pairs = pagePairs(readings)
  const compared = readings.length > 1
  const rows = pairs.flatMap((pair, i) => {
    const seen = looks.get(i + 1)
    // seen by one reading only, and not found by the third look either
    const dropped = compared && seen && !seen.found && pair.filter(Boolean).length === 1
    const added = (look?.missing ?? []).filter((m) => m.after_row === i + 1 || (i === 0 && m.after_row < 1)).map((m) => addedRow(m, (pair[0] ?? pair[1]).position))
    const own = dropped ? [] : [toRow(pair, seen, compared)]
    return i === 0 && look?.missing?.some((m) => m.after_row < 1) ? [...added, ...own] : [...own, ...added]
  })
  const all = readings.map((r) => r.reading)
  const lookTotal = look ? inkNumber(look.page_total) : undefined
  const total = vote([...all.map((r) => r.page_total.value), lookTotal].filter((v) => v !== null))
  const values = (key) => all.map((r) => r[key]).filter((f) => f.value).map((f) => ({ value: f.value.trim(), sure: f.confidence === 'high' }))
  return {
    rows,
    clientName: values('client_name'),
    subject: values('subject'),
    date: all.filter((r) => validDate(r.date.iso)).map((r) => ({ value: r.date.iso, sure: r.date.confidence === 'high' })),
    pageTotal: total.value,
    pageTotals: [...new Set([total.value, ...total.others].filter((v) => v !== null && v !== undefined))],
    pageSums: all.flatMap((r) => r.page_sums ?? []).filter((s) => s.value !== null),
    documentTotal: vote(all.map((r) => r.document_total.value).filter((v) => v !== null)).value,
    beforeVat: all.some((r) => r.total_is_before_vat),
    engines: readings.map((r) => r.engine),
  }
}

function addedRow(found, position) {
  const number = (key) => inkNumber(found[key]) ?? null
  const row = { id: newId(), kind: 'item', text: found.text.trim(), qty: number('quantity'), price: number('unit_price'), writtenTotal: number('written_total'), position, seenPrices: [], confirmed: false }
  if (row.price === null && row.qty === null) row.price = row.writtenTotal
  return { ...row, flags: { text: [], qty: [], price: row.price === null ? ['לא זוהה מחיר'] : [], total: [], row: ['השורה הזו זוהתה רק באחת הקריאות'] } }
}

/* ---------- all the pages together ---------- */

/** The same detail is written on every page, so all the readings of all the pages vote on it. */
export function mergeField(fields) {
  // a page that was read before this version, or typed by hand, holds one value and its doubts
  const old = fields.filter((f) => !Array.isArray(f) && f.value)
  const all = [...fields.filter(Array.isArray).flat(), ...old.map((f) => ({ value: f.value, sure: !f.flags.length }))]
  if (!all.length) return { value: '', flags: [] }
  const score = (v) => all.reduce((sum, x) => sum + similarity(x.value, v) + (normalize(x.value) === normalize(v) ? 1 : 0), 0)
  const value = all.reduce((best, x) => (score(x.value) > score(best) + 1e-9 ? x.value : best), all[0].value)
  const same = all.filter((x) => normalize(x.value) === normalize(value))
  if (same.length * 2 > all.length && (same.length > 1 || same[0].sure)) return { value, flags: [] }
  const others = [...new Set(all.map((x) => x.value).filter((v) => normalize(v) !== normalize(value)))]
  return { value, flags: others.length ? others.slice(0, 3).map((v) => `בקריאה אחרת: ${v}`) : [UNSURE] }
}

/**
 * Decides which sum is really written on each page. A page's sum is often written twice: on the page, and again in the list
 * that adds up the pages. The right ones also add up to the grand total. Only values that were read take part.
 */
export function settleTotals(pages) {
  const documentTotal = vote(pages.map((p) => p.documentTotal).filter((v) => v !== null && v !== undefined)).value
  const options = pages.map((p, i) => {
    const read = [...(p.pageTotals ?? [p.pageTotal]), ...pages.flatMap((x) => x.pageSums ?? []).filter((s) => s.page === i + 1).map((s) => s.value)].filter((v) => v !== null && v !== undefined)
    const own = pages.length > 1 ? read.filter((v) => v !== documentTotal) : read
    return own.length ? own : read
  })
  // the one choice whose sum is the grand total
  const choices = options.map((o) => [...new Set(o)])
  let fits = []
  if (documentTotal !== null && choices.every((c) => c.length) && choices.reduce((n, c) => n * c.length, 1) <= 5000) {
    fits = choices.reduce((paths, c) => paths.flatMap((path) => c.map((v) => [...path, v])), [[]]).filter((path) => sameMoney(path.reduce((a, b) => a + b, 0), documentTotal))
  }
  return pages.map((p, i) => {
    const calculated = sumLines(p.rows)
    const pageTotal = fits.length === 1 ? fits[0][i] : (options[i].find((v) => sameMoney(v, calculated)) ?? vote(options[i]).value)
    const others = fits.length === 1 ? [] : choices[i].filter((v) => v !== pageTotal)
    return { ...p, documentTotal: i === 0 ? documentTotal : null, pageTotal, pageTotalFlags: others.map((v) => `בקריאה אחרת: ${formatMoney(v)}`) }
  })
}

/** Sum of the rows as they stand now, against the total written by hand. */
export function compareSum(rows, written) {
  const sum = sumLines(rows)
  return { sum, written, matches: written === null ? null : sameMoney(sum, written) }
}

/**
 * The rows do not add up to the written sum: which single row could explain the whole difference?
 * A price another reading saw, the row's own written total, a lost or extra zero, or a row counted twice.
 * These are questions for the person, with the photo beside them. Nothing changes until they say so.
 */
export function explainGap(rows, written) {
  if (written === null) return []
  const gap = Math.round((written - sumLines(rows)) * 100) / 100
  if (!gap) return []
  const found = []
  for (const row of rows) {
    const total = lineTotal(row)
    if (total === null) continue
    const prices = [...(row.seenPrices ?? []), ...(row.writtenTotal !== null ? [row.writtenTotal / (row.qty || 1)] : []), row.price * 10, row.price / 10, row.price * 100, row.price / 100]
    const price = prices.find((p) => p !== row.price && sameMoney(lineTotal({ ...row, price: p }) - total, gap))
    if (price !== undefined) found.push({ id: row.id, price, sure: (row.seenPrices ?? []).includes(price) })
    else if (sameMoney(total, -gap) && row.flags.row.length) found.push({ id: row.id, remove: true, sure: false })
  }
  return found.sort((a, b) => b.sure - a.sure).slice(0, 3)
}
