import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PLAIN } from '../../lib/look.js'
import { DEAL, nextUnit, summary } from '../../lib/academy/core.js'
import Look from '../library/Look.jsx'
import { Icon } from '../library/ui.jsx'
import { useLook } from './useLook.js'
import { merge } from './api.js'
import Deck from './Deck.jsx'
import Lesson from './Lesson.jsx'
import { Deal, Review } from './Memory.jsx'
import { About, Files, Home, Me, Roadmap, Toolkit, Words } from './Views.jsx'
import './academy.css'
const Viewer = lazy(() => import('../library/Viewer.jsx'))
const TABS = [['', 'home', 'בית'], ['map', 'map', 'המסלול'], ['deal', 'folder', 'תיק עסקה'], ['tools', 'tools', 'כלים'], ['files', 'files', 'ספרייה'], ['words', 'words', 'מילון'], ['me', 'user', 'הדרך שלי']]
const read = () => window.location.hash.replace(/^#\/?/, '')

/* The whole learning area. `api` is the student's own connection (api.js), or the office's preview, which saves nothing */
export default function Portal({ data: first, api, onLeave, teacher = false }) {
  const [data, setData] = useState(first), [route, setRoute] = useState(read), [lessons, setLessons] = useState({}), [note, setNote] = useState(''), [deck, setDeck] = useState(null), [file, setFile] = useState(null), [err, setErr] = useState(''), [paper, setPaper] = useState(null), queue = useRef({}), timer = useRef(0), main = useRef(null), dlg = useRef(null), looks = useRef(null), [look, skin] = useLook(data.progress?.look, data.look, !teacher)
  const c = data.course, order = useMemo(() => (c ? c.tracks.flatMap((t) => t.ch).filter((n) => c.lessons.some((l) => l.n === n)) : []), [c]), sum = useMemo(() => (c ? summary(c, data.progress, order) : null), [c, data.progress, order])
  useEffect(() => { const f = () => { setRoute(read()); window.scrollTo(0, 0); main.current?.closest('dialog')?.scrollTo(0, 0) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  const out = useCallback((e) => { if (e.code === 401) onLeave('הסתיים זמן ההתחברות. נכנסים שוב'); return e }, [onLeave])
  const flush = useCallback(async (last = false) => {
    clearTimeout(timer.current); const p = queue.current; if (!Object.keys(p).length) return; queue.current = {}; setNote('שומר…')
    try { await api('save', { patch: p }, last); setNote('נשמר') } catch (e) { if (e.code === 401) { out(e); return } if (e.code === 403) { setNote(e.message); return } queue.current = merge(p, queue.current); setNote('לא נשמר. ננסה שוב'); timer.current = setTimeout(() => flush(), 8000) }
  }, [api, out])
  const save = useCallback((p) => { setData((d) => ({ ...d, progress: merge(d.progress, p) })); queue.current = merge(queue.current, p); clearTimeout(timer.current); timer.current = setTimeout(() => flush(), 1200) }, [flush])
  useEffect(() => { const f = () => { if (document.visibilityState === 'hidden') flush(true) }; document.addEventListener('visibilitychange', f); window.addEventListener('pagehide', f); return () => { f(); flush(true); document.removeEventListener('visibilitychange', f); window.removeEventListener('pagehide', f) } }, [flush])
  const [a, b, d] = route.split('/'), n = a === 'c' ? +b : a === 'tools' && b ? +b.split('-')[0] : deck, need = Number.isInteger(n) && order.includes(n) && !lessons[n]
  useEffect(() => { if (!need) return; setErr(''); api('chapter', { n }).then((r) => setLessons((x) => ({ ...x, [n]: r.lesson }))).catch((e) => setErr(out(e).message)) }, [need, n, api, out])
  const getFile = async (f, mode) => (await api('file', { id: f.id, mode })).url
  const print = (kind) => { flush(); Promise.all(kind === 'folder' ? order.filter((k) => !lessons[k] && Object.keys(data.progress.fill || {}).some((x) => x.startsWith(`${k}-`))).map((k) => api('chapter', { n: k }).then((r) => [k, r.lesson])) : []).then((x) => { const all = { ...lessons, ...Object.fromEntries(x) }; setLessons(all); setPaper({ kind, all }) }).catch((e) => setNote(e.message)) }
  useEffect(() => { if (!paper) return undefined; const f = () => setPaper(null); window.addEventListener('afterprint', f, { once: true }); const t = setTimeout(() => window.print(), 250); return () => { clearTimeout(t); window.removeEventListener('afterprint', f) } }, [paper])
  useEffect(() => { if (!note || note.startsWith('לא נשמר')) return undefined; const t = setTimeout(() => setNote(''), 2600); return () => clearTimeout(t) }, [note])
  useEffect(() => { if (file && dlg.current && !dlg.current.open) dlg.current.showModal() }, [file])
  const cx = {
    look, setLook: (v) => save({ look: v }), resetLook: () => save({ look: { ...PLAIN, ...data.look } }),
    data, order, sum, next: c && nextUnit(c, data.progress, order), rights: data.me.rights, save, lesson: (k) => lessons[k], go: (h) => { window.location.hash = `#/${h}` }, call: (t, x) => api(t, x).catch((e) => { throw out(e) }),
    open: (k, u) => save({ units: { [`${k}-${u}`]: { o: 1 } }, last: `${k}-${u}` }), present: (k) => setDeck(k), summary: (k) => { api('summary', { n: k }).catch(() => {}) },
    quiz: async (k, q, x) => { const r = await api('quiz', { n: k, q, a: x }).catch((e) => { throw out(e) }); setData((o) => ({ ...o, progress: { ...o.progress, quiz: { ...o.progress.quiz, [k]: { ...o.progress.quiz?.[k], [q]: r } } } })); return r },
    send: async (kind, module, body) => { const r = await api('send', { kind, module, body }).catch((e) => { throw out(e) }); setData((o) => ({ ...o, messages: [r.message, ...o.messages], progress: kind === 'work' ? { ...o.progress, sent: { ...o.progress.sent, [module]: r.message.created_at } } : o.progress })) },
    view: async (f) => { setFile({ f }); try { const url = await getFile(f, 'view'); setFile((x) => (x?.f.id === f.id ? { f, url } : x)) } catch (e) { setFile((x) => (x ? { f, error: out(e).message } : x)) } },
    download: async (f) => { try { const x = document.createElement('a'); x.href = await getFile(f, 'download'); x.rel = 'noopener'; document.body.append(x); x.click(); x.remove(); setNote(`"${f.title}" יורד`) } catch (e) { setNote(out(e).message) } },
    leave: async (t) => { await flush(); await api(t).catch(() => {}); onLeave('') }, printFolder: () => print('folder'), printPaper: () => print('paper'),
  }
  if (!c) return <div className="ac ac-gate"><div className="ac-card"><img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" /><h1>אין כרגע קורס פתוח</h1><p>שלום {data.me.name}. הגישה לקורס הסתיימה, או שעוד לא נפתחה. פונים למנהל התוכנית.</p><button type="button" className="ac-btn" onClick={() => cx.leave('logout')}>יציאה</button></div></div>
  const view = a === 'c' ? (!order.includes(+b) ? <Closed /> : lessons[+b] ? <Lesson l={lessons[+b]} u={Math.min(3, Math.max(0, +d || 0))} cx={cx} /> : <p role="status" className="ac-wait">{err || 'פותחים את הפרק…'}</p>) : a === 'map' ? <Roadmap cx={cx} /> : a === 'tools' ? <Toolkit cx={cx} open={b} /> : a === 'files' ? <Files cx={cx} /> : a === 'words' ? <Words cx={cx} /> : a === 'me' ? <Me cx={cx} /> : a === 'deal' ? <Deal cx={cx} /> : a === 'review' ? <Review cx={cx} /> : a === 'about' ? <About cx={cx} /> : <Home cx={cx} />
  const here = a === 'c' ? 'map' : a
  return <div className="ac" dir="rtl" {...skin}><a className="ac-skip" href="#ac-main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>דילוג לתוכן</a>
    <aside className="ac-side"><a href="#/" className="ac-logo"><img src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס" /><b>ACADEMY</b></a><nav aria-label="ניווט">{TABS.map(([h, i, t]) => <a key={h} href={`#/${h}`} className={here === h ? 'is-on' : ''} aria-current={here === h ? 'page' : undefined}><Icon n={i} size={22} /><span>{t}</span></a>)}</nav>{a === 'c' && <ol className="ac-chapters" aria-label="הפרקים">{order.map((k) => { const s = sum.chapters.find((x) => x.n === k); return <li key={k}><a href={`#/c/${k}/0`} className={k === +b ? 'is-on' : ''}><i>{s.complete ? <Icon n="check" size={14} /> : k}</i><span>{c.lessons.find((l) => l.n === k).title}</span></a></li> })}</ol>}<div className="ac-low"><button type="button" className="ac-aa" onClick={() => looks.current.showModal()} aria-label="התצוגה שלי: פונט, גודל וצבעים"><b aria-hidden="true">אא</b><span>התצוגה שלי</span></button><a href="#/about" className="ac-about">על התוכנית וזכויות</a></div></aside>
    <dialog ref={looks} className="ac-looks" aria-label="התצוגה שלי" onClick={(e) => e.target === looks.current && looks.current.close()}><header><h2>התצוגה שלי</h2><button type="button" className="ac-ic" aria-label="סגירה" onClick={() => looks.current.close()}><Icon n="close" /></button></header><Look look={look} onChange={cx.setLook} onReset={cx.resetLook} /><p className="ac-dim">נשמר בחשבון שלכם, ומופיע בכל מכשיר שתיכנסו ממנו.</p></dialog>
    <div className="ac-main" id="ac-main" ref={main} tabIndex={-1} role="main">{view}<footer className="ac-foot"><span>© {new Date().getFullYear()} {c.by && `${c.by}, `}קבוצת קורקוס. כל הזכויות שמורות. לשימוש אישי של {data.me.name}</span><a href="#/about">כללי שימוש</a></footer></div>
    <span className="ac-note" role="status">{note}</span>
    {deck !== null && lessons[deck] && createPortal(<Deck key={deck} skin={skin} l={lessons[deck]} by={c.by} teacher={teacher} onClose={() => setDeck(null)} onNext={order[order.indexOf(deck) + 1] !== undefined ? () => setDeck(order[order.indexOf(deck) + 1]) : null} />, main.current?.closest('dialog') || document.body)}
    {file && <dialog ref={dlg} className="ac-view" aria-label={file.f.title} onCancel={(e) => { e.preventDefault(); if (!document.fullscreenElement) setFile(null) }}><Suspense fallback={null}><Viewer item={{ ...file.f, uploaded: file.f.updated }} source={file.url && { url: file.url }} error={file.error} onClose={() => setFile(null)} actions={cx.rights.download && <button type="button" className="lb-b has-text" onClick={() => cx.download(file.f)}><Icon n="down" /><span>הורדה</span></button>} /></Suspense></dialog>}
    {paper && createPortal(<Paper {...paper} data={data} order={order} skin={skin} />, document.body)}
  </div>
}
const Closed = () => <div className="ac-card"><h1>הפרק הזה סגור</h1><p>הוא לא נפתח בחשבון שלכם. אם זו טעות, כתבו למנטור.</p><a className="ac-btn is-main" href="#/map">למפת התוכנית</a></div>
function Paper({ kind, all, data, order, skin }) {
  const c = data.course, today = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'long' }).format(new Date()), foot = <footer>© {new Date().getFullYear()} קבוצת קורקוס. כל הזכויות שמורות</footer>
  if (kind === 'paper') return <div className="ac-print is-paper" dir="rtl" style={skin.style}><img src="/kurkoos-logo-h.svg" alt="" /><p>Kurkoos Academy</p><h1>אישור השתתפות</h1><h2>{data.me.name}</h2><p>השלימו את {c.name}: {order.length} פרקים, מבחנים ומשימות מעשיות.</p><p>{today}</p><div className="sign"><span>חתימה</span></div><small>האישור מעיד על השתתפות והשלמת המשימות. הוא לא תואר אקדמי ולא רישיון מקצועי.</small>{foot}</div>
  const deal = DEAL.filter(([n]) => (data.progress.deal?.[n]?.t || '').trim())
  return <div className="ac-print" dir="rtl" style={skin.style}><img src="/kurkoos-logo-h.svg" alt="" /><h1>תיק היזם של {data.me.name}</h1><p>{today}</p>{deal.length > 0 && <section><h2>תיק העסקה</h2><dl>{deal.map(([n, h]) => <div key={n}><dt>{h}{{ go: ', ממשיכים', stop: ', עוצרים', wait: ', ממשיכים רק אם' }[data.progress.deal[n].go] || ''}</dt><dd>{data.progress.deal[n].t}</dd></div>)}</dl></section>}{order.map((n) => { const l = all[n], rows = l ? l.tools.map((t, i) => [t, data.progress.fill?.[`${n}-${i}`] || {}]).filter(([, v]) => Object.values(v).some((x) => String(x).trim())) : [], work = data.messages.filter((m) => m.kind === 'work' && m.module === n); return rows.length || work.length ? <section key={n}><h2>{l?.title || c.lessons.find((x) => x.n === n).title}</h2>{rows.map(([t, v]) => <div key={t.title}><h3>{t.title}</h3><dl>{t.items.map((x, i) => (v[i] ? <div key={x}><dt>{x}</dt><dd>{v[i]}</dd></div> : null))}</dl></div>)}{work.map((m) => <div key={m.id}><h3>המשימה שהוגשה</h3><p>{m.body}</p>{m.reply && <p><b>משוב:</b> {m.reply}</p>}</div>)}</section> : null })}<small>כלי עזר ללימוד. לא מחליף בדיקה של שמאי, עורך דין, יועץ מס או איש מקצוע אחר.</small>{foot}</div>
}
