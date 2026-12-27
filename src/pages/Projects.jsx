import { useState, useEffect } from 'react'
import { useI18n, useLocalized } from '../i18n/index.jsx'
import localStats from '../data/stats.js'
import HeroCollage from '../components/ui/HeroCollage.jsx'
import Seo from '../components/ui/Seo.jsx'
import { supabase } from '../lib/supabase.js'
import { listProjectCards, listCounters, projectPages, cachedSnapshot } from '../lib/cms.js'
import { srcOfResponsive } from '../lib/responsiveImage.js'
import './Projects.css'
import FactsSection from '../components/sections/FactsSection.jsx'
import { PROJECTS_FACTS } from '../data/pageFacts.js'

// ממיר שורות CMS לפריטי הקולאז' — "פרויקטים נבחרים" אם תויגו, אחרת כל הפרויקטים
function mapRows(rows) {
  if (!rows || !rows.length) return []
  // מסוננים לפי תיוג "כל הפרויקטים"; אם אין מתויגים — נופלים ל"פרויקטים נבחרים", ואז להכול
  const all = rows.filter((p) => projectPages(p).includes('all'))
  const featured = rows.filter((p) => projectPages(p).includes('featured'))
  const use = all.length ? all : (featured.length ? featured : rows)
  return use.map((p) => ({
    name: p.name,
    city: p.location,
    slug: p.slug || p.id,
    cover: srcOfResponsive(p.hero_image_url) || srcOfResponsive(p.gallery && p.gallery[0]),
    gallery: p.gallery || [],
    card_layout: p.card_layout,
  }))
}
/* הסטטוס של כל פרויקט לפי ה-slug, מאותן שורות CMS שמזינות את עמודי הפרויקטים.
   סקשן הפרויקטים בפירוט מציג אותו, כך שהסטטוס לא יכול להתפצל מעמוד הפרויקט. */
const statusMap = (rows) => Object.fromEntries((rows || []).filter((p) => p && p.slug && p.status).map((p) => [p.slug, p.status]))
import BuyerFaq from '../components/ui/BuyerFaq.jsx'
import DEF from '../lib/pageBuilder/defs/projects.js'
import { PageSections } from '../lib/pageBuilder/PageRenderer.jsx'

/* הסקשנים של העמוד, הסדר הקבוע ב-defs/projects.js */
const LOCAL = {
  /* סקשני העובדות, אחד לכל בלוק ב-data/pageFacts.js */
  ...Object.fromEntries(PROJECTS_FACTS.map((b) => [b.id, ({ ctx }) => <FactsSection page="projects" block={b} cmsStatus={ctx?.cmsStatus} />])),
  collage: ({ ctx: { allTitle, lead, statItems, collageItems, loading } }) => (
    <HeroCollage title={allTitle} subtitle={lead} stats={statItems} items={collageItems} loading={loading} />
  ),
  buyerFaq: () => <BuyerFaq />,
}

export default function Projects() {
  const { t } = useI18n()
  const L = useLocalized()

  // זריעה מיידית מתמונת-מצב שמורה → הפרויקטים מופיעים מיד ברענון/חזרה לעמוד (בלי דמו)
  const [projects, setProjects] = useState(() => mapRows(cachedSnapshot('projects:cards')))
  const [cmsStatus, setCmsStatus] = useState(() => statusMap(cachedSnapshot('projects:cards')))
  const [statItems, setStatItems] = useState(() =>
    localStats.slice(0, 3).map((s) => ({ value: `${s.value.toLocaleString('en-US')}${s.suffix}`, label: L(s.label) }))
  )

  const [loading, setLoading] = useState(() => !!supabase)

  useEffect(() => {
    if (!supabase) return
    listProjectCards()
      .then((rows) => { if (rows) { setProjects(mapRows(rows)); setCmsStatus(statusMap(rows)) } })
      .catch(() => {})
      .finally(() => setLoading(false))
    listCounters({ activeOnly: true })
      .then((rows) => {
        if (rows && rows.length) setStatItems(rows.slice(0, 3).map((c) => ({ value: `${c.value ?? ''}${c.suffix ?? ''}`, label: c.label_he })))
      })
      .catch(() => {})
  }, [])

  // כרטיס אחד לכל פרויקט (לא להתפוצץ לכל תמונות הגלריה). מציגים כל פרויקט גם אם
  // אין לו תמונת כיסוי (placeholder), ונמנעים מכפילויות לפי slug.
  // (deploy: force production refresh)
  const seen = new Set()
  const collageItems = []
  projects.forEach((p, idx) => {
    const key = p.slug || `p-${idx}`
    if (seen.has(key)) return
    seen.add(key)
    const url = p.cover || (Array.isArray(p.gallery) && p.gallery[0]) || ''
    collageItems.push({
      url,
      name: p.name || 'פרויקט',
      city: p.city || '',
      to: p.slug ? `/projects/${p.slug}` : '/projects',
      layout: p.card_layout || 'normal',
    })
  })

  const allTitle = t('pages.projects.title')
  const lead = t('pages.projects.lead')

  return (
    <>
      {/* כותרת ה-SEO מתארת גם את האזור. הכותרת על המסך נשארת "כל הפרויקטים" */}
      <Seo
        title='פרויקטים חדשים ודירות חדשות בהוד השרון'
        description='הפרויקטים של קורקוס גרופ בהוד השרון ובאזור המרכז: בנייה למגורים, וילות ובתים פרטיים, ופרויקטים בליווי ובפיקוח הקבוצה, מקרקע ועד מסירת מפתח.'
      />
      <PageSections def={DEF} local={LOCAL} ctx={{ allTitle, lead, statItems, collageItems, cmsStatus, loading }} />
    </>
  )
}