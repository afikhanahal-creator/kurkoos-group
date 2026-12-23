import { useSyncExternalStore } from 'react'
import * as api from './backend.js'
import { groupPages, windows } from './intake.js'
import { cut, isBlank, MAX_PAGES, openFile } from './pages.js'

/* The work on an intake: cutting, storing, reading. It lives outside the pages, so moving around the system does not stop it.
   Everything is stored before it is read: after a fault, or when the page was closed, open() goes on from what is there. */
let state = { open: null, job: null } // open: { intake, docs }, job: { id, phase, done, total, note }
const ears = new Set(),
  set = (next) => {
    state = { ...state, ...next }
    ears.forEach((f) => f())
  }
export const useRun = () => useSyncExternalStore((f) => (ears.add(f), () => ears.delete(f)), () => state)

const inOpen = (id, f) => state.open?.intake.id === id && set({ open: f(state.open) })
export const putDocs = (id, rows) =>
  inOpen(id, (o) => {
    const by = new Map(rows.map((r) => [r.id, r]))
    return { ...o, docs: [...o.docs.map((d) => (by.has(d.id) ? { ...d, ...by.get(d.id) } : d)), ...rows.filter((r) => !o.docs.some((d) => d.id === r.id))] }
  })
const phase = (id, p) => set({ job: p && { id, done: 0, total: 0, note: '', ...(state.job?.id === id ? state.job : null), ...p } })

/* n at a time; the first failure stops the rest and is thrown */
async function pool(list, n, work) {
  let at = 0
  const one = async () => {
    while (at < list.length) await work(list[at++])
  }
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, one))
}
const twice = (f) => f().catch(() => new Promise((r) => setTimeout(r, 1500)).then(f))
const leaving = (e) => e.preventDefault() // "the files are still going up, leave anyway?"

/* reading what still waits, five at a time. Safe to call again and again */
const reading = new Set()
export async function readWaiting(id) {
  if (reading.has(id)) return
  reading.add(id)
  try {
    for (let list; (list = (state.open?.intake.id === id ? state.open.docs : []).filter((d) => d.state === 'waiting')).length; )
      await pool(list, 5, async (d) => {
        let got = await api.readStored(d.id)
        if (got.state === 'failed' && ['net', 'failed', 'late'].includes(got.error)) got = await api.readStored(d.id)
        // joined or divided meanwhile: it has another file now, and is read again
        const now = state.open?.docs.find((x) => x.id === d.id)
        if (now && now.doc_path === d.doc_path && now.state === 'waiting') putDocs(id, [{ id: d.id, ...got }])
      })
  } finally {
    reading.delete(id)
  }
}

export async function open(id) {
  if (state.open?.intake.id !== id) set({ open: null })
  const got = await api.intake(id)
  if (!got) return false
  set({ open: got })
  if (state.job?.id !== id) void readWaiting(id)
  return true
}

/* files -> an intake. `each`: every page is a document of its own, and nothing is guessed about what belongs together. `into` goes on with one whose upload was cut off. start(id) is called as soon as it has a page to show */
export async function take(files, { into, each = !!into?.files?.[0]?.each, project = null, start, newId }) {
  const opened = []
  window.addEventListener('beforeunload', leaving)
  const id = into?.id ?? newId()
  try {
    phase(id, { phase: 'open', done: 0, total: files.length })
    for (const f of files) {
      opened.push(await openFile(f))
      phase(id, { done: opened.length })
    }
    const pages = opened.flatMap((file) => Array.from({ length: file.pages }, (_, i) => ({ file, n: i + 1, first: i === 0 && !file.photo })))
    if (pages.length > MAX_PAGES) throw Object.assign(new Error('many'), { code: 'many', pages: pages.length })
    opened.forEach((f, i) => (f.at = i))
    if (into) {
      const known = new Set(into.files.map((f) => f.hash))
      if (opened.some((f) => !known.has(f.hash))) throw Object.assign(new Error('other'), { code: 'other' })
    } else {
      const row = { id, files: opened.map(({ name, pages: n, hash }) => ({ name, pages: n, hash, ...(each && { each }) })), pages: pages.length, project_id: project }
      await api.insert('bud_intakes', [row])
      set({ open: await api.intake(id) })
      start?.(id)
    }

    /* which pages belong together */
    phase(id, { phase: 'split', done: 0, total: pages.length })
    let note = ''
    if (each) {
      await pool(pages, 3, async (p) => {
        p.blank = !p.file.photo && (await isBlank(p.file, p.n))
        phase(id, { done: state.job.done + 1 })
      })
      if (pages.every((p) => p.blank)) pages.forEach((p) => (p.blank = false))
    } else if (pages.length > 1)
      await pool(windows(pages.length, 12), 3, async ([from, to]) => {
        const small = []
        for (const p of pages.slice(from, to)) small.push(await p.file.small(p.n))
        const said = await twice(() => api.splitPages(small)).catch(() => null)
        if (!said) note = 'split'
        else said.forEach((s, i) => (i || !from) && Object.assign(pages[from + i], s)) // the first one was asked about before
        phase(id, { done: state.job.done + (to - from) })
      })
    const groups = groupPages(pages),
      kept = groups.reduce((n, g) => n + g.length, 0)
    if (!into) {
      await api.patch('bud_intakes', [id], { pages: kept })
      inOpen(id, (o) => ({ ...o, intake: { ...o.intake, pages: kept } }))
    }

    /* every document on its own, stored at once */
    const have = new Set((into ? state.open.docs : []).flatMap((d) => d.hash.split('+')))
    const todo = groups.map((g, i) => ({ g, sort: i, hash: g.map((p) => `${p.file.hash}:${p.n}`).join('+') })).filter(({ hash }) => !hash.split('+').some((h) => have.has(h)))
    phase(id, { phase: 'store', done: 0, total: todo.length, note })
    let reader = null
    await pool(todo, 3, async ({ g, sort, hash }) => {
      const bytes = await cut(g),
        doc_path = await twice(() => api.uploadPdf(bytes)),
        f = g[0].file
      const row = { id: newId(), intake_id: id, sort, file_name: f.name, pages: g.map((p) => (p.file.photo ? p.file.at + 1 : p.n)), hash, doc_path, state: 'waiting', error: '', reading: null, edits: {} }
      await twice(() => api.insert('bud_intake_docs', [row]).catch((e) => { if (e.code !== '23505') throw e }))
      putDocs(id, [row])
      phase(id, { done: state.job.done + 1 })
      reader ??= readWaiting(id)
    })
    set({ job: note ? { id, phase: 'done', note } : null })
    void readWaiting(id)
    return id
  } catch (e) {
    set({ job: null })
    throw e
  } finally {
    window.removeEventListener('beforeunload', leaving)
    opened.forEach((f) => f.close())
  }
}
export const FAULT = {
  type: 'אפשר להעלות PDF, JPG, PNG או WebP.',
  locked: 'הקובץ נעול בסיסמה. שמרו אותו בלי סיסמה ונסו שוב.',
  broken: 'הקובץ לא נפתח. נסו לשמור אותו שוב כ-PDF.',
  size: 'מסמך אחד גדול מדי. סרקו אותו באיכות נמוכה יותר.',
  many: `אפשר עד ${MAX_PAGES} עמודים בפעם אחת. חלקו את הקובץ לשניים.`,
  other: 'זה לא הקובץ שההעלאה שלו נקטעה. בחרו את אותו קובץ.',
}

const asFile = async (d) => openFile(Object.assign(await api.docBlob(d.doc_path), { name: d.file_name }))
/* b is the rest of a: one document, read again */
export async function join(a, b) {
  const files = [await asFile(a), await asFile(b)]
  try {
    const bytes = await cut(files.flatMap((file) => Array.from({ length: file.pages }, (_, i) => ({ file, n: i + 1 })))),
      doc_path = await api.uploadPdf(bytes)
    const whole = { pages: [...a.pages, ...b.pages], hash: `${a.hash}+${b.hash}`, doc_path, state: 'waiting', error: '', reading: null, edits: {} }
    await api.patch('bud_intake_docs', [b.id], { state: 'joined' })
    await api.patch('bud_intake_docs', [a.id], whole)
    putDocs(a.intake_id, [{ id: b.id, state: 'joined' }, { id: a.id, ...whole }])
    void api.dropDocs([a.doc_path, b.doc_path])
    void readWaiting(a.intake_id)
  } finally {
    files.forEach((f) => f.close())
  }
}
/* every page is a document of its own */
export async function divide(d, newId) {
  const file = await asFile(d)
  try {
    const hashes = d.hash.split('+'),
      parts = []
    for (let n = 1; n <= file.pages; n++)
      parts.push({ id: n === 1 ? d.id : newId(), intake_id: d.intake_id, sort: d.sort + (n - 1) / (file.pages + 1), file_name: d.file_name, pages: [d.pages[n - 1] ?? n], hash: hashes[n - 1] ?? '', doc_path: await api.uploadPdf(await cut([{ file, n }])), state: 'waiting', error: '', reading: null, edits: {} })
    const [first, ...rest] = parts
    await api.insert('bud_intake_docs', rest)
    await api.patch('bud_intake_docs', [d.id], first)
    putDocs(d.intake_id, parts)
    void api.dropDocs([d.doc_path])
    void readWaiting(d.intake_id)
  } finally {
    file.close()
  }
}
export async function retry(docs) {
  await api.patch('bud_intake_docs', docs.map((d) => d.id), { state: 'waiting', error: '' })
  putDocs(docs[0].intake_id, docs.map((d) => ({ id: d.id, state: 'waiting', error: '' })))
  void readWaiting(docs[0].intake_id)
}
/* the project of the whole scan. null = every document by itself */
export async function setProject(id, project_id) {
  const was = state.open.intake.project_id,
    put = (p) => inOpen(id, (o) => ({ ...o, intake: { ...o.intake, project_id: p } }))
  put(project_id)
  try {
    await api.patch('bud_intakes', [id], { project_id })
  } catch (e) {
    put(was)
    throw e
  }
}
/* what a person corrected. Shown at once, and taken back when it was not saved */
export async function correct(d, change) {
  const edits = { ...d.edits, ...change }
  putDocs(d.intake_id, [{ id: d.id, edits }])
  try {
    await api.patch('bud_intake_docs', [d.id], { edits })
    return true
  } catch (e) {
    putDocs(d.intake_id, [{ id: d.id, edits: d.edits }])
    throw e
  }
}
