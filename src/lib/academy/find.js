/* One search for the whole academy: chapters, tools, words, documents, places and the student's own notes. It runs on what the student already holds, so nothing is asked of
   the server and nothing closed can be found. Hebrew: final letters and quote marks do not matter, one leading letter (ה, ב, ל, ו, ש, מ, כ) is forgiven, and so is one typing mistake */
const END = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
export const plain = (s) => String(s || '').toLowerCase().replace(/[\u0591-\u05c7"'׳״`]/g, '').replace(/[ךםןףץ]/g, (c) => END[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/* words people use for the same thing */
const SAME = [['טאבו', 'נסח', 'רישום'], ['מגרש', 'קרקע', 'חלקה'], ['בנק', 'מימון', 'הלוואה', 'משכנתא'], ['תוכנית', 'תבע'], ['היתר', 'רישוי', 'אישור'], ['עורך דין', 'משפטי', 'חוזה', 'הסכם'], ['כסף', 'תזרים', 'קופה'], ['סימולציה', 'סימולטור'], ['מפקח', 'פיקוח'], ['מתווך', 'תיווך'], ['שמאי', 'שומה']].map((g) => g.map(plain))
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)) }
const bare = (w) => (w.length > 3 && /^[הבלושמכ]/.test(w) ? w.slice(1) : w)
/* how well one word of the question sits in a text: 4 a whole word, 3 its beginning, 2 inside, 1 a typing mistake */
function sits(w, words) { let best = 0; for (const x of words) { if (x === w || bare(x) === w || x === bare(w)) return 4; if (x.startsWith(w) || bare(x).startsWith(w) || (bare(w).length > 2 && x.startsWith(bare(w)))) best = Math.max(best, 3); else if (w.length > 2 && x.includes(w)) best = Math.max(best, 2); else if (w.length > 3 && x.length > 3 && near(w, x)) best = Math.max(best, 1) } return best }
export const KINDS = { chapter: 'פרק', tool: 'כלי', live: 'כלי חי', word: 'מילה', file: 'מסמך', note: 'הערה שלי', page: 'עמוד' }
export function find(q, items, limit = 40) {
  const ask = plain(q).split(' ').filter(Boolean).slice(0, 6); if (!ask.length || ask.join('').length < 2) return []
  const out = []
  for (const it of items) {
    const t = plain(it.title).split(' '), b = plain(it.text).split(' '); let sum = 0
    for (const w of ask) { const own = Math.max(sits(w, t) * 3, sits(w, b)), kin = own ? 0 : Math.max(0, ...SAME.filter((g) => g.includes(w) || g.includes(bare(w))).flat().map((s) => (s.includes(' ') ? 0 : Math.max(sits(s, t) >= 3 ? 2 : 0, sits(s, b) >= 3 ? 1 : 0)))); if (!own && !kin) { sum = 0; break } sum += own || kin * 0.5 }
    if (sum) out.push({ ...it, score: sum })
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit)
}
/** Everything that can be found, from the student's own copy of the course */
export function shelf({ course, progress, files = [], tools = true, liveTitle = () => '' }) {
  const out = [], name = Object.fromEntries(course.lessons.map((l) => [l.n, l.title])), notes = progress?.notes || {}
  for (const l of course.lessons) {
    out.push({ kind: 'chapter', title: l.title, text: [l.sub, l.goal, ...(l.aims || []), l.take].join(' '), show: l.sub, n: l.n, href: `#/c/${l.n}/0` })
    l.tools.forEach((t, i) => out.push({ kind: 'tool', title: t.title, text: t.when, show: t.when, n: l.n, href: `#/tools/${l.n}-${i}` }))
    l.terms.forEach(([w, d], i) => out.push({ kind: 'word', title: w, text: d, show: d, n: l.n, href: `#/me/know/${l.n}-${i}` }))
    if (l.live && tools) out.push({ kind: 'live', title: liveTitle(l.live), text: 'מחשבון סימולציה', show: '', n: l.n, href: `#/c/${l.n}/2` })
  }
  for (const f of files) out.push({ kind: 'file', title: f.title, text: f.note || '', show: '', n: null, file: f })
  for (const [k, v] of Object.entries(notes)) if ((v?.t || '').trim() && name[+k.split('-')[0]]) out.push({ kind: 'note', title: v.t.slice(0, 70), text: v.t, show: '', n: +k.split('-')[0], href: `#/c/${k.replace('-', '/')}` })
  for (const [title, text, href, say] of [['סימולטור יזמות', 'פרויקט החלטות תרגול', '#/sim', 'פרויקט אחד, מהטלפון ועד המפתח'], ['משא ומתן', 'רחל שולחן מחיר פגישה סימולטור', '#/talk', 'יושבים מול רחל ומנסים לסגור'], ['תיק העסקה שלי', 'עסקה', '#/deal', 'עסקה אחת שגדלה עם כל פרק'], ['המחברת שלי', 'הערות סימניות היסטוריה', '#/me/notes', 'ההערות, הסימניות והמשימות שלכם'], ['מפת הידע', 'מושגים קשרים', '#/me/know', 'אילו מילים כבר זוכרים'], ['הגדרות וחשבון', 'סיסמה פונט צליל תזכורת יעד יציאה', '#/me/set', 'תזכורות, גודל טקסט וסיסמה'], ['אימון יומי', 'חזרה תרגול מילים', '#/review', 'מה שחוזר היום, בשלוש דקות'], ['ההתקדמות שלי', 'דרגה הישגים', '#/me', 'מה הושלם ומה חסר לדרגה הבאה']]) if ((href !== '#/talk' || (course.talk && tools)) && (href !== '#/sim' || (course.run && tools))) out.push({ kind: 'page', title, text, show: '', say, n: null, href })
  return out
}
