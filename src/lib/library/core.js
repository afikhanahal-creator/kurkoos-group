/* מרכז הידע (/admin?tab=library): כללים משותפים לשרת, למסך ולעמוד השיתוף. בדיקות: scripts/library-tests.mjs */
export const FOLDERS = [['course', 'קורסים והדרכה'], ['company', 'מסמכי חברה'], ['projects', 'פרויקטים'], ['marketing', 'שיווק'], ['other', 'אחר']]
export const folderLabel = (k) => (FOLDERS.find((f) => f[0] === k) || FOLDERS.at(-1))[1]
/* סוג לפי הסיומת, ולא לפי מה שהדפדפן אומר. html ו-svg לא מתקבלים: הם יכולים להריץ קוד */
const TYPES = {
  pdf: ['pdf', 'application/pdf', 'PDF'], docx: ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word'], xlsx: ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel'],
  pptx: ['file', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint'], png: ['image', 'image/png', 'תמונה'], jpg: ['image', 'image/jpeg', 'תמונה'], jpeg: ['image', 'image/jpeg', 'תמונה'], webp: ['image', 'image/webp', 'תמונה'],
  txt: ['text', 'text/plain; charset=utf-8', 'טקסט'], csv: ['text', 'text/csv; charset=utf-8', 'טבלה'], mp4: ['video', 'video/mp4', 'וידאו'], course: ['course', 'application/json', 'קורס חי'],
}
export const ACCEPT = Object.keys(TYPES).filter((k) => k !== 'course').map((k) => `.${k}`).join(',') + ',.kurkoos'
export const extOf = (name) => (/\.([a-z0-9]{2,8})$/i.exec(String(name || '')) || [])[1]?.toLowerCase() || ''
export function typeOf(name) { const t = Object.hasOwn(TYPES, extOf(name)) ? TYPES[extOf(name)] : null; return t && { kind: t[0], mime: t[1], label: t[2] } }
export const MAX_FILE = 25 * 1048576, MAX_INLINE = 3 * 1048576, MAX_ITEMS = 300, TRASH_DAYS = 30
export const cleanTitle = (v, n = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
export const titleFrom = (name) => cleanTitle(String(name || '').replace(/\.[a-z0-9]{2,8}$/i, '').replace(/^\d+[-_ ]+/, '').replace(/[-_]+/g, ' ')) || 'מסמך'
export const sizeText = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`)
const IL = { timeZone: 'Asia/Jerusalem' }
export const dateText = (iso) => (iso ? new Intl.DateTimeFormat('he-IL', { ...IL, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso)) : '')
export const timeText = (iso) => (iso ? new Intl.DateTimeFormat('he-IL', { ...IL, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '')
export const TOKEN = /^[A-Za-z0-9_-]{32}$/
export const shareLive = (s, now = Date.now()) => !!s?.token && (!s.until || Date.parse(s.until) > now)

/* ---------- קורס ---------- */
const str = (v, n) => String(v ?? '').slice(0, n), list = (v, n, m) => (Array.isArray(v) ? v : []).slice(0, n).map((x) => str(x, m))
/** Only what the player knows, whatever was in the file. null when it is not a course */
export function cleanCourse(c) {
  if (!c || !Array.isArray(c.lessons) || !c.lessons.length) return null
  return { title: str(c.title, 120), sub: str(c.sub, 200), note: str(c.note, 600), lessons: c.lessons.slice(0, 40).map((l, i) => ({
    n: i + 1, title: str(l.title, 120), sub: str(l.sub, 200), goal: str(l.goal, 400), open: str(l.open, 900), ideas: (Array.isArray(l.ideas) ? l.ideas : []).slice(0, 8).map((x) => [str(x?.[0], 120), str(x?.[1], 1200)]),
    ex: str(l.ex, 1200), tool: { title: str(l.tool?.title, 120), items: list(l.tool?.items, 12, 200) }, do: str(l.do, 900), ask: list(l.ask, 8, 300), story: list(l.story, 6, 300), home: str(l.home, 600), take: str(l.take, 200), live: ['zero', 'cash'].includes(l.live) ? l.live : '' })) }
}
/** What a student gets: without the teacher's opening line, story prompts and notes */
export const forStudent = (c) => ({ ...c, lessons: c.lessons.map((l) => ({ ...l, open: '', story: [] })) })
export function stepsOf(l) {
  return [{ k: 'title', part: 0 }, l.open && { k: 'open', part: 1 }, ...l.ideas.map((x, i) => ({ k: 'idea', i, part: 1 })), l.ex && { k: 'ex', part: 1 }, l.live && { k: l.live, part: 2 }, l.tool.items.length && { k: 'tool', part: 2 }, l.do && { k: 'do', part: 2 },
    l.ask.length && { k: 'ask', part: 2 }, l.story.length && { k: 'story', part: 2 }, { k: 'end', part: 3 }].filter(Boolean)
}
export const PARTS = [['פתיחה', 10], ['הנושא', 15], ['תרגול', 15], ['סיכום', 5]]
/** One file with several documents and a course in it (.kurkoos) → [{ name, title, folder, internal, bytes }] */
export function unpack(text) {
  let p; try { p = JSON.parse(text) } catch { throw new Error('קובץ הערכה פגום') }
  if (p?.app !== 'kurkoos-library') throw new Error('זה לא קובץ ערכה של מרכז הידע')
  const out = (Array.isArray(p.files) ? p.files : []).slice(0, 40).filter((f) => typeOf(f?.name) && typeof f.data === 'string').map((f) => ({ name: str(f.name, 160), title: cleanTitle(f.title), folder: f.folder, internal: !!f.internal, data: f.data }))
  const c = cleanCourse(p.course)
  if (c) out.unshift({ name: 'course.course', title: c.title, folder: 'course', internal: true, course: c })
  if (!out.length) throw new Error('הערכה ריקה')
  return out
}
/* ---------- החשבונות החיים ---------- */
export const zeroOf = (v) => { const good = v.sale - v.land - v.build - v.rest, sale = v.sale * (1 - v.drop / 100), build = v.build * (1 + v.rise / 100); const r = (x) => Math.round(x * 100) / 100; return { good: r(good), bad: r(sale - v.land - build - v.rest), pct: v.land + v.build + v.rest > 0 ? Math.round((good / (v.land + v.build + v.rest)) * 100) : 0 } }
export function cashOf(rows, late = 0) {
  const inn = rows.map(() => 0); rows.forEach((r, i) => { const j = i === 0 ? 0 : Math.min(rows.length - 1, i + late); inn[j] += +r[0] || 0 })
  let have = 0; const line = rows.map((r, i) => { have += inn[i] - (+r[1] || 0); return Math.round(have * 100) / 100 }); const low = Math.min(0, ...line)
  return { line, low, at: low < 0 ? line.indexOf(low) : -1 }
}
