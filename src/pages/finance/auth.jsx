import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import * as api from './api.js'
import { ProviderLogo } from './logos.jsx'
import { Icon } from './ui.jsx'
import { BrandLoader, LogoIntro } from './Brand.jsx'
import Explainer, { EXPLAINER_POSTER, EXPLAINER_SRC, explainerOn } from './Explainer.jsx'

/* Sign-in for the finance system. The auth server (Supabase) hashes passwords, limits attempts and issues the session;
   this screen adds what a person needs: show the password, reset it, clear messages, sign-in with Google / Microsoft
   when those providers are enabled, the welcome step of an invited person (choose a password), and the second step
   (a code from an authenticator app) for the roles that require it. Secrets never pass through here. */
const DEVICE_KEY = 'kc_fin_device'
export const deviceId = () => { try { let v = localStorage.getItem(DEVICE_KEY); if (!v) { v = crypto.randomUUID().replace(/-/g, ''); localStorage.setItem(DEVICE_KEY, v) } return v } catch { return null } }
/* GoTrue returns the QR as raw SVG text (self-hosted) or as a data URL (Supabase cloud): both become an image source */
export const qrSrc = (q) => (String(q || '').startsWith('data:') ? q : `data:image/svg+xml;utf8,${encodeURIComponent(String(q || ''))}`)
/* the invitation link and the recovery link arrive with a type in the URL hash */
export { initialAuthType as linkType } from '../../lib/supabase.js'
const SSO = { google: { label: 'Google', provider: 'google' }, azure: { label: 'Microsoft', provider: 'azure', scopes: 'email' }, microsoft: { label: 'Microsoft', provider: 'azure', scopes: 'email' } }

/* The two-pane frame: the story of the product on one side, the task on the other. One column on a phone. */
export function AuthLayout({ children, aside = true }) {
  return (
    <div className="fin-login fin-auth" dir="rtl">
      <main className="fin-auth__pane">
        <LogoIntro height={78} className="fin-auth__logo" />
        {children}
        <p className="fin-auth__legal">מערכת פרטית של קבוצת קורקוס. הכניסה למוזמנים בלבד, והכניסות נרשמות.</p>
      </main>
      {aside && <AuthStory />}
    </div>
  )
}

/* The story side, the first thing a visitor sees: the product film (plays muted inside its card, opens with sound on a
   click) and a live demonstration under it. Bills arrive from mail, WhatsApp or an upload, the front one is read
   (supplier, amount, company checked one after another), stamped, and joins the month on the other side, whose total
   counts up. Made-up amounts. It moves one step every few seconds, stops while the tab is hidden, and stands still under
   reduced motion. The film never downloads on a phone or a data-saver connection until it is asked for. */
const BILLS = [
  { name: 'חברת החשמל', tag: 'חשמל', amount: 1249.9, d: 3, src: 'mail', tone: 'is-power' },
  { name: 'בזק', tag: 'תקשורת', amount: 389, d: 4, src: 'mail', tone: 'is-net' },
  { name: 'פז חברת נפט', tag: 'רכב', amount: 642.5, d: 5, src: 'whatsapp', tone: 'is-fuel' },
  { name: 'מי אביבים', tag: 'מים', amount: 612.4, d: 6, src: 'upload', tone: 'is-water' },
  { name: 'עיריית תל אביב', tag: 'ארנונה', amount: 2840, d: 7, src: 'mail', tone: 'is-city' },
  { name: 'מתכת הצפון', tag: 'חומרי בניין', amount: 1180, d: 8, src: 'whatsapp', tone: 'is-build' },
]
const STEP_MS = 4200
const SRC_LABEL = { whatsapp: 'וואטסאפ', mail: 'מייל', upload: 'העלאה' }
const ils = (v) => `‎${v.toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₪`
const IL_MONTH = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', month: 'long' })
const IL_MM = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', month: '2-digit' })
const calmMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function SourceIcon({ src, size = 14 }) { return src === 'whatsapp' ? <ProviderLogo name="whatsapp" size={size} /> : <Icon name={src === 'mail' ? 'mail' : 'upload'} size={size} /> }
/* a number that rolls from its last value to the new one */
function useRolling(value, ms = 900) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (calmMotion()) { from.current = value; setShown(value); return undefined }
    const start = from.current; const t0 = performance.now(); let raf
    const step = (t) => { const k = Math.min(1, (t - t0) / ms); const e = 1 - (1 - k) ** 3; setShown(start + (value - start) * e); if (k < 1) raf = requestAnimationFrame(step); else from.current = value }
    raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); from.current = value }
  }, [value, ms])
  return shown
}
/* the film inside its card: muted and looping where it may play by itself, the poster elsewhere */
function FilmCard({ onOpen, compact = false }) {
  const v = useRef(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    if (compact || calmMotion() || !explainerOn()) return undefined
    const narrow = window.matchMedia?.('(max-width: 900px)').matches
    if (narrow || navigator.connection?.saveData) return undefined
    const x = v.current; if (!x) return undefined
    x.muted = true; x.src = EXPLAINER_SRC
    x.play().then(() => setLive(true)).catch(() => {})
    const vis = () => { if (document.visibilityState === 'visible') x.play().catch(() => {}); else x.pause() }
    document.addEventListener('visibilitychange', vis)
    return () => { document.removeEventListener('visibilitychange', vis); x.pause() }
  }, [compact])
  if (compact) {
    return (
      <button type="button" className="fin-auth__film-pill" onClick={onOpen}>
        <span className="fin-auth__film-pill-thumb"><img src={EXPLAINER_POSTER} alt="" /><i><Icon name="play" size={12} /></i></span>
        <span>צפו בסרטון ההסבר<em>דקה אחת, לפני הכניסה</em></span>
      </button>
    )
  }
  return (
    <button type="button" className={`fin-auth__film ${live ? 'is-live' : ''}`} onClick={onOpen} aria-label="צפייה בסרטון ההסבר על המערכת, דקה אחת, עם קול">
      <img className="fin-auth__film-poster" src={EXPLAINER_POSTER} alt="" />
      <video ref={v} muted loop playsInline preload="none" poster={EXPLAINER_POSTER} aria-hidden="true" tabIndex={-1} />
      <span className="fin-auth__film-shade" />
      <span className="fin-auth__film-play"><Icon name="play" size={22} /></span>
      <span className="fin-auth__film-cap"><strong>צפו בסרטון ההסבר</strong><em>דקה אחת · עם קול</em></span>
    </button>
  )
}
function AuthStory() {
  const [n, setN] = useState(0)
  const [film, setFilm] = useState(false)
  useEffect(() => {
    if (calmMotion()) return undefined
    const t = setInterval(() => { if (document.visibilityState === 'visible') setN((x) => x + 1) }, STEP_MS)
    return () => clearInterval(t)
  }, [])
  const now = new Date()
  const mm = IL_MM.format(now)
  const day = (b) => `${String(b.d).padStart(2, '0')}.${mm}`
  const cur = BILLS[n % BILLS.length]
  const queue = [1, 2].map((k) => BILLS[(n + k) % BILLS.length])
  // the month so far: the bills read before the one on the scanner, newest first
  const read = Array.from({ length: Math.min(n, BILLS.length) }, (_, k) => BILLS[(n - 1 - k + BILLS.length * 10) % BILLS.length])
  const total = 9840 + read.reduce((a, b) => a + b.amount, 0)
  const rolled = useRolling(total)
  const count = 14 + n
  const rows = [...read, ...BILLS.slice().reverse()].filter((b, i, all) => all.indexOf(b) === i).slice(0, 3)
  return (
    <aside className="fin-auth__story">
      <div className="fin-auth__story-in">
        <h2>מפסיקים לרדוף אחרי חשבוניות</h2>
        <p>כל חשבונית שמגיעה במייל, בוואטסאפ או בצילום נקראת, מתויגת לחברה ולפרויקט ומחכה במקום אחד.</p>
        <FilmCard onOpen={() => setFilm(true)} />
        <FilmCard compact onOpen={() => setFilm(true)} />
        <div className="fin-auth__app" aria-hidden="true">
          <header className="fin-auth__app-bar">
            <span className="fin-auth__live"><i />קליטה חיה</span>
            <ul className="fin-auth__sources">
              {['whatsapp', 'mail', 'upload'].map((k) => <li key={k} className={`${k === 'whatsapp' ? 'is-wa' : ''} ${cur.src === k ? 'is-live' : ''}`} title={SRC_LABEL[k]}><SourceIcon src={k} size={15} /></li>)}
            </ul>
          </header>
          <div className="fin-auth__app-body">
            <div className="fin-auth__scan">
              <div className="fin-auth__stack">
                {queue.slice().reverse().map((b, i) => <div key={`${b.name}-${n}-q${i}`} className={`fin-auth__bill is-back is-back-${2 - i} ${b.tone}`}><strong>{b.name}</strong></div>)}
                <div key={`${cur.name}-${n}`} className={`fin-auth__bill is-front ${cur.tone} from-${cur.src}`}>
                  <span className="fin-auth__bill-src"><SourceIcon src={cur.src} size={13} /></span>
                  <strong className="is-f1">{cur.name}</strong>
                  <span className="is-f2">{day(cur)} · {ils(cur.amount)}</span>
                  <em className="is-f3">{cur.tag}</em>
                  <i className="fin-auth__beam" />
                  <b className="fin-auth__stamp"><Icon name="check" size={16} /></b>
                </div>
              </div>
              <ul key={`chk-${n}`} className="fin-auth__fields">
                <li><Icon name="check" size={11} />ספק</li>
                <li><Icon name="check" size={11} />סכום</li>
                <li><Icon name="check" size={11} />חברה</li>
              </ul>
            </div>
            <div className="fin-auth__summary">
              <header><strong>{IL_MONTH.format(now)}, עד עכשיו</strong><em>הדגמה</em></header>
              <ul>
                {rows.map((b, i) => (
                  <li key={`${b.name}-${n}-${i}`} className={`fin-auth__row ${i === 0 && read.length ? 'is-new' : ''}`}>
                    <span className={`fin-auth__dot ${b.tone}`} /><span className="fin-auth__row-name">{b.name}</span><span className="fin-auth__amt">{ils(b.amount)}</span>
                  </li>
                ))}
              </ul>
              <footer>
                <span>{count} מסמכים</span>
                <strong className={`fin-auth__total ${read.length ? 'is-up' : ''}`} key={`t-${n}`}>{ils(rolled)}</strong>
              </footer>
            </div>
          </div>
        </div>
        <ul className="fin-auth__checks">
          <li><Icon name="check" size={15} /> נכנס לבד</li>
          <li><Icon name="check" size={15} /> מתויג לבד</li>
          <li><Icon name="check" size={15} /> ייצוא לרו״ח בלחיצה</li>
        </ul>
        <p className="fin-auth__ticker" aria-hidden="true"><SourceIcon src={cur.src} size={13} /> <span key={`tk-${n}`}>{cur.name} · {ils(cur.amount)}</span><b key={`tb-${n}`}><Icon name="check" size={12} /> נקראה</b></p>
      </div>
      {film && <Explainer when="intro" onClose={() => setFilm(false)} />}
    </aside>
  )
}

function PasswordField({ value, onChange, autoComplete = 'current-password', label = 'סיסמה', minLength }) {
  const [show, setShow] = useState(false)
  return (
    <label>{label}
      <span className="fin-login__pw">
        <input type={show ? 'text' : 'password'} value={value} onChange={onChange} required autoComplete={autoComplete} dir="ltr" minLength={minLength} />
        <button type="button" className="fin-icon-btn" onClick={() => setShow((v) => !v)} aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'} aria-pressed={show}><Icon name={show ? 'moon' : 'sun'} size={17} /></button>
      </span>
    </label>
  )
}

export function Login({ onSignedIn }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('login')   // login | reset
  const [sso, setSso] = useState([])
  const fails = useRef(0)
  useEffect(() => {
    // which sign-in providers the server says are enabled (set after enabling them in Supabase Auth); none by default
    fetch('/api/finance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'public-config' }) }).then((r) => r.json()).then((d) => setSso((d.sso || []).filter((k) => SSO[k]))).catch(() => {})
  }, [])
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setInfo('')
    if (!email.trim()) { setErr('צריך למלא אימייל.'); return }
    if (!password) { setErr('צריך למלא סיסמה.'); return }
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (!error) { fails.current = 0; onSignedIn?.(); return }
    fails.current++
    // the server keeps a line per failed attempt (email and time only); the auth server locks on its own
    fetch('/api/finance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'login-failed', email: email.trim() }) }).catch(() => {})
    const msg = String(error.message || '')
    if (/fetch|network|load failed/i.test(msg)) { setErr('אין חיבור לשרת הכניסה. בדקו את החיבור לאינטרנט ונסו שוב.'); return }
    if (/banned|not allowed/i.test(msg)) setErr('החשבון הזה חסום. פנו למנהל המערכת.')
    else if (/rate limit|too many/i.test(msg)) setErr('יותר מדי ניסיונות. חכו כמה דקות ונסו שוב.')
    else if (/not confirmed/i.test(msg)) setErr('המייל עוד לא אושר. פתחו את מייל ההזמנה ולחצו על הקישור.')
    else setErr(fails.current >= 3 ? 'האימייל או הסיסמה שגויים. אפשר לאפס את הסיסמה למטה.' : 'האימייל או הסיסמה שגויים.')
  }
  const reset = async (e) => {
    e.preventDefault(); setErr(''); setInfo('')
    if (!email.trim()) { setErr('צריך למלא את האימייל שאיתו נכנסים.'); return }
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/admin/finance/settings?reset=1` })
    setBusy(false)
    // the same message whether the address exists or not: the screen never says who has an account
    if (error && /rate limit/i.test(error.message)) setErr('יותר מדי בקשות. נסו שוב בעוד כמה דקות.')
    else setInfo('אם הכתובת רשומה במערכת, נשלח אליה עכשיו קישור לאיפוס הסיסמה. הקישור בתוקף שעה.')
  }
  const social = async (k) => {
    setErr('')
    const { error } = await supabase.auth.signInWithOAuth({ provider: SSO[k].provider, options: { redirectTo: `${window.location.origin}/admin/finance`, scopes: SSO[k].scopes } })
    if (error) setErr(`הכניסה עם ${SSO[k].label} לא זמינה כרגע: ${error.message}`)
  }
  return (
    <AuthLayout>
      <form className="fin-login__box fin-auth__form" onSubmit={mode === 'login' ? submit : reset} noValidate>
        <h1>{mode === 'login' ? 'ברוכים הבאים ל-Kurkoos Finance' : 'איפוס סיסמה'}</h1>
        <p className="fin-auth__sub">{mode === 'login' ? 'החשבוניות של הקבוצה, במקום אחד. היכנסו עם המייל שהוזמנתם איתו.' : 'נשלח לך למייל קישור לבחירת סיסמה חדשה.'}</p>
        {mode === 'login' && sso.length > 0 && (
          <>
            <div className="fin-auth__sso">
              {sso.map((k) => <button key={k} type="button" className="fin-btn fin-auth__sso-btn" onClick={() => social(k)}><ProviderLogo name={k === 'azure' ? 'outlook' : 'gmail'} size={18} /> המשך עם {SSO[k].label}</button>)}
            </div>
            <div className="fin-auth__or"><span>או במייל</span></div>
          </>
        )}
        <label>אימייל<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" inputMode="email" dir="ltr" autoFocus placeholder="name@company.co.il" /></label>
        {mode === 'login' && <PasswordField value={password} onChange={(e) => setPassword(e.target.value)} />}
        {err && <p key={err} className="fin-error fin-auth__err" role="alert">{err}</p>}
        {info && <p className="fin-note" role="status">{info}</p>}
        <button type="submit" className={`fin-btn fin-btn--primary fin-auth__go ${busy ? 'is-busy' : ''}`} disabled={busy}>{busy ? <><span className="fin-auth__spin" aria-hidden="true" /> {mode === 'login' ? 'נכנסים…' : 'שולח…'}</> : mode === 'login' ? 'כניסה' : 'שליחת קישור לאיפוס'}</button>
        <button type="button" className="fin-link" onClick={() => { setMode((m) => (m === 'login' ? 'reset' : 'login')); setErr(''); setInfo('') }}>{mode === 'login' ? 'שכחתי את הסיסמה' : 'חזרה לכניסה'}</button>
        {mode === 'login' && <p className="fin-auth__invite">עוד אין לך חשבון? ההצטרפות היא בהזמנה ממנהל המערכת: קיבלת מייל הזמנה? פתח/י אותו ובחר/י סיסמה.</p>}
      </form>
    </AuthLayout>
  )
}

/* The invited person's first visit: the invitation link signed them in; they choose a password and their name. */
export function InviteWelcome({ email, onDone }) {
  const [name, setName] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault(); setErr('')
    if (pw.length < 10) { setErr('הסיסמה צריכה להיות באורך 10 תווים לפחות.'); return }
    if (pw !== pw2) { setErr('שתי הסיסמאות לא זהות.'); return }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw, data: name.trim() ? { full_name: name.trim() } : undefined })
    setBusy(false)
    if (error) { setErr(/weak|pwned|easy/i.test(error.message) ? 'הסיסמה חלשה או מוכרת מדליפות. בחרו סיסמה אחרת.' : error.message); return }
    try { history.replaceState(null, '', window.location.pathname) } catch { /* noop */ }
    onDone()
  }
  return (
    <AuthLayout>
      <form className="fin-login__box fin-auth__form" onSubmit={save} noValidate>
        <h1>ברוכים הבאים</h1>
        <p className="fin-auth__sub">ההזמנה אושרה עבור <bdi dir="ltr">{email}</bdi>. עוד שני שדות וזהו.</p>
        <label>שם מלא<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="כפי שיופיע ביומן ובמיילים" /></label>
        <PasswordField label="סיסמה (10 תווים לפחות)" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={10} />
        <PasswordField label="הסיסמה שוב" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" minLength={10} />
        {err && <p className="fin-error" role="alert">{err}</p>}
        <button type="submit" className="fin-btn fin-btn--primary" disabled={busy || pw.length < 10 || !pw2}>{busy ? 'שומר…' : 'כניסה למערכת'}</button>
      </form>
    </AuthLayout>
  )
}

/* The second step. Required roles: a code from an authenticator app on every sign-in; the first time, the app is
   set up here with a QR code. Nothing in the system opens before this passes (and the database refuses too). */
const mfaError = (e) => (/fetch|network|load failed/i.test(String(e?.message)) ? 'אין חיבור לשרת. בדקו את החיבור ונסו שוב; הקוד באפליקציה יישאר תקף.' : /expired|not found|factor/i.test(String(e?.message)) ? 'ההגדרה פגה. לחצו "יציאה", היכנסו שוב והתחילו את ההגדרה מחדש.' : String(e?.message || 'משהו השתבש. נסו שוב.'))
const touch = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
export function SecondStep({ mfaRequired, onDone }) {
  const [factors, setFactors] = useState(null)
  const [enroll, setEnroll] = useState(null)     // { id, qr, secret }
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => { supabase.auth.mfa.listFactors().then(({ data }) => setFactors((data?.totp || []).filter((f) => f.status === 'verified'))) }, [])
  const startEnroll = async () => {
    setErr(''); setBusy(true)
    // an unfinished earlier attempt (the page was closed mid-way) is removed first, or the next enrol is refused
    const { data: all } = await supabase.auth.mfa.listFactors()
    for (const f of (all?.all || []).filter((f) => f.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {})
    // the issuer is the name the authenticator app shows above the code
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Kurkoos Finance', friendlyName: `Kurkoos Finance ${new Date().toLocaleDateString('he-IL')}` })
    setBusy(false)
    if (error) { setErr(mfaError(error)); return }
    setEnroll({ id: data.id, qr: qrSrc(data.totp.qr_code), secret: data.totp.secret, uri: data.totp.uri })
  }
  const verify = async (e) => {
    e.preventDefault(); setErr('')
    if (code.replace(/\D/g, '').length !== 6) { setErr('הקוד הוא 6 ספרות מהאפליקציה.'); return }
    setBusy(true)
    const factorId = enroll?.id || factors?.[0]?.id
    const { data: ch, error: e1 } = await supabase.auth.mfa.challenge({ factorId })
    if (e1) { setBusy(false); setErr(mfaError(e1)); return }
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId: ch.id, code: code.replace(/\D/g, '') })
    setBusy(false)
    if (error && /fetch|network|load failed/i.test(String(error.message))) { setErr(mfaError(error)); return }
    if (error) { setTries((t) => t + 1); setCode(''); api.callServer('auth-event', { kind: 'mfa_failed', device_id: deviceId() }).catch(() => {}); setErr(tries >= 4 ? 'הקוד שגוי שוב. בדקו שהשעון בטלפון מדויק, או התחברו מחדש.' : 'הקוד שגוי או שפג תוקפו. נסו את הקוד הבא.'); return }
    api.callServer('auth-event', { kind: enroll ? 'mfa_enrolled' : 'mfa_verified', device_id: deviceId() }).catch(() => {})
    onDone()
  }
  const signOut = () => supabase.auth.signOut()
  if (factors === null) return <BrandLoader />
  const hasFactor = factors.length > 0
  return (
    <AuthLayout>
      <form className="fin-login__box fin-auth__form" onSubmit={verify} noValidate>
        {!hasFactor && !enroll ? (
          <>
            <span className="fin-auth__shield"><Icon name="shield" size={26} /></span>
            <h1>אימות דו-שלבי</h1>
            <p className="fin-auth__sub">{mfaRequired ? 'לתפקיד שלך נדרשת כניסה בשני שלבים: סיסמה, ואז קוד מאפליקציית אימות בטלפון (Google Authenticator, Microsoft Authenticator, 1Password).' : 'אפשר להוסיף לחשבון קוד מאפליקציית אימות בטלפון.'}</p>
            <button type="button" className="fin-btn fin-btn--primary" onClick={startEnroll} disabled={busy}><Icon name="shield" size={17} /> {busy ? 'מכין…' : 'הגדרת אפליקציית אימות'}</button>
            {!mfaRequired && <button type="button" className="fin-link" onClick={onDone}>לא עכשיו</button>}
          </>
        ) : (
          <>
            <h1>{enroll ? 'סריקת הקוד באפליקציה' : 'קוד מהאפליקציה'}</h1>
            {enroll && (
              <>
                <ol className="fin-auth__steps">
                  <li>מתקינים בטלפון אפליקציית אימות: <b>Google Authenticator</b> או <b>Microsoft Authenticator</b>.</li>
                  <li>{touch() ? <>בטלפון הזה: לוחצים על הכפתור למטה, והחשבון נוסף לאפליקציה.</> : <>באפליקציה לוחצים <b>+</b> ואז <b>סריקת קוד QR</b>, ומכוונים אל הקוד. מצלמת הטלפון הרגילה לא מוסיפה את החשבון.</>}</li>
                  <li>מקלידים כאן את 6 הספרות שמופיעות באפליקציה תחת Kurkoos Finance.</li>
                </ol>
                {touch() && enroll.uri ? <a className="fin-btn fin-auth__addapp" href={enroll.uri}><Icon name="shield" size={17} /> הוספה לאפליקציית האימות</a> : <img src={enroll.qr} alt="קוד QR לאפליקציית האימות" className="fin-login__qr" />}
                <details className="fin-disclosure fin-disclosure--quiet"><summary>אי אפשר לסרוק? הזנה ידנית של המפתח</summary>
                  <span className="fin-auth__secret"><code dir="ltr" className="fin-login__secret">{enroll.secret}</code><button type="button" className="fin-btn fin-btn--sm" onClick={() => navigator.clipboard?.writeText(enroll.secret)}>העתקה</button></span>
                  <small className="fin-auth__hint">באפליקציה: "הזנת מפתח הגדרה", שם: Kurkoos Finance, סוג: מבוסס זמן.</small>
                </details>
              </>
            )}
            {!enroll && (
              <>
                <p className="fin-auth__sub">פתחו את אפליקציית האימות בטלפון (Google Authenticator או Microsoft Authenticator) והקלידו את 6 הספרות שמופיעות תחת Kurkoos Finance.</p>
                <p className="fin-auth__note"><Icon name="shield" size={15} /> הקוד לא נשלח במייל או ב-SMS: הוא נוצר באפליקציה ומתחלף כל 30 שניות.</p>
              </>
            )}
            <label>קוד אימות<input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" dir="ltr" className="fin-login__code" autoFocus aria-label="קוד אימות בן 6 ספרות" /></label>
            {err && <p className="fin-error" role="alert">{err}</p>}
            <button type="submit" className="fin-btn fin-btn--primary" disabled={busy}>{busy ? 'בודק…' : 'אימות'}</button>
            {!enroll && (
              <details className="fin-disclosure fin-disclosure--quiet">
                <summary>אין לי גישה לאפליקציה</summary>
                <p className="fin-auth__hint">טלפון חדש או שהאפליקציה נמחקה? מנהל המערכת מאפס את האימות (הארגון ומשתמשים › הפעולות ליד השם › איפוס אימות דו-שלבי). בכניסה הבאה תגדירו את האפליקציה מחדש, עם קוד QR.</p>
              </details>
            )}
          </>
        )}
        <button type="button" className="fin-link" onClick={signOut}>יציאה</button>
      </form>
    </AuthLayout>
  )
}

/* signs out after a quiet period (any key, tap or scroll resets it); a minute before, a bar says so */
export function useIdleSignOut(minutes, enabled) {
  const [soon, setSoon] = useState(false)
  useEffect(() => {
    if (!enabled || !minutes) return undefined
    let last = Date.now(); let warned = false
    const bump = () => { last = Date.now(); if (warned) { warned = false; setSoon(false) } }
    const evs = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'visibilitychange']
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const t = setInterval(async () => {
      const idle = (Date.now() - last) / 60_000
      if (idle >= minutes) { clearInterval(t); try { await api.callServer('auth-event', { kind: 'idle_timeout', device_id: deviceId() }) } catch { /* the session may already be gone */ } await supabase.auth.signOut({ scope: 'local' }); return }   // this device only: the phone in a pocket stays signed in
      if (idle >= minutes - 1 && !warned) { warned = true; setSoon(true) }
    }, 5000)
    return () => { clearInterval(t); evs.forEach((e) => window.removeEventListener(e, bump)) }
  }, [minutes, enabled])
  return soon
}
