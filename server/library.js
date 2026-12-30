// "מרכז הידע" (/admin?tab=library): the office's documents and courses. The rows are in engine_docs, collection `library`; the files in a
// PRIVATE bucket of the same name that no browser policy opens, so every read is a short signed address given here after a check.
//   POST { type: 'list' | 'upload' | 'start' | 'done' | 'url' | 'patch' | 'share' | 'unshare' | 'trash' | 'restore' | 'remove' }   site staff
//   The same file is never kept twice: `upload` and `start` answer { same: true, item } with the one that is there. `replace: <id>` puts a new file in an old document
//   POST { type: 'voice-state' | 'voice-key' | 'voice-off' }   site staff: the code that lets the recordings be put here without a person
//   POST { type: 'voice-in', name, data, desc }   with that code in X-Voice-Key: a recording of a lesson and nothing else. It reads no document, and gives no address
//   POST { type: 'open', token }   anyone who holds a live share link (/k/<token>): the title and the file only. A course is never shared: students open it in /academy
import crypto from 'node:crypto'
import { adminUser } from './_auth.js'
import { cleanCourse } from '../src/lib/academy/core.js'
import { cuesOf, isVoice, partOf, SPOKEN } from '../src/lib/academy/voice.js'
import { keepStates } from '../src/lib/academy/bank.js'
import { ART, CATS, cleanTags, cleanTitle, extOf, FOLDERS, HASH, HUES, MAX_FILE, MAX_INLINE, MAX_ITEMS, moduleOf, shareLive, SHELVES, TOKEN, TRASH_DAYS, titleFrom, typeOf } from '../src/lib/library/core.js'

const COL = 'library', BUCKET = 'library', UUID = /^[0-9a-f-]{36}$/
const base = () => String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const head = () => ({ apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || '', Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}` })
const fail = (m, code = 400) => Object.assign(new Error(m), { code })
async function db(path, init = {}) {
  const r = await fetch(`${base()}/rest/v1/${path}`, { ...init, headers: { ...head(), 'Content-Type': 'application/json', ...init.headers } })
  if (!r.ok) throw fail('השמירה נכשלה. מנסים שוב', 502)
  return r.status === 204 ? null : r.json().catch(() => null)
}
const store = (path, init = {}) => fetch(`${base()}/storage/v1/${path}`, { ...init, headers: { ...head(), ...init.headers } })
const json = (body, method = 'POST') => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const at = (id) => { if (!UUID.test(String(id))) throw fail('המסמך לא נמצא', 404); return `engine_docs?collection=eq.${COL}&id=eq.${id}` }
const one = async (id) => { const d = (await db(`${at(id)}&select=data`))?.[0]?.data; if (!d) throw fail('המסמך לא נמצא', 404); return d }
const save = async (id, data) => { const out = await db(at(id), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data }) }); if (!out?.length) throw fail('המסמך לא נמצא', 404); return view(id, data) }
const change = async (id, patch) => save(id, { ...(await one(id)), ...patch })
const view = (id, { path, prev, ...d }) => ({ id, ...d, share: shareLive(d.share) ? d.share : null })
const folderOf = (f) => (FOLDERS.some((x) => x[0] === f) ? f : 'other')
const given = (b) => { const m = moduleOf(b.module); return { course: m !== null && UUID.test(String(b.course)) ? b.course : null, module: m !== null && UUID.test(String(b.course)) ? m : null, cat: CATS.includes(b.cat) ? b.cat : CATS[0], desc: cleanTitle(b.desc, 300) } }
const thumbOf = (t) => (typeof t === 'string' && t.length < 60_000 && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(t) ? t : '')

/* The bucket is made once, private, by the first upload. A bucket that is there but public is refused: these are internal papers */
let ready = false
async function bucket() {
  if (ready) return
  const have = await store(`bucket/${BUCKET}`)
  if (have.ok) { if ((await have.json()).public !== false) throw fail('תיקיית האחסון ציבורית. צריך להפוך אותה לפרטית לפני העלאה', 502) }
  else {
    const made = await store('bucket', json({ id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_FILE }))
    if (!made.ok && made.status !== 409) throw fail('לא הצלחנו להכין את האחסון', 502)
  }
  ready = true
}
/* The free plan: no upload past 75% of the storage (CLAUDE.md) */
async function room(size) {
  const u = await db('rpc/storage_usage', { method: 'POST', body: '{}' }).catch(() => null)
  if (u?.quota_bytes && u.storage_bytes + size > u.quota_bytes * 0.75) throw fail('האחסון החינמי כמעט מלא. מוחקים קבצים ישנים לפני שמעלים עוד')
}
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
const rowsOf = async () => ((await db(`engine_docs?collection=eq.${COL}&select=id,data&limit=${MAX_ITEMS + 1}`)) || [])
/* a document from before the hashes was kept: only one with the same ending and the same size is read, and then its hash is kept too */
async function sameFile(hash, size, ext, except) {
  for (const { id, data: d } of await rowsOf()) {
    if (d.trashed || d.pending || d.kind === 'course' || d.ext !== ext || id === except) continue
    if (d.hash) { if (d.hash === hash) return { id, d }; continue }
    if (d.size !== size) continue
    const r = await store(`object/${BUCKET}/${d.path}`).catch(() => null); if (!r?.ok) continue
    const h = sha(Buffer.from(await r.arrayBuffer())), next = { ...d, hash: h }; await save(id, next).catch(() => {}); if (h === hash) return { id, d: next }
  }
  return null
}
/* a new file in an old document: its name, place, students and link stay. The old file goes only after the new one is written */
async function swap(id, d, x) {
  const { hash, size, pages, thumb, path, name, ext, kind } = x, item = await save(id, { ...d, hash, size, pages, thumb, path, name, ext, kind, ...(isVoice(x) ? { desc: x.desc } : {}) /* the times of the cards belong to the file */, updated: new Date().toISOString() })
  if (d.path !== path) await dropFile(d.path).catch(() => {}); return item
}
const oldOne = async (id) => { const d = await one(id); if (d.kind === 'course' || d.trashed || d.pending) throw fail('אי אפשר להחליף את המסמך הזה'); return d }
async function fresh(b, size, user) {
  const type = typeOf(b.name)
  if (!type) throw fail('סוג הקובץ לא נתמך')
  if (!(size > 0)) throw fail('הקובץ ריק')
  if (size > MAX_FILE) throw fail('הקובץ גדול מדי. עד 25MB')
  if (((await db(`engine_docs?collection=eq.${COL}&select=id&limit=${MAX_ITEMS + 1}`)) || []).length >= MAX_ITEMS) throw fail(`יש כבר ${MAX_ITEMS} מסמכים. מוחקים ישנים ומנסים שוב`)
  await Promise.all([bucket(), room(size)])
  const id = crypto.randomUUID()
  return { id, data: { title: cleanTitle(b.title) || titleFrom(b.name), name: cleanTitle(b.name, 160), ext: extOf(b.name), kind: type.kind, size, folder: folderOf(b.folder), internal: !!b.internal, ...given(b), thumb: thumbOf(b.thumb), pages: Number(b.pages) > 0 ? Math.min(+b.pages | 0, 9999) : null, path: `${id}.${extOf(b.name)}`, uploaded: new Date().toISOString(), by: String(user.email || '').split('@')[0].slice(0, 60) } }
}
const insert = async ({ id, data }) => { await db('engine_docs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ collection: COL, id, data }) }); return view(id, data) }
const dropFile = (path) => store(`object/${BUCKET}`, json({ prefixes: [path] }, 'DELETE'))
async function signed(d, download) {
  const r = await store(`object/sign/${BUCKET}/${d.path}`, json({ expiresIn: 600 })), u = r.ok ? (await r.json()).signedURL : ''
  if (!u) throw fail('הקובץ לא נמצא באחסון', 502)
  return `${base()}/storage/v1${u}${download ? `&download=${encodeURIComponent(`${d.title}.${d.ext}`)}` : ''}`
}
/* a file whose content is not what its name says is refused */
const MAGIC = { pdf: '%PDF', docx: 'PK', xlsx: 'PK', pptx: 'PK', png: '\x89PNG', jpg: '\xff\xd8', jpeg: '\xff\xd8', webp: 'RIFF', mp3: 'ID3' }

const ACTIONS = {
  async list() {
    const rows = (await db(`engine_docs?collection=eq.${COL}&select=id,data&limit=${MAX_ITEMS + 1}`)) || [], old = rows.filter((r) => r.data.trashed && Date.now() - Date.parse(r.data.trashed) > TRASH_DAYS * 86400e3)
    for (const r of old.slice(0, 10)) await ACTIONS.remove({ id: r.id }).catch(() => {})
    return { items: rows.filter((r) => !old.includes(r)).map((r) => view(r.id, r.data)) }
  },
  async upload(b, user) {
    const isCourse = extOf(b.name) === 'course', course = isCourse ? cleanCourse(b.course) : null
    if (isCourse && !course) throw fail('הקורס ריק')
    let bytes = isCourse ? Buffer.from(JSON.stringify(course)) : Buffer.from(String(b.data || ''), 'base64')
    if (bytes.length > MAX_INLINE) throw fail('הקובץ גדול מדי לדרך הזו')
    const m = MAGIC[extOf(b.name)]
    if (m && bytes.subarray(0, m.length).toString('latin1') !== m) throw fail('תוכן הקובץ לא מתאים לסיומת שלו')
    if (course) {   // the same course again is a new version of it: the students, their progress and their files stay
      const old = ((await db(`engine_docs?collection=eq.${COL}&select=id,data&limit=${MAX_ITEMS + 1}`)) || []).find((r) => r.data.kind === 'course' && !r.data.trashed && r.data.title === cleanTitle(b.title))
      if (old) {
        /* what the office approved or put away in the old version stays so in the new one, for a question whose words did not change */
        const was = await store(`object/${BUCKET}/${old.data.path}`).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (was) bytes = Buffer.from(JSON.stringify(keepStates(cleanCourse(was), course)))
        const path = `${crypto.randomUUID()}.course`, up = await store(`object/${BUCKET}/${path}`, { method: 'POST', body: bytes, headers: { 'Content-Type': 'application/json' } }); if (!up.ok) throw fail('ההעלאה נכשלה. מנסים שוב', 502)
        return { item: await save(old.id, { ...old.data, path, prev: [old.data.path, ...(old.data.prev || [])].slice(0, 3), size: bytes.length, lessons: course.lessons.length, sub: course.sub, updated: new Date().toISOString() }) }
      }
    }
    const hash = course ? null : sha(bytes), old = b.replace ? await oldOne(b.replace) : null
    if (!course) { const s = await sameFile(hash, bytes.length, extOf(b.name)); if (s) return { same: true, item: view(s.id, s.d) } }
    const row = await fresh(b, bytes.length, user); if (hash) row.data.hash = hash
    if (course) Object.assign(row.data, { lessons: course.lessons.length, sub: course.sub })
    const up = await store(`object/${BUCKET}/${row.data.path}`, { method: 'POST', body: bytes, headers: { 'Content-Type': typeOf(b.name).mime, 'cache-control': 'max-age=31536000' } })
    if (!up.ok) throw fail('ההעלאה נכשלה. מנסים שוב', 502)
    try { return { item: old ? await swap(b.replace, old, row.data) : await insert(row) } } catch (e) { await dropFile(row.data.path).catch(() => {}); throw e }
  },
  /* larger files go from the browser straight to the bucket, to one address that is good for one file */
  async start(b, user) {
    const hash = HASH.test(String(b.hash)) ? b.hash : null; if (hash) { const s = await sameFile(hash, Number(b.size), extOf(b.name)); if (s) return { same: true, item: view(s.id, s.d) } }
    if (b.replace) await oldOne(b.replace)
    const row = await fresh(b, Number(b.size), user), r = await store(`object/upload/sign/${BUCKET}/${row.data.path}`, json({}))
    if (!r.ok) throw fail('ההעלאה נכשלה. מנסים שוב', 502)
    await insert({ id: row.id, data: { ...row.data, ...(hash ? { hash } : {}), ...(b.replace ? { replace: b.replace } : {}), pending: true } })
    return { id: row.id, put: `${base()}/storage/v1${(await r.json()).url}`, mime: typeOf(b.name).mime }
  },
  async done({ id }) {
    const d = await one(id), r = await store(`object/info/${BUCKET}/${d.path}`)
    if (!r.ok) { await ACTIONS.remove({ id }); throw fail('הקובץ לא הגיע. מנסים שוב') }
    const { pending, replace, ...rest } = d, size = Number((await r.json()).size) || d.size
    if (replace) { const item = await swap(replace, await oldOne(replace), { ...rest, size }); await db(at(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return { item } }
    return { item: await save(id, { ...rest, size }) }
  },
  async url({ id, download }) { return { url: await signed(await one(id), !!download) } },
  async patch({ id, title, folder, internal, ...b }) { if (isVoice(await one(id))) return { item: await change(id, typeof internal === 'boolean' ? { internal } : {}) } /* a recording is open or closed. Its chapter and its times come with the file */
    const p = 'module' in b ? given(b) : {}; if (title !== undefined) { p.title = cleanTitle(title); if (!p.title) throw fail('צריך שם למסמך') } if (folder !== undefined) p.folder = folderOf(folder); if (internal !== undefined) p.internal = !!internal; if (b.pos !== undefined) { if (!Number.isFinite(b.pos) || Math.abs(b.pos) > 1e15) throw fail('מיקום לא תקין'); p.pos = b.pos } if (b.art !== undefined) p.art = b.art === 'page' || ART.includes(b.art) ? b.art : null; if (b.hue !== undefined) p.hue = HUES.includes(b.hue) ? b.hue : null; if (b.shelf !== undefined) p.shelf = SHELVES.some((s) => s[0] === b.shelf) ? b.shelf : null; if (b.pin !== undefined) p.pin = !!b.pin; if (b.must !== undefined) p.must = typeof b.must === 'boolean' ? b.must : null; if (b.tags !== undefined) p.tags = cleanTags(b.tags); if (b.archived !== undefined) p.archived = b.archived ? new Date().toISOString() : null; if (b.thumb !== undefined && thumbOf(b.thumb)) p.thumb = b.thumb; return { item: await change(id, p) } },
  async share({ id, days }) { const d = await one(id); if (d.kind === 'course') throw fail('קורס נפתח לסטודנטים רק דרך האקדמיה'); if (isVoice(d)) throw fail('הקלטה של שיעור נשמעת רק בתוך השיעור'); const n = [7, 30, 90].includes(+days) ? +days : 0; return { item: await change(id, { share: { token: crypto.randomBytes(24).toString('base64url'), until: n ? new Date(Date.now() + n * 86400e3).toISOString() : null, at: new Date().toISOString(), views: 0 } }) } },
  async unshare({ id }) { return { item: await change(id, { share: null }) } },
  async trash({ id }) { return { item: await change(id, { trashed: new Date().toISOString(), share: null }) } },
  async restore({ id }) { const d = await one(id); if (d.hash && await sameFile(d.hash, d.size, d.ext, id)) throw fail('המסמך הזה כבר קיים, ולכן לא שוחזר עותק שני'); return { item: await change(id, { trashed: null }) } },
  async remove({ id }) {
    const d = await one(id), r = await store(`object/${BUCKET}`, json({ prefixes: [d.path, ...(d.prev || [])] }, 'DELETE'))
    if (!r.ok && r.status !== 404) throw fail('המחיקה נכשלה. מנסים שוב', 502)
    await db(at(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return {}
  },
}
/* ---------- recordings that arrive by themselves ---------- a code is made by the office, shown once, and only its hash is kept. It opens one action */
const VKEY = 'academy_voice_key', keyRow = async () => { const r = (await db(`social_config?key=eq.${VKEY}&select=value`))?.[0]; try { return r ? JSON.parse(r.value) : null } catch { return null } }
const putKey = (v) => db('social_config?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: VKEY, value: JSON.stringify(v) }) })
Object.assign(ACTIONS, {
  async 'voice-state'() { const k = await keyRow(); return { on: !!k, at: k?.at || null, last: k?.last || null } },
  async 'voice-key'(b, user) { const code = `kv_${crypto.randomBytes(32).toString('base64url')}`, at = new Date().toISOString(); await putKey({ h: sha(code), at, by: user.id }); return { code, on: true, at, last: null } },
  async 'voice-off'() { await db(`social_config?key=eq.${VKEY}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return { on: false } },
})
async function voiceIn(b, code) {
  const no = fail('unauthorized', 401); if (!/^kv_[\w-]{43}$/.test(String(code || ''))) throw no
  const k = await keyRow(); if (!k?.h || !crypto.timingSafeEqual(Buffer.from(k.h), Buffer.from(sha(String(code))))) throw no
  const rows = await rowsOf(), courses = rows.filter((r) => r.data.kind === 'course' && !r.data.trashed), mine = rows.filter((r) => isVoice(r.data) && !r.data.trashed)
  if (b.what === 'names') return { names: mine.map((r) => r.data.name).sort() }
  const p = partOf(b.name), part = p && SPOKEN.find((x) => x[0] === p.u), desc = cleanTitle(b.desc, 300), c = courses.length === 1 ? courses[0] : null
  if (!c) throw fail('צריך קורס אחד במרכז הידע'); if (!part || p.n >= c.data.lessons || !Object.keys(cuesOf(desc)).length) throw fail('זו לא הקלטה של שיעור')
  const old = mine.find((r) => r.data.name === b.name && r.data.course === c.id)
  const r = await ACTIONS.upload({ name: b.name, data: b.data, desc, title: `קריינות, פרק ${p.n}: ${part[1]}`, folder: 'course', internal: false, course: c.id, module: p.n, replace: old?.id }, { email: 'קריינות' })
  await putKey({ ...k, last: new Date().toISOString() }); return { ok: true, same: !!r.same, replaced: !!old && !r.same }
}
async function openShared({ token, download }) {
  const gone = fail('הקישור לא פעיל יותר. אפשר לבקש קישור חדש ממי ששלח אותו', 404)
  if (!TOKEN.test(String(token))) throw gone
  const row = (await db(`engine_docs?collection=eq.${COL}&data->share->>token=eq.${token}&select=id,data&limit=1`))?.[0], d = row?.data
  if (!d || d.trashed || d.archived || d.pending || d.kind === 'course' || isVoice(d) || !shareLive(d.share)) throw gone
  const out = { title: d.title, kind: d.kind, ext: d.ext, size: d.size, until: d.share.until }
  out.url = await signed(d, false); out.download = await signed(d, true)
  if (!download) await db(at(row.id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: { ...d, share: { ...d.share, views: (d.share.views || 0) + 1, last: new Date().toISOString() } } }) }).catch(() => {})
  return out
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return }
  let b = req.body
  if (typeof b === 'string') { try { b = JSON.parse(b) } catch { b = {} } }
  b = b || {}
  try {
    if (b.type === 'open') { res.status(200).json(await openShared(b)); return }
    if (b.type === 'voice-in') { res.status(200).json(await voiceIn(b, req.headers?.['x-voice-key'])); return }
    const user = await adminUser(req)
    if (!user) { res.status(401).json({ error: 'unauthorized' }); return }
    if (!Object.hasOwn(ACTIONS, b.type)) { res.status(400).json({ error: 'פעולה לא מוכרת' }); return }
    res.status(200).json(await ACTIONS[b.type](b, user))
  } catch (e) { res.status(e.code || 502).json({ error: e.code ? e.message : 'משהו השתבש. מנסים שוב' }) }
}
