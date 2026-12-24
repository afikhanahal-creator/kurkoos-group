/** All sums are done in whole agorot, so 0.1 + 0.2 style errors never reach a customer. */
const toAgorot = (n) => Math.round((n + Math.sign(n) * Number.EPSILON) * 100)

function multiplyAgorot(qty, price) {
  const product = (Math.round(qty * 1000) * toAgorot(price)) / 1000
  return Math.sign(product) * Math.round(Math.abs(product))
}

/** Total of one row in shekels, or null when the row has no price. */
export function lineTotal(line) {
  if (line.kind !== 'item' || line.price === null) return null
  return multiplyAgorot(line.qty ?? 1, line.price) / 100
}

/** The VAT of one line, rounded like the VAT of the whole document. */
export function lineVat(line, rate) {
  const total = lineTotal(line)
  if (total === null) return null
  return Math.round((toAgorot(total) * Math.round(rate * 100)) / 10_000) / 100
}

/** The same line with VAT. */
export function lineWithVat(line, rate) {
  const total = lineTotal(line)
  if (total === null) return null
  return (toAgorot(total) + toAgorot(lineVat(line, rate))) / 100
}

export function sumLines(lines) {
  return lines.reduce((sum, l) => sum + toAgorot(lineTotal(l) ?? 0), 0) / 100
}

export function computeTotals(doc) {
  const subtotal = toAgorot(sumLines(doc.lines))
  const vat = doc.vatMode === 'add' ? Math.round((subtotal * Math.round(doc.vatRate * 100)) / 10_000) : 0
  return { subtotal: subtotal / 100, vat: vat / 100, total: (subtotal + vat) / 100 }
}

export function finalLabel(mode) {
  return mode === 'add' ? 'סה"כ לתשלום כולל מע"מ' : mode === 'before' ? 'סה"כ לפני מע"מ' : 'סה"כ לתשלום'
}

export function sameMoney(a, b) {
  return toAgorot(a) === toAgorot(b)
}

export function formatNumber(n, maxDecimals = 2) {
  const whole = Number.isInteger(n)
  return n.toLocaleString('en-US', {
    minimumFractionDigits: whole || maxDecimals > 2 ? 0 : 2,
    maximumFractionDigits: maxDecimals,
  })
}

/** Always show inside a left-to-right element, so the sign and the digits never swap places. */
export function formatMoney(n) {
  return `${n < 0 ? '-' : ''}₪${formatNumber(Math.abs(n))}`
}

export function formatDate(iso) {
  const [y, m, d] = iso.split('-')
  return `${Number(d)}.${Number(m)}.${y}`
}

/** Reads what a person types: "1,500", "₪ 1500.5", "1500". Empty or unreadable gives null. */
export function parseNumber(input) {
  const cleaned = input.replace(/[₪,\s‎‏]/g, '')
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/** A quantity or a price being typed; undefined while it cannot be accepted. */
export function readAmount(text, allowNegative) {
  const n = parseNumber(text)
  return n !== null && (allowNegative || n >= 0) && Math.abs(n) <= 9_999_999 ? n : undefined
}
