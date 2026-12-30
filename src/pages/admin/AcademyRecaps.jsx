import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { attachName, recapMail } from '../../lib/academy/recap.js'
import { plainError, toast } from '../../lib/toast.js'
import { Button, Selector, TextArea, TextInput } from '../../components/astryx/Office.jsx'
import './AcademyRecaps.css'

/* The summaries of the lessons: ten drafts that are ready, each with the pages of its lesson. The office chooses a student and presses; the letter goes out from the mail of Afik Hanahal.
   Students never see this screen, and the drafts are not part of what the server gives them */
const api = (type, b) => adminPost('academy', { ...b, type }), WAIT = 6
const when = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t))
const BACK = { ok: '', declined: 'החיבור בוטל בחלון של Google.', scope: 'לא סומנה ההרשאה לשלוח מיילים. מחברים שוב, ומסמנים את התיבה.', account: 'נבחר חשבון אחר. מתחברים עם החשבון של אפיק הנחל.', state: 'עבר יותר מדי זמן. מחברים שוב.', staff: 'רק צוות האתר יכול לחבר את המייל.', failed: 'החיבור לא הצליח. מנסים שוב.' }
const lines = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean)
function Letter({ html, title }) {
  const ref = useRef(null), [h, setH] = useState(640), fit = () => { const b = ref.current?.contentDocument?.body; if (b) setH(b.scrollHeight + 4) }
  return <iframe ref={ref} className="rcp-mail" title={title} sandbox="allow-same-origin" srcDoc={html.replace('<head>', '<head><base target="_blank">')} style={{ height: h }} onLoad={fit} />
}
export default function Recaps({ course }) {
  const [x, setX] = useState(null), [err, setErr] = useState(''), [n, setN] = useState(null), [who, setWho] = useState(''), [draft, setDraft] = useState({}), [note, setNote] = useState(''), [edit, setEdit] = useState(false), [left, setLeft] = useState(0), [busy, setBusy] = useState(false), timer = useRef(0), box = useRef(null)
  const load = useCallback(() => api('s-recaps', { id: course.id }).then((r) => { setX(r); setErr(''); setN((k) => k ?? r.recaps[0]?.n ?? null) }).catch((e) => setErr(plainError(e))), [course.id]); useEffect(() => { load() }, [load])
  useEffect(() => { const u = new URL(window.location.href), m = u.searchParams.get('mail'); if (!m) return; if (m === 'ok') toast.success('המייל של אפיק הנחל מחובר'); else toast.error(BACK[m] || BACK.failed); u.searchParams.delete('mail'); window.history.replaceState(window.history.state, '', u) }, [])
  useEffect(() => () => clearInterval(timer.current), [])
  const own = x?.recaps.find((r) => r.n === n), r = draft[n] || own, title = x?.titles.find((t) => t.n === n)?.title || '', s = x?.students.find((k) => k.email === who), file = x?.files[n], past = x?.sent.find((k) => k.n === n && k.email === who), last = x && !x.recaps.some((k) => k.n > n)
  const mail = useMemo(() => (r && r.learned.length ? recapMail({ recap: r, title, name: s?.name || '', note, last }) : null), [r, title, s, note, last])
  if (err) return <div className="ap-stack"><p role="alert">{err}</p><div><Button label="ניסיון נוסף" onClick={load} /></div></div>
  if (!x) return <p role="status">טוען את הסיכומים…</p>
  const connect = async () => { try { window.location.href = (await api('s-recap-connect')).url } catch (e) { toast.error(e.message) } }
  const link = !x.box.on && <div className="rcp-link" role="status"><p><b>{x.box.expired ? 'החיבור למייל פג.' : 'צעד אחד לפני השליחה הראשונה:'}</b> מחברים פעם אחת את המייל של אפיק הנחל. ההרשאה היא לשלוח בלבד, בלי לקרוא מיילים.</p>{x.box.can ? <Button variant="primary" label="חיבור המייל" onClick={connect} /> : <span>חסרים מפתחות של Google באתר.</span>}</div>
  if (!own) return <div className="rcp">{link}<div className="rcp-none"><h4>עוד אין סיכומי שיעור בקורס</h4><p>מעלים את הקובץ של סיכומי השיעור במרכז הידע, ואז מרעננים את העמוד. עשרת הסיכומים והמסמכים שלהם יופיעו כאן.</p></div></div>
  const put = (k) => (v) => setDraft({ ...draft, [n]: { ...r, [k]: k === 'learned' ? v.split('\n') : v } }), clean = { ...r, learned: lines(r.learned.join('\n')) }, changed = !!draft[n] && JSON.stringify(clean) !== JSON.stringify(own), stop = () => { clearInterval(timer.current); setLeft(0) }
  const ready = x.box.on && !!s && !!file && clean.topic.trim() && clean.learned.length > 0, first = (t) => t.split(/\s+/)[0]
  const go = async () => { setBusy(true); try { const a = await api('s-recap-send', { id: course.id, recap: clean, email: who, note, again: !!past && past.state !== 'failed' }); toast.success(`סיכום שיעור ${n} נשלח אל ${a.name}`); setNote(''); await load() } catch (e) { toast.error(e.message); await load() } finally { setBusy(false) } }
  const trial = async () => { setBusy(true); try { const a = await api('s-recap-send', { id: course.id, recap: clean, note, trial: true }); toast.success(`נשלח לניסיון אל ${a.email}`) } catch (e) { toast.error(e.message) } finally { setBusy(false) } }
  const press = () => { let k = WAIT; setLeft(k); clearInterval(timer.current); timer.current = setInterval(() => { k -= 1; setLeft(k); if (k <= 0) { clearInterval(timer.current); go() } }, 1000) }
  const save = async () => { setBusy(true); try { const a = await api('s-recap-save', { id: course.id, recap: clean }); setX({ ...x, recaps: a.recaps }); setDraft({ ...draft, [n]: undefined }); setEdit(false); toast.success('הטיוטה נשמרה') } catch (e) { toast.error(e.message) } finally { setBusy(false) } }
  const see = async () => { const w = window.open('', '_blank'); try { const u = (await adminPost('library', { type: 'url', id: file.id })).url; if (w) w.location = u; else window.location.href = u } catch (e) { w?.close(); toast.error(e.message) } }
  const choose = (k) => { stop(); setN(k); setEdit(false); setNote(''); if (window.matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'start' })) }
  return <div className="rcp">
    {link}
    <div className="rcp-who"><Selector label="לאיזה סטודנט שולחים?" value={who || 'none'} isDisabled={busy || left > 0} onChange={(v) => setWho(v === 'none' ? '' : v)} options={[{ value: 'none', label: x.students.length ? 'בוחרים סטודנט' : 'עוד אין סטודנטים' }, ...x.students.map((k) => ({ value: k.email, label: `${k.name}, ${k.email}` }))]} />{s && <p>{(() => { const got = x.sent.filter((k) => k.email === who && k.state === 'sent').length; return got ? `${first(s.name)}: ${got === 1 ? 'סיכום אחד נשלח' : `${got} סיכומים נשלחו`} עד היום.` : `עוד לא נשלחו סיכומים אל ${first(s.name)}.` })()}</p>}</div>
    <div className="rcp-g"><ol className="rcp-list" aria-label="סיכומי השיעור">{x.recaps.map((k) => { const got = who && x.sent.find((q) => q.n === k.n && q.email === who); return <li key={k.n}><button type="button" aria-pressed={k.n === n} disabled={busy || left > 0} onClick={() => choose(k.n)}><i>{k.n}</i><span><b>{x.titles.find((t) => t.n === k.n)?.title}</b><small>{k.topic}</small>{got?.state === 'sent' ? <em className="is-ok">נשלח {when(got.at)}</em> : got?.state === 'unclear' ? <em className="is-no">לא ברור אם יצא</em> : !x.files[k.n] ? <em className="is-no">חסר PDF</em> : null}</span></button></li> })}</ol>
      <section className="rcp-one" ref={box} aria-label={`סיכום שיעור ${n}`}>
        <header><h4>סיכום שיעור {n}: {title}</h4><Button size="sm" variant={edit ? 'primary' : 'secondary'} label={edit ? 'לראות את המייל' : 'עריכה'} isDisabled={left > 0} onClick={() => setEdit(!edit)} /></header>
        {edit ? <div className="rcp-edit"><TextInput label="נושא היום" value={r.topic} onChange={put('topic')} /><TextArea label="מה למדנו, שורה לכל דבר" rows={7} value={r.learned.join('\n')} onChange={put('learned')} /><TextInput label="לזכור" value={r.keep} onChange={put('keep')} /><TextArea label={last ? 'מה עושים עכשיו' : 'עד השיעור הבא'} rows={3} value={r.next} onChange={put('next')} />
          <div className="rcp-acts"><Button variant="primary" label="שמירה לכל הסטודנטים" isDisabled={!changed || busy || !clean.topic.trim() || !clean.learned.length} onClick={save} />{changed && <Button variant="ghost" label="ביטול השינויים" onClick={() => setDraft({ ...draft, [n]: undefined })} />}<small>{changed ? 'בלי שמירה, השינוי ייכנס רק למייל שתשלחו עכשיו.' : 'הטיוטה שמורה.'}</small></div></div>
          : <><TextArea label="משהו אישי, אם רוצים" rows={2} value={note} isDisabled={left > 0} onChange={setNote} placeholder={'למשל: היה כיף היום, והשאלה שלך על הנסח הייתה מצוינת.'} />{mail && <Letter key={`${n}-${who}-${note.length}-${JSON.stringify(clean).length}`} html={mail.html} title={`כך ייראה המייל של שיעור ${n}`} />}</>}
        <div className="rcp-file">{file ? <><span><b>{attachName(n, title)}</b><small>מצורף למייל{file.pages ? `, ${file.pages} עמודים` : ''}. {Math.max(1, Math.round(file.size / 1024))} KB</small></span><Button size="sm" label="פתיחה" onClick={see} /></> : <p><b>חסר ה-PDF של השיעור הזה.</b> מעלים את הקובץ של סיכומי השיעור במרכז הידע.</p>}</div>
        <footer className="rcp-send">{left > 0 ? <><p role="status"><b>נשלח אל {s?.name} בעוד {left}</b></p><Button label="ביטול" onClick={stop} /></> : <><p>{past?.state === 'sent' ? `כבר נשלח אל ${s.name} ב-${when(past.at)}.` : past?.state === 'unclear' ? 'לא ברור אם המייל הקודם יצא. בודקים בתיקיית "נשלח" של אפיק הנחל.' : !s ? 'בוחרים סטודנט, והכול מוכן לשליחה.' : !x.box.on ? 'מחברים את המייל, ואז שולחים.' : `יישלח מהמייל ${x.box.sender}`}</p><Button size="lg" variant="ghost" label="ניסיון אליי" isDisabled={busy || !x.box.on || !file} onClick={trial} /><Button size="lg" variant="primary" isLoading={busy} isDisabled={!ready || busy} label={!s ? 'שליחת הסיכום' : past && past.state !== 'failed' ? `שליחה חוזרת אל ${s.name}` : `שליחה אל ${s.name}`} onClick={press} /></>}</footer>
      </section></div>
    {x.box.on && <p className="rcp-foot">הסיכומים יוצאים מהמייל {x.box.email}. {x.box.via === 'google' && <button type="button" className="ap-link" onClick={() => window.confirm('לנתק את המייל? הסיכומים לא יישלחו עד שמחברים שוב.') && api('s-recap-disconnect').then(load).catch((e) => toast.error(e.message))}>ניתוק</button>}</p>}
  </div>
}
