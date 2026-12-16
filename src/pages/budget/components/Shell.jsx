import { Bell, CalendarDays, ChartPie, FileText, LayoutDashboard, ListTree, Menu as MenuIcon, Plus, Settings, TriangleAlert, Users } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase.js'
import { Link } from '../lib/nav.jsx'
import { isOpen } from '../lib/calc.js'
import { control } from '../lib/control.js'
import { useAlerts } from './Alerts.jsx'
import { pct } from '../lib/format.js'
import { StoreProvider, useStore } from '../lib/store.jsx'
import { ExpenseForm } from './ExpenseForm.jsx'
import { Dialog } from './Ui.jsx'

const NAV = [
  ['/', 'דשבורד', LayoutDashboard],
  ['/alerts', 'התראות', TriangleAlert],
  ['/calendar', 'לוח תשלומים', CalendarDays],
  ['/spending', 'ניתוח הוצאות', ChartPie],
  ['/reports', 'דוחות', FileText],
  ['/reminders', 'תזכורות', Bell],
  ['/suppliers', 'ספקים', Users],
  ['/categories', 'קטגוריות', ListTree],
  ['/settings', 'הגדרות', Settings],
]

/* opens the expense form from anywhere, already on the project and category at hand */
const AddCtx = createContext(() => {})
export const useAddExpense = () => useContext(AddCtx)

export function Shell({ children }) {
  return (
    <Gate>
      <StoreProvider>
        <Frame>{children}</Frame>
      </StoreProvider>
    </Gate>
  )
}

function Frame({ children }) {
  const path = useLocation().pathname,
    { db, today, state, error, reload } = useStore()
  const [adding, setAdding] = useState(null),
    [more, setMore] = useState(false)
  useEffect(() => setMore(false), [path])
  const projects = db.bud_projects.filter((p) => p.status === 'active'),
    here = path.match(/^\/projects\/([^/]+)/)?.[1]
  const live = new Set(projects.map((p) => p.id))
  const late = db.bud_expenses.filter((e) => isOpen(e) && e.due_date && e.due_date < today && live.has(e.project_id)).length
  const urgent = useAlerts(projects).filter((a) => a.level === 'bad').length
  const item = ([href, text, Icon]) => (
    <Link key={href} href={href} className="nav" aria-current={path === href || (href === '/suppliers' && path.startsWith('/suppliers/')) ? 'page' : undefined}>
      <Icon size={20} aria-hidden />
      {text}
      {href === '/calendar' && late > 0 && (
        <span className="badge badge--red" title="תשלומים באיחור">
          {late}
          <span className="sr"> באיחור</span>
        </span>
      )}
      {href === '/alerts' && urgent > 0 && (
        <span className="badge badge--red" title="התראות דחופות">
          {urgent}
          <span className="sr"> דחופות</span>
        </span>
      )}
    </Link>
  )
  const links = projects.map((p) => {
    const s = control(db, p, today)
    return (
      <Link key={p.id} href={`/projects/${p.id}`} className="nav" aria-current={here === p.id ? 'page' : undefined}>
        <span className="clip">{p.name}</span>
        <span className={`badge${s.level === 'over' ? ' badge--red' : ''}`}>{pct(s.usedPct)}</span>
      </Link>
    )
  })
  return (
    <AddCtx.Provider value={(o) => setAdding(o ?? { projectId: here })}>
      <div className="app">
        <aside className="side" aria-label="ניווט">
          <Link href="/" className="side__logo">
            <img src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס" />
          </Link>
          <p className="side__title">ניהול תקציב</p>
          <nav>{NAV.map(item)}</nav>
          {links.length > 0 && (
            <>
              <hr />
              <h2 className="side__h" style={{ color: 'var(--mist)' }}>
                פרויקטים פעילים
              </h2>
              <nav aria-label="פרויקטים">{links}</nav>
            </>
          )}
          <Foot />
        </aside>
        <main className="main">
          {state === 'error' ? (
            <div className="empty">
              <h1>הנתונים לא נטענו</h1>
              <p>{error}</p>
              <button className="btn btn--main" onClick={() => void reload()}>
                ניסיון נוסף
              </button>
            </div>
          ) : state === 'loading' ? (
            <div className="stack" role="status" aria-label="טוען">
              <div className="skeleton" />
              <div className="skeleton" />
              <div className="skeleton" />
            </div>
          ) : (
            children
          )}
        </main>
        <nav className="tabbar" aria-label="ניווט ראשי">
          <Link href="/" aria-current={path === '/' ? 'page' : undefined}>
            <LayoutDashboard size={22} aria-hidden />
            דשבורד
          </Link>
          <Link href="/calendar" aria-current={path === '/calendar' ? 'page' : undefined}>
            <CalendarDays size={22} aria-hidden />
            לוח
          </Link>
          <button className="add" onClick={() => setAdding({ projectId: here })}>
            <Plus size={24} aria-hidden />
            הוצאה
          </button>
          <Link href="/alerts" aria-current={path === '/alerts' ? 'page' : undefined}>
            <TriangleAlert size={22} aria-hidden />
            התראות
          </Link>
          <button onClick={() => setMore(true)}>
            <MenuIcon size={22} aria-hidden />
            עוד
          </button>
        </nav>
      </div>
      {adding && state === 'ready' && <ExpenseForm {...adding} onClose={() => setAdding(null)} />}
      {more && (
        <Dialog title="תפריט" onClose={() => setMore(false)}>
          <div style={{ background: 'var(--navy)', overflowY: 'auto' }}>
            <div className="side" style={{ display: 'flex', position: 'static', height: 'auto' }}>
              <nav>{NAV.slice(3).map(item)}</nav>
              {links.length > 0 && (
                <>
                  <hr />
                  <nav aria-label="פרויקטים">{links}</nav>
                </>
              )}
              <Foot />
            </div>
          </div>
        </Dialog>
      )}
    </AddCtx.Provider>
  )
}

function Foot() {
  return (
    <div className="side__foot">
      <a href="/admin">חזרה למערכת הניהול</a>
      <button onClick={() => void supabase.auth.signOut()}>יציאה מהחשבון</button>
    </div>
  )
}
function Gate({ children }) {
  const [who, setWho] = useState(supabase ? 'checking' : 'unknown'),
    [email, setEmail] = useState(''),
    [pass, setPass] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [again, setAgain] = useState(0)
  useEffect(() => {
    if (!supabase) return
    const sb = supabase
    let user
    const { data } = sb.auth.onAuthStateChange((_e, session) => {
      const id = session?.user.id ?? null
      if (id === user) return // a refreshed token is the same person
      user = id
      if (!id) {
        setWho('out')
        return
      }
      setWho('checking')
      setTimeout(
        () =>
          void sb.rpc('is_site_staff').then(({ data: staff, error: e }) => {
            if (user === id) setWho(e ? 'unknown' : staff === true ? 'in' : 'stranger')
          }),
        0,
      )
    })
    return () => data.subscription.unsubscribe()
  }, [again])
  if (who === 'in') return <>{children}</>
  const logo = <img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" />
  if (who === 'checking')
    return (
      <div className="login">
        <div className="login__box" role="status">
          {logo}
          <p>בודק את החשבון…</p>
        </div>
      </div>
    )
  if (who === 'stranger')
    return (
      <div className="login">
        <div className="login__box">
          {logo}
          <h1>אין גישה למערכת התקציב</h1>
          <p>החשבון הזה לא מופיע ברשימת הצוות. מנהל המערכת יכול להוסיף אותו במערכת קורקוס.</p>
          <button className="btn" onClick={() => void supabase.auth.signOut()}>
            כניסה עם חשבון אחר
          </button>
        </div>
      </div>
    )
  if (who === 'unknown')
    return (
      <div className="login">
        <div className="login__box">
          {logo}
          <h1>לא הצלחנו לבדוק את החשבון</h1>
          <p>בדקו את החיבור לאינטרנט ונסו שוב.</p>
          <button
            className="btn btn--main"
            onClick={() => {
              setWho('checking')
              setAgain(again + 1)
            }}
          >
            ניסיון נוסף
          </button>
        </div>
      </div>
    )
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: bad } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass })
    setBusy(false)
    if (bad) setError(bad.status === 400 ? 'המייל או הסיסמה לא נכונים.' : 'הכניסה לא הצליחה. בדקו את החיבור ונסו שוב.')
  }
  return (
    <div className="login">
      <form onSubmit={submit}>
        {logo}
        <div>
          <h1>ניהול תקציב</h1>
          <p className="muted">נכנסים עם החשבון של מערכת קורקוס.</p>
        </div>
        <label className="field">
          <span>מייל</span>
          <input className="input" type="email" dir="ltr" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>סיסמה</span>
          <input className="input" type="password" dir="ltr" autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} />
        </label>
        {error && (
          <p className="red" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn--main" disabled={busy}>
          {busy ? 'נכנס…' : 'כניסה'}
        </button>
      </form>
    </div>
  )
}
