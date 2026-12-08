import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect, useState, lazy, Suspense } from 'react'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import { useI18n } from './i18n/index.jsx'
import Header from './components/layout/Header.jsx'
import HolidayBanner from './components/ui/HolidayBanner.jsx'
import PromoBanner from './components/ui/PromoBanner.jsx'
import { notePage } from './lib/visitTrail.js'
import Analytics from './components/ui/Analytics.jsx'
import Footer from './components/layout/Footer.jsx'
import CookieBanner from './components/ui/CookieBanner.jsx'
import FloatingActions from './components/ui/FloatingActions.jsx'
import MobileContactBar from './components/ui/MobileContactBar.jsx'
import AccessibilityButton from './components/ui/AccessibilityButton.jsx'
import IntroVideo from './components/sections/IntroVideo.jsx'
import FontLoader from './components/ui/FontLoader.jsx'
import Home from './pages/Home.jsx'   // עמוד הבית נטען מיידית (נחיתה) — בלי השהיית chunk
import { EDIT_MODE, PREVIEW_MODE, THUMB_MODE } from './lib/pageBuilder/layout.js'

/* בתוך עורך העמודים ובתצוגה המקדימה: בלי סרטון הפתיחה, בלי אנליטיקס ובלי באנר עוגיות */
const BUILDER = EDIT_MODE || PREVIEW_MODE || THUMB_MODE
// קוד-ספליטינג: כל שאר העמודים נטענים לפי דרישה → חבילת התחלה קטנה וטעינה מהירה יותר.
// (עמוד הבית נשאר eager כדי שהנחיתה תהיה מיידית; שאר העמודים נטענים בניווט ונשמרים במטמון.)
const Projects = lazy(() => import('./pages/Projects.jsx'))
const ProjectDetail = lazy(() => import('./pages/ProjectDetail.jsx'))
const Division = lazy(() => import('./pages/Division.jsx'))
const Team = lazy(() => import('./pages/Team.jsx'))
const About = lazy(() => import('./pages/About.jsx'))
const Blog = lazy(() => import('./pages/Blog.jsx'))
const Yazamut = lazy(() => import('./pages/Yazamut.jsx'))
const Glossary = lazy(() => import('./pages/Glossary.jsx'))
const SharonHub = lazy(() => import('./pages/SharonHub.jsx'))
const VillasSharon = lazy(() => import('./pages/VillasSharon.jsx'))
const HouseLanding = lazy(() => import('./pages/HouseLanding.jsx'))
const HodHasharonAnswer = lazy(() => import('./pages/HodHasharonAnswer.jsx'))
const Calculators = lazy(() => import('./pages/Calculators.jsx'))
const FaqHub = lazy(() => import('./pages/FaqHub.jsx'))
const YazamutArticle = lazy(() => import('./pages/YazamutArticle.jsx'))
const Constructions = lazy(() => import('./pages/Constructions.jsx'))
const ConstructionsArticle = lazy(() => import('./pages/ConstructionsArticle.jsx'))
const Supervision = lazy(() => import('./pages/Supervision.jsx'))
const SupervisionArticle = lazy(() => import('./pages/SupervisionArticle.jsx'))
const RealEstateGuide = lazy(() => import('./pages/RealEstateGuide.jsx'))
const RealEstateGuideArticle = lazy(() => import('./pages/RealEstateGuideArticle.jsx'))
const Careers = lazy(() => import('./pages/Careers.jsx'))
const ContactPage = lazy(() => import('./pages/ContactPage.jsx'))
const Legal = lazy(() => import('./pages/Legal.jsx'))
const SiteMap = lazy(() => import('./pages/SiteMap.jsx'))
const Mentorship = lazy(() => import('./pages/Mentorship.jsx'))
const MentorGuide = lazy(() => import('./pages/MentorGuide.jsx'))
const MentorGuideArticle = lazy(() => import('./pages/MentorGuideArticle.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))
const StyleGuide = lazy(() => import('./pages/StyleGuide.jsx'))
const Admin = lazy(() => import('./pages/admin/Admin.jsx'))
const QuotesApp = lazy(() => import('./pages/quotes/QuotesApp.jsx'))
const FinanceApp = lazy(() => import('./pages/finance/FinanceApp.jsx'))

// גלילה לראש העמוד במעבר בין דפים; גלילה לעוגן (#) אם קיים.
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      // מעבר העמוד (AnimatePresence mode="wait") לוקח ~400ms עד שהדף החדש
      // נטען ל-DOM, ולכן עוגן בעמוד אחר לא קיים עדיין בזמן ניסיון גלילה קבוע.
      // נמתין (polling) עד שהאלמנט מופיע בפועל, ואז נגלול אליו עם פיצוי על
      // גובה ה-header הקבוע.
      let raf
      const start = performance.now()
      const tryScroll = () => {
        const el = document.querySelector(hash)
        if (el) {
          const headerH = document.querySelector('.header')?.offsetHeight ?? 0
          const top = el.getBoundingClientRect().top + window.scrollY - headerH - 12
          window.scrollTo({ top, behavior: 'smooth' })
        } else if (performance.now() - start < 1500) {
          raf = requestAnimationFrame(tryScroll)
        }
      }
      raf = requestAnimationFrame(tryScroll)
      return () => cancelAnimationFrame(raf)
    }
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' })
  }, [pathname, hash])
  return null
}

// עוטף כל עמוד באנימציית כניסה/יציאה אחידה.
// חשוב: מעבר ב-opacity בלבד (בלי y/transform) — כך framer-motion לא משאיר
// transform על עוטף-העמוד. transform על אב של אלמנט sticky גורם לבר העוגנים
// "לרעוד" (jitter) בגלילת אינרציה במובייל. fade נקי = בר דביק יציב לחלוטין.
const pageMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
}

/* "עצירת אנימציות" בתפריט הנגישות מוסיף ל-html את a11y-no-motion.
   framer-motion לא מושפע מ-CSS, ולכן מעבירים לו את ההעדפה דרך MotionConfig. */
function useNoMotion() {
  const read = () => typeof document !== 'undefined' && document.documentElement.classList.contains('a11y-no-motion')
  const [on, setOn] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setOn(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [])
  return on
}

// קישור הדילוג: מעביר את המיקוד ל-main בפועל (לא רק גלילה), בלי להשאיר # בכתובת
function skipToMain(e) {
  const main = document.getElementById('top')
  if (!main) return
  e.preventDefault()
  main.focus({ preventScroll: true })
  main.scrollIntoView({ block: 'start' })
}

export default function App() {
  const location = useLocation()
  const { t } = useI18n()
  const noMotion = useNoMotion()

  // עקבות ביקור — כדי שכל ליד/הרשמה יידעו מאיזה עמוד ופרויקט הגיע הפונה
  useEffect(() => { notePage(location.pathname) }, [location.pathname])

  // טעינה-מוקדמת (prefetch) של ה-chunks של העמודים הנפוצים בזמן idle — כך הניווט
  // נשאר מיידי (בלי השהיית chunk/הבהוב), ועם זאת חבילת ההתחלה נשארת קטנה.
  useEffect(() => {
    // the admin and the finance system are separate apps: they don't need the public pages (each warm import also
    // pulled a shared chunk of ~150 KB into the finance sign-in screen)
    if (location.pathname.startsWith('/admin')) return undefined
    const warm = () => {
      import('./pages/ProjectDetail.jsx')
      import('./pages/Division.jsx')
      import('./pages/Projects.jsx')
      import('./pages/About.jsx')
      // עמודי הרשימה של ארבעת המדריכים — כך הכניסה לכל מדריך מהניווט מיידית
      import('./pages/Yazamut.jsx')
      import('./pages/Constructions.jsx')
      import('./pages/Supervision.jsx')
      import('./pages/RealEstateGuide.jsx')
    }
    const ric = typeof window !== 'undefined' && window.requestIdleCallback
    const id = ric ? window.requestIdleCallback(warm, { timeout: 3000 }) : setTimeout(warm, 1800)
    return () => { if (ric && window.cancelIdleCallback) window.cancelIdleCallback(id); else clearTimeout(id) }
  }, [])

  // הצעות מחיר וחשבונות עבודה (פנימי, ולקוחות דרך /q/<token>). בייצור הם עמוד נפרד, quotes-app.html; כאן רק לשרת הפיתוח
  if (location.pathname.startsWith('/admin/quotes') || location.pathname.startsWith('/q/')) {
    return (
      <Suspense fallback={null}>
        <QuotesApp />
      </Suspense>
    )
  }

  // מערכת הנהלת החשבונות (פנימית, תחת אותה כניסה של האדמין) — אפליקציה נפרדת על כל המסך
  if (location.pathname.startsWith('/admin/finance')) {
    return (
      <>
        <FontLoader />
        <Suspense fallback={null}>
          <FinanceApp />
        </Suspense>
      </>
    )
  }

  // אזור האדמין — עמוד מלא נפרד, ללא ה-Header/Footer של האתר הציבורי
  if (location.pathname.startsWith('/admin')) {
    return (
      <>
        <FontLoader />
        <ScrollManager />
        <Suspense fallback={null}>
          <Admin />
        </Suspense>
      </>
    )
  }

  return (
    <MotionConfig reducedMotion={noMotion ? 'always' : 'user'}>
      <FontLoader />
      <a href="#top" className="skip-link" onClick={skipToMain}>{t('common.skipToContent')}</a>
      {!BUILDER ? <IntroVideo /> : null}
      <ScrollManager />
      {!BUILDER ? <Analytics /> : null}
      <HolidayBanner />
      <PromoBanner />
      <Header />
      <main id="top" tabIndex={-1}>
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} {...pageMotion}>
            <Suspense fallback={null}>
            <Routes location={location}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:slug" element={<ProjectDetail />} />
              <Route path="/divisions/:slug" element={<Division />} />
              <Route path="/team" element={<Team />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/yazamut-nadlan" element={<Yazamut />} />
              <Route path="/yazamut-nadlan/:slug" element={<YazamutArticle />} />
              <Route path="/constructions" element={<Constructions />} />
              <Route path="/constructions/:slug" element={<ConstructionsArticle />} />
              <Route path="/construction-supervision" element={<Supervision />} />
              <Route path="/construction-supervision/:slug" element={<SupervisionArticle />} />
              <Route path="/real-estate-guide" element={<RealEstateGuide />} />
              <Route path="/real-estate-glossary" element={<Glossary />} />
              <Route path="/real-estate-sharon" element={<SharonHub />} />
              <Route path="/villas-sharon" element={<VillasSharon />} />
              {/* עמודי נחיתה לבניית בית פרטי. התוכן ב-data/houseLanding.js */}
              <Route path="/kablan-bniya-bayit-prati" element={<HouseLanding />} />
              <Route path="/bniyat-vila-sharon" element={<HouseLanding />} />
              <Route path="/bniyat-bayit-prati" element={<HouseLanding />} />
              <Route path="/bniyat-bayit-prati/:city" element={<HouseLanding />} />
              {/* מגרשים וקרקעות: קנייה, בדיקה, בנייה ומכירה. אותו רכיב, התוכן ב-data/houseLanding.js */}
              <Route path="/migrashim-vekarkaot" element={<HouseLanding />} />
              {/* עמוד התשובה: חברת בנייה ופיקוח בהוד השרון. התוכן ב-data/hodHasharonAnswer.js */}
              <Route path="/hod-hasharon/bniya-vepikuach" element={<HodHasharonAnswer />} />
              <Route path="/real-estate-calculators" element={<Calculators />} />
              <Route path="/shelot-ve-tshuvot" element={<FaqHub />} />
              <Route path="/real-estate-guide/:slug" element={<RealEstateGuideArticle />} />
              <Route path="/livy-yazamim" element={<Mentorship />} />
              <Route path="/madrich-yazamim" element={<MentorGuide />} />
              <Route path="/madrich-yazamim/:slug" element={<MentorGuideArticle />} />
              <Route path="/careers" element={<Careers />} />
              {/* קישור חיצוני ייעודי לטופס — נדבק בפרופיל העסק בגוגל, ברשתות ובחתימות */}
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/accessibility" element={<Legal kind="accessibility" />} />
              <Route path="/privacy" element={<Legal kind="privacy" />} />
              <Route path="/terms" element={<Legal kind="terms" />} />
              <Route path="/mapat-atar" element={<SiteMap />} />
              <Route path="/style-guide" element={<StyleGuide />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      {!THUMB_MODE ? <FloatingActions /> : null}
      {/* מובייל: בר חיוג · וואטסאפ · השארת פרטים בכל העמודים הציבוריים */}
      {!THUMB_MODE ? <MobileContactBar /> : null}
      {!THUMB_MODE ? <AccessibilityButton /> : null}
      {!BUILDER ? <CookieBanner /> : null}
    </MotionConfig>
  )
}
