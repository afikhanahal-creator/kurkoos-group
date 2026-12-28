import { useEffect, useMemo, useRef, useState } from 'react'
import { listLeads, listSubscribers } from '../../lib/cms.js'
import OpsPanel from './OpsPanel.jsx'
import { fetchDashboard, fetchRealtime, rows, totalsOf } from '../../lib/analyticsApi.js'

/* ============================================================
   סקירה כללית — עמוד הבית של מערכת הניהול.
   לוח מחוונים ברוחב מלא: מה קורה עכשיו, מה קרה השבוע, ומה דורש
   פעולה. כל מקור נתונים נטען בנפרד וכשל באחד לא מפיל את השאר.
   ============================================================ */

const fmtNum = (n) => (n == null ? '—' : Math.round(n).toLocaleString('he-IL'))
const fmtPct = (n) => (n == null || !isFinite(n) ? '—' : `${(n * 100).toFixed(1)}%`)
const DAY = 86400000

/* הסבר קצר בריחוף על כל מדד — בשפה של מנהל, לא של אנליסט */
const TIPS = {
  leads7: 'כמה פניות (לידים) נכנסו מהאתר בשבוע האחרון: טפסים, פניות מפרויקטים ומדף הבית. לחיצה פותחת את מערכת הלידים.',
  attention: 'לידים חדשים שאף אחד עוד לא טיפל בהם מעל 3 ימים. ליד שחוזרים אליו מהר נסגר בסיכוי גבוה יותר.',
  users7: 'כמה אנשים שונים ביקרו באתר בשבוע האחרון, לפי גוגל אנליטיקס. הקו הקטן מציג את המגמה יום אחרי יום.',
  conversions7: 'כמה פעמים לחצו השבוע על מספר הטלפון, על וואטסאפ או על המייל, לפי גוגל. לחיצה היא לא שיחה. נמדד בצורה אמינה החל מ-26.9.2026; לפני כן גוגל רשם לחיצות שלא קרו.',
  subs: 'סך כל הנרשמים לרשימת התפוצה של האתר, קהל שאפשר לחזור אליו בדיוור.',
  recentLeads: 'הפניות האחרונות שנכנסו מהאתר, מהחדשה לישנה. תגית הצבע מציינת מאיפה הגיעה הפנייה.',
  topPages: 'העמודים שקיבלו הכי הרבה צפיות בשבוע האחרון. עמוד חזק עם מעט פניות הוא הזדמנות לשיפור.',
  channels: 'מאיפה הגיעו הגולשים השבוע. חיפוש בגוגל הוא תנועה שהרווחנו, כניסה ישירה היא אנשים שכבר מכירים אותנו.',
  chart: 'מספר המבקרים בכל יום בשבוע האחרון. ריחוף על הגרף מציג את הפירוט המלא של אותו יום.',
  live: 'גולשים שביקרו באתר ב-30 הדקות האחרונות, ובאילו עמודים הם צפו. זה החלון ש-GA4 מחזיק בזמן אמת, ולכן זה לא מונה של הרגע הנוכחי. המספר מנוכה כפילויות, ולכן הוא לא בהכרח סכום השורות שמתחתיו: גולש שעבר בין שני עמודים נספר בשניהם ופעם אחת בסך הכול. מתעדכן כל דקה.',
}

const CHANNEL_HE = {
  'Organic Search': 'חיפוש בגוגל', Direct: 'כניסה ישירה', 'Organic Social': 'רשתות חברתיות',
  Social: 'רשתות חברתיות', Referral: 'הפניות מאתרים', 'Paid Search': 'חיפוש ממומן', Email: 'אימייל', Unassigned: 'לא משויך',
}

const SOURCE_HE = { project: 'עמוד פרויקט', home: 'דף הבית', contact: 'צור קשר', manual: 'ידני', whatsapp: 'וואטסאפ' }

const DAY_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

function timeAgo(iso) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 60) return `לפני ${Math.max(1, m)} דק'`
  if (m < 60 * 24) return `לפני ${Math.floor(m / 60)} שע'`
  const d = Math.floor(m / (60 * 24))
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`
}

/* "20260922" -> { label: "22.09", day: "שני" } */
function parseGaDate(d) {
  const s = String(d)
  if (s.length !== 8) return { label: s, day: '' }
  const dt = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)))
  return { label: `${s.slice(6, 8)}.${s.slice(4, 6)}`, day: DAY_HE[dt.getUTCDay()] || '' }
}

/* ---------- גרף התנועה השבועי ---------- */
function TrafficChart({ days }) {
  const [hover, setHover] = useState(null), [W, setW] = useState(780), box = useRef(null)
  /* drawn at the real width, so the numbers are never stretched */
  useEffect(() => { const el = box.current; if (!el) return undefined; const o = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width)))); o.observe(el); return () => o.disconnect() }, [days?.length > 1])
  if (!days || days.length < 2) return <p className="ovw__empty">אין עדיין מספיק נתונים לגרף.</p>

  const H = 300, PL = 34, PR = 12, PT = 16, PB = 30
  const max = Math.max(1, ...days.map((d) => d.users))
  const x = (i) => PL + (i / (days.length - 1)) * (W - PL - PR)
  const y = (v) => PT + (1 - v / max) * (H - PT - PB)
  const line = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.users).toFixed(1)}`).join('')
  const area = `${line}L${x(days.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`
  const gridVals = [0, max / 2, max]

  return (
    <div className="ovw-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} dir="ltr" onMouseLeave={() => setHover(null)}>
        {gridVals.map((v, i) => (
          <g key={i}>
            <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} className="ovw-chart__grid" />
            <text x={PL - 6} y={y(v) + 4} className="ovw-chart__ytick" textAnchor="end">{Math.round(v)}</text>
          </g>
        ))}
        <path d={area} className="ovw-chart__area" />
        <path d={line} className="ovw-chart__line" />
        {days.map((d, i) => (
          (hover === i || i === days.length - 1) && <circle key={d.date} cx={x(i)} cy={y(d.users)} r={4.5} className="ovw-chart__dot" />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} className="ovw-chart__cross" />}
        {days.map((d, i) => (
          <rect key={`h${d.date}`} x={x(i) - (W - PL - PR) / days.length / 2} y={PT}
            width={(W - PL - PR) / days.length} height={H - PT - PB}
            fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {days.map((d, i) => (
          <text key={`t${d.date}`} x={x(i)} y={H - 9} className="ovw-chart__xtick" textAnchor="middle">{d.label}</text>
        ))}
      </svg>
      {hover != null && (
        <div className="ovw-chart__tip" style={{ insetInlineStart: `min(max(${(x(hover) / W) * 100}%, 62px), calc(100% - 62px))` }}>
          <b>יום {days[hover].day} · {days[hover].label}</b>
          <span>{fmtNum(days[hover].users)} משתמשים</span>
          <span>{fmtNum(days[hover].sessions)} ביקורים</span>
          <span>{fmtNum(days[hover].views)} צפיות</span>
        </div>
      )}
    </div>
  )
}

/* ---------- שורת מד עם פס יחסי ---------- */
function MeterRow({ label, sub, value, share, first }) {
  return (
    <li className="ovw-meter">
      <div className="ovw-meter__top">
        <span className="ovw-meter__label" title={label}><bdi dir="auto">{label}</bdi></span>
        <b className="ovw-meter__val">{fmtNum(value)}</b>
      </div>
      <div className={`ovw-meter__track${first ? ' is-first' : ''}`}><i style={{ width: `${Math.max(2, share * 100)}%` }} /></div>
      {sub && <span className="ovw-meter__sub" dir="ltr">{sub}</span>}
    </li>
  )
}

/* ראו CLEAN_SINCE ב-AnalyticsTab.jsx: מאז התאריך הזה הלחיצות נמדדות
   באירועי kc_* בלבד, ואין נתון אמין לפניו */
const CLEAN_SINCE = '2026-09-26'
const CLEAN_SINCE_LABEL = '26.9.2026'

export default function OverviewTab({ onNavigate }) {
  const [leads, setLeads] = useState(null)          // null = טוען, [] = אין
  const [subs, setSubs] = useState(null)
  const [ga, setGa] = useState(null)                // אובייקט | 'none'
  const [rt, setRt] = useState(null)

  useEffect(() => {
    let on = true
    listLeads().then((d) => on && setLeads(d || [])).catch(() => on && setLeads([]))
    listSubscribers().then((d) => on && setSubs(d || [])).catch(() => on && setSubs([]))
    const end = new Date().toISOString().slice(0, 10)
    const start = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10)
    fetchDashboard(start, end)
      .then((out) => {
        if (!on) return
        if (!out?.configured) { setGa('none'); return }
        const R = out.reports
        const tot = totalsOf(R.totals)
        const prev = totalsOf(R.totalsPrev)
        const days = rows(R.timeseries).map((r) => ({
          date: r.d[0], ...parseGaDate(r.d[0]), users: r.m[0], sessions: r.m[1], views: r.m[2],
        }))
        // עמודים מקובצים לפי כתובת בלבד (ראו server/analytics.js); הכותרת מדוח נפרד
        const titles = new Map()
        for (const rep of [R.pageTitles, R.pageTitlesAll]) rows(rep).forEach((r) => { if (!titles.has(r.d[0]) && r.d[1] && r.d[1] !== '(not set)') titles.set(r.d[0], r.d[1]) })
        const topPages = rows(R.pages).slice(0, 5).map((r) => ({ path: r.d[0], title: titles.get(r.d[0]) || '', views: r.m[0] }))
        const ch = rows(R.channels)
        const chTotal = ch.reduce((a, c) => a + c.m[2], 0) || 1
        const channels = ch.slice(0, 5).map((c) => ({ name: CHANNEL_HE[c.d[0]] || c.d[0], sessions: c.m[2], share: c.m[2] / chTotal }))
        /* לחיצות טלפון, וואטסאפ ומייל, רק באירועי kc_* שהאתר שולח מלחיצה
           אמיתית (ראו src/lib/track.js). קודם הוצג כאן keyEvents של גוגל,
           שספר גם אירועים שהנכס יצר מצפיות בעמוד: 1,476 "המרות" בשבוע של
           שני לידים. */
        const clicksOf = (rep) => rows(rep)
          .filter((r) => ['kc_phone', 'kc_whatsapp', 'kc_email'].includes(r.d[0]))
          .reduce((a, r) => a + r.m[0], 0)
        setGa({
          users: tot[0], prevUsers: prev[0], sessions: tot[2], views: tot[4],
          engagement: tot[5], clicks: clicksOf(R.conv), prevClicks: clicksOf(R.convPrev),
          cleanRange: start >= CLEAN_SINCE,
          days, topPages, channels, topChannel: channels[0] || null,
        })
      })
      .catch(() => on && setGa('none'))
    const pullRt = () => fetchRealtime().then((d) => on && setRt(d.rt || { now: d.realtime })).catch(() => {})
    pullRt()
    const t = setInterval(pullRt, 60_000)
    return () => { on = false; clearInterval(t) }
  }, [])

  const leadStats = useMemo(() => {
    if (!leads) return null
    const now = Date.now()
    const in7 = leads.filter((l) => l.created_at && now - new Date(l.created_at).getTime() < 7 * DAY).length
    const prev7 = leads.filter((l) => {
      if (!l.created_at) return false
      const age = now - new Date(l.created_at).getTime()
      return age >= 7 * DAY && age < 14 * DAY
    }).length
    const attention = leads.filter((l) => (l.status || 'new') === 'new' && l.created_at && now - new Date(l.created_at).getTime() > 3 * DAY).length
    const latest = [...leads]
      .filter((l) => l.created_at)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 6)
    return { in7, prev7, attention, latest, total: leads.length }
  }, [leads])

  /* תובנות במילים: מה קורה באתר ומה כדאי לעשות, מחושב מהנתונים האמיתיים בלבד */
  const insights = useMemo(() => {
    const out = []
    if (leadStats?.attention > 0) {
      out.push({ tone: 'warn', tab: 'leads', title: 'דורש פעולה היום', text: `${leadStats.attention === 1 ? 'ליד אחד ממתין' : leadStats.attention + ' לידים ממתינים'} מעל 3 ימים ללא מענה, שווה לחזור אליהם היום.` })
    }
    if (leadStats && leadStats.prev7 > 0) {
      const up = leadStats.in7 >= leadStats.prev7
      out.push({ tone: up ? 'good' : 'bad', tab: 'leads', title: up ? 'מגמת לידים' : 'ירידה בלידים', text: `${leadStats.in7} לידים נכנסו השבוע מול ${leadStats.prev7} בשבוע שעבר${up ? ', מגמה חיובית.' : ', ירידה ששווה תשומת לב.'}` })
    } else if (leadStats && leadStats.in7 > 0) {
      out.push({ tone: 'good', tab: 'leads', title: 'לידים השבוע', text: `${leadStats.in7 === 1 ? 'ליד אחד נכנס' : leadStats.in7 + ' לידים נכנסו'} מהאתר בשבוע האחרון.` })
    }
    if (ga && ga !== 'none') {
      /* שיעור מבוסס על לידים שנשמרו, לא על אירועי גוגל: זה המספר האמין */
      if (ga.sessions > 0 && leadStats && leadStats.in7 > 0) {
        out.push({ tone: 'good', tab: 'analytics', title: 'שיעור פנייה', text: `${leadStats.in7 === 1 ? 'ליד אחד' : leadStats.in7 + ' לידים'} מתוך ${fmtNum(ga.sessions)} ביקורים השבוע (${fmtPct(leadStats.in7 / ga.sessions)}).` })
      } else if (ga.sessions >= 20 && leadStats && leadStats.in7 === 0) {
        out.push({ tone: 'warn', tab: 'analytics', title: 'תנועה בלי לידים', text: `${fmtNum(ga.sessions)} ביקורים השבוע ואף טופס. שווה לבדוק שהטפסים בולטים מספיק.` })
      }
      if (ga.topChannel) out.push({ tone: 'info', tab: 'analytics', title: 'מקור מוביל', text: `${ga.topChannel.name} הביא ${Math.round(ga.topChannel.share * 100)}% מהביקורים השבוע.` })
      if (ga.topPages?.[0]) out.push({ tone: 'info', tab: 'analytics', title: 'העמוד החזק', text: `${ga.topPages[0].title || ga.topPages[0].path} עם ${fmtNum(ga.topPages[0].views)} צפיות.` })
    }
    return out.slice(0, 4)
  }, [leadStats, ga])

  const todo = insights.filter((x) => ['warn', 'bad'].includes(x.tone)), news = insights.filter((x) => !['warn', 'bad'].includes(x.tone))
  const nav = (id) => () => onNavigate?.(id)
  const gaReady = ga && ga !== 'none'
  const dateStr = new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem' })

  const rtNow = rt?.now || null
  const rtUsers = rtNow
    ? Number(rtNow.totals?.[0]?.metricValues?.[0]?.value) || (rtNow.rows || []).reduce((a, r) => a + (Number(r.metricValues?.[0]?.value) || 0), 0)
    : null
  const rtPages = rows(rtNow).filter((r) => r.m[0] > 0).slice(0, 5)
  /* חצי השעה האחרונה. minutesAgo מגיע כמחרוזת "0" עד "29", 0 זו הדקה הנוכחית. */
  const rtMinutes = useMemo(() => {
    const m = rows(rt?.byMinute)
    if (!m.length) return null
    const buckets = Array.from({ length: 30 }, (_, i) => m.find((r) => Number(r.d[0]) === 29 - i)?.m[0] || 0)
    return { buckets, peak: Math.max(1, ...buckets), total: buckets.reduce((a, b) => a + b, 0) }
  }, [rt])
  const maxViews = Math.max(1, ...(gaReady ? ga.topPages.map((p) => p.views) : [1]))

  const delta = (cur, prev) => {
    if (prev == null || !prev || cur == null) return null
    const d = (cur - prev) / prev
    if (Math.abs(d) < 0.005) return { dir: 'flat', txt: 'ללא שינוי' }
    return { dir: d > 0 ? 'up' : 'down', txt: `${Math.abs(d * 100).toFixed(0)}% ${d > 0 ? 'יותר' : 'פחות'} מהשבוע הקודם` }
  }
  const dUsers = gaReady ? delta(ga.users, ga.prevUsers) : null
  const dConv = gaReady && ga.cleanRange ? delta(ga.clicks, ga.prevClicks) : null

  return (
    <div className="ovw" dir="rtl">
      {/* ===== היום: קודם מה שמחכה, אחר כך המספרים ===== */}
      <section className="ovw__today">
        <div>
          <h2>{dateStr}</h2>
          {!leadStats ? <p className="ovw__empty">בודקים מה מחכה לכם…</p> : todo.length ? <ul className="ovw__todo">{todo.map((x) => <li key={x.title}><button type="button" onClick={nav(x.tab)}><b>{x.title}</b><span>{x.text}</span></button></li>)}</ul> : <p className="ovw__calm">אין ליד שמחכה לתשובה.</p>}
        </div>
        {news.length > 0 && <div className="ovw__news"><h3>השבוע</h3><ul>{news.map((x) => <li key={x.title}><button type="button" onClick={nav(x.tab)}>{x.text}</button></li>)}</ul></div>}
      </section>

      <section className="ovw__figs" aria-label="המספרים של השבוע">
        <button type="button" data-tip={TIPS.leads7} onClick={nav('leads')}><i>לידים השבוע</i><b>{leadStats ? leadStats.in7 : '…'}</b><span>{leadStats && leadStats.prev7 > 0 ? `${leadStats.prev7} בשבוע הקודם` : leadStats ? `${fmtNum(leadStats.total)} בסך הכול` : ''}</span></button>
        <button type="button" data-tip={TIPS.attention} onClick={nav('leads')} className={leadStats?.attention ? 'is-wait' : ''}><i>מחכים לתשובה</i><b>{leadStats ? leadStats.attention : '…'}</b><span>יותר משלושה ימים</span></button>
        <button type="button" data-tip={TIPS.users7} onClick={nav('analytics')}><i>מבקרים השבוע</i><b>{gaReady ? fmtNum(ga.users) : ga === 'none' ? 'אין נתון' : '…'}</b><span>{dUsers ? dUsers.txt : ''}</span></button>
        <button type="button" data-tip={TIPS.conversions7} onClick={nav('analytics')}><i>חיוג, וואטסאפ ומייל</i><b>{gaReady ? fmtNum(ga.clicks) : ga === 'none' ? 'אין נתון' : '…'}</b><span>{dConv ? dConv.txt : gaReady && !ga.cleanRange ? `נמדד מ-${CLEAN_SINCE_LABEL}` : 'לחיצות באתר'}</span></button>
        <button type="button" data-tip={TIPS.subs} onClick={nav('newsletter')}><i>רשומים לניוזלטר</i><b>{subs ? fmtNum(subs.length) : '…'}</b><span>בסך הכול</span></button>
      </section>

      {/* ===== גרף אחד גדול, והלידים האחרונים ===== */}
      <div className="ovw__grid">
        <section className="ovw__card">
          <header className="ovw__card-head"><h4 data-tip={TIPS.chart} tabIndex={0}>מבקרים בשבוע האחרון</h4><button type="button" className="ovw__more" onClick={nav('analytics')}>לדוח המלא</button></header>
          {ga == null && <p className="ovw__empty">טוען…</p>}
          {ga === 'none' && <p className="ovw__empty">הגרף יופיע כאן כשגוגל אנליטיקס יתחיל לדווח.</p>}
          {gaReady && <>
            <TrafficChart days={ga.days} />
            <div className="ovw__chart-foot">
              <span><i>ביקורים</i><b>{fmtNum(ga.sessions)}</b></span>
              <span><i>צפיות עמוד</i><b>{fmtNum(ga.views)}</b></span>
              <span><i>שיעור מעורבות</i><b>{fmtPct(ga.engagement)}</b></span>
              <span><i>צפיות לביקור</i><b>{ga.sessions ? (ga.views / ga.sessions).toFixed(1) : 'אין נתון'}</b></span>
            </div>
          </>}
        </section>
        <section className="ovw__card">
          <header className="ovw__card-head"><h4 data-tip={TIPS.recentLeads} tabIndex={0}>לידים אחרונים</h4><button type="button" className="ovw__more" onClick={nav('leads')}>לכל הלידים</button></header>
          {!leadStats && <p className="ovw__empty">טוען…</p>}
          {leadStats && leadStats.latest.length === 0 && <p className="ovw__empty">אין עדיין לידים. פניות מהאתר יופיעו כאן.</p>}
          {leadStats && leadStats.latest.length > 0 && <ul className="ovw__leads">{leadStats.latest.map((l) => <li key={l.id}><button type="button" onClick={nav('leads')}><b><bdi>{l.name || 'ללא שם'}</bdi></b><span>{SOURCE_HE[l.source] || l.source || 'מקור לא ידוע'}</span><time dateTime={l.created_at}>{timeAgo(l.created_at)}</time></button></li>)}</ul>}
        </section>
      </div>

      {/* ===== שלוש עמודות ===== */}
      <div className="ovw__cols3">
        <section className="ovw__card">
          <header className="ovw__card-head">
            <h4 data-tip={TIPS.topPages} tabIndex={0}>העמודים החזקים השבוע</h4>
            <button type="button" className="ovw__more" onClick={nav('analytics')}>לדוח המלא</button>
          </header>
          {ga == null && <p className="ovw__empty">טוען…</p>}
          {ga === 'none' && <p className="ovw__empty">יופיע כאן ברגע שיצטברו נתונים.</p>}
          {gaReady && ga.topPages.length === 0 && <p className="ovw__empty">אין עדיין מספיק נתונים השבוע.</p>}
          {gaReady && ga.topPages.length > 0 && (
            <ul className="ovw__meters">
              {ga.topPages.map((p, i) => (
                <MeterRow key={p.path} label={p.title || p.path} sub={p.path} value={p.views} share={p.views / maxViews} first={i === 0} />
              ))}
            </ul>
          )}
        </section>

        <section className="ovw__card">
          <header className="ovw__card-head">
            <h4 data-tip={TIPS.channels} tabIndex={0}>מאיפה הגיעו השבוע</h4>
            <button type="button" className="ovw__more" onClick={nav('analytics')}>לדוח המלא</button>
          </header>
          {ga == null && <p className="ovw__empty">טוען…</p>}
          {ga === 'none' && <p className="ovw__empty">יופיע כאן ברגע שיצטברו נתונים.</p>}
          {gaReady && ga.channels.length === 0 && <p className="ovw__empty">אין עדיין מספיק נתונים השבוע.</p>}
          {gaReady && ga.channels.length > 0 && (
            <ul className="ovw__meters">
              {ga.channels.map((c, i) => (
                <MeterRow key={c.name} label={c.name} sub={`${Math.round(c.share * 100)}% מהביקורים`} value={c.sessions} share={c.share} first={i === 0} />
              ))}
            </ul>
          )}
        </section>

        <section className="ovw__card">
          <header className="ovw__card-head"><h4 data-tip={TIPS.live} tabIndex={0}>באתר, בחצי השעה האחרונה</h4></header>
          <p className="ovw__live-num"><b>{rtUsers == null ? '…' : rtUsers}</b> {rtUsers === 1 ? 'גולש' : 'גולשים'}</p>
          {rtMinutes && rtMinutes.total > 0 && <div className="ovw__live-bars" role="img" aria-label={`${fmtNum(rtMinutes.total)} צפיות בחצי השעה האחרונה`}>{rtMinutes.buckets.map((v, i) => <i key={i} className={v ? '' : 'is-empty'} style={{ height: `${Math.max(4, (v / rtMinutes.peak) * 100)}%` }} />)}</div>}
          {rtPages.length > 0 ? <ul className="ovw__live-pages">{rtPages.map((r) => <li key={r.d[0]}><span title={r.d[0]}>{r.d[0] || 'ללא כותרת'}</span><b>{r.m[0]}</b></li>)}</ul> : <p className="ovw__empty">{rtUsers == null ? 'טוען…' : 'אף אחד לא ביקר באתר בזמן הזה.'}</p>}
        </section>
      </div>

      <OpsPanel onNavigate={onNavigate} />
    </div>
  )
}
