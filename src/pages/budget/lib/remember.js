/* small answers ("not this one", "not the same") kept on this device */
const KEY = 'budget-supplier-answers'
export function remembered() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return new Set()
  }
}
export function remember(add, drop = []) {
  const all = remembered()
  drop.forEach((x) => all.delete(x))
  add.forEach((x) => all.add(x))
  try {
    localStorage.setItem(KEY, JSON.stringify([...all]))
  } catch {
    /* private window: it will be asked again */
  }
}
