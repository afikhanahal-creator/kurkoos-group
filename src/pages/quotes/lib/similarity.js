export const normalize = (s) =>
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

/** The numbers inside a description, such as 3x1.5 or 63A. One digit there is another product. */
const numbersIn = (s) => (s.replace(/(\d),(?=\d)/g, '$1.').match(/\d+(\.\d+)?/g) ?? []).join(' ')

/** True when two readings of a description say the same: the same numbers, and no word that was read as another one.
 *  Spelling (אויר, אוויר) and small words do not count. */
export function sameMeaning(a, b) {
  if (numbersIn(a) !== numbersIn(b)) return false
  if (similarity(a, b) < 0.8) return false
  if (similarity(a, b) === 1) return true
  const words = (s) => normalize(s).split(' ').filter((w) => w.length > 2 && !/\d/.test(w))
  const missing = (from, to) => words(from).some((w) => !words(to).some((x) => similarity(w, x) >= 0.4))
  return !missing(a, b) && !missing(b, a)
}
