/* The question bank with five levels (owner, 2026-12-28). Rules shared by the server, the portal and the admin. The questions themselves are in the course file, never here.
   A level is a different kind of thinking, not a harder wording: 1 know the word, 2 say why, 3 use it on a case, 4 weigh facts that are missing or do not agree, 5 one decision out of several chapters.
   Every answer travels as the words that were chosen, never as a place in a list: the options are mixed each time, so nothing sent to the page hints at the right one */
import { summary, UNITS } from './core.js'
export const LEVELS = [
  { lv: 1, name: 'יסודות', key: 'base', min: 2, say: 'מכירים את המילים', what: 'מושגים, תפקידים וסדר הדברים', ask: 'מה כתוב בנסח?', pts: 6 },
  { lv: 2, name: 'הבנה', key: 'sense', min: 3, say: 'יודעים להסביר למה', what: 'סיבות, הבדלים וקשרים', ask: 'למה לא מספיק נסח מלפני שנה?', pts: 8 },
  { lv: 3, name: 'יישום', key: 'work', min: 5, say: 'משתמשים בזה במקרה', what: 'מקרים, טבלאות וחישובים קצרים', ask: 'בנסח רשומים שני בעלים, ורק אחד יושב מולכם. מה מבררים קודם?', pts: 10 },
  { lv: 4, name: 'ניתוח', key: 'weigh', min: 6, say: 'שוקלים כמה נתונים', what: 'מידע חסר, סותר או מטעה', ask: 'המוכר אומר שני בתים, והמסמך אומר בית אחד. מה ההמלצה?', pts: 14 },
  { lv: 5, name: 'שיקול דעת', key: 'judge', min: 8, say: 'מחליטים כמו יזם', what: 'כמה פרקים בהחלטה אחת', ask: 'המחיר מעל הגבול, אבל המוכר יחכה שנה לחצי מהכסף. מה עושים?', pts: 18 },
]
const ALL = LEVELS.map((l) => l.lv), OLD = [6, 10, 16]
export const KINDS = { one: 'בחירה אחת', many: 'כמה תשובות', tf: 'נכון או לא נכון', match: 'התאמה', gap: 'השלמת מילה', order: 'סידור לפי הסדר', open: 'תשובה במילים שלכם', num: 'הערכה על סרגל', spot: 'מצאו את הטעות' }
/* two kinds from 2026-12-31. num: a number is estimated or worked out on a tape, right when it is within `tol` of `ok`. spot: the lines of a note in their own order, and one of them is wrong; `fix` is that line as it should be */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null), onStep = (q) => Math.abs((q.ok - q.min) / q.step - Math.round((q.ok - q.min) / q.step)) < 1e-6
/* a round is ten questions, or what there is (owner, 2026-12-30: five felt over before it began) */
export const BANK_MAX = 2000, SET = 10, STATES = { on: 'פורסמה', draft: 'טיוטה', old: 'בארכיון' }
const str = (v, n) => String(v ?? '').slice(0, n), arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n), list = (v, n, m) => arr(v, n).map((x) => str(x, m)), DAY = 86400e3, GAPS = [1, 3, 7, 14, 30]
export const isId = (x) => /^[a-z0-9][a-z0-9-]{1,30}$/.test(String(x))
export function cleanQuestion(q) {
  const k = Object.hasOwn(KINDS, q?.k) ? q.k : 'one', o = list(q?.o, 8, 400), rows = arr(q?.doc?.rows, 12).map((r) => list(r, 6, 160)).filter((r) => r.length > 1), int = (x) => (Number.isInteger(x) && x >= 0 && x < o.length ? x : -1)
  return { id: isId(q?.id) ? q.id : '', n: Number.isInteger(q?.n) ? q.n : -1, lv: ALL.includes(q?.lv) ? q.lv : 1, k, s: str(q?.s, 900), need: arr(q?.need, 12).filter(Number.isInteger), f: isId(q?.f) ? q.f : '', t: str(q?.t, 80), goal: str(q?.goal, 200), q: str(q?.q, 1200), o: ['one', 'many', 'gap', 'order', 'spot'].includes(k) ? o : [], ...(k === 'num' ? { min: num(q?.min), max: num(q?.max), step: num(q?.step), tol: num(q?.tol) ?? 0, unit: str(q?.unit, 24) } : {}), ...(k === 'spot' ? { fix: str(q?.fix, 400) } : {}), ok: k === 'num' ? num(q?.ok) : k === 'tf' ? !!q?.ok : k === 'many' ? [...new Set(arr(q?.ok, 8).map(int))].filter((x) => x >= 0).sort() : ['one', 'gap', 'spot'].includes(k) ? int(q?.ok) : null,
    no: k === 'one' || k === 'spot' ? o.map((_, i) => str(q?.no?.[i], 400)) : [], pairs: k === 'match' ? arr(q?.pairs, 6).map((p) => list(p, 2, 240)).filter((p) => p.length === 2) : [], crit: k === 'open' ? list(q?.crit, 8, 240).filter((x) => x.trim()) : [], why: str(q?.why, 1200), more: str(q?.more, 800), doc: rows.length > 1 ? { title: str(q.doc.title, 80), rows } : null, st: Object.hasOwn(STATES, q?.st) ? q.st : 'on' }
}
/** What makes a question easy to guess or hard to understand. It does not stop anybody: the teacher decides (the audit of 2026-12-28, docs/academy/PRACTICE.md) */
export function hintsOf(q, all = []) {
  const out = [], len = q.o.map((x) => x.trim().length)
  if (['one', 'gap'].includes(q.k) && q.o.length === 2) out.push('שתי תשובות בלבד: חצי סיכוי בניחוש. כדאי להוסיף')
  if (q.k === 'one' && q.o.length === 3) out.push('שלוש תשובות. עדיף ארבע: עוד טעות שסטודנטים באמת עושים')
  if (q.k === 'one' && q.ok >= 0 && len.length > 2 && len[q.ok] >= 1.25 * Math.max(...len.filter((_, i) => i !== q.ok)) && len[q.ok] > 14) out.push('התשובה הנכונה ארוכה בהרבה מהאחרות, ואפשר לנחש אותה בלי לקרוא')
  if (all.some((x) => x.id !== q.id && x.st !== 'old' && x.q.trim() === q.q.trim())) out.push('יש כבר שאלה עם אותו ניסוח בדיוק')
  if (q.k === 'tf') { const t = all.filter((x) => x.k === 'tf' && x.st !== 'old' && x.id !== q.id && x.n >= 0), same = t.filter((x) => x.ok === q.ok).length; if (t.length >= 4 && same / t.length >= 0.75) out.push(`כמעט כל שאלות הנכון או לא נכון הן "${q.ok ? 'נכון' : 'לא נכון'}". כדאי לנסח את הטענה להפך`) }
  if (q.q.replace(/תרחיש לתרגול[:.]/, '').length > 260) out.push('השאלה ארוכה. כדאי להעביר נתונים לטבלה')
  if (q.o.some((x) => /^(כל התשובות|אף תשובה)/.test(x.trim()))) out.push('"כל התשובות נכונות" בודק תחבולה ולא ידע')
  return out
}
/** What stops a question from being published, in words. Empty when it is whole */
export function problemOf(q) {
  const same = (a) => new Set(a.map((x) => x.trim())).size !== a.length || a.some((x) => !x.trim())
  if (!q.q.trim()) return 'חסרה השאלה'
  if (!q.t.trim()) return 'חסר נושא'
  if (!q.goal.trim()) return 'חסרה מטרה: מה השאלה בודקת'
  if (['one', 'gap'].includes(q.k) && (q.o.length < 2 || same(q.o) || q.ok < 0)) return 'צריך לפחות שתי תשובות שונות, ולסמן את הנכונה'
  if (q.k === 'gap' && !q.q.includes('___')) return 'מסמנים את המקום החסר בשלושה קווים תחתונים: ___'
  if (q.k === 'many' && (q.o.length < 3 || same(q.o) || !q.ok.length || q.ok.length === q.o.length)) return 'צריך לפחות שלוש תשובות שונות, שחלקן נכונות וחלקן לא'
  if (q.k === 'order' && (q.o.length < 3 || same(q.o))) return 'צריך לפחות שלושה שלבים שונים, לפי הסדר הנכון'
  if (q.k === 'match' && (q.pairs.length < 3 || same(q.pairs.map((p) => p[0])) || same(q.pairs.map((p) => p[1])))) return 'צריך לפחות שלושה זוגות שונים'
  if (q.k === 'spot' && (q.o.length < 3 || same(q.o) || q.ok < 0 || !q.fix.trim())) return 'צריך לפחות שלוש שורות שונות, לסמן את השורה עם הטעות, ולכתוב איך היא צריכה להיות'
  if (q.k === 'num' && ([q.min, q.max, q.step, q.ok].some((x) => x === null) || q.step <= 0 || q.min >= q.max || q.ok <= q.min || q.ok >= q.max || q.tol < 0 || !onStep(q) || (q.max - q.min) / q.step > 400)) return 'בסרגל צריך מספר קטן, מספר גדול, קפיצה, ותשובה שנמצאת ביניהם על אחת הקפיצות'
  if (q.k === 'open' && q.crit.length < 2) return 'צריך לפחות שני קריטריונים לבדיקה עצמית'
  if (!q.why.trim()) return 'חסר הסבר לתשובה'
  if (q.lv > 3 && (q.k !== 'one' || q.o.length < 4)) return `ברמת ${LEVELS[q.lv - 1].name} יש רק שאלות של בחירה אחת, עם ארבע תשובות`
  if (q.lv > 3 && q.no.some((x, i) => i !== q.ok && !x.trim())) return 'ליד כל תשובה שגויה כותבים למה לא'
  if (q.lv > 3 && !q.more.trim()) return 'ברמות הגבוהות כותבים גם מה היה משנה את התשובה'
  return ''
}
export function cleanBank(b, has) { const seen = new Set(), out = []; for (const x of arr(b, BANK_MAX)) { const q = cleanQuestion(x); if (!q.id || seen.has(q.id) || !has(q.n)) continue; seen.add(q.id); if (q.st === 'on' && problemOf(q)) q.st = 'draft'; out.push(q) } return out }
export const live = (course, modules) => (course.bank || []).filter((q) => (q.st || 'on') === 'on' && modules.includes(q.n) && (q.need || []).every((n) => modules.includes(n)))
/** What the page may know about all the questions: which there are, and nothing of what is in them */
export const indexBank = (course, modules) => live(course, modules).map(({ id, n, lv, t, f, need }) => ({ id, n, lv, t, ...(f ? { f } : {}), ...(need?.length ? { need } : {}) }))

const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }
export const mixBy = (a, seed) => a.map((x, i) => [hash(`${seed}|${i}|${x}`), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1])
/** What a new question of each kind starts with */
export const EMPTY = { one: { o: ['', '', '', ''], ok: 0, no: ['', '', '', ''] }, many: { o: ['', '', ''], ok: [0] }, tf: { ok: true }, gap: { o: ['', '', ''], ok: 0 }, order: { o: ['', '', ''] }, match: { pairs: [['', ''], ['', ''], ['', '']] }, open: { crit: ['', '', ''] }, num: { min: 0, max: 100, step: 5, ok: 20, tol: 0, unit: 'יחידות' }, spot: { o: ['', '', '', ''], ok: 0, fix: '' } }
/** Answers in a mixed order, each with its own place in the course file. The right one was the second in most of the chapter tests, and that is all a guesser needs (the audit of 2026-12-28) */
export const mixIn = (a, seed) => mixBy(a.map((x, i) => i), seed).map((i) => [a[i], i])
const mixed = (a, seed) => { const m = mixBy(a, seed); return m.every((x, i) => x === a[i]) ? [...m.slice(1), m[0]] : m }
/** A question as a student gets it, before it was answered */
export const askOf = (q, seed = '') => ({ id: q.id, n: q.n, lv: q.lv, k: q.k, t: q.t, goal: q.goal, q: q.q, ...(q.s ? { s: q.s } : {}), ...(q.need?.length ? { need: q.need } : {}), doc: q.doc, ...(q.k === 'num' ? { min: q.min, max: q.max, step: q.step, unit: q.unit } : {}), ...(q.k === 'order' ? { o: mixed(q.o, seed + q.id) } : q.k === 'spot' ? { o: q.o } : q.o.length ? { o: mixBy(q.o, seed + q.id) } : {}), ...(q.k === 'match' ? { left: q.pairs.map((p) => p[0]), o: mixed(q.pairs.map((p) => p[1]), seed + q.id) } : {}) })
/** Checks an answer. null: this is not an answer to this question */
export function grade(q, a, has) {
  const every = (x, n) => Array.isArray(x) && x.length <= n && x.every((y) => typeof y === 'string'), say = (ok, right, no = '') => ({ ok, right, no: ok ? '' : no, why: q.why, more: q.more })
  if (q.k === 'one' || q.k === 'gap') { const i = q.o.indexOf(a); return i < 0 ? null : say(i === q.ok, q.o[q.ok], q.no[i]) }
  if (q.k === 'spot') { const i = q.o.indexOf(a); return i < 0 ? null : { ...say(i === q.ok, q.o[q.ok], q.no[i]), fix: q.fix } }
  /* the tape: the number that was sent must be one the tape can show */
  if (q.k === 'num') return typeof a === 'number' && Number.isFinite(a) && a >= q.min && a <= q.max ? { ...say(Math.abs(a - q.ok) <= q.tol + 1e-9, q.ok), sent: a, unit: q.unit, tol: q.tol } : null
  if (q.k === 'tf') return typeof a === 'boolean' ? say(a === q.ok, q.ok) : null
  if (q.k === 'many') { if (!every(a, q.o.length) || !a.length || a.some((x) => !q.o.includes(x))) return null; const r = q.ok.map((i) => q.o[i]), s = new Set(a); return say(s.size === r.length && r.every((x) => s.has(x)), r) }
  if (q.k === 'order' || q.k === 'match') { const r = q.k === 'order' ? q.o : q.pairs.map((p) => p[1]); return every(a, r.length) && a.length === r.length && a.every((x) => r.includes(x)) ? say(a.every((x, i) => x === r[i]), r) : null }
  if (typeof a !== 'string' || a.trim().length < 20 || a.length > 1500) return null
  const h = Array.isArray(has) ? [...new Set(has)].filter((i) => Number.isInteger(i) && i >= 0 && i < q.crit.length) : null
  return { self: true, ok: !!h && h.length === q.crit.length, has: h, crit: q.crit, why: q.why, more: q.more, right: null, no: '' }
}
/** "Take two away": two wrong answers of a question with four. Which two is fixed for a student and a question, so asking again tells nothing more */
export const HELPS = 3
export const cutTwo = (q, seed) => (q.k === 'one' && q.o.length === 4 ? mixBy(q.o.filter((_, i) => i !== q.ok), `${seed}|${q.id}`).slice(0, 2) : null)
export const helpsLeft = (progress, day) => Math.max(0, HELPS - Object.values(progress?.help || {}).filter((d) => d === day).length)
/** What is kept after an answer. The first answer of a day counts: once the explanation was read, answering again the same day teaches nothing about what is known.
    `won` is the day the points were given, once in a lifetime of a question */
export function keep(old, r, day, now = Date.now(), text = '') {
  if (r.self) { if (!r.has) return null; return { ...old, self: 1, tx: str(text, 1500), ok: r.ok, at: day, n: Math.min((old?.n || 0) + 1, 99), ...(old?.won ? {} : { won: day }), due: new Date(now + 14 * DAY).toISOString() } }
  if (old?.at === day) return null
  const box = r.ok ? Math.min((old?.box ?? -1) + 1, GAPS.length - 1) : 0
  return { ok: r.ok, box, first: old ? !!old.first : r.ok, n: Math.min((old?.n || 0) + 1, 99), miss: Math.min((old?.miss || 0) + (r.ok ? 0 : 1), 99), at: day, due: new Date(now + (r.ok ? GAPS[box] : 1) * DAY).toISOString(), ...(old?.won || r.ok ? { won: old?.won || day } : {}) }
}
/* what was given stays given: an answer from the time of three levels keeps its old points, and since then the number itself is kept (`p`) */
export const prize = (lv, x, helped = false) => (x?.self ? 6 : helped ? Math.ceil(LEVELS[lv - 1].pts / 2) : LEVELS[lv - 1].pts)
export const ptsOf = (lv, x) => (x?.won ? x.p ?? (x.self ? 6 : OLD[lv - 1] ?? LEVELS[lv - 1].pts) : 0)
/** Chapters whose first part was finished. Nobody is asked about what was not taught; with none finished, the first open chapter */
export const taught = (course, progress, modules) => { const order = course.tracks.flatMap((t) => t.ch).filter((n) => modules.includes(n)), l = order.filter((n) => progress?.units?.[`${n}-0`]?.d); return l.length ? l : order.slice(0, 1) }
/** The same idea through another question. A mistake is not closed by remembering which answer was green: what comes back is a sister question of the same family,
    and the first one itself returns a few days later */
export function sister(q, pool, b, day, same = false) {
  if (!q.f) return null
  return pool.filter((x) => x.f === q.f && x.id !== q.id && b[x.id]?.at !== day && !(b[x.id] && !b[x.id].ok) && (same ? x.lv === q.lv : x.lv <= q.lv + 1)).sort((x, y) => (b[x.id] ? 1 : 0) - (b[y.id] ? 1 : 0) || Math.abs(x.lv - q.lv) - Math.abs(y.lv - q.lv) || (b[x.id]?.at || '').localeCompare(b[y.id]?.at || ''))[0] || null
}
const waits = (x, now) => !!x?.alt && Date.parse(x.due) > now
/** After a right answer: the mistakes of its family that were made on another day rest for three days, and then come once more themselves */
export function mend(course, progress, q, day, now = Date.now()) {
  const b = progress?.bank || {}, out = {}; if (!q.f) return out
  for (const x of course.bank || []) if (x.f === q.f && x.id !== q.id && b[x.id] && !b[x.id].ok && !b[x.id].self && b[x.id].at !== day) out[x.id] = { ...b[x.id], alt: day, due: new Date(now + 3 * DAY).toISOString() }
  return out
}
/** Ideas that go wrong again and again: a family with a mistake that is still open, and at least two mistakes in all */
export function confused(course, progress, modules) {
  const b = progress?.bank || {}, m = new Map(); for (const q of live(course, modules)) if (q.f && b[q.id] && !b[q.id].self) { const x = m.get(q.f) || { f: q.f, n: q.n, t: q.t, miss: 0, open: 0 }; x.miss += b[q.id].miss || 0; if (!b[q.id].ok) { x.open++; x.t = q.t; x.n = q.n } m.set(q.f, x) }
  return [...m.values()].filter((x) => x.open && x.miss > 1).sort((x, y) => y.miss - x.miss)
}
/** What may be asked now: the chapter was taught, and so was every other chapter that the question leans on */
const askable = (course, progress, modules) => { const known = taught(course, progress, modules); return live(course, known) }
/** The next round of a level: what was wrong or is due comes back first, then what was never asked, a chapter after a chapter. Not what was answered today */
export function pickSet(course, progress, modules, lv, { ch = null, day = '', now = Date.now(), size = SET } = {}) {
  const b = progress?.bank || {}, pool = askable(course, progress, modules).filter((q) => ch === null || q.n === ch), all = pool.filter((q) => q.lv === lv && b[q.id]?.at !== day && !waits(b[q.id], now))
  const due = all.filter((q) => b[q.id] && Date.parse(b[q.id].due) <= now).sort((x, y) => (b[x.id].ok ? 1 : 0) - (b[y.id].ok ? 1 : 0) || b[x.id].due.localeCompare(b[y.id].due)).map((q) => (b[q.id].ok || b[q.id].alt ? q : sister(q, all, b, day, true) || q)), fresh = mixBy(all.filter((q) => !b[q.id]).map((q) => q.id), day), by = {}, turn = (id) => { const n = all.find((q) => q.id === id).n; by[n] = (by[n] || 0) + 1; return by[n] }
  const round = fresh.map((id) => [turn(id), id]).sort((x, y) => x[0] - y[0]).map((x) => all.find((q) => q.id === x[1])), out = [...new Set([...due.slice(0, round.length ? Math.ceil(size * 0.6) : size), ...round])].slice(0, size)
  return out.map((q) => askOf(q, day))
}
/** The challenge of the day: one case, the same all day, and another one tomorrow until all of them passed. Works on the index too, so the page knows if it was done */
export function dayAsk(course, progress, modules, day) { const can = askable(course, progress, modules), l = [can.filter((q) => q.lv > 2), can.filter((q) => q.lv > 1), can].find((x) => x.length) || [], ids = mixBy(l.map((q) => q.id), 'day'); return ids.length ? l.find((q) => q.id === ids[Math.floor(Date.parse(day) / DAY) % ids.length]) : null }
/** Other ways into the same bank: `day` the challenge of the day · `fix` what is wrong now · `doc` tables and documents · `mix` a round of all levels, that sums up */
export const WAYS = ['day', 'fix', 'doc', 'mix']
export function pickWay(course, progress, modules, way, { day = '', now = Date.now() } = {}) {
  const b = progress?.bank || {}, all = askable(course, progress, modules), free = all.filter((q) => b[q.id]?.at !== day), few = (l, n) => mixBy(l.map((q) => q.id), day + way).slice(0, n).map((id) => all.find((q) => q.id === id))
  if (way === 'day') { const q = dayAsk(course, progress, modules, day); return q && b[q.id]?.at !== day ? [askOf(q, day)] : [] }
  const l = way === 'fix' ? [...new Set(free.filter((q) => b[q.id] && !b[q.id].self && !b[q.id].ok && !waits(b[q.id], now)).map((q) => (b[q.id].alt ? q : sister(q, free, b, day) || q)))].slice(0, SET) : way === 'doc' ? few(free.filter((q) => q.doc), SET) : ALL.flatMap((lv) => few(free.filter((q) => q.lv === lv && q.k !== 'open'), [1, 2, 3, 2, 2][lv - 1]))
  return l.map((q) => askOf(q, day))
}
/** A mistake brings its words back too: the words of the chapter that the question or its right answer speaks about */
export function wordsIn(q, terms) { const s = [q.t, q.q, ...(q.k === 'one' || q.k === 'gap' ? [q.o[q.ok]] : [])].join(' '); return terms.flatMap(([w], i) => (w && s.includes(w) ? [i] : [])) }
/** How it stands in a level. `right` is the last answer; `sure` was right again on another day. What a student marked alone is counted apart, and never as proof */
export function levelOf(course, progress, modules, lv, only = null) {
  const b = progress?.bank || {}, qs = live(course, modules).filter((q) => q.lv === lv && (only === null || only.includes(q.n))), a = qs.filter((q) => b[q.id] && !b[q.id].self), at = (f) => a.filter((q) => f(b[q.id])).length
  return { lv, all: qs.length, asked: a.length, right: at((x) => x.ok), sure: at((x) => x.ok && x.box > 0), first: at((x) => x.first), self: qs.filter((q) => b[q.id]?.self).length }
}
/** Which level to try, and why, in words. Only from real answers; with too few of them it says so */
export function adviseLevel(course, progress, modules) {
  const l = ALL.map((lv) => levelOf(course, progress, modules, lv)).filter((x) => x.all), name = (lv) => LEVELS[lv - 1].name, good = (x) => x.asked >= Math.min(5, x.all) && x.first / x.asked >= 0.7, weak = (x) => x.asked >= 4 && x.right / x.asked < 0.5
  for (let i = l.length - 1; i > 0; i--) if (weak(l[i])) return { lv: l[i - 1].lv, why: `ברמת ${name(l[i].lv)} ${l[i].right} מתוך ${l[i].asked} נכונות. סיבוב ברמת ${name(l[i - 1].lv)} יחזק את הבסיס.` }
  for (let i = l.length - 1; i >= 0; i--) if (good(l[i])) { const up = l[i + 1]; return up ? { lv: up.lv, why: `${l[i].first} מתוך ${l[i].asked} נכונות בפעם הראשונה ברמת ${name(l[i].lv)}. אתם מוכנים לרמת ${name(up.lv)}.` } : { lv: l[i].lv, why: `${l[i].first} מתוך ${l[i].asked} נכונות בפעם הראשונה גם ברמה הגבוהה ביותר. ממשיכים שם.` } }
  const a = l[0] || { asked: 0 }, more = Math.max(1, 5 - a.asked)
  return { lv: a.lv || 1, why: a.asked ? `ענו על ${more === 1 ? 'עוד שאלה אחת' : `עוד ${more} שאלות`}, ונדע להמליץ על רמה.` : 'עוד אין לנו מספיק תשובות כדי להמליץ, אז מתחילים מהיסודות.', few: a.asked < 5 }
}
/** Chapters where at least two answers were given and half or more are wrong now */
export const weakOf = (course, progress, modules) => modules.map((n) => { const x = ALL.map((lv) => levelOf(course, progress, modules, lv, [n])), s = (k) => x.reduce((a, y) => a + y[k], 0); return { n, asked: s('asked'), right: s('right') } }).filter((x) => x.asked >= 2 && x.right * 2 <= x.asked)
/** A journey for each part of the course. Every task is counted from work that was really done, so nothing is marked by hand and nothing is counted twice */
export function questsOf(course, progress, modules) {
  const p = progress || {}
  return course.tracks.map((t, i) => {
    const ch = t.ch.filter((n) => modules.includes(n)); if (!ch.length) return null
    const les = (n) => course.lessons.find((l) => l.n === n), un = (n, u) => !!p.units?.[`${n}-${u}`]?.d, first = (u) => ch.find((n) => !un(n, u)) ?? ch[0], lv = (k) => levelOf(course, p, modules, k, ch), [a, a2, b, d, c] = ALL.map(lv), fill = ch.reduce((s, n) => s + les(n).tools.filter((_, k) => Object.values(p.fill?.[`${n}-${k}`] || {}).some((x) => String(x).trim())).length, 0), tools = ch.reduce((s, n) => s + les(n).tools.length, 0)
    const tasks = [['לומדים את הרעיונות', ch.filter((n) => un(n, 0)).length, ch.length, `#/c/${first(0)}/0`], ['רואים איך זה עובד בשטח', ch.filter((n) => un(n, 1)).length, ch.length, `#/c/${first(1)}/1`], ['שולטים במושגים', a.right, Math.min(a.all, ch.length * 2), '#/train/1', 1], ['מסבירים למה', a2.right, Math.min(a2.all, ch.length * 2), '#/train/2', 2], ['פותרים מקרים', b.right, Math.min(b.all, ch.length * 2), '#/train/3', 3], ['ממלאים כלי עבודה', fill, Math.min(tools, 2), '#/tools'], ['מנתחים מצב', d.right, Math.min(d.all, ch.length), '#/train/4', 4], ['מחליטים כמו יזם', c.right, Math.min(c.all, ch.length), '#/train/5', 5]].filter((x) => x[2] > 0).map(([title, have, need, href, level]) => ({ title, have: Math.min(have, need), need, href, lv: level || 0, done: have >= need }))
    return { i, title: t.title, sub: t.sub, ch, tasks, done: tasks.every((x) => x.done), have: tasks.filter((x) => x.done).length, next: tasks.find((x) => !x.done) || null }
  }).filter(Boolean)
}
/** Three things for this week. The first is the student's own goal; the third changes with what is needed. A missed week costs nothing */
export function weekTasks(course, progress, modules, week, on) {
  const p = progress || {}, days = new Set(week.map((d) => d.day)), b = Object.values(p.bank || {}), n = b.filter((x) => days.has(x.at)).length, goal = p.goal || 3, fixed = b.filter((x) => days.has(x.at) && x.ok && x.miss > 0).length, wrong = b.filter((x) => !x.ok && !x.self).length, parts = Object.values(p.units || {}).filter((u) => u.d && days.has(on(u.d))).length
  return [{ k: 'days', title: 'ימי לימוד', have: Math.min(week.filter((d) => d.on).length, goal), need: goal, href: '#/me/set' }, ...(live(course, modules).length ? [{ k: 'ask', title: 'שאלות תרגול', have: Math.min(n, 10), need: 10, href: '#/train' }] : []), wrong + fixed >= 2 ? { k: 'fix', title: 'לתקן טעויות קודמות', have: Math.min(fixed, 2), need: 2, href: '#/train' } : { k: 'part', title: 'חלקים בשיעור', have: Math.min(parts, 2), need: 2, href: '#/map' }].map((x) => ({ ...x, done: x.have >= x.need }))
}
/** For the office: how each question does. Only what was answered, and never who */
/** The wrong answer that most students gave last. When one of them collects most of the mistakes, the wording is looked at before the students are */
const topWrong = (a) => { const m = new Map(); for (const x of a) if (!x.ok && x.a) m.set(x.a, (m.get(x.a) || 0) + 1); const [t, n] = [...m].sort((x, y) => y[1] - x[1])[0] || []; return n > 1 ? { t, n } : null }
export function bankStats(course, people) {
  const rows = (course.bank || []).map((q) => { const a = people.map((s) => s.progress?.bank?.[q.id]).filter((x) => x && !x.self); return { id: q.id, n: q.n, lv: q.lv, q: q.q, asked: a.length, wrong: a.filter((x) => !x.first).length, top: topWrong(a) } })
  return { levels: LEVELS.map(({ lv, name }) => { const r = rows.filter((x) => x.lv === lv), asked = r.reduce((a, x) => a + x.asked, 0); return { lv, name, all: r.length, asked, right: asked ? Math.round((1 - r.reduce((a, x) => a + x.wrong, 0) / asked) * 100) : null } }), hard: rows.filter((x) => x.asked >= 3 && x.wrong * 2 >= x.asked).sort((x, y) => y.wrong / y.asked - x.wrong / x.asked).slice(0, 12) }
}

/* ---------- what is really known ---------- */
/** Six steps for a chapter. Only the first one is given for reading: the others ask for answers, and the last one for an answer that was right again on another day and for work that was done */
export const MASTERY = ['טרם נלמד', 'הכרתם', 'מתרגלים', 'מתקדמים', 'שולטים', 'מבוסס']
export function masteryOf(course, progress, modules) {
  const p = progress || {}
  return summary(course, p, modules).chapters.map((c) => {
    const [l1, l2, b, l4, l5] = ALL.map((lv) => levelOf(course, p, modules, lv, [c.n])), plus = (x, y) => Object.fromEntries(Object.keys(x).map((k) => [k, x[k] + y[k]])), use = b.all ? b : l2, a = b.all ? plus(l1, l2) : l1, d = plus(l4, l5), usedLv = b.all ? 3 : 2, asked = a.asked + use.asked + d.asked, sure = a.sure + use.sure + d.sure, bank = a.all + use.all > 0, pass = c.score !== null && c.score >= 60, most = (x, k) => Math.min(x.all, k)
    const need = [[!!p.units?.[`${c.n}-0`]?.d, 'ללמוד את החלק הראשון', `#/c/${c.n}/0`], [asked >= 3 || c.answered > 0, 'לענות על שאלות יסוד', bank ? `#/train/1-${c.n}` : `#/c/${c.n}/3`], [pass || (a.right >= most(a, 2) && use.right >= most(use, 1) && bank), 'לפתור מקרה אחד', bank ? `#/train/${usedLv}-${c.n}` : `#/c/${c.n}/3`], [pass && a.right >= most(a, 2) && use.right >= most(use, 2), pass ? 'להשלים את השאלות שעוד לא יושבות' : 'לעבור את מבחן הפרק', pass ? `#/train/${usedLv}-${c.n}` : `#/c/${c.n}/3`], [(sure >= 3 || !bank) && c.used, c.used ? 'לענות נכון שוב, ביום אחר' : 'למלא כלי או להגיש את המשימה', c.used ? '#/review' : `#/c/${c.n}/2`]]
    let k = 0; while (k < need.length && need[k][0]) k++
    return { n: c.n, k, name: MASTERY[k], next: need[k] ? { t: need[k][1], href: need[k][2] } : null }
  })
}
/** Everything that comes back, words and questions together: today, in the coming week, later, and what already sits well */
export function reviewState(course, progress, modules, now = Date.now()) {
  const b = progress?.bank || {}, on = new Set(live(course, modules).map((q) => q.id)), all = [...Object.entries(progress?.mem || {}).filter(([k]) => modules.includes(+k.split('-')[1])).map(([, m]) => m), ...Object.entries(b).filter(([k, x]) => on.has(k) && !x.self).map(([, x]) => x)], in7 = now + 7 * DAY, at = (m) => Date.parse(m.due), n = (f) => all.filter(f).length
  return { all: all.length, now: n((m) => at(m) <= now), week: n((m) => at(m) > now && at(m) <= in7), later: n((m) => at(m) > in7), kept: n((m) => m.box >= 2 && at(m) > now), weak: n((m) => m.miss > 0 && !m.box) }
}
/** A plan for this week, on the days that the student chose. It is made again every time from what is left, so nothing piles up after a missed day */
export function planOf(course, progress, modules, week, advice) {
  const p = progress || {}, chosen = p.remind?.days?.length ? p.remind.days : { 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4] }[p.goal || 3], order = course.tracks.flatMap((t) => t.ch).filter((n) => modules.includes(n)), left = order.flatMap((n) => UNITS.map((_, u) => [n, u])).filter(([n, u]) => !p.units?.[`${n}-${u}`]?.d), title = (n) => course.lessons.find((l) => l.n === n)?.title || '', bank = live(course, modules).length > 0
  const at = left.findIndex(([n, u]) => `${n}-${u}` === p.last), go = at > 0 ? [...left.slice(at), ...left.slice(0, at)] : left, own = p.remind?.days?.length > 0; let i = 0
  const extra = [(n) => ({ t: 'חזרות של היום', href: '#/review', n }), () => (bank ? { t: `סיבוב ברמת ${LEVELS[advice.lv - 1].name}`, href: `#/train/${advice.lv}` } : null), () => ({ t: 'כלי אחד, על מקום אמיתי', href: '#/tools' }), () => (bank ? { t: 'אתגר היום', href: '#/train/day' } : null)]
  return { own, days: week.map((d, w) => { if (!chosen.includes(w) || d.past) return { ...d, w, plan: chosen.includes(w), tasks: [] }; const u = go[i], x = extra[i % extra.length](); i++; return { ...d, w, plan: true, tasks: [u && { t: `${UNITS[u[1]][0]}: ${title(u[0])}`, href: `#/c/${u[0]}/${u[1]}`, min: UNITS[u[1]][1] }, x].filter(Boolean) } }) }
}
/** A new version of a course: a question that was approved or archived in the old one, with the very same words, stays approved or archived. A question that was changed waits for a new approval */
export function keepStates(old, next) {
  const text = ({ st, ...q }) => JSON.stringify(q), was = new Map((old?.bank || []).map((q) => [q.id, q]))
  for (const q of next.bank || []) { const o = was.get(q.id); if (o && o.st !== q.st && q.st === 'draft' && text(o) === text(q) && (o.st === 'old' || !problemOf(q))) q.st = o.st }
  /* a summary that the office rewrote stays theirs, and a file without summaries does not take them away */
  if (old?.recaps?.length) { const mine = new Set(old.recaps.map((r) => r.n)); next.recaps = [...old.recaps, ...(next.recaps || []).filter((r) => !mine.has(r.n))].filter((r) => next.lessons.some((l) => l.n === r.n)).sort((a, b) => a.n - b.n) }
  return next
}
