import { cleanCourse } from '../academy/core.js'
import { isVoice } from '../academy/voice.js'
/* מרכז הידע (/admin?tab=library): כללים משותפים לשרת, למסך ולעמוד השיתוף. בדיקות: scripts/library-tests.mjs */
export const FOLDERS = [['course', 'קורסים והדרכה'], ['company', 'מסמכי חברה'], ['projects', 'פרויקטים'], ['marketing', 'שיווק'], ['other', 'אחר']]
/* the tabs of the screen. The documents of the course are shown in two: what a student may hold, and what is for the teacher only.
   It follows the "internal" mark of the document, so nothing has to be moved and one mark decides both */
export const GROUPS = [['course', 'הקורס'], ['student', 'לסטודנט'], ['teacher', 'למנחה בלבד'], ...FOLDERS.slice(1)]
/* the recordings of the lessons have a closed place of their own: they are not documents, for the office or for a student */
export const groupOf = (i) => (isVoice(i) ? 'voice' : i.folder !== 'course' || i.kind === 'course' ? i.folder : i.internal ? 'teacher' : 'student')
/** Where a file goes when it is uploaded from a tab */
export const placeOf = (tab) => (tab === 'student' || tab === 'course' ? { folder: 'course', internal: false } : tab === 'teacher' ? { folder: 'course', internal: true } : { folder: FOLDERS.some((f) => f[0] === tab) ? tab : 'other' })
/** What moving a document to a tab changes in it */
export const moveTo = (tab, title = '') => {
  if (tab !== 'student' && tab !== 'teacher') return { folder: tab }
  /* the name says who it is for, so it follows */
  const t = String(title), next = tab === 'teacher' ? t.replace(/^לסטודנט(?=\s*[:,-])/, 'למנחה') : t.replace(/^למנחה( בלבד)?(?=\s*[:,-])/, 'לסטודנט')
  return { folder: 'course', internal: tab === 'teacher', ...(next !== t ? { title: next } : {}) }
}
/* the name on the cover, without "לסטודנט:" or "למנחה:", which the band of the cover says already */
export const shortTitle = (i) => { const t = String(i.title || ''); return groupOf(i) === 'student' ? t.replace(/^לסטודנט\s*[:,-]\s*/, '') : groupOf(i) === 'teacher' ? t.replace(/^למנחה( בלבד)?\s*[:,-]\s*/, '') : t }
/* ---------- shelves: what a document is for ---------- decided by its kind and its name, so nothing has to be filled in; a person may choose another (shelf).
   [key, name, what it is for, how it is laid out: book (standing), wide (a sheet on its side), slab (a lying card), line] */
export const SHELVES = [['study', 'חומרי לימוד', 'לקרוא, להבין ולחזור לזה', 'book'], ['guide', 'מדריכים', 'להעמיק ולראות איך עושים', 'book'], ['work', 'תרגול וקובצי עבודה', 'למלא ולעבוד איתם', 'slab'], ['sheet', 'גיליונות חישוב', 'לחשב עם המספרים שלכם', 'wide'], ['exam', 'מבחנים', 'לבדוק מה נשאר', 'slab'], ['teach', 'העברת המפגש', 'מה עושים בכיתה, ואיך', 'line'], ['deck', 'מצגות', 'להציג על המסך', 'wide'], ['doc', 'מסמכים', 'כל השאר', 'line']]
export const shelfInfo = (k) => SHELVES.find((s) => s[0] === k) || SHELVES.at(-1)
export const shelfOf = (i) => {
  if (SHELVES.some((s) => s[0] === i.shelf)) return i.shelf
  const t = String(i.title || ''); if (i.kind === 'xlsx') return 'sheet'; if (i.ext === 'pptx' || /מצגת/.test(t)) return 'deck'
  return /מבחן|בוחן|תשובות/.test(t) ? 'exam' : /מהלך|משחק/.test(t) ? 'teach' : /סילבוס|חוברת|מילון|מושגים|סיכום/.test(t) ? 'study' : /מדריך/.test(t) ? 'guide' : /ארגז|תיק|צ'?קליסט|תבנית|טופס|תרגיל|דף עבודה/.test(t) ? 'work' : i.folder === 'course' ? 'study' : 'doc'
}
/* what it is for, in one plain sentence. The office's own words always win; a document of the course that has none gets these, by its name. Anything else stays without a sentence rather than with a guess */
const SAYS = [[/סילבוס/, 'מה לומדים בכל מפגש, ולמה. קוראים לפני שמתחילים'], [/ארגז כלים/, 'כל הדפים שממלאים בדרך לעסקה, במקום אחד. מדפיסים וממלאים'], [/תשובות/, 'התשובות הנכונות לדפי המבחן, לבדיקה אחרי המפגש'], [/מדריך למנחה.*לעריכה/, 'אותו מדריך בקובץ Word, למי שרוצה לשנות ולהתאים'], [/מדריך מלא/, 'הסבר רחב על כל נושא, למי שמתכונן למפגש ורוצה רקע'], [/מדריך למנחה/, 'שלושה עמודים לכל שיעור: מה אומרים, מה עושים ועל מה מדברים'],
  [/חוברת לימוד/, 'כל המפגשים במקום אחד: סיפור, רעיונות, מילים ותרגול'], [/מילון/, 'מילים של אנשי מקצוע, בהסבר פשוט'], [/תיק העסקה/, 'עסקה אחת, דף לכל שלב, והחלטה בסוף כל דף'], [/דפי מבחן/, 'דף קצר לכל מפגש, כדי לראות מה נשאר'], [/מהלך מפגש/, 'דף אחד לכל מפגש: מה אומרים, מה מראים וכמה זמן'], [/משחקי כיתה/, 'משחקים קצרים להדפסה, לפתיחה או לסיום של מפגש'], [/דוח אפס.*ריק/, 'ממלאים את התאים הצהובים, והשאר מחושב לבד'], [/דוח אפס.*דוגמה/, 'דוח מלא של פרויקט בדוי, כדי לראות איך זה נראה בסוף']]
export const descOf = (i) => (isVoice(i) ? '' : String(i.desc || '').trim() || (i.folder === 'course' && i.kind !== 'course' ? (SAYS.find(([r]) => r.test(String(i.title || ''))) || [0, ''])[1] : ''))
/* words that help to find a document. Up to six, short, each one once */
export const cleanTags = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map((x) => cleanTitle(x, 24)).filter(Boolean))].slice(0, 6)
/** a word inside a document: [{ page, a, m, z }], the text around it, up to sixty. Quotes and vowels do not count, and a space may be any space */
export function hitsIn(pages, q) {
  const esc = q.trim().replace(/["'״׳\u0591-\u05c7]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); if (esc.length < 2) return []
  const re = new RegExp([...esc.replace(/\s+/g, ' ').matchAll(/\\?./gsu)].map(([c]) => (c === ' ' ? '\\s+' : c)).join('["\'״׳\\u0591-\\u05c7]*'), 'gi'), out = []
  pages.forEach((t, i) => { for (const m of t.matchAll(re)) { if (out.length >= 60) return; const a = t.slice(Math.max(0, m.index - 34), m.index), e = m.index + m[0].length; out.push({ page: i + 1, a: `${m.index > 34 ? '…' : ''}${a.replace(/^\S*\s/, m.index > 34 ? '' : '$&')}`, m: m[0], z: `${t.slice(e, e + 46)}${e + 46 < t.length ? '…' : ''}` }) } })
  return out
}
export const isFresh = (i, now = Date.now()) => now - Date.parse(i.updated || i.uploaded || 0) < 14 * 86400e3
const HE = { xlsx: 'אקסל טבלה גיליון', docx: 'וורד מסמך', pdf: 'פידיאף פי די אף', pptx: 'פאוורפוינט מצגת שקפים', mp4: 'סרטון וידאו' }
/** Every word of the search has to be somewhere: the name, the description, the shelf, the type, the chapter */
export const matches = (i, q, more = '') => { const all = [i.title, i.name, descOf(i), ...(i.tags || []), i.must === true ? 'חובה' : i.must === false ? 'רשות' : '', i.cat, shelfInfo(shelfOf(i))[1], typeOf(`a.${i.ext}`)?.label, HE[i.ext], more].join(' ').toLowerCase().replace(/["'״׳]/g, ''); return String(q || '').toLowerCase().replace(/["'״׳]/g, '').split(/\s+/).filter(Boolean).every((w) => all.includes(w)) }
/* ---------- order ---------- a new document comes first. One that was dragged keeps its own place, half way between its new neighbours, so one row is written */
export const posOf = (i) => (Number.isFinite(i.pos) ? i.pos : -Date.parse(i.uploaded) || 0)
export const byPos = (a, b) => posOf(a) - posOf(b) || (a.id < b.id ? -1 : 1)
/** The place of `id` when it is put before `before` (null: at the end) in this list */
export function placeBefore(list, id, before) {
  const l = list.filter((i) => i.id !== id), at = before ? l.findIndex((i) => i.id === before) : l.length; if (at < 0) return null
  const a = l[at - 1], b = l[at]; return a && b ? (posOf(a) + posOf(b)) / 2 : b ? posOf(b) - 1000 : a ? posOf(a) + 1000 : 0
}
/* ---------- covers ---------- the first page of the document itself. A person may choose a picture and a colour; one without a first page gets a picture by its name */
export const ART = ['learn', 'map', 'works', 'say', 'owner', 'check', 'key', 'team', 'calendar', 'profit', 'steps', 'plot', 'crane', 'sign', 'bank', 'shield', 'eyes', 'price', 'safe', 'buyer']
export const HUES = ['teal', 'navy', 'green', 'gold', 'red']
const BY_NAME = [[/תשובות/, 'key'], [/מבחן|בוחן/, 'check'], [/מילון|מושגים/, 'say'], [/תיק/, 'owner'], [/משחק/, 'team'], [/מהלך|לוח|יומן/, 'calendar'], [/סילבוס|תוכנית|מפה|מפת/, 'map'], [/ארגז|כלים|צ'?קליסט/, 'works'], [/דוח אפס|תזרים|תקציב|כדאיות/, 'profit'], [/חוברת|שיעור/, 'steps'], [/מדריך|הדרכה/, 'learn'], [/חוזה|הסכם|משפט/, 'sign'], [/בנק|מימון/, 'bank'], [/ביטוח|אבטחה/, 'shield'], [/פיקוח|בטיחות/, 'safe'], [/מגרש|קרקע/, 'plot'], [/מכירה|שיווק/, 'buyer'], [/היתר|תב"ע|שרטוט/, 'eyes']]
export function coverOf(i) {
  const n = [...String(i.title || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), g = groupOf(i)
  return { art: ART.includes(i.art) ? i.art : i.thumb ? 'page' : (BY_NAME.find(([r]) => r.test(i.title || '')) || [0, ART[n % ART.length]])[1], hue: HUES.includes(i.hue) ? i.hue : g === 'teacher' ? 'red' : g === 'student' ? ['teal', 'green', 'navy', 'gold'][n % 4] : HUES[n % HUES.length] }
}
/* ---------- the same file twice ---------- */
export const HASH = /^[0-9a-f]{64}$/
/** The copies to put away: one of every group stays, first the one that is in use (given to students, shared), then the oldest */
export function copiesOf(items) {
  const g = new Map(); for (const i of items) { if (i.trashed || i.archived || i.pending || i.kind === 'course') continue; const k = HASH.test(i.hash || '') ? i.hash : `${i.ext}:${i.size}:${i.pages || 0}:${cleanTitle(i.title)}`; g.set(k, [...(g.get(k) || []), i]) }
  const use = (i) => (Number.isInteger(i.module) && !i.internal ? 2 : 0) + (i.share ? 1 : 0)
  return [...g.values()].flatMap((l) => (l.length < 2 ? [] : [...l].sort((a, b) => use(b) - use(a) || a.uploaded.localeCompare(b.uploaded)).slice(1)))
}
/** The document that a file with this name and type is a new version of */
export const twinOf = (items, { title, name, folder, internal }) => items.find((i) => !i.trashed && !i.pending && i.kind !== 'course' && i.ext === extOf(name) && cleanTitle(i.title) === cleanTitle(title) && groupOf(i) === groupOf({ folder: folder || 'other', internal: !!internal })) || null
export const folderLabel = (k) => (FOLDERS.find((f) => f[0] === k) || FOLDERS.at(-1))[1]
/* סוג לפי הסיומת, ולא לפי מה שהדפדפן אומר. html ו-svg לא מתקבלים: הם יכולים להריץ קוד */
const TYPES = {
  pdf: ['pdf', 'application/pdf', 'PDF'], docx: ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word'], xlsx: ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel'],
  pptx: ['file', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint'], png: ['image', 'image/png', 'תמונה'], jpg: ['image', 'image/jpeg', 'תמונה'], jpeg: ['image', 'image/jpeg', 'תמונה'], webp: ['image', 'image/webp', 'תמונה'],
  txt: ['text', 'text/plain; charset=utf-8', 'טקסט'], csv: ['text', 'text/csv; charset=utf-8', 'טבלה'], mp4: ['video', 'video/mp4', 'וידאו'], mp3: ['audio', 'audio/mpeg', 'הקלטה'], course: ['course', 'application/json', 'קורס'],
}
export const ACCEPT = Object.keys(TYPES).filter((k) => k !== 'course').map((k) => `.${k}`).join(',') + ',.kurkoos'
export const extOf = (name) => (/\.([a-z0-9]{2,8})$/i.exec(String(name || '')) || [])[1]?.toLowerCase() || ''
export function typeOf(name) { const t = Object.hasOwn(TYPES, extOf(name)) ? TYPES[extOf(name)] : null; return t && { kind: t[0], mime: t[1], label: t[2] } }
export const MAX_FILE = 25 * 1048576, MAX_INLINE = 3 * 1048576, MAX_ITEMS = 300, TRASH_DAYS = 30
export const cleanTitle = (v, n = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
export const titleFrom = (name) => cleanTitle(String(name || '').replace(/\.[a-z0-9]{2,8}$/i, '').replace(/^\d+[-_ ]+/, '').replace(/[-_]+/g, ' ')) || 'מסמך'
export const sizeText = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`)
export const CATS = ['חומר לימוד', 'מדריך מקצועי', 'קובץ עבודה', 'טבלת Excel', 'צ\'קליסט', 'תבנית', 'מצגת', 'מסמך משלים']
/** which chapter a document was given to: a number, -1 for every chapter, null for none */
export const moduleOf = (m) => (Number.isInteger(m) && m >= -1 && m < 1000 ? m : null)
const IL = { timeZone: 'Asia/Jerusalem' }
export const dateText = (iso) => (iso ? new Intl.DateTimeFormat('he-IL', { ...IL, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso)) : '')
export const timeText = (iso) => (iso ? new Intl.DateTimeFormat('he-IL', { ...IL, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '')
export const TOKEN = /^[A-Za-z0-9_-]{32}$/
export const shareLive = (s, now = Date.now()) => !!s?.token && (!s.until || Date.parse(s.until) > now)

/** The course kit, also when a phone added an ending of its own (kit.kurkoos.json, kit.kurkoos.txt) */
export const isKit = (name) => /\.kurkoos(\.(json|txt|bin))?$/i.test(String(name || '').trim())
/** One file with several documents and a course in it (.kurkoos) → [{ name, title, folder, internal, bytes }] */
const str = (v, n) => String(v ?? '').slice(0, n)
export function unpack(text) {
  let p; try { p = JSON.parse(text) } catch { throw new Error('קובץ הערכה פגום') }
  if (p?.app !== 'kurkoos-library') throw new Error('זה לא קובץ ערכה של מרכז הידע')
  const out = (Array.isArray(p.files) ? p.files : []).slice(0, 40).filter((f) => typeOf(f?.name) && typeof f.data === 'string').map((f) => ({ name: str(f.name, 160), title: cleanTitle(f.title), folder: f.folder, internal: !!f.internal, module: moduleOf(f.module), cat: str(f.cat, 40), desc: str(f.desc, 300), data: f.data }))
  const c = cleanCourse(p.course)
  if (c) out.unshift({ name: 'course.course', title: c.name || c.title, folder: 'course', internal: true, course: p.course }) /* as it is in the file: the server cleans it. A screen that was opened before an update does not know a new part of a course, and used to drop it without a word (2026-12-30) */
  if (!out.length) throw new Error('הערכה ריקה')
  return out
}
