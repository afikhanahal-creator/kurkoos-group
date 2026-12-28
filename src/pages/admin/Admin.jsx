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
import ContentTab from './ContentTab.jsx'
import AnalyticsTab from './AnalyticsTab.jsx'
import SearchTab from './SearchTab.jsx'
import OffsiteTab from './OffsiteTab.jsx'
import CourseInvitesTab from './CourseInvitesTab.jsx'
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
  projects: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-3" /><path d="M9 9v0M9 12v0M9 15v0" /></svg>,
  counters: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M4 19V10M10 19V5M16 19v-7M22 19H2" /></svg>,
  logos: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="14" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="M21 15l-5-4-9 7" /></svg>,
  chat: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.1A8 8 0 1 1 21 12z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></svg>,
  leads: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
  logout: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>,
  external: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3" /></svg>,
  lock: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>,
  fonts: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M5 20V5a1 1 0 0 1 1-1h7M9 20h6M17 20v-9a1 1 0 0 1 1-1h2M9 4v16" /></svg>,
  settings: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>,
  headings: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M6 4v16M18 4v16M6 12h12M4 4h4M16 4h4M4 20h4M16 20h4" /></svg>,
  activities: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>,
  covers: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8" cy="10" r="1.6" /><path d="M21 16l-5-5L5 19" /></svg>,
  newsletter: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>,
  testimonials: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 10h.01M12 10h.01M16 10h.01" /></svg>,
  home: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" /><path d="M9 7l1.5-1.5" /></svg>,
  sun: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  engine: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /><path d="M8 13h3v3H8z" /><path d="M14 13h2M14 16h2" /></svg>,
  video: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="5" y="2.5" width="14" height="19" rx="3" /><path d="M10 9l5 3-5 3z" /></svg>,
  moon: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>,
  pages: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 9v12" /></svg>,
  yazamut: (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M4 4h12a1 1 0 0 1 1 1v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z" /><path d="M17 8h2a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2" /><path d="M8 8h5M8 12h5M8 16h3" /></svg>,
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
        <p>מערכת ניהול התוכן — פרויקטים, נכסים, מונים ולוגואים, במקום אחד.</p>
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
  { id: 'overview', label: 'סקירה כללית', sub: 'לידים, תנועה והמרות במבט אחד', icon: 'home', group: 'ראשי' },
  { id: 'pages', label: 'עמודים', sub: 'בונים ועורכים את עמודי האתר בגרירה, עם תצוגה למחשב, טאבלט ונייד', icon: 'pages', group: 'תוכן' },
  { id: 'projects', label: 'פרויקטים ונכסים', sub: 'נהלו פרויקטים, נכסים ועמודי תצוגה', icon: 'projects', group: 'תוכן' },
  { id: 'home_featured', label: 'פרויקטים נבחרים (דף הבית)', sub: 'בחירת עד 4 הפרויקטים שיופיעו בדף הבית', icon: 'home', group: 'תוכן' },
  { id: 'villas', label: 'בתים פרטיים ווילות', sub: 'עמוד הווילות: תמונת הכותרת, ההדמיות והתמונות של כל פרויקט', icon: 'covers', group: 'תוכן' },
  { id: 'headings', label: 'כותרות וטקסטים', sub: 'עריכת כל הכותרות והטקסטים באתר — במקום אחד', icon: 'headings', group: 'תוכן' },
  { id: 'counters', label: 'מונים ומספרים', sub: 'הנתונים שמופיעים באתר', icon: 'counters', group: 'תוכן' },
  { id: 'logos', label: 'לוגואים', sub: 'קרוסלת השותפים והלקוחות', icon: 'logos', group: 'תוכן' },
  { id: 'activities', label: 'תחומי הפעילות', sub: 'תמונות ארבעת התחומים — דסקטופ ומובייל בנפרד', icon: 'activities', group: 'תוכן' },
  { id: 'testimonials', label: 'המלצות לקוחות', sub: 'כרטיסיות סיפורי ההצלחה בעמוד הבית — טקסט ותמונה', icon: 'testimonials', group: 'תוכן' },
  { id: 'content', label: 'מאמרים ומדריכים', sub: 'כל הטורים במקום אחד: יזמות, ביצוע, פיקוח ותיווך — עריכה, תמונה, AI, ארכיון', icon: 'yazamut', group: 'תוכן' },
  { id: 'covers', label: 'תמונות קאבר', sub: 'באנרי החטיבות וגלריית הביצוע — החלפה/סידור/גרירה', icon: 'covers', group: 'תוכן' },
  { id: 'leads', label: 'לידים', sub: 'ניהול פניות ולקוחות פוטנציאליים', icon: 'leads', group: 'לקוחות' },
  { id: 'dm', label: 'הודעות ואוטומציות', sub: 'הודעות ותגובות מאינסטגרם ומהעמודים בפייסבוק, ותשובות אוטומטיות', icon: 'chat', group: 'לקוחות' },
  { id: 'newsletter', label: 'ניוזלטר', sub: 'מאגר הנרשמים + חיבור ESP/וובהוק לאוטומציות', icon: 'newsletter', group: 'לקוחות' },
  { id: 'analytics', label: 'תנועה וסטטיסטיקות', sub: 'חיבור Google Analytics — כמה נכנסים לאתר ומה הם רואים', icon: 'counters', group: 'לקוחות' },
  { id: 'seo', label: 'דירוגים בגוגל', sub: 'באיזה מקום האתר מופיע בכל חיפוש, מה עלה, מה ירד ומה קרוב לעמוד הראשון', icon: 'counters', group: 'שיווק' },
  { id: 'offsite', label: 'ביקורות וקישורים', sub: 'בקשת ביקורות מלקוחות, קישורים משותפים ורישום באינדקסים, עם הודעות מוכנות', icon: 'testimonials', group: 'שיווק' },
  { id: 'social', label: 'מנוע התוכן לרשתות', sub: 'תזמון, עיצוב ופרסום לפייסבוק ואינסטגרם · נפתח במסך מלא', icon: 'engine', group: 'שיווק', ext: true },
  { id: 'videos', label: 'סרטונים לסושיאל', sub: 'כל הסרטונים של קבוצת קורקוס: צפייה בדרייב, הכיתוב, ומתי כל סרטון פורסם בכל רשת', icon: 'video', group: 'שיווק' },
  { id: 'engine', label: 'תוכן האתר ותחרות', sub: 'סוכני הכתיבה, הנושאים הבאים, פוסטים מוכנים מהכתבות, והמתחרים', icon: 'counters', group: 'שיווק' },
  { id: 'academy', label: 'Kurkoos Academy', sub: 'סטודנטים, הרשאות, התקדמות, משוב ותוכן הקורס', icon: 'yazamut', group: 'אקדמיה' },
  { id: 'invites', label: 'זימונים לקורס', sub: 'עשרה מפגשים עם שלומי קורקוס, מוכנים לשליחה מהיומן של אפיק הנחל: מקלידים את הסטודנט פעם אחת', icon: 'yazamut', group: 'אקדמיה' },
  { id: 'meetings', label: 'יומן הפגישות עם שלומי', sub: 'כל הפגישות והזימונים עם שלומי, הסטטוסים וההיסטוריה · נפתח בלשונית חדשה', icon: 'pages', group: 'אקדמיה', out: MEETINGS_PAGE },
  { id: 'library', label: 'מרכז הידע', sub: 'המסמכים והקורסים של הקבוצה: פתיחה על מסך מלא, שיתוף בקישור, הורדה ומחיקה', icon: 'pages', group: 'אקדמיה' },
  { id: 'fonts', label: 'פונטים וטיפוגרפיה', sub: 'פונטים, גדלים ומשקלים (H1–H5) של כל האתר', icon: 'fonts', group: 'עיצוב' },
  { id: 'quotes', label: 'הצעות מחיר', sub: 'הצעות מחיר וחשבונות עבודה, סריקת כתב יד, PDF ו-Word · נפתח במסך מלא', icon: 'pages', group: 'מערכת', href: '/admin/quotes' },
  { id: 'budget', label: 'ניהול תקציב', sub: 'תקציב מול ביצוע בכל פרויקט, תשלומים לפי קטגוריה וספק, תזכורות בוואטסאפ · נפתח במסך מלא', icon: 'counters', group: 'מערכת', href: '/admin/budget' },
  { id: 'finance', label: 'הנהלת חשבונות', sub: 'איסוף חשבוניות מהמייל, קריאה אוטומטית, ייצוא לרו״ח · נפתח במסך מלא', icon: 'counters', group: 'מערכת', href: '/admin/finance' },
  { id: 'ai', label: 'בקרת AI ועלויות', sub: 'כמה כל מערכת ו-Agent צורכים ביום, בשבוע ובחודש, שליטה בתדירות, תקציב והמלצות לחיסכון', icon: 'counters', group: 'מערכת' },
  { id: 'settings', label: 'הגדרות', sub: 'התראות מייל, יומן פגישות והגדרות מערכת', icon: 'settings', group: 'מערכת' },
]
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
          <img className="adm__logo-img" src="/kurkoos-logo-white.svg" alt="Kurkoos Group" />
          <span className="adm__logo-caption">ניהול תוכן <em className="adm__ver">2.0</em></span>
        </div>

        <nav className="adm__nav" aria-label="ניווט ראשי">
          {NAV_GROUPS.map((group) => (
            <div className="adm__nav-group" key={group}>
              <span className="adm__nav-group-label">{group}</span>
              {TABS.filter((t) => t.group === group).map((t) => {
                const I = Ico[t.icon]
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`adm__nav-item ${tab === t.id ? 'adm__nav-item--active' : ''}`}
                    onClick={() => { if (t.out) { window.open(t.out, '_blank', 'noopener'); setNavOpen(false); return } if (t.href) { window.location.assign(t.href); return } if (t.ext) openEngine(); setTab(t.id); setNavOpen(false) }}
                    title={t.out ? 'נפתח בלשונית חדשה' : t.ext ? 'נפתח בחלון משלו, על כל המסך' : t.href ? 'נפתח על כל המסך' : undefined}
                  >
                    <I width={20} height={20} />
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
          {tab === 'engine' && <ContentEngineTab onNavigate={setTab} />}
          {tab === 'academy' && <Suspense fallback={<p role="status">טוען…</p>}><AcademyTab /></Suspense>}
          {tab === 'invites' && <CourseInvitesTab />}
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
