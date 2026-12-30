import { DESK } from '../../lib/icons/desk.js'
import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { supabase, hasSupabase } from '../../lib/supabase.js'
import { useAuth } from '../../lib/useAuth.js'
import { loadSaveFile } from '../../lib/saveFile.js'
import OverviewTab from './OverviewTab.jsx'
import ProjectsTab from './ProjectsTab.jsx'
import CountersTab from './CountersTab.jsx'
import LogosTab from './LogosTab.jsx'
import ActivitiesTab from './ActivitiesTab.jsx'
import CoverImagesTab from './CoverImagesTab.jsx'
import LeadsTab from './LeadsTab.jsx'
import FontsTab from './FontsTab.jsx'
import SettingsTab from './SettingsTab.jsx'
import NewsletterTab from './NewsletterTab.jsx'
import HeadingsTab from './HeadingsTab.jsx'
import TestimonialsTab from './TestimonialsTab.jsx'
import HomeFeaturedTab from './HomeFeaturedTab.jsx'
import VillasPageTab from './VillasPageTab.jsx'
import ContentEngineTab from './ContentEngineTab.jsx'
import SocialEngineTab, { openEngine } from './SocialEngineTab.jsx'
import SocialVideosTab from './SocialVideosTab.jsx'
import LipSyncTab from './LipSyncTab.jsx'
import ContentTab from './ContentTab.jsx'
import AnalyticsTab from './AnalyticsTab.jsx'
import SearchTab from './SearchTab.jsx'
import OffsiteTab from './OffsiteTab.jsx'
import CourseInvitesTab from './CourseInvitesTab.jsx'
import MeetTab from './MeetTab.jsx'
import { MEETINGS_PAGE } from '../../lib/academy/meetInvite.js'
import Look from '../library/Look.jsx'
import { Modal } from './offsiteUi.jsx'
import { cleanLook, fontOf, keepLook, readLook, scalePage } from '../../lib/look.js'
import PagesTab from './PagesTab.jsx'
import DmTab from './DmTab.jsx'
import AiControlTab from './AiControlTab.jsx'
import QuickSearch from './QuickSearch.jsx'
import Toaster from '../../components/ui/Toaster.jsx'
import './admin.css'
import './mobileNative.css' // phones only (max-width 599px): the approved mobile native layer, kept last
/* it brings its own components (Astryx), so it is downloaded when the tab opens */
const AcademyTab = lazy(() => import('./AcademyTab.jsx'))
const LibraryTab = lazy(() => import('./LibraryTab.jsx'))

/* אייקונים מינימליים (inline — ללא תלות חיצונית) */
const Ico = {
  logout: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>,
  external: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" /></svg>,
  lock: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>,
  sun: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  moon: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>,
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr(''); setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setErr('פרטי התחברות שגויים. נסו שוב.')
  }

  return (
    <div className="adm-login" dir="rtl">
      <div className="adm-login__aside" aria-hidden="true">
        <img className="adm-login__logo" src="/kurkoos-logo-white.svg" alt="Kurkoos Group" />
        <h2>קורקוס גרופ</h2>
        <p>מערכת ניהול התוכן: פרויקטים, נכסים, מונים ולוגואים, במקום אחד.</p>
      </div>
      <form className="adm-login__box" onSubmit={submit}>
        <span className="adm-login__lock"><Ico.lock width={22} height={22} /></span>
        <h1 className="adm-login__title">כניסת מנהל</h1>
        <p className="adm-login__sub">התחברו כדי לנהל את תוכן האתר</p>
        <label>אימייל
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" placeholder="name@kurkoos.co.il" />
        </label>
        <label>סיסמה
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" placeholder="••••••••" />
        </label>
        {err && <p className="adm-login__err">{err}</p>}
        <button type="submit" className="btn btn--primary adm-login__submit" disabled={busy}>{busy ? 'מתחבר…' : 'כניסה למערכת'}</button>
      </form>
    </div>
  )
}

const TABS = [
  { id: 'overview', label: 'סקירה כללית', sub: 'מה מחכה לטיפול, ומה קרה השבוע', icon: 'overview', group: 'ראשי' },
  { id: 'pages', label: 'עמודים', sub: 'עריכת עמודי האתר בגרירה', icon: 'pages', group: 'תוכן' },
  { id: 'projects', label: 'פרויקטים ונכסים', sub: 'פרויקטים, נכסים ועמודי תצוגה', icon: 'projects', group: 'תוכן' },
  { id: 'home_featured', label: 'פרויקטים בדף הבית', sub: 'עד ארבעה פרויקטים שמופיעים בדף הבית', icon: 'home_featured', group: 'תוכן' },
  { id: 'villas', label: 'בתים פרטיים ווילות', sub: 'התמונות של עמוד הווילות', icon: 'villas', group: 'תוכן' },
  { id: 'headings', label: 'כותרות וטקסטים', sub: 'כל הכותרות והטקסטים של האתר', icon: 'headings', group: 'תוכן' },
  { id: 'counters', label: 'מונים ומספרים', sub: 'המספרים שמופיעים באתר', icon: 'counters', group: 'תוכן' },
  { id: 'logos', label: 'לוגואים', sub: 'שותפים ולקוחות', icon: 'logos', group: 'תוכן' },
  { id: 'activities', label: 'תחומי הפעילות', sub: 'תמונה למחשב ותמונה לנייד, לכל תחום', icon: 'activities', group: 'תוכן' },
  { id: 'testimonials', label: 'המלצות לקוחות', sub: 'סיפורי לקוחות בדף הבית', icon: 'testimonials', group: 'תוכן' },
  { id: 'content', label: 'מאמרים ומדריכים', sub: 'כתבות בארבעה טורים: יזמות, ביצוע, פיקוח ותיווך', icon: 'content', group: 'תוכן' },
  { id: 'covers', label: 'תמונות קאבר', sub: 'באנרים של החטיבות וגלריית הביצוע', icon: 'covers', group: 'תוכן' },
  { id: 'leads', label: 'לידים', sub: 'פניות מהאתר ומהוואטסאפ', icon: 'leads', group: 'לקוחות' },
  { id: 'dm', label: 'הודעות ואוטומציות', sub: 'אינסטגרם ופייסבוק, ותשובות אוטומטיות', icon: 'dm', group: 'לקוחות' },
  { id: 'newsletter', label: 'ניוזלטר', sub: 'הנרשמים לדיוור, והחיבור לאוטומציה', icon: 'newsletter', group: 'לקוחות' },
  { id: 'analytics', label: 'תנועה וסטטיסטיקות', sub: 'כמה נכנסים לאתר, מאיפה, ומה הם רואים', icon: 'analytics', group: 'לקוחות' },
  { id: 'seo', label: 'דירוגים בגוגל', sub: 'באיזה מקום האתר מופיע בכל חיפוש', icon: 'seo', group: 'שיווק' },
  { id: 'offsite', label: 'ביקורות וקישורים', sub: 'בקשת ביקורות מלקוחות וקישורים לאתר', icon: 'offsite', group: 'שיווק' },
  { id: 'social', label: 'מנוע התוכן לרשתות', sub: 'תזמון ועיצוב פוסטים לפייסבוק ולאינסטגרם', icon: 'social', group: 'שיווק', ext: true },
  { id: 'videos', label: 'סרטונים לסושיאל', sub: 'כל סרטון, הכיתוב שלו ומתי פורסם', icon: 'videos', group: 'שיווק' },
  { id: 'lipsync', label: 'סנכרון שפתיים', sub: 'הפה של הדמות זז לפי הקריינות', icon: 'lipsync', group: 'שיווק' },
  { id: 'engine', label: 'תוכן האתר ותחרות', sub: 'סוכני הכתיבה, הנושאים הבאים והמתחרים', icon: 'engine', group: 'שיווק' },
  { id: 'academy', label: 'Kurkoos Academy', sub: 'סטודנטים, הרשאות, משוב ותוכן הקורס', icon: 'academy', group: 'אקדמיה' },
  { id: 'invites', label: 'זימונים לקורס', sub: 'עשרה מפגשים עם שלומי, נשלחים מהיומן', icon: 'invites', group: 'אקדמיה' },
  { id: 'meet', label: 'זימון פגישה עם שלומי', sub: 'משרד, סיור בפרויקט או וידאו, נשלח מהיומן', icon: 'meet', group: 'אקדמיה' },
  { id: 'meetings', label: 'יומן הפגישות עם שלומי', sub: 'כל הפגישות והזימונים', icon: 'meetings', group: 'אקדמיה', out: MEETINGS_PAGE },
  { id: 'library', label: 'מרכז הידע', sub: 'מסמכים וקורסים של הקבוצה', icon: 'library', group: 'אקדמיה' },
  { id: 'fonts', label: 'פונטים וטיפוגרפיה', sub: 'פונטים, גדלים ומשקלים בכל האתר', icon: 'fonts', group: 'עיצוב' },
  { id: 'quotes', label: 'הצעות מחיר', sub: 'הצעות מחיר וחשבונות עבודה', icon: 'quotes', group: 'מערכת', href: '/admin/quotes' },
  { id: 'budget', label: 'ניהול תקציב', sub: 'תקציב מול ביצוע בכל פרויקט', icon: 'budget', group: 'מערכת', href: '/admin/budget' },
  { id: 'finance', label: 'הנהלת חשבונות', sub: 'חשבוניות, ייצוא לרואה החשבון', icon: 'finance', group: 'מערכת', href: '/admin/finance' },
  { id: 'ai', label: 'בקרת AI ועלויות', sub: 'כמה כל מערכת צורכת, ואיך חוסכים', icon: 'ai', group: 'מערכת' },
  { id: 'settings', label: 'הגדרות', sub: 'התראות מייל, יומן פגישות ופרטי קשר', icon: 'settings', group: 'מערכת' },
]
/* every screen has a sign of its own (scripts/icons/map.mjs, DESK) */
const Sign = ({ k }) => <svg width="20" height="20" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d={DESK[k]} /></svg>
const NAV_GROUPS = ['ראשי', 'תוכן', 'לקוחות', 'שיווק', 'אקדמיה', 'עיצוב', 'מערכת']

const THEME_KEY = 'kurkoos-adm-theme'

export default function Admin() {
  useEffect(loadSaveFile, []) // downloads that work on a phone too
  const session = useAuth()
  // a finance member who is not on the site staff list (supabase/site_staff.sql is_finance_only, finance admins too) and
  // a finance member who is not an admin (fin_is_external) never get the website admin, only /admin/finance
  // null while the check is on its way: nothing of the site admin is drawn until it says who this is (an accountant used to see
  // the admin's frame for a moment before being sent to the finance system)
  const [financeOnly, setFinanceOnly] = useState(null)
  // by the person, not by the session object: Supabase sends a new one whenever the browser tab gets the focus back or another tab
  // renews the sign-in, and asking again blanked the admin and wiped whatever was typed on the open screen (2026-12-27)
  const userId = session?.user?.id
  useEffect(() => {
    if (!userId || !supabase) return
    setFinanceOnly(null)
    Promise.all([supabase.rpc('fin_is_external'), supabase.rpc('is_finance_only')])
      .then(([a, b]) => setFinanceOnly(a?.data === true || b?.data === true), () => setFinanceOnly(false))
  }, [userId])
  // ?tab=<id> opens a tab directly; ?embed=1 shows only that tab (the content engine embeds the inbox this way)
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const embed = params.get('embed') === '1'
  const [tab, setTab] = useState(() => (TABS.some((t) => t.id === params.get('tab') && !t.ext && !t.href && !t.out) ? params.get('tab') : 'overview'))
  const [shut, setShut] = useState(() => { try { return JSON.parse(localStorage.getItem('kurkoos-adm-shut')) || [] } catch { return [] } }), fold = (g) => setShut((o) => { const n = o.includes(g) ? o.filter((x) => x !== g) : [...o, g]; try { localStorage.setItem('kurkoos-adm-shut', JSON.stringify(n)) } catch { /* private window */ } return n })
  useEffect(() => { document.querySelector('.adm__nav-item--active')?.scrollIntoView({ block: 'center' }) }, [tab, !session, financeOnly])
  const [navOpen, setNavOpen] = useState(false)   // מגירת ניווט במובייל
  const [theme, setTheme] = useState(() => {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(THEME_KEY) || 'light'
    return 'light'
  })
  useEffect(() => { try { localStorage.setItem(THEME_KEY, theme) } catch { /* noop */ } }, [theme])
  /* "התצוגה שלי": every person of the office chooses for themselves. Kept with the account, so it follows them to every computer */
  const [look, setLook] = useState(() => readLook('admin')), [looks, setLooks] = useState(false), saved = session?.user?.user_metadata?.ui_look
  useEffect(() => { if (saved) { const n = cleanLook(saved); setLook(n); keepLook('admin', n) } }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => scalePage({ size: look.size, font: look.font || 'almoni' }), [look.size, look.font])
  const lookTimer = useRef(0), putLook = (v) => { const n = cleanLook(v); setLook(n); keepLook('admin', n); clearTimeout(lookTimer.current); lookTimer.current = setTimeout(() => supabase.auth.updateUser({ data: { ui_look: n } }).catch(() => {}), 1200) }
  const lookStyle = look.font ? { '--font-heading': fontOf(look.font).stack, '--font-body': fontOf(look.font).stack, '--font-display': fontOf(look.font).stack, '--ac-font': fontOf(look.font).stack, fontFamily: fontOf(look.font).stack } : undefined

  /* מגירת הניווט במובייל: Escape סוגר, המיקוד נכנס למגירה וחוזר לכפתור ההמבורגר */
  useEffect(() => {
    if (!navOpen) return undefined
    const back = document.activeElement
    const first = document.querySelector('.adm__sidebar .adm__nav-item--active, .adm__sidebar .adm__nav-item')
    if (first) first.focus({ preventScroll: true })
    const onKey = (e) => {
      if (e.key === 'Escape') { setNavOpen(false); return }
      if (e.key !== 'Tab') return
      const f = [...document.querySelectorAll('.adm__sidebar button, .adm__sidebar a[href]')].filter((x) => x.offsetParent)
      if (!f.length) return
      const a = f[0], z = f[f.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); if (back && back.focus) back.focus({ preventScroll: true }) }
  }, [navOpen])

  /* מערכת הניהול לא מיועדת לאינדוקס במנועי חיפוש */
  useEffect(() => {
    document.title = 'ניהול תוכן | קורקוס גרופ'
    let m = document.head.querySelector('meta[name="robots"]')
    if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'robots'); document.head.appendChild(m) }
    const prev = m.getAttribute('content')
    m.setAttribute('content', 'noindex,nofollow')
    return () => { if (prev) m.setAttribute('content', prev) }
  }, [])

  if (!hasSupabase) return <div className="adm-msg">החיבור ל‑Supabase לא מוגדר (חסרים משתני סביבה).</div>
  if (session === undefined) return <div className="adm-msg adm-msg--loading"><span className="adm-spin" />טוען…</div>
  if (session === null) return <Login />
  if (financeOnly === null) return <div className="adm-msg adm-msg--loading"><span className="adm-spin" />טוען…</div>
  if (financeOnly) return (
    <div className="adm-msg" dir="rtl">
      <p>החשבון הזה מורשה למערכת הנהלת החשבונות בלבד.</p>
      <p><a className="btn btn--primary" href="/admin/finance">למערכת הנהלת החשבונות</a></p>
    </div>
  )

  const active = TABS.find((t) => t.id === tab) || TABS[0]
  const email = session.user?.email || ''
  const initials = (email[0] || 'A').toUpperCase()

  if (embed) return (
    <div className="adm adm--embed" dir="rtl" data-theme={theme} style={lookStyle}>
      <main className="adm__content" aria-label={active.label}>
        <h1 className="dm-sr">{active.label}</h1>
        {tab === 'dm' ? <DmTab /> : tab === 'leads' ? <LeadsTab /> : <OverviewTab onNavigate={setTab} />}
      </main>
      <Toaster />
    </div>
  )

  return (
    <div className={`adm${navOpen ? ' adm--nav-open' : ''}`} dir="rtl" data-theme={theme} style={lookStyle}>
      {navOpen && <button type="button" className="adm__nav-backdrop" aria-label="סגירת התפריט" onClick={() => setNavOpen(false)} />}
      <aside className="adm__sidebar" id="adm-sidebar" {...(navOpen ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'תפריט הניהול' } : {})}>
        <div className="adm__logo">
          <img className="adm__logo-img" src="/kurkoos-logo-h-white.svg" alt="קבוצת קורקוס, מערכת הניהול" />
        </div>

        <nav className="adm__nav" aria-label="ניווט ראשי">
          {NAV_GROUPS.map((group) => (
            <div className="adm__nav-group" key={group}>
              {group !== 'ראשי' && <button type="button" className="adm__nav-group-label" aria-expanded={!shut.includes(group)} onClick={() => fold(group)}>{group}<span>{shut.includes(group) ? TABS.filter((t) => t.group === group).length : ''}</span></button>}
              {TABS.filter((t) => t.group === group && (!shut.includes(group) || t.id === tab)).map((t) => {
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`adm__nav-item ${tab === t.id ? 'adm__nav-item--active' : ''}`}
                    onClick={() => { if (t.out) { window.open(t.out, '_blank', 'noopener'); setNavOpen(false); return } if (t.href) { window.location.assign(t.href); return } if (t.ext) openEngine(); setTab(t.id); setNavOpen(false) }}
                    title={t.out ? 'נפתח בלשונית חדשה' : t.ext ? 'נפתח בחלון משלו, על כל המסך' : t.href ? 'נפתח על כל המסך' : undefined}
                  >
                    <Sign k={t.icon} />
                    <span>{t.label}</span>
                    {(t.ext || t.href || t.out) && <Ico.external className="adm__nav-ext" width={14} height={14} aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="adm__sidebar-foot">
          <a className="adm__view-site" href="/" target="_blank" rel="noopener noreferrer">
            <Ico.external width={16} height={16} /> צפייה באתר
          </a>
          <div className="adm__user">
            <span className="adm__avatar">{initials}</span>
            <span className="adm__user-meta"><strong>{email.split('@')[0]}</strong><small>{email}</small></span>
            <button type="button" className="adm__logout" onClick={() => { supabase.auth.signOut(); for (const k of Object.keys(localStorage)) { if (k.startsWith('kc_cache_')) localStorage.removeItem(k) } }} aria-label="יציאה">
              <Ico.logout width={18} height={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="adm__main">
        <header className="adm__topbar">
          <button
            type="button"
            className="adm__burger"
            onClick={() => setNavOpen(true)}
            aria-label="פתיחת תפריט הניהול"
            aria-expanded={navOpen}
            aria-controls="adm-sidebar"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <div className="adm__topbar-head">
            <h1 className="adm__page-title">{active.label}</h1>
            <p className="adm__page-sub">{active.sub}</p>
          </div>
          <div className="adm__topbar-actions">
            <QuickSearch tabs={TABS} onPick={(t) => { if (t.out) { window.open(t.out, '_blank', 'noopener'); return } if (t.href) { window.location.assign(t.href); return } if (t.ext) openEngine(); setTab(t.id) }} />
            <button type="button" className="adm__theme-toggle" onClick={() => setLooks(true)} aria-label="התצוגה שלי: פונט וגודל טקסט" title="התצוגה שלי: פונט וגודל טקסט"><b aria-hidden="true">אא</b></button>
            <button
              type="button"
              className="adm__theme-toggle"
              onClick={() => setTheme((p) => (p === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
              title={theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
            >
              {theme === 'dark' ? <Ico.sun width={18} height={18} /> : <Ico.moon width={18} height={18} />}
            </button>
          </div>
        </header>
        <main className="adm__content" key={tab}>
          {tab === 'overview' && <OverviewTab onNavigate={setTab} />}
          {tab === 'pages' && <PagesTab onNavigate={setTab} />}
          {tab === 'projects' && <ProjectsTab />}
          {tab === 'home_featured' && <HomeFeaturedTab />}
          {tab === 'villas' && <VillasPageTab />}
          {tab === 'headings' && <HeadingsTab />}
          {tab === 'counters' && <CountersTab />}
          {tab === 'logos' && <LogosTab />}
          {tab === 'activities' && <ActivitiesTab />}
          {tab === 'testimonials' && <TestimonialsTab />}
          {tab === 'content' && <ContentTab />}
          {tab === 'covers' && <CoverImagesTab />}
          {tab === 'leads' && <LeadsTab />}
          {tab === 'dm' && <DmTab />}
          {tab === 'newsletter' && <NewsletterTab />}
          {tab === 'analytics' && <AnalyticsTab />}
          {tab === 'seo' && <SearchTab />}
          {tab === 'offsite' && <OffsiteTab />}
          {tab === 'social' && <SocialEngineTab />}
          {tab === 'videos' && <SocialVideosTab />}
          {tab === 'lipsync' && <LipSyncTab onNavigate={setTab} />}
          {tab === 'engine' && <ContentEngineTab onNavigate={setTab} />}
          {tab === 'academy' && <Suspense fallback={<p role="status">טוען…</p>}><AcademyTab /></Suspense>}
          {tab === 'invites' && <CourseInvitesTab />}
          {tab === 'meet' && <MeetTab />}
          {tab === 'library' && <Suspense fallback={<p role="status">טוען…</p>}><LibraryTab onNavigate={setTab} /></Suspense>}
          {tab === 'fonts' && <FontsTab />}
          {tab === 'ai' && <AiControlTab />}
          {tab === 'settings' && <SettingsTab />}
        </main>
      </div>
      {looks && <div className="rk"><Modal title="התצוגה שלי" sub="רק אצלכם, ובכל מחשב שתתחברו ממנו. פונטים של האתר הציבורי משנים בטאב פונטים וטיפוגרפיה" onClose={() => setLooks(false)}><Look look={{ size: 'm', ...look }} onChange={putLook} onReset={() => putLook({})} themes={false} more={false} first={{ id: undefined, name: 'ברירת המחדל', note: 'Heebo ו-Almoni', stack: 'var(--site-body)', scale: 1 }} /></Modal></div>}
      <Toaster />
    </div>
  )
}
