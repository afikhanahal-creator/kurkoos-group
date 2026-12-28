import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { ACCEPT, CATS, dateText, extOf, folderLabel, FOLDERS, GROUPS, groupOf, isKit, MAX_FILE, MAX_INLINE, placeOf, sizeText, timeText, titleFrom, TRASH_DAYS, typeOf, unpack } from '../../lib/library/core.js'
import { thumbFor } from '../../lib/library/readers.js'
import { toast } from '../../lib/toast.js'
import { Btn, Icon } from '../library/ui.jsx'
import Viewer from '../library/Viewer.jsx'
import { Copy, Field, Ic, Menu, Modal } from './offsiteUi.jsx'
import './AnalyticsTab.css'
import './OffsiteTab.css'
import './LibraryTab.css'

/* ============================================================
   מרכז הידע: המסמכים והקורסים של הקבוצה. נפתחים על כל המסך, משתפים בקישור, מורידים ומוחקים.
   השמירה והכללים: server/library.js. הצגת הקבצים: src/pages/library (משותף עם עמוד השיתוף /k/<token>)
   ============================================================ */
const api = (type, body) => adminPost('library', { type, ...body })
const b64 = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('הקובץ לא נקרא')); r.readAsDataURL(file) })
const linkOf = (s) => `${window.location.origin}/k/${s.token}`
const KIND = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', image: 'תמונה', video: 'וידאו', text: 'טקסט', course: 'קורס', file: 'קובץ' }

async function send(meta, file) {
  const { thumb, pages } = await thumbFor(file, typeOf(meta.name).kind), body = { ...meta, thumb, pages }
  if (file.size <= MAX_INLINE) return (await api('upload', { ...body, data: await b64(file) })).item
  const s = await api('start', { ...body, size: file.size }), r = await fetch(s.put, { method: 'PUT', headers: { 'Content-Type': s.mime, 'cache-control': 'max-age=31536000' }, body: file }).catch(() => null)
  if (!r?.ok) { await api('remove', { id: s.id }).catch(() => {}); throw new Error('ההעלאה נכשלה. מנסים שוב') }
  return (await api('done', { id: s.id })).item
}
function Share({ item, onItem, onClose }) {
  const [days, setDays] = useState('30'), [busy, setBusy] = useState(false), s = item.share, url = s && linkOf(s)
  const act = async (type, body) => { setBusy(true); try { onItem((await api(type, { id: item.id, ...body })).item) } catch (e) { toast.error(e.message) } finally { setBusy(false) } }
  const make = () => { if (item.internal && !window.confirm('המסמך מסומן כפנימי. מי שיקבל את הקישור יראה את כולו. לשתף בכל זאת?')) return; act('share', { days: +days }) }
  return <Modal title={`שיתוף: ${item.title}`} sub='מי שמקבל את הקישור רואה רק את המסמך הזה, בלי להתחבר' onClose={onClose}>
    {s ? <div className="rk-stack"><div className="ly-link"><input dir="ltr" readOnly value={url} aria-label="הקישור" onFocus={(e) => e.target.select()} /><Copy text={url} className="rk-btn is-main">העתקה</Copy></div>
      <div className="rk-acts"><a className="rk-btn" href={`https://wa.me/?text=${encodeURIComponent(`${item.title}, מקבוצת קורקוס:\n${url}`)}`} target="_blank" rel="noopener noreferrer">וואטסאפ <Ic n="out" size={14} /></a><a className="rk-btn" href={`mailto:?subject=${encodeURIComponent(item.title)}&body=${encodeURIComponent(url)}`}>מייל</a><a className="rk-btn" href={url} target="_blank" rel="noopener noreferrer">איך זה נראה <Ic n="out" size={14} /></a></div>
      <p className="ly-dim">{s.until ? `פעיל עד ${dateText(s.until)}` : 'בלי תאריך סיום'} · {s.views ? `נפתח ${s.views} פעמים, לאחרונה ${timeText(s.last)}` : 'עוד לא נפתח'}</p><button type="button" className="rk-link is-bad" disabled={busy} onClick={() => window.confirm('לבטל את הקישור? מי שמחזיק בו לא יוכל לפתוח יותר.') && act('unshare')}>ביטול הקישור</button></div>
      : <div className="rk-stack"><Field label="לכמה זמן"><select value={days} onChange={(e) => setDays(e.target.value)}><option value="7">שבוע</option><option value="30">חודש</option><option value="90">שלושה חודשים</option><option value="0">בלי הגבלה</option></select></Field><button type="button" className="rk-btn is-main" disabled={busy} onClick={make}>{busy ? 'יוצר…' : 'יצירת קישור'}</button></div>}
  </Modal>
}
function Rename({ item, onItem, onClose, course }) {
  const [f, setF] = useState({ title: item.title, folder: item.folder, internal: item.internal, module: item.module ?? null, cat: item.cat || CATS[0], desc: item.desc || '' }), [busy, setBusy] = useState(false), [ch, setCh] = useState([])
  useEffect(() => { if (course && item.kind !== 'course') adminPost('academy', { type: 's-course', id: course.id }).then((r) => setCh(r.course.lessons)).catch(() => {}) }, [course, item.kind])
  const save = async (e) => { e.preventDefault(); setBusy(true); try { onItem((await api('patch', { id: item.id, ...f, course: course?.id || item.course })).item); onClose() } catch (x) { toast.error(x.message); setBusy(false) } }
  return <Modal title="פרטי המסמך" onClose={onClose} foot={<button type="submit" form="ly-edit" className="rk-btn is-main" disabled={busy || !f.title.trim()}>שמירה</button>}><form id="ly-edit" className="rk-stack" onSubmit={save}><Field label="שם"><input autoFocus value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="תיקייה"><select value={f.folder} onChange={(e) => setF({ ...f, folder: e.target.value })}>{FOLDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><label className="rk-check"><input type="checkbox" checked={f.internal} onChange={(e) => setF({ ...f, internal: e.target.checked })} /> מסמך פנימי. לא מגיע לסטודנטים, ונבקש אישור לפני שיתוף</label>{course && item.kind !== 'course' && !f.internal && <><Field label="אקדמיה: לאיזה פרק"><select value={f.module ?? ''} onChange={(e) => setF({ ...f, module: e.target.value === '' ? null : +e.target.value })}><option value="">לא לסטודנטים</option><option value="-1">כל הפרקים</option>{ch.map((l) => <option key={l.n} value={l.n}>{l.title}</option>)}</select></Field>{f.module !== null && <><Field label="סוג"><select value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="תיאור קצר"><input value={f.desc} maxLength={300} onChange={(e) => setF({ ...f, desc: e.target.value })} /></Field></>}</>}</form></Modal>
}
const Cover = ({ item }) => (item.thumb ? <img src={item.thumb} alt="" loading="lazy" /> : <span className={`ly-cover is-${item.kind}`} aria-hidden="true"><b>{KIND[item.kind]}</b><i /><i /><i /></span>)

export default function LibraryTab({ onNavigate }) {
  const [items, setItems] = useState(null), [error, setError] = useState(''), [find, setFind] = useState(''), [folder, setFolder] = useState('all'), [sort, setSort] = useState('new'), [open, setOpen] = useState(null), [win, setWin] = useState(null), [ups, setUps] = useState([]), [over, setOver] = useState(false)
  const input = useRef(null), dialog = useRef(null), drag = useRef(0)
  const load = useCallback(() => api('list').then((r) => { setItems(r.items); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const put = useCallback((x) => { setItems((l) => (l.some((i) => i.id === x.id) ? l.map((i) => (i.id === x.id ? x : i)) : [x, ...l])); setOpen((o) => (o?.item.id === x.id ? { ...o, item: x } : o)); setWin((w) => (w?.item.id === x.id ? { ...w, item: x } : w)) }, [])

  const add = async (files) => {
    const jobs = []
    for (const f of files) {
      if (isKit(f.name)) { try { let made = null; for (const p of unpack(await f.text())) jobs.push(p.course ? { label: p.title, run: async () => (made = (await api('upload', { name: p.name, title: p.title, folder: p.folder, internal: true, course: p.course })).item) } : { label: p.title || p.name, run: () => send({ name: p.name, title: p.title, folder: p.folder, internal: p.internal, cat: p.cat, desc: p.desc, ...(made && p.module !== null ? { course: made.id, module: p.module } : {}) }, new File([Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0))], p.name)) }) } catch (e) { toast.error(e.message) } continue }
      const bad = !typeOf(f.name) || extOf(f.name) === 'course' ? 'סוג הקובץ לא נתמך' : f.size > MAX_FILE ? 'גדול מדי, עד 25MB' : ''
      jobs.push(bad ? { label: f.name, bad } : { label: titleFrom(f.name), run: () => send({ name: f.name, title: titleFrom(f.name), ...placeOf(folder) }, f) })
    }
    const tag = Date.now(); setUps((u) => [...u, ...jobs.map((j, i) => ({ id: `${tag}-${i}`, label: j.label, state: j.bad ? 'bad' : 'wait', why: j.bad }))])
    const mark = (i, x) => setUps((u) => u.map((q) => (q.id === `${tag}-${i}` ? { ...q, ...x } : q)))
    for (const [i, j] of jobs.entries()) { if (j.bad) continue; mark(i, { state: 'run' }); try { put(await j.run()); mark(i, { state: 'ok' }) } catch (e) { mark(i, { state: 'bad', why: e.message }) } }
    setTimeout(() => setUps((u) => u.filter((q) => !(q.id.startsWith(`${tag}-`) && q.state === 'ok'))), 4000)
  }
  const show = async (item) => { if (item.kind === 'course') { onNavigate?.('academy'); return } setOpen({ item, source: null }); try { const r = await api('url', { id: item.id }); setOpen((o) => (o?.item.id === item.id ? { ...o, source: r } : o)) } catch (e) { setOpen((o) => (o?.item.id === item.id ? { ...o, error: e.message } : o)) } }
  const down = async (item) => { try { const a = document.createElement('a'); a.href = (await api('url', { id: item.id, download: true })).url; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove() } catch (e) { toast.error(e.message) } }
  const trash = async (item) => { try { put((await api('trash', { id: item.id })).item); setOpen(null); toast.success(`"${item.title}" עבר לסל המחזור`) } catch (e) { toast.error(e.message) } }
  const gone = async (item) => { if (!window.confirm(`למחוק לצמיתות את "${item.title}"? אי אפשר לשחזר.`)) return; try { await api('remove', { id: item.id }); setItems((l) => l.filter((i) => i.id !== item.id)) } catch (e) { toast.error(e.message) } }
  useEffect(() => { const d = dialog.current; if (open && d && !d.open) d.showModal() }, [open])

  const all = useMemo(() => (items || []).filter((i) => !i.pending), [items]), live = all.filter((i) => !i.trashed), bin = all.filter((i) => i.trashed), word = find.trim(), course = live.find((i) => i.kind === 'course')
  const rows = (folder === 'trash' ? bin : live).filter((i) => (['all', 'trash'].includes(folder) || groupOf(i) === folder) && (!word || `${i.title} ${i.name}`.includes(word))).sort((a, b) => (sort === 'name' ? a.title.localeCompare(b.title, 'he') : sort === 'size' ? b.size - a.size : b.uploaded.localeCompare(a.uploaded)))
  if (error && !items) return <div className="rk"><div className="rk-card rk-blank"><b>מרכז הידע לא נטען</b><p>{error}</p><button type="button" className="rk-btn" onClick={load}>ניסיון נוסף</button></div></div>
  if (!items) return <div className="rk"><div className="rk-card rk-ghost" role="status" aria-label="טוען">{[1, 2, 3].map((i) => <i key={i} />)}</div></div>
  const pick = <><button type="button" className="rk-btn is-main" onClick={() => input.current.click()}><Ic n="plus" /> העלאת מסמכים</button><input ref={input} type="file" multiple hidden accept={window.matchMedia('(pointer: coarse)').matches ? undefined : ACCEPT /* an iPhone greys out a file whose ending it does not know. The type is checked after the choice anyway */} onChange={(e) => { add([...e.target.files]); e.target.value = '' }} /></>
  return (
    <div className={`rk ly${over ? ' is-over' : ''}`} onDragEnter={(e) => { if (e.dataTransfer.types.includes('Files')) { drag.current++; setOver(true) } }} onDragLeave={() => { drag.current = Math.max(0, drag.current - 1); if (!drag.current) setOver(false) }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); drag.current = 0; setOver(false); add([...e.dataTransfer.files]) }}>
      {course && folder !== 'trash' && <section className="ly-hero"><div><p>Kurkoos Academy</p><h3>{course.title}</h3><span>{course.lessons} פרקים. עודכן ב-{dateText(course.updated || course.uploaded)}</span><div className="rk-acts"><button type="button" className="rk-btn ly-white" onClick={() => onNavigate?.('academy')}>לניהול האקדמיה</button></div></div></section>}
      <div className="ly-bar"><label className="rk-search"><Ic n="search" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="חיפוש מסמך" aria-label="חיפוש מסמך" /></label><label className="ly-sort"><span className="rk-sr">סידור</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">החדש ביותר</option><option value="name">לפי שם</option><option value="size">לפי גודל</option></select></label>{pick}</div>
      <div className="rk-tabs ly-tabs" role="group" aria-label="תיקיות">{[['all', 'הכול', live.length], ...GROUPS.map(([k, l]) => [k, l, live.filter((i) => groupOf(i) === k).length]), ['trash', 'סל המחזור', bin.length]].filter(([k, , n]) => k === 'all' || n || k === folder).map(([k, l, n]) => <button key={k} type="button" className={folder === k ? 'is-on' : ''} aria-pressed={folder === k} onClick={() => setFolder(k)}>{l}<i>{n}</i></button>)}</div>
      {ups.length > 0 && <ul className="rk-card ly-ups" aria-live="polite">{ups.map((u) => <li key={u.id} className={`is-${u.state}`}><b>{u.label}</b><span>{u.state === 'wait' ? 'ממתין' : u.state === 'run' ? 'עולה…' : u.state === 'ok' ? 'עלה ✓' : u.why}</span>{u.state === 'bad' && <button type="button" className="rk-icon" aria-label="הסרת ההודעה" onClick={() => setUps((x) => x.filter((q) => q.id !== u.id))}><Ic n="close" size={16} /></button>}</li>)}</ul>}
      {folder === 'trash' && <p className="ly-dim">מסמך נשאר כאן {TRASH_DAYS} יום, ואז נמחק לצמיתות.</p>}
      {rows.length ? <ul className="ly-grid">{rows.map((i) => <li key={i.id} className="rk-card"><button type="button" className="ly-open" disabled={!!i.trashed} onClick={() => show(i)} aria-label={`פתיחת ${i.title}`}><Cover item={i} /></button>
        <div className="ly-meta"><h4>{i.title}</h4><p>{[KIND[i.kind], i.pages && `${i.pages} עמודים`, i.lessons && `${i.lessons} שיעורים`, i.kind !== 'course' && sizeText(i.size)].filter(Boolean).join(' · ')}</p><p title={i.by ? `העלה: ${i.by}` : undefined}>{i.trashed ? `נמחק ב-${dateText(i.trashed)}` : <>הועלה ב-<time dateTime={i.uploaded}>{dateText(i.uploaded)}</time></>}</p>{(i.internal || i.share || groupOf(i) === 'student' || i.module !== null && i.module !== undefined) && <div className="ly-tags">{i.internal && <span className={groupOf(i) === 'teacher' ? 'is-teacher' : ''}><Icon n="lock" size={13} /> {groupOf(i) === 'teacher' ? 'למנחה בלבד' : 'פנימי'}</span>}{groupOf(i) === 'student' && (i.module === null || i.module === undefined) && <span className="is-student">לסטודנט, לחלוקה במפגש</span>}{i.module !== null && i.module !== undefined && !i.internal && <span className="is-share">לסטודנטים: {i.module === -1 ? 'כל הפרקים' : `פרק ${i.module}`}</span>}{i.share && <span className="is-share">משותף{i.share.until ? ` עד ${dateText(i.share.until)}` : ''}</span>}</div>}</div>
        <div className="ly-acts">{i.trashed ? <><button type="button" className="rk-btn is-small" onClick={async () => { try { put((await api('restore', { id: i.id })).item) } catch (e) { toast.error(e.message) } }}>שחזור</button><button type="button" className="rk-link is-bad" onClick={() => gone(i)}>מחיקה לצמיתות</button></> : <><button type="button" className="rk-btn is-small" onClick={() => show(i)}>פתיחה</button>{i.kind !== 'course' && <button type="button" className="rk-icon" title="שיתוף" aria-label={`שיתוף ${i.title}`} onClick={() => setWin({ k: 'share', item: i })}><Icon n="share" size={18} /></button>}{i.kind !== 'course' && <button type="button" className="rk-icon" title="הורדה" aria-label={`הורדת ${i.title}`} onClick={() => down(i)}><Icon n="down" size={18} /></button>}<Menu label={`עוד פעולות: ${i.title}`} items={[['שינוי שם ותיקייה', () => setWin({ k: 'edit', item: i })], ['מחיקה', () => trash(i), true]]} /></>}</div></li>)}</ul>
        : live.length === 0 && folder !== 'trash' ? <div className="rk-card rk-blank ly-first"><span className="rk-blank__ic"><Icon n="up" size={26} /></span><b>גוררים לכאן קבצים</b><p>PDF, ‏Word, ‏Excel, תמונות ווידאו, עד 25MB. או ערכת קורס שלמה בקובץ אחד.</p></div>
          : <div className="rk-card rk-blank"><b>אין כאן מסמכים</b><p>{word ? 'מנסים מילה אחרת.' : 'בוחרים תיקייה אחרת.'}</p></div>}
      {over && <div className="ly-drop" aria-hidden="true"><Icon n="up" size={34} /><b>משחררים כאן, והקבצים עולים</b></div>}
      {open && <dialog ref={dialog} className="ly-view" aria-label={open.item.title} onCancel={(e) => { e.preventDefault(); if (!document.fullscreenElement) setOpen(null) }}><Viewer key={open.item.id} item={open.item} source={open.source} error={open.error} onClose={() => setOpen(null)} actions={<><Btn icon="share" text="שיתוף" onClick={() => setWin({ k: 'share', item: open.item })} />{<Btn icon="down" text="הורדה" onClick={() => down(open.item)} />}<Btn icon="trash" label="מחיקה" onClick={() => window.confirm(`להעביר את "${open.item.title}" לסל המחזור?`) && trash(open.item)} /></>} /></dialog>}
      {win?.k === 'share' && <Share item={win.item} onItem={put} onClose={() => setWin(null)} />}
      {win?.k === 'edit' && <Rename item={win.item} course={course} onItem={put} onClose={() => setWin(null)} />}
    </div>
  )
}
