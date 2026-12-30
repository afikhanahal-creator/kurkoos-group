import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Seo from '../components/ui/Seo.jsx'
import Icon from '../components/ui/Icon.jsx'
import SmartImage from '../components/ui/SmartImage.jsx'
import Breadcrumbs from '../components/ui/Breadcrumbs.jsx'
import InfiniteGrid from '../components/ui/InfiniteGrid.jsx'
import { LeadFields, LeadSubmit, LeadSuccess, LeadFailure } from '../components/ui/LeadForm.jsx'
import heDict from '../i18n/he.js'
import enDict from '../i18n/en.js'
import { useLeadForm } from '../lib/leadForm.js'
import { getLastProject, trailSummary } from '../lib/visitTrail.js'
import { openContactPopup, telHref, waHref, CONTACT_PHONE_DISPLAY } from '../lib/contact.js'
import { listProjectCards, cmsRowToCard, useSettings } from '../lib/cms.js'
import { srcOfResponsive } from '../lib/responsiveImage.js'
import { orderedVillasProjects, parseVillasSettings, matchVillaCard } from '../data/villasPage.js'
import {
  HOUSE_PAGES, HOUSE_STEPS, HOUSE_PROOF, HOUSE_ARMS, HOUSE_GUIDES, HERO_SIZE, getHousePage, houseJsonLd,
} from '../data/houseLanding.js'
import { track } from '../lib/track.js'
import { photosOf, PHOTOS_LEAD, PHOTOS_TITLE } from '../data/sitePhotos.js'
import NotFound from './NotFound.jsx'
import DEF from '../lib/pageBuilder/defs/house.js'
import { PageSections } from '../lib/pageBuilder/PageRenderer.jsx'
import './HouseLanding.css'

/* ============================================================
   עמודי נחיתה לבניית בית פרטי: /kablan-bniya-bayit-prati,
   /bniyat-vila-sharon ו-/bniyat-bayit-prati/<עיר>.
   התוכן כולו ב-data/houseLanding.js, משותף עם ה-prerender.
   ============================================================ */

/* איפה כל פרויקט נמצא. מתוך התיאורים ב-villasPage.js */
const PROJECT_PLACE = {
  'yordei-hayam': 'הוד השרון, שכונת גרינברג',
  'henrietta-szold': 'מערב הוד השרון',
  'hankin-41': 'הוד השרון, שכונת מגדיאל',
}

/* נושא הליד: ביצוע בעמודי הבית הפרטי, תיווך בעמוד המגרשים */
const topicOf = (page) => page.topic || 'construction'

/* ניסוחי הכפתורים, הטופס והקישורים. עמוד יכול להחליף חלק מהם ב-page.copy
   (עמוד המגרשים), וכל השאר נשאר כמו בעמודי הבית הפרטי. */
const DEFAULT_COPY = {
  heroCta: 'קבלו הערכת עלות לבית שלכם',
  bandText: 'נעבור יחד על המגרש והתוכנית, ונראה ממה בנוי המחיר של הבית שלכם.',
  bandCta: 'קבלו הערכת עלות לבית שלכם',
  waText: 'שלום, אשמח לקבל הערכת עלות לבניית בית פרטי',
  waTrust: 'שלום שלומי, אשמח לדבר על בניית בית פרטי',
  jumpSteps: 'השלבים, מהמגרש ועד המפתח',
  jumpCheck: 'מה בודקים לפני שבונים',
  jumpForm: 'הערכת עלות',
  introLink: { to: '/villas-sharon', label: 'הווילות והבתים הפרטיים שאנחנו מקימים בהוד השרון' },
  armsNote: 'מי שבודק אינו מי שבונה. שתי הזרועות באותה קבוצה, בידיים נפרדות.',
  stepsLead: 'חמישה שלבים, וכתובת אחת לאורך כולם.',
  guidesTitle: 'מדריכים שכדאי לקרוא לפני שמחליטים',
  formTitle: 'קבלו הערכת עלות לבית שלכם',
  formLead: 'השאירו פרטים, ונחזור אליכם כדי לעבור יחד על המגרש והתוכנית.',
  placeholder: 'איפה המגרש, ובאיזה שלב אתם?',
}
const copyOf = (page) => ({ ...DEFAULT_COPY, ...(page.copy || {}) })

/* הסקשנים של העמוד, לפי הסדר. הנתונים מחושבים פעם אחת בעמוד ומגיעים ב-ctx.
   ה-ref של ציר השלבים נשאר בעמוד, כי האפקט שמפעיל אותו יושב שם */
const LOCAL = {
  /* ---------- כותרת ---------- */
  hero: ({ ctx: { page, estimate, call, heroW, heroH, portrait, C } }) => (
    <header className="hl-hero">
      <InfiniteGrid color="rgba(143,182,200,1)" baseOpacity={0.14} revealOpacity={0.42} size={48} speed={0.25} />
      <div className="hl-hero__glow" aria-hidden="true" />
      <div className="container hl-hero__inner">
        <Breadcrumbs items={page.crumbs} />
        <div className="hl-hero__grid">
          <div className="hl-hero__copy">
            <h1 className="hl-hero__title">{page.h1}</h1>
            <p className="hl-hero__lead">{page.lead}</p>
            <div className="hl-hero__actions">
              <button type="button" className="btn btn--primary btn--lg" onClick={estimate('hero')}>
                {C.heroCta}
                <Icon name="arrowLeft" size={20} />
              </button>
              <a href={telHref()} className="btn btn--lg hl-btn-ghost" onClick={call('hero')}>
                <Icon name="phone" size={18} />
                <span dir="ltr">{CONTACT_PHONE_DISPLAY}</span>
              </a>
            </div>
            <SiteSign page={page} onCall={call('sign')} />
          </div>
          <figure className={`hl-hero__media${portrait ? ' is-portrait' : ''}`} style={{ '--hl-ar': `${heroW} / ${heroH}` }}>
            <img
              className="hl-hero__img"
              src={page.heroImage}
              alt={page.heroAlt}
              width={heroW}
              height={heroH}
              fetchPriority="high"
              decoding="async"
            />
          </figure>
        </div>
      </div>
    </header>
  ),
  /* ---------- הוכחות ---------- */
  proof: ({ ctx: { page } }) => (
    <div className="container hl-proof-wrap">
      <ul className="hl-proof" aria-label="בקצרה">
        {(page.proof || HOUSE_PROOF).map((f) => (
          <li key={f.v}><b>{f.v}</b><span>{f.u}</span></li>
        ))}
      </ul>
    </div>
  ),
  /* ---------- בעמוד הזה: קפיצה ישר לתשובה ---------- */
  jump: ({ ctx: { page, C } }) => (
    <nav className="container hl-jump" aria-label="בעמוד הזה">
      <span className="hl-jump__label">בעמוד הזה</span>
      <ul>
        <li><a href="#hl-intro-title">{page.intro.q}</a></li>
        {page.guide && <li><a href="#hl-guide-title">{page.guide.title}</a></li>}
        <li><a href="#hl-steps-title">{C.jumpSteps}</a></li>
        <li><a href="#hl-check-title">{C.jumpCheck}</a></li>
        <li><a href="#hl-faq-title">שאלות נפוצות</a></li>
        <li><a href="#contact">{C.jumpForm}</a></li>
      </ul>
    </nav>
  ),
  /* ---------- תשובה ישירה + שתי הזרועות ---------- */
  intro: ({ ctx: { page, C } }) => (
    <section className="hl-section hl-intro">
      <div className="container hl-intro__grid">
        <div className="hl-intro__text">
          <h2 className="hl-h2" id="hl-intro-title">{page.intro.q}</h2>
          <p className="hl-intro__answer">{page.intro.a}</p>
          <Link to={C.introLink.to} className="hl-textlink">
            {C.introLink.label}
            <Icon name="arrowLeft" size={16} />
          </Link>
        </div>
        <div className="hl-arms">
          {(page.arms || HOUSE_ARMS).map((a) => (
            <Link key={a.name} to={a.to} className="hl-arm">
              <img src={a.logo} alt="" className="hl-arm__logo" loading="lazy" width="72" height="72" />
              <span className="hl-arm__body">
                <b>{a.name}</b>
                <span>{a.d}</span>
              </span>
            </Link>
          ))}
          <p className="hl-arms__note">{C.armsNote}</p>
        </div>
      </div>
    </section>
  ),
  /* ---------- מדריך: שאלות הליבה בתשובה קצרה וקישור לכתבה המלאה ----------
     רק בעמודים שיש להם page.guide (ראו GUIDE_BAYIT ב-data/houseLanding.js). */
  guide: ({ ctx: { page } }) => (page.guide ? (
    <section className="hl-section hl-guide" aria-labelledby="hl-guide-title">
      <div className="container hl-guide__inner">
        <h2 className="hl-h2" id="hl-guide-title">{page.guide.title}</h2>
        <p className="hl-guide__lead">{page.guide.lead}</p>
        {page.guide.table && <div className="hl-cmp"><table><caption>{page.guide.table.cap}</caption><thead><tr>{page.guide.table.head.map((x, i) => (i ? <th key={x} scope="col">{x}</th> : <td key="x" />))}</tr></thead><tbody>{page.guide.table.rows.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody></table></div>}
        <div className="hl-guide__list">
          {page.guide.sections.map((g) => (
            <article key={g.h} className="hl-guide__item">
              <h3>{g.h}</h3>
              {g.p.map((t) => <p key={t.slice(0, 24)}>{t}</p>)}
              {g.link && (
                <Link to={g.link.to} className="hl-textlink">
                  {g.link.label}
                  <Icon name="arrowLeft" size={16} />
                </Link>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  ) : null),
  /* ---------- צילומים מהשטח ---------- */
  photos: ({ ctx: { page } }) => { const list = photosOf(page.path); return list.length ? (
    <section className="hl-section hl-photos" aria-labelledby="hl-photos-title">
      <div className="container">
        <h2 className="hl-h2" id="hl-photos-title">{PHOTOS_TITLE}</h2>
        <p className="hl-photos__lead">{PHOTOS_LEAD}</p>
        <div className="hl-photos__grid">
          {list.map((x) => <figure key={x.src}><img src={x.src} alt={x.alt} width={x.w} height={x.h} loading="lazy" decoding="async" /><figcaption>{x.cap}</figcaption></figure>)}
        </div>
      </div>
    </section>
  ) : null },
  /* ---------- התהליך ---------- */
  steps: ({ ctx: { page, timelineRef, C } }) => (
    <section className="hl-section hl-steps" aria-labelledby="hl-steps-title">
      <div className="container">
        <div className="hl-head">
          <h2 className="hl-h2" id="hl-steps-title">{page.stepsTitle}</h2>
          <p className="hl-head__lead">{C.stepsLead}</p>
        </div>
        <ol className="hl-timeline" ref={timelineRef}>
          {(page.steps || HOUSE_STEPS).map((s, i) => (
            <li key={s.t} className="hl-stage" style={{ '--i': i }}>
              <span className="hl-stage__num" aria-hidden="true">{i + 1}</span>
              <div className="hl-stage__body">
                <h3 className="hl-stage__title">{s.t}</h3>
                <span className="hl-stage__who">{s.who}</span>
                <p>{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  ),
  /* ---------- קריאה לפעולה באמצע העמוד ---------- */
  band: ({ ctx: { page, estimate, placement, C } }) => (
    <section className="hl-band-wrap" aria-labelledby="hl-band-title">
      <div className="container">
        <div className="hl-band">
          <div className="hl-band__text">
            <h2 id="hl-band-title">{page.ctaTitle}</h2>
            <p>{C.bandText}</p>
          </div>
          <div className="hl-band__actions">
            <button type="button" className="btn btn--primary btn--lg" onClick={estimate('band')}>
              {C.bandCta}
            </button>
            <a
              href={waHref(C.waText)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--lg hl-btn-ghost"
              onClick={() => track('whatsapp_click', { placement: `${placement}_band` })}
            >
              <Icon name="whatsapp" size={18} /> וואטסאפ
            </a>
          </div>
        </div>
      </div>
    </section>
  ),
  /* ---------- פרויקטים ---------- */
  projects: ({ ctx: { page } }) => (
    <HouseProjects title={page.projectsTitle} lead={page.projectsLead} />
  ),
  /* ---------- רשימת בדיקות ---------- */
  check: ({ ctx: { page } }) => (
    <section className="hl-section hl-check" aria-labelledby="hl-check-title">
      <div className="container hl-check__grid">
        <div className="hl-check__head">
          <h2 className="hl-h2" id="hl-check-title">{page.check.title}</h2>
          <p>{page.check.lead}</p>
        </div>
        <ul className="hl-check__list">
          {page.check.items.map(([t, d]) => (
            <li key={t}>
              <span className="hl-check__ic" aria-hidden="true"><Icon name="check" size={16} /></span>
              <span><b>{t}</b> {d}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  ),
  /* ---------- שאלות נפוצות ---------- */
  faq: ({ ctx: { page } }) => (
    <section className="hl-section hl-faq" aria-labelledby="hl-faq-title">
      <div className="container hl-faq__inner">
        <h2 className="hl-h2" id="hl-faq-title">{page.faqTitle}</h2>
        <div className="hl-faq__list">
          {page.faqs.map((f) => (
            <details key={f.q} className="hl-faq__item">
              <summary>
                <span>{f.q}</span>
                <span className="hl-faq__sign" aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  ),
  /* ---------- קישורים פנימיים ---------- */
  links: ({ ctx: { page, siblings, C } }) => (
    <nav className="hl-section hl-links" aria-label="עוד בנושא">
      <div className="container hl-links__grid">
        <div>
          <h2 className="hl-links__title">{C.guidesTitle}</h2>
          <ul>
            {(page.guides || HOUSE_GUIDES).filter((g) => g.to !== page.path).map((g) => (
              <li key={g.to}><Link to={g.to}>{g.label}<Icon name="arrowLeft" size={15} /></Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="hl-links__title">בונים בית פרטי באזור</h2>
          <ul>
            {siblings.map((p) => (
              <li key={p.path}><Link to={p.path}>{p.navLabel}<Icon name="arrowLeft" size={15} /></Link></li>
            ))}
            <li><Link to="/villas-sharon">הווילות שאנחנו מקימים בהוד השרון<Icon name="arrowLeft" size={15} /></Link></li>
          </ul>
        </div>
      </div>
    </nav>
  ),
  /* ---------- טופס ---------- */
  lead: ({ ctx: { placement, page, C } }) => (
    <HouseLead placement={placement} topic={topicOf(page)} C={C} />
  ),
}

export default function HouseLanding() {
  const { pathname } = useLocation()
  const page = getHousePage(pathname)
  if (!page) return <NotFound />
  return <HouseLandingPage key={page.path} page={page} />
}

function HouseLandingPage({ page }) {
  // ציר השלבים: הקו נמתח והמספרים נדלקים אחד אחרי השני כשהציר נכנס למסך
  const timelineRef = useRef(null)
  useEffect(() => {
    const el = timelineRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.classList.add('hl-timeline--anim')
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { el.classList.add('is-in'); io.disconnect() }
    }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const jsonLd = useMemo(() => houseJsonLd(page), [page])
  const C = useMemo(() => copyOf(page), [page])
  const placement = `house_${page.key}`
  const estimate = (where) => () => {
    track('cta_click', { placement: `${placement}_${where}` })
    openContactPopup(topicOf(page))
  }
  const call = (where) => () => track('phone_click', { placement: `${placement}_${where}` })

  const siblings = HOUSE_PAGES.filter((p) => p.path !== page.path)
  const [heroW, heroH] = HERO_SIZE[page.heroImage] || [1600, 900]
  const portrait = heroH > heroW

  return (
    <article className="hl">
      <Seo title={page.title} description={page.description} image={page.heroImage} jsonLd={jsonLd} />
      <PageSections def={DEF} slug={page.path} local={LOCAL} ctx={{ page, estimate, call, heroW, heroH, portrait, timelineRef, placement, siblings, C }} />
    </article>
  )
}

/* ---------- שלט האתר ----------
   כמו השלט שכל אתר בנייה בישראל מציב בכניסה: מה בונים, איפה, מי נותן
   את ההיתר, מי בונה ומי מפקח. מי שהגיע מגוגל או מתשובה של מנוע AI
   מקבל את העובדות בבת אחת, לפני שהוא גולל. */
function SiteSign({ page, onCall }) {
  const committee = page.committee ? page.committee.replace('הוועדה המקומית לתכנון ובנייה ', 'הוועדה המקומית ') : ''
  const rows = page.signRows || [
    ['העבודה', page.city ? 'בניית בית פרטי על המגרש שלכם' : 'בתים פרטיים ווילות על המגרש שלכם'],
    page.city && ['המקום', page.city],
    committee && ['ההיתר', committee],
    ['ביצוע', 'ראיתה, זרוע הביצוע'],
    ['פיקוח מטעמכם', 'שכינתא, זרוע הפיקוח'],
  ].filter(Boolean)
  return (
    <div className="hl-sign" role="note" aria-label="בקצרה">
      <span className="hl-sign__band">קבוצת קורקוס</span>
      <dl className="hl-sign__rows">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
        <div>
          <dt>טלפון</dt>
          <dd><a href={telHref()} onClick={onCall} dir="ltr">{CONTACT_PHONE_DISPLAY}</a></dd>
        </div>
      </dl>
    </div>
  )
}

/* ---------- כרטיסי הפרויקטים ----------
   הפרויקטים והמפרט מ-villasPage.js, התמונות מאותה מערכת ניהול שעמוד
   הווילות משתמש בה (כולל ההדמיה שנבחרה שם באדמין). בלי תמונה, הכרטיס
   מוצג כשרטוט בצבעי המותג ולא כתמונה שאינה של הפרויקט. */
function HouseProjects({ title, lead }) {
  const settings = useSettings()
  const villas = useMemo(() => parseVillasSettings(settings.villas_page), [settings.villas_page])
  const projects = useMemo(() => orderedVillasProjects(settings.villas_page), [settings.villas_page])
  const [cards, setCards] = useState([])

  useEffect(() => {
    let on = true
    listProjectCards()
      .then((rows) => { if (on) setCards((rows || []).map(cmsRowToCard)) })
      .catch(() => {})
    return () => { on = false }
  }, [])

  return (
    <section className="hl-section hl-projects" aria-labelledby="hl-projects-title">
      <div className="container">
        <div className="hl-head">
          <h2 className="hl-h2" id="hl-projects-title">{title}</h2>
          <p className="hl-head__lead">{lead}</p>
        </div>
        <ul className="hl-projects__grid">
          {projects.map((p) => {
            const card = matchVillaCard(cards, p.slug, villas.projects[p.slug]?.cms || '')
            const cover = srcOfResponsive(villas.projects[p.slug]?.hero) || card?.cover || ''
            const to = card?.slug ? `/projects/${card.slug}` : '/villas-sharon'
            return (
              <li key={p.slug}>
                <Link to={to} className="hl-project">
                  <span className={`hl-project__media${cover ? '' : ' is-plan'}`}>
                    {cover ? (
                      <SmartImage src={cover} alt={`${p.name}, ${p.kind}`} label={p.name} w={900} sizes="(max-width: 760px) 100vw, 420px" />
                    ) : (
                      <span className="hl-project__plan" aria-hidden="true">{p.name}</span>
                    )}
                    <span className={`hl-project__status${p.status === 'בבנייה' ? ' is-building' : ''}`}>{p.status}</span>
                  </span>
                  <span className="hl-project__cap">
                    <b className="hl-project__name">{p.name}</b>
                    <span className="hl-project__place"><Icon name="location" size={14} /> {PROJECT_PLACE[p.slug]}</span>
                    <span className="hl-project__kind">{p.kind}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------- הטופס בסוף העמוד ----------
   אותם רכיבי טופס ואותה שורת ליד כמו בסקשן צור קשר (Contact.jsx),
   עם נושא קבוע של ביצוע, ולצידם עמודת אמון: שלומי קורקוס והקשר הישיר. */
function HouseLead({ placement, topic = 'construction', C = DEFAULT_COPY }) {
  const lf = useLeadForm({ form: 'house_landing', idPrefix: 'hl' })

  const handleSubmit = (e) => {
    e.preventDefault()
    lf.submit((v) => ({
      ...v,
      project: (() => {
        const interest = getLastProject()
        const he = heDict.contactExtra.topics[topic] + (interest ? ` · התעניין ב: ${interest.name}` : '')
        const en = enDict.contactExtra.topics[topic] + (interest ? ` · Interested in: ${interest.name}` : '')
        return interest ? { he, en, slug: interest.slug || '' } : { he, en }
      })(),
      notes: trailSummary() ? `מסע באתר: ${trailSummary()}` : undefined,
      source: 'contact',
      status: 'new',
    }), { topic })
  }

  return (
    <section className="hl-section hl-lead" id="contact" aria-labelledby="hl-lead-title">
      <div className="container hl-lead__grid">
        <div className="hl-trust">
          <img src="/shlomi-office.webp" alt="שלומי קורקוס" className="hl-trust__photo" width="800" height="1200" loading="lazy" />
          <div className="hl-trust__body">
            <b className="hl-trust__name">שלומי קורקוס</b>
            <span className="hl-trust__role">מנכ"ל ומייסד קורקוס גרופ</span>
            <p>איש מקצוע בעל מעל 30 שנות ניסיון בעולם הבנייה, שמוביל את הקבוצה מאז הקמתה.</p>
            <div className="hl-trust__actions">
              <a href={telHref()} className="hl-trust__link" onClick={() => track('phone_click', { placement: `${placement}_trust` })}>
                <Icon name="phone" size={18} /> <span dir="ltr">{CONTACT_PHONE_DISPLAY}</span>
              </a>
              <a
                href={waHref(C.waTrust)}
                target="_blank"
                rel="noopener noreferrer"
                className="hl-trust__link"
                onClick={() => track('whatsapp_click', { placement: `${placement}_trust` })}
              >
                <Icon name="whatsapp" size={18} /> וואטסאפ
              </a>
            </div>
            <span className="hl-trust__addr"><Icon name="location" size={15} /> רחוב הנגר 24, מגדלי Amy, הוד השרון</span>
          </div>
        </div>

        <div className="hl-form">
          <h2 className="hl-form__title" id="hl-lead-title">{C.formTitle}</h2>
          <p className="hl-form__lead">{C.formLead}</p>
          {lf.sent ? (
            <LeadSuccess form="house_landing" tone="dark" />
          ) : (
            <form className="hl-form__fields lf-dark" onSubmit={handleSubmit} onInput={lf.onStart} noValidate>
              <LeadFields lf={lf} messagePlaceholder={C.placeholder} />
              <LeadFailure lf={lf} topicLabel={heDict.contactExtra.topics[topic]} tone="dark" />
              <LeadSubmit lf={lf} className="btn btn--primary btn--lg hl-form__submit" />
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
