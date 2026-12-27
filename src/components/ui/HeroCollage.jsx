import { Link } from 'react-router-dom'
import Icon from './Icon.jsx'
import useCountUp from '../../hooks/useCountUp.js'
import { optimizeSrc } from '../../lib/responsiveImage.js'
import './HeroCollage.css'

/* מספר שסופר מ-0 ליעד כשנכנס לתצוגה — שומר על קידומת/סיומת (כמו "+" או "K").
   value הוא מחרוזת מוכנה (למשל "3200+"); מחלצים את החלק המספרי ומנפישים אותו. */
function StatValue({ value }) {
  const str = String(value ?? '')
  const m = str.match(/[\d,.]+/)
  const target = m ? Number(m[0].replace(/[^\d.]/g, '')) : NaN
  const [n, ref] = useCountUp(Number.isNaN(target) ? 0 : target)
  if (!m || Number.isNaN(target)) return <span ref={ref}>{str}</span>
  return (
    <span ref={ref}>
      {str.slice(0, m.index)}{n.toLocaleString('en-US')}{str.slice(m.index + m[0].length)}
    </span>
  )
}

/* ============================================================
   HeroCollage — גלריית "בנטו": כרטיסים לאורך + כרטיסים רחבים (לרוחב),
   כמו במקור. בריחוף עולה "תריס" עם שם + תיאור + קישור.
   items: [{ url, name, desc, to, layout }]
   layout: 'wide' (לרוחב, 2 עמודות) | 'tall' (גבוה) | רגיל (ברירת מחדל)
   ============================================================ */
/* מקום שמור לכרטיסים עד שהם נטענים, בפריסה של הפרויקטים היום: בלעדיו כל מה שמתחת קפץ למטה (CLS 0.42) */
const PLACES = ['normal', 'wide', 'wide', 'wide', 'wide', 'wide', 'wide', 'normal', 'tall']

export default function HeroCollage({ title, subtitle, stats = [], items = [], cta = '', loading = false }) {
  return (
    <section className="hero-collage">
      <div className="container hero-collage__head">
        <h1 className="hero-collage__title">{title}</h1>
        {subtitle && <p className="hero-collage__subtitle">{subtitle}</p>}
      </div>

      <div className="container">
        <div className="hc-grid">
          {loading && !items.length && PLACES.map((l, i) => <span key={i} className={`hc-card hc-card--${l}`} aria-hidden="true"><span className="hc-card__ph" /></span>)}
          {items.map((it, i) => (
            <Link
              key={i}
              to={it.to}
              className={`hc-card hc-card--${it.layout || 'normal'}`}
              aria-label={it.name}
            >
              {it.url
                ? <img src={optimizeSrc(it.url, 720)} alt={it.name} draggable={false} loading="lazy" />
                : <span className="hc-card__ph" aria-hidden="true" />}

              {/* תווית שם תמידית */}
              <span className="hc-card__name">{it.name}</span>

              {/* תריס שעולה בריחוף */}
              <span className="hc-card__shutter">
                <span className="hc-card__shutter-bar" />
                <strong className="hc-card__shutter-title">{it.name}</strong>
                {it.city && <span className="hc-card__shutter-city">{it.city}</span>}
                {it.desc && <span className="hc-card__shutter-desc">{it.desc}</span>}
                <span className="hc-card__shutter-cta">
                  {cta}
                  <Icon name="arrow" size={16} className="hc-card__arrow" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>

      {stats.length > 0 && (
        <div className="container hero-collage__stats">
          {stats.map((s, i) => (
            <div key={i} className="hc-stat">
              <p className="hc-stat__v" dir="ltr"><StatValue value={s.value} /></p>
              <p className="hc-stat__l">{s.label}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
