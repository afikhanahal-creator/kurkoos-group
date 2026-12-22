// Kurkoos studio design system: one source of truth for grid, type, colour budget,
// composition planning and anti repetition. Pure logic, no DOM, unit testable in Node.
//
// Design rules a senior designer would enforce, encoded:
// 1. One idea per post. Headline up to 8 words, one supporting line, one red emphasis.
// 2. Air is a material. Text ink covers a small share of the frame; empty space is planned.
// 3. The photo is chosen and cropped by focal point, never stretched, never behind small text.
// 4. Composition follows content and photo kind, and never repeats the previous posts.
// 5. Almoni only. Palette exactly Navy Teal Mist Paper Red. No decorative gradients.

export const PALETTE = { navy: '#07293a', teal: '#105572', mist: '#8fb6c8', paper: '#f7f8fa', red: '#a90b0c' }
export const GRID = { unit: 8, margin1080: 72, gutter1080: 32, columns: 6, baseline1080: 8 }
export const TYPE = {
  // ratio to headline, so hierarchy is a scale, not a pile of sizes
  hero: 1, headline: 0.72, title: 0.52, sub: 0.3, body: 0.24, label: 0.17, caption: 0.15,
  maxSizes: 4, maxWeights: 3, minHeadline1080: 56, maxHeadlineWords: 8,
}
export const AIR = { minWhitespace: 0.34, maxTextShare: 0.3, maxWordsOnDesign: 42, imageShare: [0.32, 0.78] }
export const RED_BUDGET = 1 // one emphasis: a rule, a chip or a number. Never two of each.

// Composition families. A feed must rotate families, not just colours.
export const FAMILIES = {
  editorial: ['editorial', 'progress', 'beforeafter', 'detail'],
  image: ['fullbleed', 'realestate', 'lifestyle', 'launch'],
  type: ['typographic', 'quote'],
  structure: ['corporate', 'specs', 'authority', 'edu', 'ledger'],
  place: ['map'],
}
export const FAMILY_OF = Object.fromEntries(Object.entries(FAMILIES).flatMap(([f, ds]) => ds.map((d) => [d, f])))

const has = (t, rx) => rx.test(t || '')
// Content signals decide the shortlist. A spec post is not a lifestyle post with new words.
export function shortlist(post = {}, photo = {}) {
  const t = [post.headline, post.sub, post.caption, post.topic, post.domain].join(' ')
  const kind = photo.kind || post.photoKind || ''
  const items = (post.items || []).filter((i) => i && (i.v || i.l)).length
  const nums = (post.items || []).filter((i) => /\d/.test(String((i && i.v) || ''))).length
  let list
  if (has(t, /לפני|אחרי|היה|נהיה/) && post.img2) list = ['beforeafter', 'editorial', 'detail']
  else if (items >= 3 && has(t, /בדיק|שלבים|טיפים|דברים|מדריך|איך/)) list = ['edu', 'ledger', 'specs']
  else if (nums >= 2) list = ['authority', 'ledger', 'specs']
  else if (items >= 3) list = ['specs', 'ledger', 'realestate']
  else if (has(t, /אמר|ציטוט|שלומי|הצוות|אנשים|מאחורי/)) list = ['quote', 'editorial', 'typographic']
  else if (has(t, /מגרש|קרקע|שכונה|אזור|מיקום|רחוב/) && kind !== 'interior') list = ['map', 'editorial', 'realestate']
  else if (kind === 'site' || has(t, /שלד|יציק|כלונס|אתר|ביצוע|התקדמות/)) list = ['progress', 'detail', 'editorial']
  else if (kind === 'interior' || kind === 'finish') list = ['lifestyle', 'detail', 'fullbleed']
  else if (kind === 'exterior' || kind === 'render' || kind === 'aerial') list = ['fullbleed', 'realestate', 'launch']
  else if (!kind && !post.photoKey) list = ['typographic', 'corporate', 'quote']
  else list = ['editorial', 'fullbleed', 'typographic']
  return list
}

// Plan one post against the run history: no repeated family, tone, direction or
// signature in the recent window. Deterministic, so a run is reproducible.
export function planDesign(post = {}, photo = {}, history = [], i = 0) {
  const recent = history.slice(-8)
  const lastFam = recent.slice(-2).map((h) => h.family)
  const lastDir = recent.slice(-4).map((h) => h.direction)
  const lastTone = recent.length ? recent[recent.length - 1].tone : null
  const candidates = [...shortlist(post, photo), 'editorial', 'typographic', 'corporate', 'fullbleed', 'ledger', 'detail']
    .filter((d, k, a) => a.indexOf(d) === k)
  const score = (d) => {
    let s = 10 - candidates.indexOf(d) * 2
    if (lastFam.includes(FAMILY_OF[d])) s -= 6
    if (lastDir.includes(d)) s -= 8
    return s
  }
  const direction = candidates.sort((a, b) => score(b) - score(a))[0]
  const family = FAMILY_OF[direction]
  // Tone follows family and alternates against the previous post, never two navy in a row
  // unless the direction is photographic and needs the scrim.
  let tone = ['fullbleed', 'launch', 'quote', 'map'].includes(direction) ? 'navy'
    : ['lifestyle', 'specs', 'edu', 'ledger', 'detail'].includes(direction) ? 'paper'
    : lastTone === 'navy' ? 'paper' : 'navy'
  if (tone === lastTone && family !== 'image') tone = tone === 'navy' ? 'paper' : 'navy'
  const type = direction === 'lifestyle' || direction === 'quote' ? 'light'
    : direction === 'editorial' || direction === 'ledger' || direction === 'detail' ? 'editorial' : 'heavy'
  const variant = (i + recent.filter((h) => h.direction === direction).length) % 2
  return {
    direction, family, tone, type, variant,
    seed: 1000 + i * 37, format: post.format || 'feed',
    signature: `${direction}|${tone}|${variant}|${type}`,
    crop: cropRule(photo), redBudget: RED_BUDGET,
  }
}

// Focal aware crop: keep the subject out of the text zone, cap zoom so pixels stay real.
export function cropRule(photo = {}) {
  const focal = photo.focal || (photo.stats && photo.stats.focal) || [0.5, 0.5]
  const calm = (photo.stats && photo.stats.calm) || null
  let textZone = 'bottom'
  if (calm) textZone = Object.entries(calm).sort((a, b) => a[1] - b[1])[0][0]
  else if (focal[1] < 0.4) textZone = 'bottom'
  else if (focal[1] > 0.6) textZone = 'top'
  return { focal, textZone, maxZoom: 1.35, minSrcPerPx: 0.8 }
}

// Snap a coordinate to the 8pt grid at export scale.
export const snap = (v, k = 1) => Math.round(v / (GRID.unit * k)) * GRID.unit * k
