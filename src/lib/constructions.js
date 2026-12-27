/* ============================================================
   טור ביצוע ובנייה ("המדריך לתהליך הבנייה") — טעינת כתבות + שכבת CMS.
   זהה במבנה ל-yazamut.js: seed מקבצי הקוד + עריכות CMS (constructions_articles).
   ============================================================ */
import { useMemo, useState, useEffect } from 'react'
import { useSettingKey } from './cms.js'
import { mergeOverrides } from './articleOverrides.js'

/* הכתבות נטענות עצלה (chunk נפרד) — התוכן לא נכלל ב-JS הראשי שכל
   גולש מוריד. נטען רק בעמודי הטור, ונשמר במטמון מודול לכל החיים. */
const modules = import.meta.glob('../content/constructions/*.js')
let seedCache = null
let seedPromise = null
export function loadSeed() {
  if (!seedPromise) {
    seedPromise = Promise.all(Object.values(modules).map((f) => f()))
      .then((ms) => { seedCache = ms.map((m) => m.default).filter(Boolean); return seedCache })
      .catch(() => { seedPromise = null; return seedCache || [] })
  }
  return seedPromise
}
const seed = () => seedCache || []

function useSeed() {
  const [, bump] = useState(0)
  useEffect(() => {
    let on = true
    if (!seedCache) loadSeed().then(() => { if (on) bump((x) => x + 1) })
    return () => { on = false }
  }, [])
  return seed()
}

export function getSeedConstructions() {
  return seed().map((a) => ({ ...a }))
}

export function mergeConstructions(overridesRaw) {
  return mergeOverrides(seed(), overridesRaw)
}

function publishedSorted(list) {
  const now = Date.now()
  return list
    .filter((a) => a.published !== false && !a.archived && !a.deleted && new Date(a.date).getTime() <= now)
    .sort((a, b) => new Date(b.date) - new Date(a.date))
}

export function useConstructions() {
  const overrides = useSettingKey('constructions_articles')
  const seedList = useSeed()
  return useMemo(() => publishedSorted(mergeConstructions(overrides)), [overrides, seedList])
}

export function useConstruction(slug) {
  const overrides = useSettingKey('constructions_articles')
  const seedList = useSeed()
  return useMemo(() => {
    const a = mergeConstructions(overrides).find((x) => x.slug === slug)
    return a && !a.deleted ? a : null
  }, [overrides, seedList, slug])
}

export function getCategoriesFrom(list) {
  return [...new Set((list || []).map((a) => a.category).filter(Boolean))]
}
