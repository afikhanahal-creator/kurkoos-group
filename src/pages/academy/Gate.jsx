import { useEffect, useState } from 'react'
import { call } from './api.js'
import { readLook } from '../../lib/look.js'
import { keepMe, readMe, wipe } from './offline.js'
import Portal from './Portal.jsx'
import { useLook } from './useLook.js'
import '../../styles/ui-fonts.css'
import './academy.css'
import './face.css'

/* Sign-in for students. It says the same thing for a wrong address and a wrong password. A set-password code is read from the # and removed at once */
/* our own film, silent, behind the words. The picture is there first, and stays when the phone saves data or asks for less motion */
function Opening() { const [on, setOn] = useState(false), still = navigator.connection?.saveData || window.matchMedia('(prefers-reduced-motion: reduce)').matches; return <><img src="/academy-cast/gate.webp" alt="" />{!still && <video src="https://res.cloudinary.com/hb7875r8/video/upload/v1798438612/kurkoos/academy/w2aeqhdwpipqpekmv4mz.mp4" muted playsInline autoPlay loop disablePictureInPicture disableRemotePlayback tabIndex={-1} className={on ? 'is-on' : ''} onPlaying={() => setOn(true)} />}</> }
const before = readLook('acad'), none = {}
const taken = /^#set=([A-Za-z0-9_-]{43})$/.exec(window.location.hash)?.[1] || ''
if (taken) window.history.replaceState(null, '', window.location.pathname)
/* the same look the person had last time on this device, already on the sign-in page */
function Skin(p) { const [, skin] = useLook(before, none); return <div {...skin} {...p} /> }
export default function Gate() {
  const [data, setData] = useState(undefined), [mode, setMode] = useState(taken ? 'set' : 'in'), [f, setF] = useState({ email: '', password: '', again: '' }), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false)
  const load = () => call('me').then((d) => { setData(d); keepMe(d) }).catch(async (e) => { const kept = e.code === 0 || e.code >= 500 ? await readMe() : null; if (e.code === 401) wipe(); if (kept) { setData(kept); return } setData(null); if (e.code !== 401) setMsg(e.message) })
  useEffect(() => { if (taken) setData(null); else load() }, [])
  useEffect(() => { document.title = data ? 'Kurkoos Academy' : 'כניסה | Kurkoos Academy' }, [data])
  if (data === undefined) return <Skin className="ac ac-gate" role="status" aria-label="טוען"><span className="ac-load" /></Skin>
  if (data) return <Portal data={data} api={call} onLeave={(m) => { setData(null); setMode('in'); setMsg(m); window.location.hash = '' }} />
  const go = async (e) => {
    e.preventDefault(); setMsg(''); if (mode === 'set' && f.password !== f.again) { setMsg('הסיסמאות לא זהות'); return } setBusy(true)
    try { if (mode === 'forgot') { await call('forgot', { email: f.email }); setMsg('אם המייל רשום אצלנו, נשלח אליו קישור. לא הגיע? פנו למנהל התוכנית.') } else { await call(mode === 'set' ? 'setpass' : 'login', mode === 'set' ? { token: taken, password: f.password } : { email: f.email, password: f.password }); await load(); setF({ email: '', password: '', again: '' }) } } catch (x) { setMsg(x.message) } finally { setBusy(false) }
  }
  const T = { in: ['כניסה לקורס', 'כניסה'], forgot: ['שכחתי סיסמה', 'שליחת קישור'], set: ['צעד אחרון: בוחרים סיסמה', 'שמירה וכניסה לקורס'] }[mode], put = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return <Skin className="ac ac-gate" dir="rtl"><div className="ac-gate__art" aria-hidden="true"><Opening /><p>לא רק ללמוד איך עולם הנדל"ן עובד.<br /><b>להבין איך פועלים בתוכו.</b></p></div>
    <main className="ac-card"><img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" /><p className="ac-kick">KURKOOS ACADEMY</p><h1>{T[0]}</h1><form onSubmit={go}>{mode !== 'set' && <label className="ac-field"><span>מייל</span><input type="email" dir="ltr" autoComplete="username" inputMode="email" required value={f.email} onChange={put('email')} /></label>}{mode !== 'forgot' && <label className="ac-field"><span>{mode === 'set' ? 'סיסמה חדשה, לפחות 10 תווים' : 'סיסמה'}</span><input type={show ? 'text' : 'password'} dir="ltr" autoComplete={mode === 'set' ? 'new-password' : 'current-password'} minLength={mode === 'set' ? 10 : undefined} required value={f.password} onChange={put('password')} /></label>}{mode === 'set' && <label className="ac-field"><span>שוב, כדי לוודא</span><input type={show ? 'text' : 'password'} dir="ltr" autoComplete="new-password" required value={f.again} onChange={put('again')} /></label>}{mode !== 'forgot' && <label className="lv-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> הצגת הסיסמה</label>}<p role="alert" className="ac-err">{msg}</p><button type="submit" className="ac-btn is-main is-big" disabled={busy}>{busy ? 'רגע…' : T[1]}</button></form><div className="gt-help">{mode === 'set' ? <p>מכאן והלאה נכנסים עם המייל והסיסמה הזו, מכל מכשיר.</p> : mode === 'in' ? <><p><b>פעם ראשונה כאן?</b> פותחים את הקישור האישי שקיבלתם בוואטסאפ או במייל, ובוחרים סיסמה.</p><p><b>אין לכם קישור?</b> מבקשים אותו ממנהל התוכנית.</p></> : <p>הקישור במייל פעיל שעה אחת.</p>}</div>{mode === 'in' ? <button type="button" className="ac-text" onClick={() => { setMode('forgot'); setMsg('') }}>שכחתי סיסמה</button> : <button type="button" className="ac-text" onClick={() => { setMode('in'); setMsg('') }}>חזרה לכניסה</button>}{mode === 'in' && <p className="ac-dim ac-meet">עוד לא בתוכנית? <a href="/livy-yazamim">להכיר את תוכנית הליווי</a></p>}<small>© {new Date().getFullYear()} קבוצת קורקוס | כל הזכויות שמורות</small></main></Skin>
}
