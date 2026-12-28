import { cleanCourse } from '../academy/core.js'
/* מרכז הידע (/admin?tab=library): כללים משותפים לשרת, למסך ולעמוד השיתוף. בדיקות: scripts/library-tests.mjs */
export const FOLDERS = [['course', 'קורסים והדרכה'], ['company', 'מסמכי חברה'], ['projects', 'פרויקטים'], ['marketing', 'שיווק'], ['other', 'אחר']]
/* the tabs of the screen. The documents of the course are shown in two: what a student may hold, and what is for the teacher only.
   It follows the "internal" mark of the document, so nothing has to be moved and one mark decides both */
export const GROUPS = [['course', 'הקורס'], ['student', 'לסטודנט'], ['teacher', 'למנחה בלבד'], ...FOLDERS.slice(1)]
export const groupOf = (i) => (i.folder !== 'course' || i.kind === 'course' ? i.folder : i.internal ? 'teacher' : 'student')
/** Where a file goes when it is uploaded from a tab */
export const placeOf = (tab) => (tab === 'student' || tab === 'course' ? { folder: 'course', internal: false } : tab === 'teacher' ? { folder: 'course', internal: true } : { folder: FOLDERS.some((f) => f[0] === tab) ? tab : 'other' })
export const folderLabel = (k) => (FOLDERS.find((f) => f[0] === k) || FOLDERS.at(-1))[1]
/* סוג לפי הסיומת, ולא לפי מה שהדפדפן אומר. html ו-svg לא מתקבלים: הם יכולים להריץ קוד */
const TYPES = {
  pdf: ['pdf', 'application/pdf', 'PDF'], docx: ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word'], xlsx: ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel'],
  pptx: ['file', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint'], png: ['image', 'image/png', 'תמונה'], jpg: ['image', 'image/jpeg', 'תמונה'], jpeg: ['image', 'image/jpeg', 'תמונה'], webp: ['image', 'image/webp', 'תמונה'],
  txt: ['text', 'text/plain; charset=utf-8', 'טקסט'], csv: ['text', 'text/csv; charset=utf-8', 'טבלה'], mp4: ['video', 'video/mp4', 'וידאו'], course: ['course', 'application/json', 'קורס'],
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
  if (c) out.unshift({ name: 'course.course', title: c.name || c.title, folder: 'course', internal: true, course: c })
  if (!out.length) throw new Error('הערכה ריקה')
  return out
}
