import { Link } from 'react-router-dom'
import { useI18n, useLocalized } from '../../i18n/index.jsx'
import site from '../../data/site.js'
import { useSettings } from '../../lib/cms.js'
import Logo from './Logo.jsx'
import Icon from '../ui/Icon.jsx'
import Newsletter from '../ui/Newsletter.jsx'
import InfiniteGrid from '../ui/InfiniteGrid.jsx'
import { track } from '../../lib/track.js'
import './Footer.css'

export default function Footer() {
  const { t } = useI18n()
  const L = useLocalized()
  const year = 2026
  // פרטי התקשרות — ניתנים לעריכה מהאדמין (הגדרות ← פרטי התקשרות);
  // ללא ערך בענן נופלים לערכי ברירת המחדל שבקובץ site.js
  const s = useSettings()
  const contact = {
    phone: s.contact_phone || site.contact.phone,
    phoneDisplay: s.contact_phone || site.contact.phoneDisplay,
    email: s.contact_email || site.contact.email,
    address: s.contact_address ? { he: s.contact_address, en: s.contact_address } : site.contact.address,
    hours: s.contact_hours ? { he: s.contact_hours, en: s.contact_hours } : site.contact.hours,
  }

  return (
    <footer className="footer">
      <InfiniteGrid color="rgba(255,255,255,0.5)" baseOpacity={0.06} revealOpacity={0.26} />
      <div className="container">
        <Newsletter />
      </div>
      <div className="container footer__grid">
        <div className="footer__brand">
          <Logo variant="light" />
          <div className="footer__social">
            {site.social.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.name}
                className="footer__social-link"
              >
                <Icon name={s.icon} size={20} />
              </a>
            ))}
            <a
              href={`mailto:${contact.email}`}
              aria-label={L({ he: 'שלחו לנו מייל', en: 'Email us' })}
              className="footer__social-link"
              onClick={() => track('email_click', { placement: 'footer_social' })}
            >
              <Icon name="mail" size={20} />
            </a>
          </div>
        </div>

        <nav className="footer__col" aria-label={L({ he: 'ניווט בתחתית העמוד', en: 'Footer navigation' })}>
          <h2 className="footer__heading">{t('footer.quickLinks')}</h2>
          <Link to="/about">{t('nav.about')}</Link>
          <Link to="/projects">{t('nav.projects')}</Link>
          <Link to="/team">{t('nav.team')}</Link>
          <Link to="/divisions/execution">{t('footer.linkExec')}</Link>
          <Link to="/divisions/brokerage">{t('footer.linkBrokerage')}</Link>
          <Link to="/real-estate-glossary">מילון מונחי נדל"ן</Link>
          <Link to="/real-estate-sharon">נדל"ן בשרון</Link>
          <Link to="/hod-hasharon/bniya-vepikuach">חברת בנייה ופיקוח בהוד השרון</Link>
          <Link to="/villas-sharon">בניית וילות ובתים פרטיים</Link>
          <Link to="/kablan-bniya-bayit-prati">קבלן בנייה לבית פרטי</Link>
          <Link to="/bniyat-vila-sharon">בניית וילה בשרון</Link>
          <Link to="/vilot-lemchira-sharon">וילות למכירה בשרון</Link>
          <Link to="/bniyat-bayit-prati">בניית בית פרטי בכל הארץ</Link>
          <Link to="/migrashim-vekarkaot">מגרשים וקרקעות</Link>
          <Link to="/real-estate-calculators">מחשבוני נדל"ן</Link>
          <Link to="/contact">השארת פרטים</Link>
        </nav>

        <div className="footer__col footer__col--contact">
          <h2 className="footer__heading">{t('footer.contact')}</h2>
          <a href={`tel:${String(contact.phone).replace(/[^+\d]/g, "")}`} className="footer__contact" onClick={() => track('phone_click', { placement: 'footer' })}>
            <Icon name="phone" size={17} /> {contact.phoneDisplay}
          </a>
          <a href={`mailto:${contact.email}`} className="footer__contact" onClick={() => track('email_click', { placement: 'footer' })}>
            <Icon name="mail" size={17} /> {contact.email}
          </a>
          {/* הכתובת הייתה טקסט בלבד, כך שמי שרצה להגיע למשרד היה צריך
              להעתיק אותה ידנית. עכשיו היא פותחת ניווט במפות גוגל, ובמובייל
              ישירות באפליקציה. המראה לא משתנה: אותה מחלקה כמו הטלפון והמייל. */}
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(L(contact.address))}`}
            target="_blank"
            rel="noopener noreferrer"
            className="footer__contact"
            onClick={() => track('directions_click', { placement: 'footer' })}
          >
            <Icon name="location" size={17} /> {L(contact.address)}
          </a>
          <span className="footer__contact footer__contact--muted">{L(contact.hours)}</span>
        </div>
      </div>

      <div className="footer__bottom">
        <div className="container footer__bottom-inner">
          <span>© {year} {L(site.name)}. {t('footer.rights')}.</span>
          <div className="footer__legal">
            <Link to="/accessibility">{t('footer.accessibility')}</Link>
            <Link to="/privacy">{t('footer.privacy')}</Link>
            <Link to="/terms">{t('footer.terms')}</Link>
            <Link to="/mapat-atar">מפת האתר</Link>
          </div>
          <img
            src="/aminot-badge.webp"
            alt={L({ he: 'חותם אמינות Dun & Bradstreet', en: 'Dun & Bradstreet reliability seal' })}
            className="footer__badge"
            width="108"
            height="108"
            loading="lazy"
          />
        </div>
      </div>
    </footer>
  )
}
