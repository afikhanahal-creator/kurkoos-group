import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { descOf, shortTitle } from '../../lib/library/core.js'
import { createPortal } from 'react-dom'
import { PLAIN } from '../../lib/look.js'
import { dayOf, DEAL, nextUnit, reconcile, summary } from '../../lib/academy/core.js'
import Look from '../library/Look.jsx'
import { toneOf } from '../../lib/academy/tone.js'
import { Icon } from '../library/ui.jsx'
import Mark from './Mark.jsx'
import Plot from './Plot.jsx'
import Sim from './Sim.jsx'
import { Find, Know, Notebook } from './Mine.jsx'
import { useLook } from './useLook.js'
import { useSheet } from './touch.js'
import { merge } from './api.js'
import Deck from './Deck.jsx'
import Lesson from './Lesson.jsx'
import { Finished, SetUp, usePhone } from './App.jsx'
import { dropQueue, forget, keepLesson, keepMe, keepQueue, readLesson, readQueue } from './offline.js'
import Files from './Files.jsx'
import { Deal, Review } from './Memory.jsx'
import Toolkit from './Toolkit.jsx'
import { About, Home, Roadmap, Words } from './Views.jsx'
import Progress from './Progress.jsx'
import { Here } from './Way.jsx'
import Train from './Train.jsx'
import Hear from './Hear.jsx'
import State from './State.jsx'
import Talk from './Talk.jsx'
import { pushOff } from './notify.js'
import LogoLoad from './LogoLoad.jsx'
import { keepBar } from './bar.js'
import Probe from './Probe.jsx'
import Budget from './Budget.jsx'
import './academy.css'
import './cards.css' // last: it dresses what the others lay out
import './phone.css'
import './way.css' // where am I, and what is next: the last word about both
import './signs.css'
import './play.css' // the building site: every card that is answered, in the practice and in the lesson
const Viewer = lazy(() => import('../library/Viewer.jsx'))
/* the same four places on a computer and on a phone, with the same names */
const TABS = [[null, [['', 'home', 'בית'], ['map', 'chapters', 'הפרקים']]], ['תרגול', [['train', 'practice', 'שאלות ורמות'], ['tools', 'tools', 'כלים'], ['deal', 'deal', 'תיק עסקה']]], ['ספרייה', [['files', 'library', 'מסמכים'], ['words', 'words', 'מילון'], ['me/notes', 'note', 'המחברת']]], ['אני', [['me', 'me', 'ההתקדמות שלי']]]]
/* the phone: five places under the thumb. What is learned with is under תרגול, what is read is under ספרייה (documents were hidden inside the practice, and nobody guessed it) */
const HUBS = { train: [['train', 'practice', 'שאלות ורמות'], ['tools', 'tools', 'כלים'], ['deal', 'deal', 'תיק עסקה']], files: [['files', 'library', 'מסמכים'], ['words', 'words', 'מילון'], ['me/notes', 'note', 'המחברת']] }, LOUD = ['fill', 'deal', 'teach', 'look', 'remind', 'notes', 'goal'],
  ME = [['me', 'ההתקדמות', 'me'], ['me/state', 'מה אני יודע', 'skill'], ['me/know', 'מפת הידע', 'know'], ['me/set', 'הגדרות', 'settings']]
const read = () => window.location.hash.replace(/^#\/?/, '')

/* The whole learning area. `api` is the student's own connection (api.js), or the office's preview, which saves nothing */
export default function Portal({ data: first, api, onLeave, teacher = false }) {
  const [data, setData] = useState(first), [route, setRoute] = useState(read), [lessons, setLessons] = useState({}), [note, setNote] = useState(''), [deck, setDeck] = useState(null), [file, setFile] = useState(null), [err, setErr] = useState(''), [paper, setPaper] = useState(null), queue = useRef({}), timer = useRef(0), main = useRef(null), dlg = useRef(null), looks = useRef(null), sheet = useSheet(looks), flying = useRef({}), base = useRef(first.progress?.at || null), slow = useRef(0), key = first.me.key, [off, setOff] = useState(!!first.saved), [won, setWon] = useState(null), [pull, setPull] = useState(0), phone = usePhone(), [page, setPage] = useState(() => { try { return localStorage.getItem('acad-page') === '1' } catch { return false } }), cards = phone || !page, [look, skin] = useLook(data.progress?.look, data.look, !teacher)
  const c = data.course, order = useMemo(() => (c ? c.tracks.flatMap((t) => t.ch).filter((n) => c.lessons.some((l) => l.n === n)) : []), [c]), sum = useMemo(() => (c ? summary(c, data.progress, order) : null), [c, data.progress, order])
  /* a link opens at the top; going back returns to the place where the page was left */
  const places = useRef({}), here0 = useRef(route), forward = useRef(false)
  useEffect(() => {
    const box = () => main.current?.closest('dialog') || document.scrollingElement, tap = (e) => { if (e.target.closest?.('a[href^="#"]')) forward.current = true }, note0 = () => { places.current[here0.current] = box().scrollTop }
    const f = () => { const to = read(), at = forward.current ? 0 : places.current[to] || 0; forward.current = false; here0.current = to; setRoute(to); if (to.startsWith('c/')) box().scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(() => { if (!to.startsWith('c/')) box().scrollTo(0, at) })) }
    document.addEventListener('click', tap, true); window.addEventListener('scroll', note0, { passive: true, capture: true }); window.addEventListener('hashchange', f); return () => { document.removeEventListener('click', tap, true); window.removeEventListener('scroll', note0, { capture: true }); window.removeEventListener('hashchange', f) }
  }, [])
  const out = useCallback((e) => { if (e.code === 401) onLeave('הסתיים זמן ההתחברות. נכנסים שוב'); return e }, [onLeave])
  /* saving: first on this device, then on the server. Until the server said yes it stays here, also when the page is closed or there is no connection */
  const persist = useCallback(() => { if (!teacher) keepQueue(key, merge(flying.current, queue.current), base.current) }, [key, teacher])
  const flush = useCallback(async (last = false) => {
    clearTimeout(timer.current); const p = queue.current; if (!Object.keys(p).length || Object.keys(flying.current).length) return; const loud = LOUD.some((k) => p[k]); queue.current = {}; flying.current = p; if (loud) setNote('שומר…')
    try { const r = await api('save', { patch: p }, last); base.current = r.at || base.current; flying.current = {}; slow.current = 0; persist(); setOff(false); if (loud) setNote('נשמר'); if (Object.keys(queue.current).length) timer.current = setTimeout(() => flush(), 1200) }
    catch (e) { flying.current = {}; if (e.code === 403 || e.code === 400) { persist(); setNote(e.message); return } queue.current = merge(p, queue.current); persist(); if (e.code === 401) { out(e); return } if (e.code === 0) setOff(true); if (loud) setNote('נשמר במכשיר. יעלה כשיחזור החיבור'); slow.current = Math.min(slow.current + 1, 5); timer.current = setTimeout(() => flush(), 8000 * 2 ** slow.current) }
  }, [api, out, persist])
  /* what a person wrote goes up at once; a place on the page waits, so reading does not send a request for every card */
  const save = useCallback((p) => { setData((d) => ({ ...d, progress: merge(d.progress, Object.keys(p).some((k) => !['pos', 'last', 'time', 'look', 'remind', 'marks', 'notes', 'read', 'goal'].includes(k)) && !(p.units && !Object.values(p.units).some((x) => x.d)) ? { ...p, days: { [dayOf()]: 1 } } : p) })); queue.current = merge(queue.current, p); persist(); clearTimeout(timer.current); timer.current = setTimeout(() => flush(), Object.keys(queue.current).some((k) => !['pos', 'last', 'time'].includes(k)) ? 1200 : 25000) }, [flush, persist])
  const refresh = useCallback(async () => { try { const d = await api('me'); base.current = d.progress?.at || null; setData({ ...d, progress: merge(merge(d.progress || {}, flying.current), queue.current) }); setOff(false); keepMe(d) } catch (e) { if (e.code === 401) out(e); else setOff(true) } }, [api, out])
  useEffect(() => {
    if (teacher) return undefined
    const q = readQueue(key); if (q) { const p = reconcile(first.progress, q.patch, q.base === (first.progress?.at || null)); if (Object.keys(p).length) save(p); else dropQueue() }
    const told = (e) => { if (/^#\/[\w/-]*$/.test(e.data?.go)) { window.location.hash = e.data.go; refresh() } }; navigator.serviceWorker?.addEventListener('message', told)
    let away = 0; const on = () => { slow.current = 0; flush().then(refresh) }, gone = () => setOff(true), seen = () => { if (document.visibilityState === 'hidden') away = Date.now(); else if (away && Date.now() - away > 30 * 60e3) refresh() }
    window.addEventListener('online', on); window.addEventListener('offline', gone); document.addEventListener('visibilitychange', seen); return () => { navigator.serviceWorker?.removeEventListener('message', told); window.removeEventListener('online', on); window.removeEventListener('offline', gone); document.removeEventListener('visibilitychange', seen) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => { if (document.visibilityState === 'hidden') flush(true) }; document.addEventListener('visibilitychange', f); window.addEventListener('pagehide', f); return () => { f(); flush(true); document.removeEventListener('visibilitychange', f); window.removeEventListener('pagehide', f) } }, [flush])
  const [a, b, d, e4] = route.split('/'), n = a === 'c' || a === 'hear' ? +b : a === 'tools' && b ? +b.split('-')[0] : deck, need = Number.isInteger(n) && order.includes(n) && !lessons[n]
  useEffect(() => { if (!need) return; setErr(''); api('chapter', { n }).then((r) => { setLessons((x) => ({ ...x, [n]: r.lesson })); if (!teacher) keepLesson(key, n, r.lesson) }).catch(async (e) => { const kept = !teacher && (e.code === 0 || e.code >= 500) ? await readLesson(key, n) : null; if (kept) { setLessons((x) => ({ ...x, [n]: kept })); setOff(true) } else setErr(e.code === 0 ? 'הפרק הזה עוד לא נשמר במכשיר. הוא ייפתח כשיחזור החיבור' : out(e).message) }) }, [need, n, api, out])
  const getFile = async (f, mode) => (await api('file', { id: f.id, mode })).url
  const voice = async (id) => { try { return (await api('file', { id, mode: 'view' })).url } catch (e) { throw out(e) } }
  const print = (kind) => { flush(); Promise.all(kind === 'folder' ? order.filter((k) => !lessons[k] && Object.keys(data.progress.fill || {}).some((x) => x.startsWith(`${k}-`))).map((k) => api('chapter', { n: k }).then((r) => [k, r.lesson])) : []).then((x) => { const all = { ...lessons, ...Object.fromEntries(x) }; setLessons(all); setPaper({ kind, all }) }).catch((e) => setNote(e.message)) }
  useEffect(() => { if (!paper) return undefined; const f = () => setPaper(null); window.addEventListener('afterprint', f, { once: true }); const t = setTimeout(() => window.print(), 250); return () => { clearTimeout(t); window.removeEventListener('afterprint', f) } }, [paper])
  useEffect(() => { if (!note || note.startsWith('לא נשמר')) return undefined; const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t) }, [note])
  useEffect(() => (phone && main.current ? keepBar(main.current.parentElement) : undefined), [phone, !!data.course]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (file && dlg.current && !dlg.current.open) dlg.current.showModal() }, [file])
  const cx = {
    look, setLook: (v) => save({ look: v }), resetLook: () => save({ look: { ...PLAIN, ...data.look } }),
    data, order, sum, next: c && nextUnit(c, data.progress, order), rights: data.me.rights, save, lesson: (k) => lessons[k], phone, cards, asPage: (on) => { setPage(on); try { localStorage.setItem('acad-page', on ? '1' : '0') } catch { /* private window */ } }, off, go: (h) => { forward.current = true; window.location.hash = `#/${h}` }, turn: (h) => { window.history.replaceState(window.history.state, '', `#/${h}`); here0.current = h; setRoute(h) }, finished: setWon, retry: () => { setErr(''); setLessons((x) => ({ ...x })); refresh() }, call: (t, x) => api(t, x).catch((e) => { throw out(e) }),
    open: (k, u) => save({ units: { [`${k}-${u}`]: { o: 1 } }, last: `${k}-${u}` }), present: (k) => setDeck(k), summary: (k) => { api('summary', { n: k }).catch(() => {}) },
    quiz: async (k, q, x) => { const r = await api('quiz', { n: k, q, a: x }).catch((e) => { throw out(e) }); setData((o) => ({ ...o, progress: { ...o.progress, days: { ...o.progress.days, [dayOf()]: 1 }, quiz: { ...o.progress.quiz, [k]: { ...o.progress.quiz?.[k], [q]: r } } } })); return r },
    mistakes: () => api('mistakes').catch((e) => { throw out(e) }), train: (x) => api('train', x).catch((e) => { throw out(e) }), half: async (id) => { const r = await api('half', { id }).catch((e) => { throw out(e) }); setData((o) => ({ ...o, progress: { ...o.progress, help: { ...o.progress.help, [id]: r.day } } })); return r }, answer: async (x) => { const r = await api('answer', x).catch((e) => { throw out(e) }); if (r.kept) setData((o) => ({ ...o, progress: { ...o.progress, days: { ...o.progress.days, [dayOf()]: 1 }, bank: { ...o.progress.bank, ...r.healed, [x.id]: r.kept } } })); return r },
    send: async (kind, module, body) => { const r = await api('send', { kind, module, body }).catch((e) => { throw out(e) }); setData((o) => ({ ...o, messages: [r.message, ...o.messages], progress: kind === 'work' ? { ...o.progress, sent: { ...o.progress.sent, [module]: r.message.created_at } } : o.progress })) },
    voice, view: async (f, page) => { setFile({ f, page }); try { const url = await getFile(f, 'view'); setFile((x) => (x?.f.id === f.id ? { f, page, url } : x)) } catch (e) { setFile((x) => (x ? { f, error: out(e).message } : x)) } },
    download: async (f) => { try { const x = document.createElement('a'); x.href = await getFile(f, 'download'); x.rel = 'noopener'; document.body.append(x); x.click(); x.remove(); setNote(`"${f.title}" יורד`) } catch (e) { setNote(out(e).message) } },
    leave: async (t) => { await flush(); await pushOff(api).catch(() => {}); if (off && !window.confirm('אין חיבור. מה שעוד לא עלה לשרת יימחק מהמכשיר. לצאת בכל זאת?')) return; await api(t).catch(() => {}); await forget(); onLeave('') }, printFolder: () => print('folder'), printPaper: () => print('paper'),
  }
  if (!c) return <div className="ac ac-gate"><div className="ac-card"><img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" /><h1>אין כרגע קורס פתוח</h1><p>שלום {data.me.name}. הגישה לקורס הסתיימה, או שעוד לא נפתחה. פונים למנהל התוכנית.</p><button type="button" className="ac-btn" onClick={() => cx.leave('logout')}>יציאה</button></div></div>
  const view = a === 'c' ? (!order.includes(+b) ? <Closed /> : lessons[+b] ? <Lesson l={lessons[+b]} u={Math.min(3, Math.max(0, +d || 0))} step={/^\d+$/.test(e4 || '') ? +e4 : null} cx={cx} /> : err ? <div className="ac-card is-in" role="alert"><h1>הפרק לא נפתח</h1><p>{err}</p><a className="ac-btn is-main" href="#/map">לכל הפרקים</a></div> : <Bones />) : a === 'hear' ? (!order.includes(+b) ? <Closed /> : <Hear key={b} cx={cx} n={+b} l={lessons[+b]} />) : a === 'map' ? <Roadmap cx={cx} /> : a === 'tools' ? <Toolkit cx={cx} open={b} /> : a === 'files' ? <Files cx={cx} /> : a === 'words' ? <Words cx={cx} /> : a === 'me' ? (b === 'set' ? <SetUp cx={cx} /> : b === 'notes' ? <Notebook cx={cx} /> : b === 'know' ? <Know cx={cx} at={d} /> : b === 'state' ? <State cx={cx} /> : <Progress cx={cx} />) : a === 'find' ? <Find cx={cx} /> : a === 'plot' && c.lessons.some((l) => l.show === 'plot') ? <><a className="ac-back" href="#/tools"><Icon n="prev" size={18} /> לארגז הכלים</a><h1 className="ac-sr">המגרש נבנה מולכם</h1><Plot /></> : a === 'deal' ? <Deal cx={cx} /> : a === 'review' ? <Review cx={cx} /> : a === 'train' ? <Train cx={cx} at={b} /> : a === 'about' ? <About cx={cx} /> : a === 'talk' && c.talk && cx.rights.tools ? <Talk cx={cx} /> : a === 'budget' && c.budget && cx.rights.tools ? <Budget key={b || 'all'} cx={cx} id={b} /> : a === 'probe' && c.probe && cx.rights.tools ? <Probe key={b || 'all'} cx={cx} id={b} /> : a === 'sim' && c.run && cx.rights.tools ? <Sim cx={cx} /> : <Home cx={cx} />
  const here = a === 'c' || a === 'hear' ? 'map' : a === 'plot' ? 'tools' : ['sim', 'talk', 'probe', 'budget', 'review'].includes(a) ? 'train' : a, focus = (a === 'train' && !!b) || (cards && a === 'c' && order.includes(+b)) || (a === 'sim' && !!c.run && data.me.rights.tools) || (a === 'talk' && !!c.talk && data.me.rights.tools) || (a === 'probe' && !!c.probe && data.me.rights.tools) || (a === 'budget' && !!c.budget && data.me.rights.tools), spot = a === 'me' && b === 'notes' ? 'me/notes' : here, hub = Object.keys(HUBS).find((k) => HUBS[k].some(([h]) => h === spot)), tab = hub || (here === 'about' ? 'me' : here)
  /* pull down on a phone: what the mentor wrote and the permissions come again */
  const drag = useRef(null), touch = phone && !focus && !teacher ? {
    onTouchStart: (e) => { drag.current = document.scrollingElement.scrollTop <= 0 && !document.querySelector('dialog[open]') ? e.touches[0].clientY : null }, onTouchMove: (e) => { if (drag.current !== null) setPull(Math.max(0, Math.min(90, (e.touches[0].clientY - drag.current) / 2.4))) },
    onTouchEnd: () => { if (pull > 62) { setPull(62); flush().then(refresh).then(() => setPull(0)) } else setPull(0); drag.current = null }, onTouchCancel: () => { setPull(0); drag.current = null } } : {}
  return <div className={`ac${focus ? ' is-focus' : ''}`} data-tone={a === 'c' && focus ? toneOf(+b) : undefined} dir="rtl" {...skin} {...touch}><a className="ac-skip" href="#ac-main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>דילוג לתוכן</a>
    <aside className="ac-side"><a href="#/" className="ac-logo"><img src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס" /><b>ACADEMY</b></a>{sum && <Here cx={cx} />}<a href="#/find" className="ac-find" aria-label="חיפוש" aria-current={a === 'find' ? 'page' : undefined}><Icon n="find" size={22} /><span>חיפוש</span></a>{!phone && <nav aria-label="ניווט">{TABS.map(([g, list]) => <div key={g || 'top'} className="nv" role={g ? 'group' : undefined} aria-label={g || undefined}>{g && <small aria-hidden="true">{g}</small>}{list.map(([h, i, t]) => <a key={h} href={`#/${h}`} className={spot === h ? 'is-on' : ''} aria-current={spot === h ? 'page' : undefined}><Mark k={i} size={26} /><span>{t}</span></a>)}</div>)}</nav>}{a === 'c' && !phone && <ol className="ac-chapters" aria-label="הפרקים">{order.map((k) => { const s = sum.chapters.find((x) => x.n === k); return <li key={k}><a href={`#/c/${k}/0`} className={k === +b ? 'is-on' : ''}><i>{s.complete ? <Icon n="check" size={14} /> : k}</i><span>{c.lessons.find((l) => l.n === k).title}</span></a></li> })}</ol>}<div className="ac-low"><button type="button" className="ac-aa" onClick={() => looks.current.showModal()} aria-label="התצוגה שלי: פונט, גודל וצבעים"><b aria-hidden="true">אא</b><span>התצוגה שלי</span></button><a href="#/about" className="ac-about">על התוכנית וזכויות</a></div></aside>
    <dialog ref={looks} className="ac-looks" aria-label="התצוגה שלי" onClick={(e) => e.target === looks.current && looks.current.close()}><header {...sheet}><h2>התצוגה שלי</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => looks.current.close()}><Icon n="close" /></button></header><Look look={look} onChange={cx.setLook} onReset={cx.resetLook} /><p className="ac-dim">נשמר בחשבון שלכם, ומופיע בכל מכשיר שתיכנסו ממנו.</p></dialog>
    <div className="ac-main" id="ac-main" ref={main} tabIndex={-1} role="main">{off && !focus && <p className="ac-off" role="status"><b>אין חיבור לאינטרנט.</b> אפשר להמשיך בפרקים שכבר פתחתם. מה שתכתבו נשמר ויעלה לבד.</p>}{phone && hub && !focus && !(a === 'tools' && b) && <nav className="ac-seg" aria-label={hub === 'files' ? 'ספרייה' : 'תרגול'}>{HUBS[hub].map(([h, i, t]) => <a key={h} href={`#/${h}`} aria-current={spot === h ? 'page' : undefined}><Mark k={i} size={22} />{t}</a>)}</nav>}{a === 'me' && b !== 'notes' && <nav className="ac-seg is-me" aria-label="אני">{ME.map(([h, t, i]) => <a key={h} href={`#/${h}`} aria-current={h === (['set', 'know', 'state'].includes(b) ? `me/${b}` : 'me') ? 'page' : undefined}><Mark k={i} size={22} />{t}</a>)}</nav>}<div className="ac-page" key={a === 'c' ? 'c' : route}>{view}</div><footer className="ac-foot"><span>© {new Date().getFullYear()} קבוצת קורקוס | כל הזכויות שמורות</span></footer></div>
    <span className="ac-note" role="status">{note}</span>{pull > 0 && <span className="ac-pull" aria-hidden="true" style={{ transform: `translateY(${pull}px) rotate(${pull * 4}deg)` }}><Icon n="reset" /></span>}
    {phone && !focus && <nav className="ac-tabs" aria-label="ניווט">{[['', 'home', 'בית'], ['map', 'chapters', 'הפרקים'], ['train', 'practice', 'תרגול'], ['files', 'library', 'ספרייה'], ['me', 'me', 'אני']].map(([h, i, t]) => <a key={h} href={`#/${h}`} aria-current={tab === h ? 'page' : undefined}><Mark k={i} size={26} /><span>{t}</span></a>)}</nav>}
    {won !== null && <Finished n={won} cx={cx} skin={skin} lesson={lessons[won]} onClose={() => setWon(null)} />}
    {deck !== null && lessons[deck] && createPortal(<Deck key={deck} skin={skin} l={lessons[deck]} by={c.by} teacher={teacher} onClose={() => setDeck(null)} onNext={order[order.indexOf(deck) + 1] !== undefined ? () => setDeck(order[order.indexOf(deck) + 1]) : null} />, main.current?.closest('dialog') || document.body)}
    {file && <dialog ref={dlg} className="ac-view" aria-label={file.f.title} onCancel={(e) => { e.preventDefault(); if (!document.fullscreenElement) setFile(null) }}><Suspense fallback={null}><Viewer key={file.f.id} item={file.f} start={file.page} mine={{ at: data.progress.read?.[file.f.id], save: (v) => save({ read: { [file.f.id]: v } }) }} near={file.f.module >= 0 ? data.files.filter((x) => x.module === file.f.module && x.id !== file.f.id).map((x) => ({ id: x.id, title: shortTitle({ ...x, internal: false }), desc: descOf(x), open: () => cx.view(x) })) : []} source={file.url && { url: file.url }} error={file.error} onClose={() => setFile(null)} actions={cx.rights.download && <button type="button" className="lb-b has-text" onClick={() => cx.download(file.f)}><Icon n="down" /><span>הורדה</span></button>} /></Suspense></dialog>}
    {paper && createPortal(<Paper {...paper} data={data} order={order} skin={skin} />, document.body)}
  </div>
}
/* the shape of a chapter, while it is on its way */
const Bones = () => <LogoLoad page label="פותחים את הפרק" dark={document.querySelector('.ac')?.dataset.theme === 'dark'} />
const Closed = () => <div className="ac-card"><h1>הפרק הזה סגור</h1><p>הוא לא נפתח בחשבון שלכם. אם זו טעות, כתבו למנטור.</p><a className="ac-btn is-main" href="#/map">למפת התוכנית</a></div>
function Paper({ kind, all, data, order, skin }) {
  const c = data.course, today = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long' }).format(new Date()), foot = <footer>© {new Date().getFullYear()} קבוצת קורקוס. כל הזכויות שמורות</footer>
  if (kind === 'paper') return <div className="ac-print is-paper" dir="rtl" style={skin.style}><img src="/kurkoos-logo-h.svg" alt="" /><p>Kurkoos Academy</p><h1>אישור השתתפות</h1><h2>{data.me.name}</h2><p>השלימו את {c.name}: {order.length} פרקים, מבחנים ומשימות מעשיות.</p><p>{today}</p><div className="sign"><span>חתימה</span></div><small>האישור מעיד על השתתפות והשלמת המשימות. הוא לא תואר אקדמי ולא רישיון מקצועי.</small>{foot}</div>
  const deal = DEAL.filter(([n]) => (data.progress.deal?.[n]?.t || '').trim())
  return <div className="ac-print" dir="rtl" style={skin.style}><img src="/kurkoos-logo-h.svg" alt="" /><h1>תיק היזם של {data.me.name}</h1><p>{today}</p>{deal.length > 0 && <section><h2>תיק העסקה</h2><dl>{deal.map(([n, h]) => <div key={n}><dt>{h}{{ go: ', ממשיכים', stop: ', עוצרים', wait: ', ממשיכים רק אם' }[data.progress.deal[n].go] || ''}</dt><dd>{n === 1 && data.progress.deal[1].g && data.progress.deal[1].h ? `גוש ${data.progress.deal[1].g}, חלקה ${data.progress.deal[1].h}. ` : ''}{data.progress.deal[n].t}</dd></div>)}</dl></section>}{order.map((n) => { const l = all[n], rows = l ? l.tools.map((t, i) => [t, data.progress.fill?.[`${n}-${i}`] || {}]).filter(([, v]) => Object.values(v).some((x) => String(x).trim())) : [], work = data.messages.filter((m) => m.kind === 'work' && m.module === n); return rows.length || work.length ? <section key={n}><h2>{l?.title || c.lessons.find((x) => x.n === n).title}</h2>{rows.map(([t, v]) => <div key={t.title}><h3>{t.title}</h3><dl>{t.items.map((x, i) => (v[i] ? <div key={x}><dt>{x}</dt><dd>{v[i]}</dd></div> : null))}</dl></div>)}{work.map((m) => <div key={m.id}><h3>המשימה שהוגשה</h3><p>{m.body}</p>{m.reply && <p><b>משוב:</b> {m.reply}</p>}</div>)}</section> : null })}<small>כלי עזר ללימוד. לא מחליף בדיקה של שמאי, עורך דין, יועץ מס או איש מקצוע אחר.</small>{foot}</div>
}
