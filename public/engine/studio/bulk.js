// Bulk post improvement: scan every post, score it, rewrite anti generic copy from existing
// facts only, swap reused or AI images for real library photos, and hand the UI a designer
// brief per post. Pure logic, no invented facts, originals are never mutated here.
import { BANNED, rankImages } from './strategy.js'

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const words = (s) => clean(s).split(' ').filter(Boolean)
const UNVERIFIED = [/\b80\s*(פרויקטים|יחידות)/, /1[,.]?500\s*משפחות/, /10\s*שנות\s*אחריות/]
const REAL_KINDS = ['site', 'finish', 'interior', 'exterior', 'aerial', 'detail', 'people']
const AI_KINDS = ['drawing', 'atmo', 'illustration', 'ai', 'stock']

export const STATUS_HE = { draft: 'טיוטות', review: 'ממתינים לאישור', approved: 'מאושרים', scheduled: 'מתוזמנים', published: 'פורסמו', all: 'הכל' }

// Status lives in different fields across engine versions. Normalise, default draft.
export function postStatus(p) {
  const raw = clean(p.wfStage || p.stage || p.status || (p.workflow && p.workflow.stage) || '').toLowerCase()
  if (['ai', 'design', 'copy', 'review', 'ready', 'pending', 'needs_review'].includes(raw)) return 'review'
  if (['approved', 'scheduled', 'published'].includes(raw)) return raw
  if (p.scheduledAt || p.scheduleAt) return 'scheduled'
  if (p.publishedAt) return 'published'
  return 'draft'
}

export function postHeadline(p) { return clean((p.visual && p.visual.headline) || p.hook || p.title || '') }
export function postCaption(p) { return clean(p.fb || p.ig || p.caption || p.text || '') }
const openingKey = (p) => words(postCaption(p) || postHeadline(p)).slice(0, 4).join(' ')

// One pass index over all posts: duplicate openings, headlines, photos, layouts.
export function buildIndex(posts = []) {
  const idx = { opening: new Map(), headline: new Map(), photo: new Map(), layout: new Map(), total: posts.length }
  const bump = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1) }
  for (const p of posts) { bump(idx.opening, openingKey(p)); bump(idx.headline, postHeadline(p)); bump(idx.photo, p.photoKey); bump(idx.layout, p.layout) }
  return idx
}

// QA score 0..10 from defined checks, same spirit as the engine check tab.
export function qaPost(p, idx, photosByKey = {}) {
  const head = postHeadline(p), cap = postCaption(p), all = head + ' ' + cap
  const ph = photosByKey[p.photoKey] || {}
  const checks = []
  const add = (id, he, ok, weight, fix) => checks.push({ id, he, ok: !!ok, weight, fix: ok ? '' : fix })
  add('banned', 'בלי משפטים גנריים', !BANNED.some((b) => all.includes(b)), 16, 'משפט גנרי בטקסט')
  add('figures', 'בלי נתונים שלא אושרו', !UNVERIFIED.some((r) => r.test(all)), 14, 'נתון שלא אושר בטקסט')
  add('headline', 'כותרת חדה עד 8 מילים', words(head).length >= 2 && words(head).length <= 8, 12, `כותרת של ${words(head).length} מילים`)
  add('dup-open', 'פתיחה לא כפולה', (idx.opening.get(openingKey(p)) || 0) <= 1, 12, `הפתיחה חוזרת ב-${idx.opening.get(openingKey(p))} פוסטים`)
  add('dup-head', 'כותרת לא כפולה', (idx.headline.get(head) || 0) <= 1, 8, 'כותרת זהה לפוסט אחר')
  add('caption', 'כיתוב עם בשר', words(cap).length >= 25 && words(cap).length <= 170, 10, `כיתוב של ${words(cap).length} מילים`)
  add('photo', 'תמונה אמיתית מהספרייה', !!p.photoKey && !AI_KINDS.includes(ph.kind), 12, p.photoKey ? 'איור או תמונת אווירה, לא צילום אמיתי' : 'אין תמונה')
  add('photo-reuse', 'תמונה לא שחוקה', (idx.photo.get(p.photoKey) || 0) <= 3, 8, `התמונה בשימוש ב-${idx.photo.get(p.photoKey)} פוסטים`)
  add('layout', 'עיצוב לא תבנית שחוקה', (idx.layout.get(p.layout) || 0) <= 40, 4, `הלייאאוט משמש ${idx.layout.get(p.layout)} פוסטים`)
  add('hyphen', 'בלי מקפים כפיסוק', !/\s[-–—]\s/.test(all), 4, 'מקף כסימן פיסוק')
  const total = checks.reduce((a, c) => a + c.weight, 0)
  const got = checks.filter((c) => c.ok).reduce((a, c) => a + c.weight, 0)
  return { score: Math.round((got / total) * 100) / 10, checks, fixes: checks.filter((c) => !c.ok).map((c) => c.fix) }
}

export function scanPosts(posts = [], photosByKey = {}) {
  const idx = buildIndex(posts)
  const rows = posts.map((p) => ({ post: p, status: postStatus(p), qa: qaPost(p, idx, photosByKey) }))
  const byStatus = {}
  for (const r of rows) { byStatus[r.status] = byStatus[r.status] || { n: 0, weak: 0 }; byStatus[r.status].n++; if (r.qa.score < 8.5) byStatus[r.status].weak++ }
  return { idx, rows, byStatus, weak: rows.filter((r) => r.qa.score < 8.5).length }
}

// ---------------------------------------------------------------- rewrite, facts only
function stripGeneric(s) {
  let out = ' ' + String(s || '') + ' '
  for (const b of BANNED) out = out.split(b).join(' ')
  out = out.replace(UNVERIFIED[0], '').replace(UNVERIFIED[1], '').replace(UNVERIFIED[2], '')
  out = out.replace(/\s[-–—]\s/g, ', ').replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
  return clean(out).replace(/\s+([,.!?])/g, '$1').replace(/,{2,}/g, ',')
}
function sentences(s) { return String(s || '').split(/(?<=[.!?])\s+|\n+/).map(clean).filter((x) => words(x).length >= 3) }

// Deterministic local rewrite: dedupe the opening, drop generic lines, lead with the most
// concrete existing sentence (one with a number, place or stage word), cap hashtags.
export function rewriteLocal(p) {
  const head = stripGeneric(postHeadline(p))
  const lines = sentences(stripGeneric(postCaption(p).replace(/#[^\s#]+/g, '')))
  const seen = new Set(); const uniq = []
  for (const l of lines) { const k = words(l).slice(0, 5).join(' '); if (!seen.has(k) && clean(l) !== head) { seen.add(k); uniq.push(l) } }
  const concrete = (l) => (/\d/.test(l) ? 2 : 0) + (/הוד השרון|שרון|מגרש|היתר|שלד|יציקה|איטום|טאבו|מפתח|בנייה/.test(l) ? 1 : 0)
  uniq.sort((a, b) => concrete(b) - concrete(a))
  const body = uniq.slice(0, 5)
  const tags = (postCaption(p).match(/#[^\s#]+/g) || []).slice(0, 4)
  const caption = body.join('\n') + (tags.length ? '\n' + tags.join(' ') : '')
  const headline = words(head).length > 8 ? words(head).slice(0, 8).join(' ') : head || words(body[0] || '').slice(0, 7).join(' ')
  const sub = body.find((l) => l !== headline && words(l).length <= 14) || ''
  return { headline, sub, caption }
}

export function rewritePrompt(p, bannedOpenings = []) {
  return `אתה מנהל סושיאל וקריאייטיב של קבוצת קורקוס. שכתב את הפוסט הזה בעברית אנושית, חד וספציפי, כמו מעצב וקופירייטר ולא כמו AI.
חוקים: רק עובדות שכבר בפוסט, אסור להמציא מספרים מחירים מועדים או הבטחות. בלי מקפים כפיסוק. בלי אימוגי. בלי המשפטים: ${BANNED.join(' | ')}.
כותרת עד 8 מילים. כיתוב 40 עד 120 מילים, פתיחה שונה מהמקור, פרט אמיתי אחד במרכז, קריאה אחת בסוף.
פתיחות אסורות כי הן חוזרות במערכת: ${bannedOpenings.slice(0, 8).join(' | ') || 'אין'}
הפוסט המקורי:
כותרת: ${postHeadline(p)}
כיתוב: ${postCaption(p).slice(0, 1200)}
החזר JSON בלבד: {"headline":"...","sub":"שורת משנה קצרה","caption":"..."}`
}

// ---------------------------------------------------------------- image swap
// Replace reused, missing or AI images with a real library photo, least used first,
// same project when possible, never the Humash project, renders flagged for labelling.
export function pickRealPhoto(p, photos = [], idx, usedInRun = new Set()) {
  const brief = { category: 'behind', place: clean((p.fx && p.fx.location) || '') }
  const ranked = rankImages(photos.filter((ph) => REAL_KINDS.includes(ph.kind) || ph.kind === 'render'), brief, [])
  let best = null
  for (const r of ranked) {
    const key = r.photo.key || r.photo.id
    if (!key || key === p.photoKey || usedInRun.has(key)) continue
    const use = idx.photo.get(key) || 0
    const score = r.score - use * 6 - (r.isRender ? 25 : 0)
    if (!best || score > best.score) best = { photo: r.photo, key, score, isRender: r.isRender, use }
  }
  return best
}
export function needsNewPhoto(p, idx, photosByKey = {}) {
  const ph = photosByKey[p.photoKey] || {}
  return !p.photoKey || AI_KINDS.includes(ph.kind) || (idx.photo.get(p.photoKey) || 0) > 3
}

// Designer direction rotation: composition family and tone rotate so a bulk run does not
// produce one template. Paper and navy alternate, red stays one emphasis in the renderer.
const DIRECTIONS_ROTATION = ['editorial', 'authority', 'typographic', 'realestate', 'corporate', 'fullbleed', 'progress', 'edu']
export function designBrief(p, i) {
  return {
    direction: DIRECTIONS_ROTATION[i % DIRECTIONS_ROTATION.length],
    tone: i % 2 ? 'navy' : 'paper',
    type: ['heavy', 'editorial', 'light'][i % 3],
    variant: i % 2, seed: 1000 + i * 37, format: 'feed',
  }
}

// Build the improved draft payload. Original post object is untouched; caller saves this
// as a NEW draft linked to the original, so nothing approved changes without review.
export function improvedDraft(p, rewrite, photoPick, design, scene) {
  const now = new Date().toISOString()
  const id = 'imp_' + String(p.id).replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24) + '_' + Date.now().toString(36)
  const visual = { ...(p.visual || {}), headline: rewrite.headline, sub: rewrite.sub }
  const fx = { ...(p.fx || {}) }
  if (photoPick && photoPick.isRender) fx.renderLabel = 'הדמיה להמחשה בלבד'
  return {
    id, improvedFrom: p.id, status: 'draft', stage: 'draft', upd: now,
    layout: p.layout, series: p.series || '', topic: p.topic || '', domain: p.domain || '',
    hook: rewrite.headline, visual, fx,
    fb: rewrite.caption, ig: rewrite.caption,
    photoKey: photoPick ? photoPick.key : p.photoKey,
    photo2Key: p.photo2Key || '',
    studio: scene ? { at: now, direction: design.direction, format: design.format, score: scene.review ? scene.review.total : null, source: { ...scene, review: undefined } } : (p.studio || null),
    bulkImprove: { at: now, direction: design.direction, tone: design.tone, photoSwapped: !!photoPick, render: !!(photoPick && photoPick.isRender) },
  }
}
