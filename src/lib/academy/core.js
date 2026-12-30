/* Kurkoos Academy: rules shared by the server, the portal and the admin. No course text here: the repository is public.
   Tests: scripts/academy-tests.mjs · how it is built: docs/academy/README.md */
import { cleanLook } from '../look.js'
import { cleanBank, levelOf, ptsOf, questsOf } from './bank.js'
import { cleanTalk, okTalk, talkOf } from './talk.js'
import { cleanProbe, okProbe } from './probe.js'
import { cleanBudget, okBudget } from './budget.js'
import { cleanRecaps } from './recap.js'
export const UNITS = [['לומדים', 12], ['איך זה עובד בשטח', 12], ['מתרגלים', 14], ['מסכמים ובודקים', 7]]
export const LIVE = ['journey', 'comps', 'zero', 'nego', 'find', 'loan', 'order', 'cash', 'layers', 'cut', 'plan']
/* the illustrated films (src/pages/academy/film/films.jsx). The words under each picture are in the course file */
export const FILMS = ['glance', 'twoplots', 'zero', 'table', 'brother', 'partners', 'permit', 'wedding', 'wall', 'honest', 'tworoads', 'answer']
const SCENES = ['gates', 'fall', 'zone', 'chain', 'stack', 'road', 'wave', 'build', 'bite', 'loop']
const str = (v, n) => String(v ?? '').slice(0, n), arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n), list = (v, n, m) => arr(v, n).map((x) => str(x, m)), rows = (v, n, w, m) => arr(v, n).map((r) => list(r, w, m))
const link = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u)) ? String(u).slice(0, 400) : '')
const block = (b) => { const k = str(b?.[0], 8), v = b?.[1]; return ['p', 'tip', 'say'].includes(k) ? [k, str(v, 3000)] : ['ul', 'ol'].includes(k) ? [k, list(v, 40, 1500)] : k === 'table' ? [k, rows(v, 40, 8, 800)] : null }
/* the question in the middle of a film: what will happen? { at: after which beat, q, a: options, ok: the right one, why } */
/* a real film in place of the drawn one: from our own video storage only, with the second in which each of the five beats begins */
const videoOf = (x) => { const cuts = arr(x?.cuts, 6).map(Number); return /^https:\/\/res\.cloudinary\.com\/hb7875r8\/video\/upload\/[\w/.-]+\.mp4$/.test(String(x?.src)) && cuts.length > 2 && cuts.every((c, i) => c >= 0 && c <= 60 && (!i || c > cuts[i - 1])) ? { src: x.src, cuts } : null }
const askOf = (x) => { const a = list(x?.a, 4, 160), at = Math.round(+x?.at), ok = Math.round(+x?.ok); return x?.q && a.length > 1 && at >= 0 && at < 4 && ok >= 0 && ok < a.length ? { at, q: str(x.q, 240), a, ok, why: str(x.why, 300) } : null }
export function cleanLesson(l, n) {
  return {
    n, title: str(l?.title, 120), sub: str(l?.sub, 200), goal: str(l?.goal, 500), level: str(l?.level, 30), aims: list(l?.aims, 6, 240), open: str(l?.open, 1200), ideas: rows(l?.ideas, 8, 2, 1600), ex: str(l?.ex, 1500),
    scene: { k: SCENES.includes(l?.scene?.k) ? l.scene.k : '', labels: list(l?.scene?.labels, 9, 60), nums: arr(l?.scene?.nums, 12).map((x) => +x || 0), film: FILMS.includes(l?.scene?.film) ? l.scene.film : '', lines: list(l?.scene?.lines, 5, 240), ask: askOf(l?.scene?.ask), video: videoOf(l?.scene?.video) }, spots: arr(l?.spots, 8).map((x) => (/^[a-z]{2,12}$/.test(x) ? x : '')), stepSpots: arr(l?.stepSpots, 12).map((x) => (/^[a-z]{2,12}$/.test(x) ? x : '')), terms: rows(l?.terms, 12, 2, 500),
    deep: arr(l?.deep, 20).map((d) => [str(d?.[0], 160), arr(d?.[1], 30).map(block).filter(Boolean)]), qa: rows(l?.qa, 12, 2, 1200),
    field: { title: str(l?.field?.title, 160), steps: rows(l?.field?.steps, 10, 2, 600), say: str(l?.field?.say, 300) },
    case: { q: str(l?.case?.q, 700), opts: arr(l?.case?.opts, 5).map((o) => [str(o?.[0], 300), str(o?.[1], 700), o?.[2] ? 1 : 0]) },
    study: { title: str(l?.study?.title, 160), bg: str(l?.study?.bg, 900), facts: list(l?.study?.facts, 8, 300), issue: str(l?.study?.issue, 300), opts: rows(l?.study?.opts, 5, 2, 700), end: str(l?.study?.end, 900) },
    traps: rows(l?.traps, 8, 3, 500), live: LIVE.includes(l?.live) ? l.live : '', show: SHOWS.includes(l?.show) ? l.show : '', data: rows(l?.data, 14, 7, 700), do: str(l?.do, 1200),
    tools: arr(l?.tools, 10).map((t) => ({ title: str(t?.title, 120), when: str(t?.when, 240), items: list(t?.items, 16, 240), eg: list(t?.eg, 16, 300) })),
    quiz: arr(l?.quiz, 12).map((q) => [str(q?.[0], 400), list(q?.[1], 6, 240), Math.max(0, +q?.[2] | 0), str(q?.[3], 600)]), ask: list(l?.ask, 8, 300), story: list(l?.story, 6, 300), told: list(l?.told, 6, 3000), approved: !!l?.approved, home: str(l?.home, 900), take: str(l?.take, 200),
    links: arr(l?.links, 12).map((x) => [str(x?.[0], 160), link(x?.[1])]).filter((x) => x[1]),
  }
}
/** Only what the portal knows, whatever was in the file. null when it is not a course. A chapter keeps its number: permissions are by number */
/* ---------- the simulator ---------- one project from the first call to the key. Its words and numbers are in the course file; here is only how it is counted.
   A choice changes the money, the months, the risk and the expected profit, and may leave a mark. An event later in the way looks for that mark: what was skipped comes back */
const EFF = ['cash', 'months', 'risk', 'profit'], eff = (e) => Object.fromEntries(EFF.map((k) => [k, Math.max(-100, Math.min(100, Number(e?.[k]) || 0))]).filter(([, v]) => v)), mark = (x) => (/^[a-z]{2,16}$/.test(String(x || '')) ? x : '')
export function cleanRun(r) {
  const steps = arr(r?.steps, 14).map((s) => ({ ch: Number.isInteger(s?.ch) ? s.ch : null, title: str(s?.title, 80), text: str(s?.text, 500), art: mark(s?.art), opts: arr(s?.opts, 4).map((o) => ({ t: str(o?.t, 160), say: str(o?.say, 400), good: !!o?.good, e: eff(o?.e), flag: mark(o?.flag) })).filter((o) => o.t), event: s?.event?.text ? { if: mark(s.event.if), not: mark(s.event.not), title: str(s.event.title, 80), text: str(s.event.text, 400), e: eff(s.event.e), or: str(s.event.or, 400), art: mark(s.event.art) } : null })).filter((s) => s.title && s.opts.length > 1)
  return steps.length > 2 ? { title: str(r.title, 100), intro: str(r.intro, 600), note: str(r.note, 300), start: { cash: 2.5, months: 0, risk: 40, profit: 0, ...eff(r.start) }, steps } : null
}
const r3 = (x) => Math.round(x * 100) / 100
/** Where a project stands after these choices ('021…', one digit for a step). An event comes after the choice of its own step */
export function runOf(sim, picks) {
  const s = { ...sim.start }, flags = new Set(), log = [], add = (e) => { for (const k of EFF) s[k] = r3(s[k] + (e[k] || 0)); s.risk = Math.max(0, Math.min(100, s.risk)) }
  for (const [i, c] of [...String(picks || '')].entries()) {
    const step = sim.steps[i], o = step?.opts[+c]; if (!o) break
    add(o.e); if (o.flag) flags.add(o.flag); const ev = step.event, hit = ev && (ev.if ? flags.has(ev.if) : true) && !(ev.not && flags.has(ev.not)); if (hit) add(ev.e)
    log.push({ i, o, good: o.good, event: ev && (hit || ev.or) ? { ...ev, hit, text: hit ? ev.text : ev.or } : null, after: { ...s } }); if (s.cash < 0) break
  }
  const broke = s.cash < 0, over = broke || log.length === sim.steps.length, good = log.filter((x) => x.good).length
  return { ...s, log, broke, over, good, score: over ? Math.round((good / sim.steps.length) * 70 + (broke ? 0 : 10) + Math.max(0, 20 - s.risk / 5)) : null }
}
export function cleanCourse(c) {
  if (!c || !Array.isArray(c.lessons) || !c.lessons.length) return null
  const seen = new Set(), lessons = []
  for (const [i, l] of c.lessons.slice(0, 60).entries()) { const n = Number.isInteger(l?.n) && l.n >= 0 && l.n < 1000 ? l.n : i; if (!seen.has(n)) { seen.add(n); lessons.push(cleanLesson(l, n)) } }
  const has = (n) => seen.has(n), a = c.about || {}
  const tracks = arr(c.tracks, 12).map((t) => ({ title: str(t?.title, 60), sub: str(t?.sub, 160), ch: arr(t?.ch, 60).filter(has) })), placed = new Set(tracks.flatMap((t) => t.ch)), rest = lessons.map((l) => l.n).filter((n) => !placed.has(n))
  if (rest.length) tracks.push({ title: tracks.length ? 'עוד פרקים' : 'הפרקים', sub: '', ch: rest })
  return { title: str(c.title, 120), name: str(c.name, 160), sub: str(c.sub, 200), by: str(c.by, 80), lessons, tracks, run: cleanRun(c.run), talk: cleanTalk(c.talk), probe: cleanProbe(c.probe), budget: cleanBudget(c.budget), recaps: cleanRecaps(c.recaps, has), bank: cleanBank(c.bank, has), web: arr(c.web, 200).map((x) => list(x, 3, 200)).filter((x) => x.length === 3 && x[0] !== x[1]), about: { get: list(a.get, 10, 200), how: list(a.how, 10, 400), terms: list(a.terms, 14, 600), updated: str(a.updated, 40) } }
}
/** A chapter as a student gets it: without the answers of the test, which the server checks, and without the questions for the teacher.
    Words in the mentor's name are shown only after the mentor approved them (the office marks it in the editor), and only stories that were really written */
/* an explanation that is built in front of the student (src/pages/academy/Plot.jsx). A chapter asks for it in the course file: "show": "plot" */
export const SHOWS = ['plot']
export const forStudent = (l) => ({ ...l, open: l.approved ? l.open : '', told: l.approved ? l.told.filter((x) => x.trim()) : [], story: [], quiz: l.quiz.map(([q, a]) => [q, a]) })
export const outlineOf = (l) => ({ n: l.n, title: l.title, sub: l.sub, goal: l.goal, level: l.level, aims: l.aims, terms: l.terms, tools: l.tools.map((t) => ({ title: t.title, when: t.when, n: t.items.length })), quiz: l.quiz.length, live: l.live, show: l.show, home: l.home, take: l.take, film: l.scene.film, nums: l.scene.nums })

/* ---------- games: made from the chapter's own words (src/pages/academy/Play.jsx) ---------- */
export const GAMES = ['ideas', 'words', 'steps', 'traps']
const LEAST = { ideas: 3, words: 3, steps: 3, traps: 3 }, full = (r, ...at) => at.every((i) => String(r?.[i] || '').trim())
/** What a game is made of. Empty when the chapter has too little for it, and then the game is not shown */
export function gameItems(l, kind) {
  const rows = kind === 'ideas' ? l?.ideas?.filter((r) => full(r, 0, 1)) : kind === 'words' ? l?.terms?.filter((r) => full(r, 0, 1)) : kind === 'steps' ? l?.field?.steps?.filter((r) => full(r, 0)) : kind === 'traps' ? l?.traps?.filter((r) => full(r, 0, 1, 2)) : null
  return rows && rows.length >= LEAST[kind] ? rows : []
}
/** The same mix for everyone and on every device, and never the original order */
export function mixed(n, seed = 0) {
  const a = Array.from({ length: n }, (_, i) => i); let x = (Math.abs(seed) + 1) * 7919
  for (let i = n - 1; i > 0; i--) { x = (x * 1103515245 + 12345) % 2147483648; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]] }
  return n > 1 && a.every((v, i) => v === i) ? [...a.slice(1), a[0]] : a
}

/* ---------- permissions: everything is closed unless it was opened ---------- */
const before = (t, now) => !t || Date.parse(t) > now
export function rightsOf(s, now = Date.now()) {
  const on = s?.status === 'active', view = on && !!s.course_id && before(s.view_until, now)
  return { view, tools: view && s.tools_on !== false && before(s.tools_until, now), download: view && !!s.download_access_expires_at && Date.parse(s.download_access_expires_at) > now, modules: view ? (s.modules || []).map(Number) : [] }
}
/** Twelve calendar months later, at the same Israeli clock time. 29 February ends on 28 February */
export function yearLater(iso) {
  const d = new Date(iso), e = new Date(d); e.setUTCFullYear(d.getUTCFullYear() + 1)
  if (e.getUTCMonth() !== d.getUTCMonth()) e.setUTCDate(0)
  return e.toISOString()
}
export const daysLeft = (iso, now = Date.now()) => (iso ? Math.max(0, Math.ceil((Date.parse(iso) - now) / 86400e3)) : null)
export function clockText(iso, now = Date.now()) { const n = daysLeft(iso, now); return n === null ? 'אין הרשאת הורדה' : n === 0 ? 'תקופת ההורדות הסתיימה' : n === 1 ? 'נשאר יום אחד' : n <= 30 ? `נשארו ${n} ימים, ההרשאה עומדת להסתיים` : `נשארו ${n} ימים` }

/* ---------- progress: opened is not learned, learned is not understood, understood is not done ---------- */
const KEY = /^(\d{1,3})-(\d{1,2})$/
export function cleanPatch(p, course, may) {
  const out = {}, mods = new Map(course.lessons.map((l) => [l.n, l])), now = new Date().toISOString(), bad = []
  const ok = (n) => { if (may.modules.includes(n) && mods.has(n)) return mods.get(n); bad.push(n); return null }
  const each = (part, f) => { if (p?.[part] && typeof p[part] === 'object' && !Array.isArray(p[part])) for (const [k, v] of Object.entries(p[part]).slice(0, 60)) { const r = f(k, v); if (r !== undefined) (out[part] ||= {})[k] = r } }
  each('units', (k, v) => { const m = KEY.exec(k); return m && +m[2] < UNITS.length && ok(+m[1]) ? { ...(v?.o ? { o: now } : {}), ...(v?.d ? { d: now } : {}) } : undefined })
  each('case', (k, v) => { const l = /^\d{1,3}$/.test(k) && ok(+k); return l && l.case.opts[+v] ? +v : undefined })
  each('fill', (k, v) => { const m = KEY.exec(k), l = m && ok(+m[1]); if (!l || !l.tools[+m[2]] || !may.tools || typeof v !== 'object') return undefined; return Object.fromEntries(Object.entries(v || {}).filter(([i]) => /^\d{1,2}$/.test(i) && +i < l.tools[+m[2]].items.length).map(([i, t]) => [i, str(t, 2000)])) })
  each('sim', (k, v) => { const l = /^\d{1,3}$/.test(k) && may.tools && ok(+k), s = JSON.stringify(v ?? null); return l && s.length < 4000 ? JSON.parse(s) : undefined })
  each('teach', (k, v) => { const l = /^\d{1,3}$/.test(k) && ok(+k); return l && v && typeof v === 'object' ? { ...(v.t !== undefined ? { t: str(v.t, 3000) } : {}), ...(Array.isArray(v.has) ? { has: [...new Set(v.has.map(Number))].filter((i) => i >= 0 && i < l.ideas.length) } : {}) } : undefined })
  each('play', (k, v) => { const m = /^(\d{1,3})-([a-z]{4,6})$/.exec(k), l = m && ok(+m[1]), of = !l ? 0 : m[2] === 'film' ? (l.scene.ask ? 1 : 0) : gameItems(l, m[2]).length; return of && Number.isFinite(+v?.r) ? { r: Math.min(of, Math.max(0, Math.round(+v.r))), of } : undefined })
  each('deal', (k, v) => (DEAL.some((d) => String(d[0]) === k) && may.modules.includes(+k) ? { ...(v?.t !== undefined ? { t: str(v.t, 3000) } : {}), ...(k === '1' && v?.g !== undefined ? { g: str(v.g, 6).replace(/\D/g, '') } : {}), ...(k === '1' && v?.h !== undefined ? { h: str(v.h, 5).replace(/\D/g, '') } : {}), ...(['go', 'stop', 'wait', ''].includes(v?.go) ? { go: v.go } : {}) } : undefined))
  each('pos', (k, v) => { const m = KEY.exec(k); return m && +m[2] < UNITS.length && ok(+m[1]) ? Math.min(100, Math.max(0, Math.round(+v) || 0)) : undefined })
  /* the simulator: only the choices are kept. The result is always counted again from them */
  if (p?.run && course.run && may.tools) { const y = {}, n = course.run.steps, okay = (x, full) => typeof x === 'string' && x.length <= n.length && [...x].every((c, i) => /\d/.test(c) && n[i].opts[+c]) && (!full || runOf(course.run, x).over); if (okay(p.run.now)) y.now = p.run.now; if (p.run.best && okay(p.run.best, true)) y.best = p.run.best; if (Object.keys(y).length) out.run = y }
  /* the negotiation is kept the same way: the choices only, and only a way that is really there */
  if (p?.talk && course.talk && may.tools && may.modules.includes(course.talk.ch)) { const y = {}; if (okTalk(course.talk, p.talk.now)) y.now = p.talk.now; if (p.talk.best && okTalk(course.talk, p.talk.best, true)) y.best = p.talk.best; if (Object.keys(y).length) out.talk = y }
  if (course.probe && may.tools && may.modules.includes(course.probe.ch)) each('probe', (k, v) => { const y = {}; if (okProbe(course.probe, k, v?.now)) y.now = v.now; if (v?.best && okProbe(course.probe, k, v.best, true)) y.best = v.best; return Object.keys(y).length ? y : undefined })
  if (course.budget && may.tools && may.modules.includes(course.budget.ch)) each('budget', (k, v) => { const y = {}; if (v?.now === '' || okBudget(course.budget, k, v?.now)) y.now = v.now; if (v?.best && okBudget(course.budget, k, v.best, true)) y.best = v.best; return course.budget.years.some((x) => x.id === k) && Object.keys(y).length ? y : undefined })
  each('notes', (k, v) => { const m = KEY.exec(k); return m && +m[2] < UNITS.length && ok(+m[1]) && typeof v?.t === 'string' ? { t: str(v.t, 4000) } : undefined })
  if (Number.isInteger(p?.goal) && p.goal >= 0 && p.goal <= 5) out.goal = p.goal
  if (p?.look) out.look = cleanLook(p.look)
  each('time', (k, v) => { const m = /^(\d{1,3})-\d{1,2}$/.exec(k); return m && ok(+m[1]) && Number.isFinite(+v) ? Math.min(360000, Math.max(0, Math.round(+v))) : undefined })
  if (p?.remind && typeof p.remind === 'object') out.remind = { days: [...new Set((Array.isArray(p.remind.days) ? p.remind.days : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d < 7).sort(), at: /^([01]\d|2[0-3]):[0-5]\d$/.test(p.remind.at) ? p.remind.at : '20:00', ...(Array.isArray(p.remind.tell) ? { tell: TELL.map((x) => x[0]).filter((k) => p.remind.tell.includes(k)) } : {}) }
  each('marks', (k, v) => (/^f-[0-9a-f-]{36}$/.test(k) || (/^(u|t|w)-\d{1,3}-\d{1,2}$/.test(k) && ok(+k.split('-')[1])) ? !!v : undefined))
  /* a document: where they are, the pages they marked, and their own note */
  each('read', (k, v) => { if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(k) || !v || typeof v !== 'object') return undefined; const page = (x) => Number.isInteger(x) && x > 0 && x < 10000, r = { ...(page(v.p) && page(v.of) && v.p <= v.of ? { p: v.p, of: v.of } : {}), ...(Array.isArray(v.m) ? { m: [...new Set(v.m.filter(page))].sort((a, b) => a - b).slice(0, 60) } : {}), ...(typeof v.t === 'string' ? { t: str(v.t, 4000) } : {}) }; return Object.keys(r).length ? { ...r, at: now } : undefined })
  if (KEY.test(p?.last || '') && ok(+p.last.split('-')[0])) out.last = p.last
  return { patch: out, denied: [...new Set(bad)] }
}
export function summary(course, progress = {}, modules = null) {
  const p = progress || {}, use = course.lessons.filter((l) => !modules || modules.includes(l.n)), qn = (l) => (Array.isArray(l.quiz) ? l.quiz.length : l.quiz)
  const ch = use.map((l) => {
    const done = UNITS.filter((_, u) => p.units?.[`${l.n}-${u}`]?.d).length, opened = UNITS.filter((_, u) => p.units?.[`${l.n}-${u}`]?.o).length, q = Object.values(p.quiz?.[l.n] || {}), first = q.filter((x) => x.first).length, answered = q.length
    const filled = l.tools.filter((_, i) => Object.values(p.fill?.[`${l.n}-${i}`] || {}).some((x) => String(x).trim())).length, sent = !!p.sent?.[l.n]
    return { n: l.n, done, opened, units: UNITS.length, pct: Math.round((done / UNITS.length) * 100), answered, questions: qn(l), score: answered && answered >= qn(l) ? Math.round((first / qn(l)) * 100) : null, tools: filled, toolsAll: l.tools.length, sent, used: filled > 0 || sent || p.sim?.[l.n] !== undefined, complete: done === UNITS.length && answered >= qn(l) }
  })
  const of = (f, t) => (t ? Math.round((f / t) * 100) : 0), sum = (k) => ch.reduce((a, c) => a + c[k], 0)
  return { chapters: ch, learned: of(sum('done'), ch.length * UNITS.length), understood: of(ch.filter((c) => c.score !== null && c.score >= 60).length, ch.length), applied: of(ch.filter((c) => c.tools > 0 || c.sent).length, ch.length), complete: ch.length > 0 && ch.every((c) => c.complete && c.sent), last: p.last || null }
}
/** Minutes of real activity (the page is open and used), kept per chapter and device, so two devices add up and never overwrite */
export const minutesOf = (progress, n = null) => Math.round(Object.entries(progress?.time || {}).reduce((a, [k, v]) => (n === null || k.startsWith(`${n}-`) ? a + (+v || 0) : a), 0) / 60)
/** The day in Israel, as 2026-12-31 */
/** What a phone may tell, each one by the student's own choice. Without a choice: all of them, once notifications were turned on */
export const TELL = [['learn', 'הזמן שקבעתי ללמוד'], ['reply', 'תשובה או הודעה מהמנטור'], ['open', 'פרק חדש שנפתח לי']]
export const tells = (remind, k) => (Array.isArray(remind?.tell) ? remind.tell.includes(k) : true)
/** Is it time for this student's reminder? Only on a day that was chosen, from the chosen time and for two hours after it, once a day, and not when they already learned today */
export function remindNow({ remind, days, pushed }, now = Date.now()) {
  if (!remind?.days?.length || !tells(remind, 'learn')) return false
  const day = dayOf(now), hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(now)), min = (x) => +x.slice(0, 2) * 60 + +x.slice(3), gap = min(hm) - min(remind.at || '20:00')
  return remind.days.includes(new Date(`${day}T12:00:00Z`).getUTCDay()) && gap >= 0 && gap < 120 && !days?.[day] && pushed?.day !== day
}
export const dayOf = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(t))
const shift = (day, by) => new Date(Date.parse(`${day}T12:00:00Z`) + by * 86400e3).toISOString().slice(0, 10)
/** Days of learning in a row. Today does not break it before it is over, and one day off after at least six is allowed: people have a life */
export function streakOf(days, today = dayOf()) {
  const d = days || {}; let at = d[today] ? today : shift(today, -1), n = 0, run = 0, free = 1
  for (let i = 0; i < 400; i++) { if (d[at]) { n++; run++; if (run >= 6) free = 1 } else if (free && n && d[shift(at, -1)]) { free = 0; run = 0 } else break; at = shift(at, -1) }
  return n
}
/** How far the learning got. A level in the programme and never a licence. Each one says what is still missing for the next */
export const RANKS = ['מתחילים', 'לומדים', 'מתרגלים', 'מתקדמים', 'יזמים בהכשרה']
export function rankOf(course, progress, modules) {
  const p = progress || {}, sum = summary(course, p, modules), full = sum.chapters.filter((c) => c.complete).length, tools = sum.chapters.reduce((a, c) => a + c.tools, 0), deal = Object.values(p.deal || {}).filter((d) => (d?.t || '').trim()).length, run = p.run?.best ? 1 : 0, N = sum.chapters.length, lv = (k, n, t) => { const x = levelOf(course, p, modules, k); return x.all >= n ? [[x.right, n, t]] : [] }
  const need = [[[full, 1, 'פרק אחד עד הסוף']], [[full, Math.min(3, N), 'שלושה פרקים'], [tools, 3, 'שלושה כלים'], ...lv(1, 12, '12 שאלות של מתחילים')], [[full, Math.min(6, N), 'שישה פרקים'], ...(course.run ? [[run, 1, 'סימולטור היזמות']] : []), ...lv(2, 14, '14 שאלות ברמה בינונית')], [[full, Math.min(10, N), 'עשרה פרקים'], [deal, 8, 'שמונה חלקים בתיק העסקה'], ...lv(3, 10, 'עשרה תרחישים של מתקדמים')]]
  let k = 0; while (k < need.length && need[k].every(([h, n]) => h >= n)) k++
  return { k, name: RANKS[k], next: RANKS[k + 1] || null, missing: (need[k] || []).filter(([h, n]) => h < n).map(([h, n, t]) => ({ t, have: h, need: n })) }
}
/** The ties between words that a student may see: both words are in chapters that are open */
export const webOf = (course, modules) => { const w = new Set(course.lessons.filter((l) => modules.includes(l.n)).flatMap((l) => l.terms.map((t) => t[0]))); return (course.web || []).filter(([a, b]) => w.has(a) && w.has(b)) }
/** Every word of the open chapters, how well it is known and what it is tied to. Reading gives "met"; only right answers in a review give more, and time or a mistake takes back */
export function conceptsOf(course, progress, modules, now = Date.now()) {
  const p = progress || {}, all = modules.flatMap((n) => { const l = course.lessons.find((x) => x.n === n); return (l?.terms || []).map(([w, d], i) => { const m = p.mem?.[`t-${n}-${i}`], met = !!p.units?.[`${n}-0`]?.d; return { key: `${n}-${i}`, n, w, d, ties: [], state: !m ? (met ? 'met' : 'new') : Date.parse(m.due) <= now || (m.miss > 0 && !m.box) ? 'back' : m.box >= 2 ? 'kept' : m.box === 1 ? 'used' : 'met' } }) }), at = new Map(all.map((x) => [x.w, x]))
  for (const [a, b, why] of course.web || []) { const x = at.get(a), y = at.get(b); if (x && y) { x.ties.push([y.key, why]); y.ties.push([x.key, why]) } }
  return all
}
export const chapterName = (n) => (n === 0 ? 'פתיחה' : n === 11 ? 'סיום' : `פרק ${n}`)
/** How many whole days since the last day of learning, or null */
export const awayOf = (days, today = dayOf()) => { const l = Object.keys(days || {}).filter((d) => d <= today).sort().at(-1); return l ? Math.round((Date.parse(today) - Date.parse(l)) / 86400e3) : null }
/** This week, from Sunday: [{ day, on, today, past }] */
export const weekOf = (days, today = dayOf()) => { const w = new Date(`${today}T12:00:00Z`).getUTCDay(); return Array.from({ length: 7 }, (_, i) => { const day = shift(today, i - w); return { day, on: !!days?.[day], today: i === w, past: i < w } }) }
/** Points: for doing, never for time or for opening a page. The same work is counted once */
/** On what the points were given: [[what, how many points]]. The same work is never counted twice, because everything is counted again from what was done */
export function pointsBy(progress) {
  const p = progress || {}, sum = (o, f) => Object.values(o || {}).reduce((a, x) => a + f(x), 0), text = (x) => (String(x?.t ?? '').trim() ? 1 : 0)
  return [['חלקים בשיעורים', sum(p.units, (u) => (u.d ? 10 : 0))], ['תרגול ברמות', sum(p.bank, (x) => ptsOf(x.lv || 1, x))], ['מבחנים', sum(p.quiz, (q) => sum(q, (x) => (x.first ? 10 : 3)))], ['משחקים ומקרים', sum(p.play, (x) => 2 * x.r) + Object.keys(p.case || {}).length * 2], ['כלי עבודה', sum(p.fill, (f) => (Object.values(f).some((x) => String(x).trim()) ? 5 : 0))], ['תיק עסקה', sum(p.deal, (x) => 10 * text(x))], ['משימות שהוגשו', Object.keys(p.sent || {}).length * 20], ['סימולטור', p.run?.best ? 40 : 0], ['משא ומתן', p.talk?.best ? 40 : 0], ['בדיקת מגרש', sum(p.probe, (x) => (x.best ? 20 : 0))], ['תקציב', sum(p.budget, (x) => (x.best ? 30 : 0))], ['זיכרון', sum(p.mem, (m) => (m.n > 1 && m.ok ? 2 : 0))]].filter((x) => x[1] > 0)
}
export const pointsOf = (progress) => pointsBy(progress).reduce((a, x) => a + x[1], 0)
/** What to do now, the most useful first. Only from what the student really did */
export function adviceOf(course, progress, modules, due = 0) {
  const p = progress || {}, sum = summary(course, p, modules), of = (n) => course.lessons.find((l) => l.n === n), out = []
  if (due) out.push({ k: 'review', icon: 'review', title: 'מרעננים את הזיכרון', text: due === 1 ? 'פריט אחד חוזר היום' : `${due} שאלות ומילים חוזרות היום`, href: '#/review' })
  const weak = sum.chapters.find((c) => c.score !== null && c.score < 60); if (weak) out.push({ k: 'weak', icon: 'learn', title: 'חוזרים על פרק אחד', text: `${of(weak.n).title}: במבחן היה קשה`, href: `#/c/${weak.n}/0` })
  const task = sum.chapters.find((c) => c.done > 0 && !c.sent && of(c.n).home); if (task) out.push({ k: 'task', icon: 'field', title: 'משימה פתוחה', text: of(task.n).home, href: `#/c/${task.n}/3` })
  const deal = DEAL.find(([n]) => p.units?.[`${n}-0`]?.d && modules.includes(n) && !(p.deal?.[n]?.t || '').trim()); if (deal) out.push({ k: 'deal', icon: 'deal', title: 'ממשיכים את תיק העסקה', text: `החלק הבא: ${deal[1]}`, href: '#/deal' })
  return out.slice(0, 3)
}
/* The home page has one thing to press (go on learning) and one list under it. Whatever wants to be on the home page asks for a line in this list, and there are three lines at most */
export function todayOf({ course, progress, due = 0, order, sum, tools }) {
  const learned = sum.chapters.some((c) => c.done > 0), full = sum.chapters.filter((c) => c.complete).length, out = []
  if (learned) out.push({ k: 'practice', icon: 'review', title: 'אימון של שלוש דקות', text: due === 0 ? 'סיבוב מילים מהפרקים שלמדתם' : due === 1 ? 'דבר אחד חוזר היום, רגע לפני ששוכחים' : `${due} דברים חוזרים היום, רגע לפני ששוכחים`, href: '#/review' })
  if (tools && course.run && full >= 2 && !progress.run?.best) out.push({ k: 'sim', icon: 'sim', title: progress.run?.now ? 'ממשיכים את הפרויקט בסימולטור' : 'מוכנים לפרויקט ראשון?', text: `${course.run.steps.length} החלטות, מהטלפון הראשון ועד המפתח`, href: '#/sim' })
  return [...out, ...adviceOf(course, progress, order, 0)].slice(0, 3)
}
/** Milestones: each is something that was done, never time that was spent */
/** The nearest goal: the one with most of the way behind it, and the first of them when equal. The same one on every screen */
export const goalOf = (list) => list.filter((m) => !m.done).sort((a, b) => b.have / b.need - a.have / a.need)[0]
export function milestonesOf(course, progress, modules) {
  const p = progress || {}, sum = summary(course, p, modules), full = sum.chapters.filter((c) => c.complete).length, N = sum.chapters.length, passed = sum.chapters.filter((c) => c.score !== null && c.score >= 60).length, tools = sum.chapters.reduce((a, c) => a + c.tools, 0), sent = sum.chapters.filter((c) => c.sent).length, deals = Object.values(p.deal || {}).filter((d) => (d?.t || '').trim()).length, kept = Object.values(p.mem || {}).filter((m) => m.n > 1 && m.ok).length
  return [['קומה ראשונה', 'מסיימים פרק אחד', full, 1], ['עוברים מבחן', 'ציון 60 ומעלה', passed, 1], ['כלי ראשון ביד', 'ממלאים כלי עבודה', tools, 1], ['יצאתם לשטח', 'מגישים משימה', sent, 1], ['תיק נפתח', 'שלושה חלקים בתיק העסקה', deals, 3], ['זיכרון חזק', '20 חזרות נכונות', kept, 20], ['לומדים במשחק', '10 משחקים קצרים', Object.keys(p.play || {}).filter((k) => modules.includes(+k.split('-')[0])).length, 10], ['חצי בניין', `${Math.ceil(N / 2)} פרקים`, full, Math.ceil(N / 2)], ['ארגז מלא', '15 כלים מולאו', tools, 15], ['הבניין עומד', 'כל הפרקים', full, N], ...((course.bank || []).length ? [['שפת המקצוע', '20 שאלות של מתחילים', levelOf(course, p, modules, 1).right, 20], ['פותרים מקרים', '20 שאלות ברמה בינונית', levelOf(course, p, modules, 2).right, 20], ['שיקול דעת', 'עשרה תרחישים של מתקדמים', levelOf(course, p, modules, 3).right, 10], ['ידע שנשאר', '15 תשובות נכונות גם ביום אחר', [1, 2, 3].reduce((a, k) => a + levelOf(course, p, modules, k).sure, 0), 15], ['מסע שלם', 'כל המשימות של חלק אחד', questsOf(course, p, modules).filter((q) => q.done).length, 1]] : []), ...(course.talk && modules.includes(course.talk.ch) ? [['ליד השולחן', '80 נקודות במשא ומתן', p.talk?.best ? talkOf(course.talk, p.talk.best).score : 0, 80]] : [])]
    .filter(([, , , need]) => need > 0).map(([title, text, have, need]) => ({ title, text, have: Math.min(have, need), need, done: have >= need }))
}
/** What was written on this device and maybe did not arrive, against what the server has now (another device may have been used since).
    A text is never lost: when both sides wrote something different, both stay */
export function reconcile(server, patch, sameBase) {
  if (sameBase) return patch
  const out = {}, two = (a, b) => { const x = String(a ?? ''), y = String(b ?? ''); return !y.trim() || x.includes(y) ? undefined : !x.trim() || y.includes(x) ? y : `${x}\n\n(נכתב במכשיר אחר)\n${y}` }
  for (const [k, v] of Object.entries(patch || {})) {
    if (['last', 'pos', 'look', 'remind', 'sim', 'goal'].includes(k)) continue
    if (k === 'units') { out.units = v; continue }
    if (k === 'time') { const t = Object.fromEntries(Object.entries(v).filter(([i, x]) => x > (server?.time?.[i] || 0))); if (Object.keys(t).length) out.time = t; continue }
    for (const [i, w] of Object.entries(v || {})) {
      const s = server?.[k]?.[i]; let r
      if (w && typeof w === 'object' && !Array.isArray(w)) { r = {}; for (const [j, x] of Object.entries(w)) { const y = typeof x === 'string' && j !== 'go' ? two(s?.[j], x) : s?.[j] === undefined ? x : undefined; if (y !== undefined) r[j] = y } if (!Object.keys(r).length) r = undefined } else r = s === undefined ? w : undefined
      if (r !== undefined) (out[k] ||= {})[i] = r
    }
  }
  return out
}
export const SKILL = ['טרם נלמד', 'נלמד', 'תורגל', 'הושלם']
/** What the student can already do. Opening a lesson gives nothing: 1 = the lesson was finished, 2 = also practised, 3 = also passed the test and handed in the task */
export function skillsOf(course, progress = {}, modules = null) { return summary(course, progress, modules).chapters.map((c) => { const l = course.lessons.find((x) => x.n === c.n), learned = !!progress?.units?.[`${c.n}-0`]?.d, practised = learned && (c.used || progress?.case?.[c.n] !== undefined); return { n: c.n, title: l.title, aims: l.aims || [], level: practised && c.score !== null && c.score >= 60 && c.sent ? 3 : practised ? 2 : learned ? 1 : 0, weak: c.score !== null && c.score < 60 } }) }
/** The summary a student sends to themselves on WhatsApp: made from this chapter only */
export function lessonText(course, l, next) {
  return [`*סיימתם: ${l.title}*`, course.name || course.title, '', '*מה למדנו*', ...l.ideas.slice(0, 5).map(([h], i) => `${i + 1}. ${h}`), '', ...(l.tools[0] ? [`*הכלי שקיבלתם:* ${l.tools[0].title}`, ''] : []), '*המשימה שלכם*', l.home, '', `*לזכור:* ${l.take}`, ...(next ? ['', `*בפרק הבא:* ${next.title}. ${next.goal}`] : []), '', 'קבוצת קורקוס, Kurkoos Academy'].join('\n')
}
/** the next unit: where they stopped, or the first one that is not done */
export function nextUnit(course, progress, modules) {
  const open = course.tracks.flatMap((t) => t.ch).filter((n) => modules.includes(n)), left = open.flatMap((n) => UNITS.map((_, u) => `${n}-${u}`)).filter((k) => !progress?.units?.[k]?.d)
  return left.includes(progress?.last) ? progress.last : left[0] || null
}
export const EMAIL = /^[^\s@"'<>()]{1,64}@[^\s@"'<>()]{1,180}\.[^\s@"'<>().]{2,24}$/
export function passwordProblem(p, email = '') {
  const s = String(p ?? ''), low = s.toLowerCase()
  if (s.length < 10) return 'הסיסמה צריכה לפחות 10 תווים'
  if (s.length > 200) return 'הסיסמה ארוכה מדי'
  if (new Set(low).size < 5 || /^(0123456789|1234567890|qwertyuiop)/.test(low) || /(password|kurkoos|סיסמה)/.test(low) || (email && low.includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3)) return 'הסיסמה קלה לניחוש. נסו משפט קצר שרק אתם מכירים'
  return ''
}
/* ---------- memory: what was learned comes back, sooner when it was hard ---------- */
export const GAPS = [1, 3, 7, 14, 30, 60]
/** After an answer. Right: the next gap is longer. Wrong: two steps back, and again tomorrow */
export function remember(old, ok, now = Date.now()) { const box = ok ? Math.min((old?.box ?? -1) + 1, GAPS.length - 1) : Math.max(0, (old?.box ?? 0) - 2); return { box, due: new Date(now + (ok ? GAPS[box] : 1) * 86400e3).toISOString(), ok, n: Math.min((old?.n || 0) + 1, 999), miss: Math.min((old?.miss || 0) + (ok ? 0 : 1), 999) } }
/** Items to go over: `q-<chapter>-<question>` or `t-<chapter>-<term>`. With `before`, the warm-up of a new chapter: only earlier chapters, the hard ones first */
export function dueItems(course, progress, modules, { now = Date.now(), before = null, limit = 10 } = {}) {
  const order = course.tracks.flatMap((t) => t.ch), at = before === null ? Infinity : order.indexOf(before), out = []
  for (const [k, m] of Object.entries(progress?.mem || {})) {
    const [kind, a, b] = k.split('-'), n = +a, i = +b, l = course.lessons.find((x) => x.n === n), item = kind === 'q' ? l?.quiz?.[i] : l?.terms?.[i]; if (!item || !modules.includes(n) || order.indexOf(n) >= at) continue
    if (before === null ? Date.parse(m.due) > now : kind !== 'q') continue
    out.push({ k, n, title: l.title, miss: m.miss, due: m.due, ...(kind === 'q' ? { q: item[0], a: item[1] } : { term: item[0], means: item[1] }) })
  }
  return out.sort((x, y) => (before === null ? 0 : y.miss - x.miss) || x.due.localeCompare(y.due) || x.k.localeCompare(y.k)).slice(0, limit)
}
/** A parcel (gush and helka) as the student may have written it in the text, so nobody types it twice */
export function parcelIn(text) { const m = /גוש\D{0,6}(\d{1,6})\D{0,14}חלקה\D{0,6}(\d{1,5})/.exec(String(text || '')); return m ? { g: m[1], h: m[2] } : null }
/* one deal that grows with the chapters: number of the chapter, the name of the part, what to write */
export const DEAL = [[1, 'המקום', 'כתובת, ולמה המקום הזה מעניין'], [2, 'המספרים', 'הכנסות, עלויות, רווח ביום רגיל וביום רע, ומאיפה כל מספר'], [3, 'המשא ומתן', 'שלושת המספרים, מה חשוב לצד השני, ומה סוכם'], [4, 'הזכויות', 'מי הבעלים, חובות, הערות, ומה פתוח מול עורך הדין'], [5, 'הכסף', 'כמה הון, כמה מימון, ומה קורה בעיכוב'], [6, 'התכנון', 'מה מותר לבנות, לפי איזה מסמך, וכמה זמן זה לוקח'], [7, 'התזרים', 'החודש הכי קשה, ואיך סוגרים אותו'], [8, 'הביצוע', 'מי בונה, מי מפקח, ומה בודקים לפני שמכסים'], [9, 'המכירה', 'למי מוכרים, באיזה מחיר, ולפי אילו מכירות'], [10, 'הסיום', 'מסירה, לקחים והצעד הבא'], [11, 'ההמלצה', 'ממשיכים או עוצרים, שלוש סיבות, ומה היה משנה את דעתי']]
/** How the course works for everyone: where they stop and which questions are hard. Only what was really recorded */
export function statsOf(course, people) {
  const rows = course.lessons.map((l) => { const p = people.filter((s) => s.modules.includes(l.n)), started = p.filter((s) => Object.keys(s.progress?.units || {}).some((k) => k.startsWith(`${l.n}-`))), sums = p.map((s) => summary(course, s.progress, [l.n]).chapters[0]), score = sums.filter((x) => x.score !== null).map((x) => x.score), hard = l.quiz.map(([q], i) => { const a = p.map((s) => s.progress?.quiz?.[l.n]?.[i]).filter(Boolean); return { q, asked: a.length, wrong: a.filter((x) => !x.first).length } }).filter((x) => x.asked >= 3 && x.wrong / x.asked >= 0.5)
    return { n: l.n, title: l.title, given: p.length, started: started.length, finished: sums.filter((x) => x.complete).length, sent: sums.filter((x) => x.sent).length, tools: sums.filter((x) => x.tools > 0).length, minutes: started.length ? Math.round(started.reduce((a, s) => a + minutesOf(s.progress, l.n), 0) / started.length) : null, stop: UNITS.map(([t], u) => [t, p.filter((s) => { const x = s.progress?.units || {}; return x[`${l.n}-${u}`]?.o && !x[`${l.n}-${u}`]?.d && !UNITS.some((_, k) => k > u && x[`${l.n}-${k}`]?.o) }).length]).filter(([, c]) => c), score: score.length ? Math.round(score.reduce((a, b) => a + b, 0) / score.length) : null, stuck: started.length - sums.filter((x) => x.complete).length, hard } })
  const mem = people.flatMap((s) => Object.values(s.progress?.mem || {})).filter((m) => m.n > 1)
  return { rows, memory: mem.length ? Math.round((mem.filter((m) => m.ok).length / mem.length) * 100) : null, reviews: mem.length }
}
/* ---------- live tools: the sums ---------- */
const r2 = (x) => Math.round(x * 100) / 100
export const zeroOf = (v) => { const cost = v.land + v.build + v.rest, good = v.sale - cost, bad = v.sale * (1 - v.drop / 100) - v.land - v.build * (1 + v.rise / 100) - v.rest; return { good: r2(good), bad: r2(bad), pct: cost > 0 ? Math.round((good / cost) * 100) : 0, land: r2(Math.max(0, v.sale / 1.15 - v.build - v.rest)) } }
export function cashOf(rows, late = 0) {
  const inn = rows.map(() => 0); rows.forEach((r, i) => { inn[i === 0 ? 0 : Math.min(rows.length - 1, i + late)] += +r[0] || 0 })
  let have = 0; const line = rows.map((r, i) => { have += inn[i] - (+r[1] || 0); return r2(have) }), low = Math.min(0, ...line)
  return { line, low, at: low < 0 ? line.indexOf(low) : -1 }
}
/** sales: [price in millions, square metres] */
export function compsOf(sales, size, ask) { const ok = sales.filter((s) => +s[0] > 0 && +s[1] > 0), per = ok.map((s) => (s[0] * 1e6) / s[1]); if (!ok.length || !(size > 0)) return null; const mid = per.reduce((a, b) => a + b, 0) / per.length, k = (x) => r2((x * size) / 1e6); return { per: Math.round(mid), low: k(Math.min(...per)), high: k(Math.max(...per)), value: k(mid), gap: ask > 0 ? Math.round(((ask * 1e6) / (mid * size) - 1) * 100) : null } }
export function loanOf(v) { const equity = v.cost - v.loan, interest = (m) => (v.loan * v.rate * m) / 1200, sum = (value, m) => { const p = value - v.cost - interest(m); return { profit: r2(p), roe: equity > 0 ? Math.round((p / equity) * 100) : null } }; return { equity: r2(equity), ltv: v.value > 0 ? Math.round((v.loan / v.value) * 100) : 0, good: sum(v.value, v.months), bad: sum(v.value * (1 - v.drop / 100), v.months + v.delay), alone: v.cost > 0 ? Math.round(((v.value - v.cost) / v.cost) * 100) : 0 } }
export const cutOf = (price, profit, pct) => { const cut = (price * pct) / 100; return { cut: r2(cut), left: r2(profit - cut), eaten: profit > 0 ? Math.round((cut / profit) * 100) : 0 } }
