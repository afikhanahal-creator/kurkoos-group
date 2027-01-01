import { plainError } from '../../lib/toast.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { connectSearch, disconnectSearch, fetchIndexState, fetchLastScan, fetchSearch, sendToBing } from '../../lib/adminApi.js'
import { reportText } from '../../lib/searchConsole/core.js'
import './AnalyticsTab.css'
import Focus from './SearchFocus.jsx'
import './SearchTab.css'

/* ============================================================
   דירוגים בגוגל: נתונים חיים מ-Google Search Console.
   השרת: server/search-console.js · הכללים: src/lib/searchConsole/core.js
   מיקום נמוך יותר הוא טוב יותר, ו-1 עד 10 הוא העמוד הראשון.
   ============================================================ */
const DAYS = [[7, '7 ימים'], [28, '28 יום'], [90, '90 יום']]
const num = (n) => (n == null ? '—' : Math.round(n).toLocaleString('he-IL'))
const pct = (n) => (n == null ? '—' : `${(n * 100).toFixed(1)}%`)
const pos = (n) => (n == null ? '—' : n.toFixed(1))
const day = (d) => (d ? d.slice(0, 10).split('-').reverse().map(Number).join('.') : '—')
const DEVICE = { MOBILE: 'טלפון', DESKTOP: 'מחשב', TABLET: 'טאבלט' }

/* שינוי באחוזים, או במקומות כשמדובר במיקום (שם ירידה במספר היא שיפור) */
function Change({ cur, prev, position = false }) {
  if (cur == null || prev == null || (!position && !prev)) return null
  const d = position ? prev - cur : (cur - prev) / prev
  if (Math.abs(d) < (position ? 0.1 : 0.005)) return <span className="an-delta an-delta--na">ללא שינוי</span>
  const good = d > 0
  const size = position ? Math.abs(d).toFixed(1) : `${Math.abs(d * 100).toFixed(0)}%`
  return <span className={`an-delta ${good ? 'is-good' : 'is-bad'}`} aria-label={good ? 'שיפור' : 'ירידה'}>{good ? '↑' : '↓'}{size}</span>
}

const Rank = ({ v }) => <span className={`se-rank ${v == null ? 'is-none' : v <= 3 ? 'is-top' : v <= 10 ? 'is-first' : v <= 20 ? 'is-second' : 'is-far'}`}>{pos(v)}</span>
const PageLink = ({ path }) => (path ? <a className="se-page" href={path} target="_blank" rel="noopener noreferrer" dir="ltr">{path}</a> : <span className="an-dim">—</span>)

const METRICS = [['clicks', 'קליקים', num], ['impressions', 'חשיפות', num], ['position', 'מיקום ממוצע', pos]]
function Chart({ series, prev }) {
  const [m, setM] = useState('clicks')
  const [at, setAt] = useState(null)
  const box = useRef(null)
  if (series.length < 2) return <p className="an-empty">אין עדיין מספיק ימים לגרף</p>
  const [, label, fmt] = METRICS.find((x) => x[0] === m)
  const flip = m === 'position'   // מיקום 1 למעלה
  const W = 960, H = 260, L = 44, R = 10, T = 14, B = 26
  const vals = [...series, ...prev].map((d) => d[m]).filter((v) => v != null)
  const max = Math.max(1, ...vals), min = flip ? 1 : 0
  const x = (i, n) => L + (i / Math.max(1, n - 1)) * (W - L - R)
  const y = (v) => { const f = (v - min) / Math.max(1e-6, max - min); return T + (flip ? f : 1 - f) * (H - T - B) }
  const line = (l) => l.map((d, i) => (d[m] == null ? '' : `${i ? 'L' : 'M'}${x(i, l.length).toFixed(1)},${y(d[m]).toFixed(1)}`)).join('').replace(/^L/, 'M')
  const n = series.length, step = Math.ceil(n / 8)
  const move = (e) => { const r = box.current.getBoundingClientRect(); const i = Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * (n - 1)); setAt(i >= 0 && i < n ? i : null) }
  return (
    <div className="an-hero">
      <div className="an-hero__bar">
        <div className="an-seg" role="group" aria-label="מדד בגרף">{METRICS.map(([k, l]) => <button key={k} type="button" aria-pressed={m === k} className={m === k ? 'is-on' : ''} onClick={() => setM(k)}>{l}</button>)}</div>
        <span className="an-sub">קו מלא: התקופה הזו · קו מקווקו: התקופה הקודמת</span>
      </div>
      <div className="an-hero__plot" ref={box} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} dir="ltr" role="img" aria-label={`${label} לפי יום`}>
          {[0, 0.5, 1].map((f) => { const v = min + (max - min) * f; return <g key={f}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="an-grid" /><text x={L - 7} y={y(v) + 4} className="an-axis" textAnchor="end">{fmt(v)}</text></g> })}
          {series.map((d, i) => i % step === 0 && <text key={d.date} x={x(i, n)} y={H - 7} className="an-axis" textAnchor="middle">{day(d.date).replace(/\.\d{4}$/, '')}</text>)}
          {prev.length > 1 && <path d={line(prev)} className="an-line--prev" fill="none" />}
          <path d={line(series)} className="an-line" fill="none" />
          {at != null && <line x1={x(at, n)} x2={x(at, n)} y1={T} y2={H - B} className="an-cross" />}
        </svg>
        {at != null && <div className="an-tip" style={{ left: `clamp(70px, ${(x(at, n) / W) * 100}%, calc(100% - 90px))`, right: 'auto', insetInlineStart: 'auto' }}>
          <b>{day(series[at].date)}</b><span>{label}: <b>{fmt(series[at][m])}</b></span>
          {prev[at] && <span className="an-tip__prev">תקופה קודמת: {fmt(prev[at][m])}</span>}
        </div>}
      </div>
    </div>
  )
}

/* טבלת חיפושים אחת לכל הרשימות במסך */
function Queries({ rows, page = true }) {
  return (
    <div className="se-scroll is-cards"><table className="an-table">
      <thead><tr><th>חיפוש</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th className="is-num">אחוז הקלקה</th>{page && <th>העמוד שמופיע</th>}</tr></thead>
      <tbody>{rows.map((q) => (
        <tr key={q.key}>
          <td className="an-td-main">{q.key}</td><td data-l="מיקום" className="is-num"><Rank v={q.position} /></td>
          <td data-l="שינוי" className="is-num">{q.prev ? <Change cur={q.position} prev={q.prev.position} position /> : <span className="se-new">חדש</span>}</td>
          <td data-l="חשיפות" className="is-num">{num(q.impressions)}</td><td data-l="קליקים" className="is-num">{num(q.clicks)}</td><td data-l="הקלקה" className="is-num">{pct(q.ctr)}</td>
          {page && <td className="is-page"><PageLink path={q.page} /></td>}
        </tr>))}</tbody>
    </table></div>
  )
}

function Section({ title, sub, children }) {
  return <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">{title}</h4>{sub && <span className="an-sub">{sub}</span>}</div>{children}</section>
}

/* מה קרה בחזרה מגוגל (?gsc=… מ-signInReturn בשרת) */
const RETURNED = {
  declined: 'ההתחברות בוטלה בגוגל. אפשר לנסות שוב.',
  scope: 'גוגל לא קיבל אישור לקריאת Search Console. התחברו שוב, וסמנו את התיבה של Search Console במסך ההרשאות.',
  state: 'ההתחברות לקחה יותר מדי זמן או התחילה בדפדפן אחר. התחברו שוב מכאן.',
  staff: 'החשבון שלך באתר לא מורשה לחבר את גוגל.',
  failed: 'גוגל לא השלים את ההתחברות. נסו שוב בעוד רגע.',
}

function ConnectButton({ label = 'התחברות עם Google' }) {
  const [s, setS] = useState({ busy: false, error: '' })
  const go = () => { setS({ busy: true, error: '' }); connectSearch().then((d) => window.location.assign(d.url)).catch((e) => setS({ busy: false, error: e.message })) }
  return <><button type="button" className="se-google" disabled={s.busy} onClick={go}>
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.9 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>
    {s.busy ? 'עוברים לגוגל…' : label}</button>{s.error && <p className="an-error" role="alert">{s.error}</p>}</>
}

const apiUrl = (project) => `https://console.cloud.google.com/apis/library/searchconsole.googleapis.com${project ? `?project=${project}` : ''}`

function Setup({ state, returned, onRetry }) {
  const [copied, setCopied] = useState(false)
  const { missing, signIn, service, project, account, via, second } = state
  const copy = () => navigator.clipboard?.writeText(service).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})
  const retry = <button type="button" className="se-btn" onClick={onRetry}>סיימתי, לבדוק חיבור</button>
  const who = account && <bdi dir="ltr">{account}</bdi>
  // חשבון השירות: ה-API שלו כבר פעיל, וחסרה רק הוספה כמשתמש. את זה בעל הנכס תמיד יכול לעשות
  const addUser = <ol className="se-two">
    <li><span className="an-inline"><input dir="ltr" readOnly value={service} aria-label="כתובת חשבון השירות" onFocus={(e) => e.target.select()} /><button type="button" onClick={copy}>{copied ? 'הועתק' : 'העתקה'}</button></span><span>מעתיקים את הכתובת הזו.</span></li>
    <li><a className="se-google" href="https://search.google.com/search-console/users" target="_blank" rel="noopener noreferrer">משתמשים והרשאות ב-Search Console</a><span>בוחרים את האתר, לוחצים "הוספת משתמש", מדביקים, ובוחרים הרשאה "מלאה".</span></li>
    <li>{retry}</li>
  </ol>
  const enable = (p) => <><a className="se-google" href={apiUrl(p)} target="_blank" rel="noopener noreferrer">הפעלת ה-API בפרויקט <bdi dir="ltr">{p || ''}</bdi></a></>
  const others = service && second && second.missing !== 'property' && <details className="se-other"><summary>אין לכם גישה לפרויקט הזה? יש דרך שנייה</summary>
    <p className="an-muted">חשבון השירות של Analytics יכול לקרוא את הדירוגים במקום ההתחברות. {second.missing === 'api' && <>קודם מפעילים את ה-API בפרויקט שלו: {enable(second.project)}. ואז:</>}</p>{addUser}</details>
  let body
  if (second?.missing === 'property' && missing !== 'expired') body = <><p className="se-done"><b>ה-API פעיל</b></p><p>{second.others > 0 ? 'הכתובת נוספה לנכס אחר ב-Search Console, ולא לאתר של קורקוס. מוסיפים אותה גם לנכס הנכון:' : 'נשאר להוסיף כתובת אחת כמשתמש ב-Search Console:'}</p>{addUser}</>
  else if (via === 'google' && missing === 'api') body = <><p className="se-done"><b>מחובר בתור {who}</b></p>
    <p>גוגל עונה שה-API כבוי ב<b>פרויקט מספר <bdi dir="ltr">{project}</bdi></b>. הפעלה בפרויקט אחר לא משפיעה עליו.</p>
    <ol className="se-two"><li>{enable(project)}<span>בראש המסך של גוגל צריך להופיע הפרויקט הזה. לוחצים <b>Enable</b> (או "הפעלה"). אם כתוב שאין הרשאה, עוברים שם לחשבון Google שהקים את הפרויקט.</span></li><li>{retry}<span>אחרי ההפעלה מחכים שתי דקות.</span></li></ol>{others}</>
  else if (via === 'google' && missing === 'property') body = <><p>החשבון {who} מחובר, אבל אין לו גישה לאתר ב-Search Console. התחברו עם החשבון שבו רואים שם את האתר.</p><ConnectButton label="התחברות עם חשבון אחר" /></>
  else if (missing === 'expired') body = <><p>ההרשאה של {who || 'החשבון'} פגה או בוטלה. מתחברים שוב, והנתונים חוזרים.</p><ConnectButton label="התחברות מחדש" /></>
  else if (missing === 'error') body = <><p>גוגל לא ענה כמו שצריך. בדרך כלל זה עובר לבד.</p>{retry}</>
  else if (signIn) body = <><p className="an-muted">מתחברים פעם אחת עם חשבון Google שרואה את האתר ב-Search Console. האתר מקבל הרשאת קריאה בלבד, דרך ה-API הרשמי של גוגל.</p><ConnectButton />
    <p className="an-footnote">אם גוגל מציג "האפליקציה לא אומתה", זו האפליקציה שלכם: לוחצים "מתקדם" ואז "המשך".</p>{others}</>
  else body = service ? others : <p className="an-muted">חסרים <code>GOOGLE_CLIENT_ID</code> ו-<code>GOOGLE_CLIENT_SECRET</code> ב-Vercel.</p>
  return (
    <section className="an-setup">
      <h3>חיבור Google Search Console</h3>
      {RETURNED[returned] && <p className="an-error se-returned" role="alert">{RETURNED[returned]}</p>}
      {body}
    </section>
  )
}

/* מי מחובר, וניתוק. הניתוק מוחק רק את החיבור הזה, ולא נוגע ב-Gmail וב-Drive של הנהלת החשבונות */
function Account({ via, account, onChange }) {
  const [ask, setAsk] = useState(false)
  const [error, setError] = useState('')
  if (via !== 'google') return <p className="an-footnote">הנתונים נקראים דרך חשבון השירות של Analytics.</p>
  const off = () => disconnectSearch().then(onChange).catch((e) => setError(plainError(e)))
  return <div className="se-account"><span>מחובר לגוגל בתור <bdi dir="ltr">{account}</bdi>, קריאה בלבד</span>
    {ask ? <><button type="button" onClick={off}>כן, לנתק</button><button type="button" onClick={() => setAsk(false)}>ביטול</button></> : <button type="button" onClick={() => setAsk(true)}>ניתוק</button>}
    {error && <span className="an-error" role="alert">{error}</span>}</div>
}

/* כל עמודי האתר מול האינדקס של גוגל. גוגל לא מאפשר לבקש אינדוקס דרך ה-API לעמודים רגילים, ולכן ליד כל עמוד חסר יש קישור
   ישר למסך שבו מבקשים, עם הכתובת מוכנה */
function IndexState() {
  const [s, setS] = useState({ phase: 'idle', pages: [], total: 0 })
  const [all, setAll] = useState(false)
  const [copied, setCopied] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    // הסריקה האחרונה של הסוכן היומי. בלעדיה נשאר הכפתור
    fetchLastScan().then((d) => { if (alive.current && d.pages?.length) setS((x) => (x.phase === 'idle' ? { phase: 'ready', pages: d.pages, total: d.pages.length, site: d.site, at: d.at } : x)) }).catch(() => {})
    return () => { alive.current = false }
  }, [])
  const run = async () => {
    setS({ phase: 'loading', pages: [], total: 0 })
    try {
      let from = 0, pages = []
      while (from != null) {
        const d = await fetchIndexState(from)
        if (!alive.current) return
        pages = pages.concat(d.pages || []); from = d.next ?? null
        setS({ phase: from == null ? 'ready' : 'loading', pages, total: d.total || pages.length, site: d.site })
      }
    } catch (e) { if (alive.current) setS((x) => ({ ...x, phase: 'error', message: e.message })) }
  }
  const inside = s.pages.filter((p) => p.verdict === 'PASS').length
  const failed = s.pages.filter((p) => p.error)
  const missing = s.pages.filter((p) => !p.error && p.verdict !== 'PASS')
  const inspect = (p) => `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(s.site || '')}&id=${encodeURIComponent(p.url)}`
  const copy = () => navigator.clipboard?.writeText(missing.map((p) => p.url).join('\n')).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})
  return (
    <Section title="האם כל עמודי האתר באינדקס" sub={s.at ? `הסוכן בדק ב-${new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(s.at))}, ובודק שוב כל יום` : 'בדיקה ישירה מול גוגל, עמוד אחר עמוד'}>
      {(s.phase !== 'ready' || s.at) && <button type="button" className="se-btn" disabled={s.phase === 'loading'} onClick={run}>{s.phase === 'loading' ? 'בודק מול גוגל…' : s.at ? 'בדיקה עכשיו' : 'בדיקת כל העמודים'}</button>}
      {s.phase === 'loading' && s.total > 0 && <p role="status"><progress max={s.total} value={s.pages.length} /> נבדקו {s.pages.length} מתוך {s.total}</p>}
      {s.phase === 'error' && <p className="an-error" role="alert">הבדיקה נעצרה: {s.message}</p>}
      {s.pages.length > 0 && <div className="se-ai"><span><i>באינדקס</i><b>{inside}</b></span><span><i>עוד לא באינדקס</i><b>{missing.length}</b></span>{failed.length > 0 && <span><i>לא נבדקו</i><b>{failed.length}</b></span>}</div>}
      {s.phase === 'ready' && missing.length === 0 && failed.length === 0 && <p className="se-ok">כל עמודי האתר באינדקס של גוגל</p>}
      {missing.length > 0 && <>
        <p className="an-footnote">לוחצים "בקשה", ובמסך של גוגל לוחצים "בקשה להוספה לאינדקס". גוגל מאפשר בערך 10 בקשות ביום.</p>
        <div className="se-scroll"><table className="an-table"><thead><tr><th>עמוד</th><th>מה גוגל אומר</th><th className="is-num">סריקה אחרונה</th><th>פעולה</th></tr></thead>
          <tbody>{(all ? missing : missing.slice(0, 10)).map((p) => <tr key={p.path}><td><PageLink path={p.path} /></td><td>{p.state || 'לא ידוע'}</td><td className="is-num">{day(p.crawled)}</td><td><a className="se-ask" href={inspect(p)} target="_blank" rel="noopener noreferrer">בקשה</a></td></tr>)}</tbody></table></div>
        <div className="se-acts">{!all && missing.length > 10 && <button type="button" className="se-btn" onClick={() => setAll(true)}>להציג את כל {missing.length}</button>}<button type="button" className="se-btn" onClick={copy}>{copied ? 'הועתק' : 'העתקת הרשימה'}</button></div>
      </>}
    </Section>
  )
}

/* Bing, ודרכו החיפוש של ChatGPT ומנועים נוספים: כאן כן אפשר לשלוח הכול בלחיצה. נשלח גם לבד, כל יום */
export function Bing() {
  const [s, setS] = useState({ phase: 'idle' })
  const go = () => { setS({ phase: 'loading' }); sendToBing().then((d) => setS([200, 202].includes(d.status) ? { phase: 'ok', sent: d.sent } : { phase: 'error', message: `Bing ענה ${d.status}` })).catch((e) => setS({ phase: 'error', message: e.message })) }
  return (
    <Section title="שליחה ל-Bing ולחיפוש של ChatGPT" sub="עמודים חדשים נשלחים לבד כל יום, וכל האתר כל יום שני">
      {s.phase === 'ok' ? <p className="se-ok" role="status">{s.sent} עמודים נשלחו והתקבלו</p>
        : <button type="button" className="se-btn" disabled={s.phase === 'loading'} onClick={go}>{s.phase === 'loading' ? 'שולח…' : 'שליחת כל העמודים עכשיו'}</button>}
      {s.phase === 'error' && <p className="an-error" role="alert">השליחה נכשלה: {s.message}</p>}
    </Section>
  )
}

export default function SearchTab() {
  const [days, setDays] = useState(28)
  const [st, setSt] = useState({ phase: 'loading' })
  const [find, setFind] = useState('')
  const [more, setMore] = useState(false)
  const [copied, setCopied] = useState(false)
  // נקרא פעם אחת ומנוקה מהכתובת, כדי שרענון לא יציג הודעה ישנה
  const [returned] = useState(() => new URLSearchParams(window.location.search).get('gsc'))
  useEffect(() => { if (!returned) return; const u = new URL(window.location.href); u.searchParams.delete('gsc'); window.history.replaceState(null, '', u) }, [returned])
  const seq = useRef(0)
  const load = useCallback(() => {
    const id = ++seq.current
    setSt((s) => ({ ...s, phase: s.data ? 'refresh' : 'loading' }))
    fetchSearch(days).then((d) => { if (id === seq.current) setSt(d.configured ? { phase: 'ready', data: d } : { phase: 'setup', ...d }) })
      .catch((e) => { if (id === seq.current) setSt({ phase: 'error', message: e.message }) })
  }, [days])
  useEffect(load, [load])
  const D = st.data
  const list = useMemo(() => (D?.queries || []).filter((q) => q.key.includes(find.trim().toLowerCase())), [D, find])

  if (st.phase === 'loading') return <div className="an"><div className="an-skeleton" role="status">טוען דירוגים מגוגל…</div></div>
  if (st.phase === 'setup') return <div className="an"><Setup state={st} returned={returned} onRetry={load} /><Bing /></div>
  if (st.phase === 'error') return <div className="an"><section className="an-setup"><h3>הדירוגים לא נטענו</h3><p className="an-error" role="alert">{st.message}</p><button type="button" className="se-btn" onClick={load}>ניסיון נוסף</button></section></div>

  const c = D.totals.cur, p = D.totals.prev
  const tiles = [
    ['קליקים מגוגל', num(c.clicks), <Change key="a" cur={c.clicks} prev={p?.clicks} />, 'כמה פעמים לחצו על האתר בתוצאות החיפוש'],
    ['חשיפות', num(c.impressions), <Change key="b" cur={c.impressions} prev={p?.impressions} />, 'כמה פעמים האתר הופיע בתוצאות החיפוש'],
    ['אחוז הקלקה', pct(c.ctr), <Change key="c" cur={c.ctr} prev={p?.ctr} />, 'מתוך מי שראה את האתר, כמה לחצו'],
    ['מיקום ממוצע', pos(c.position), <Change key="d" cur={c.position} prev={p?.position} position />, 'נמוך יותר הוא טוב יותר. 1 עד 10 הוא העמוד הראשון'],
    ['חיפושים בעמוד הראשון', num(D.firstPage.cur), <Change key="e" cur={D.firstPage.cur} prev={D.firstPage.prev} />, `מתוך ${num(D.firstPage.all)} חיפושים שבהם האתר הופיע`],
  ]
  return (
    <div className="an" aria-busy={st.phase === 'refresh'}>
      <header className="an-top">
        <div><h3 className="an-title">דירוגים בגוגל</h3><span className="an-sub">{day(D.range.start)} עד {day(D.range.end)}, מול התקופה הקודמת. גוגל מסכם כל יום באיחור של כשלושה ימים.</span></div>
        <button type="button" className="se-btn" onClick={() => navigator.clipboard.writeText(reportText(D)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) }).catch(() => setCopied(false))}>{copied ? 'הועתק' : 'העתקת הנתונים'}</button>
        <div className="an-seg" role="group" aria-label="תקופה">{DAYS.map(([d, l]) => <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'is-on' : ''} onClick={() => setDays(d)}>{l}</button>)}</div>
      </header>

      {returned === 'ok' && <p className="se-ok" role="status">החיבור לגוגל הצליח</p>}
      <section className="an-metrics se-metrics">{tiles.map(([l, v, ch, tip]) => (
        <div key={l} className="an-metric"><span className="an-metric__label">{l}</span><span className="an-metric__value">{v}</span><span className="an-metric__foot">{ch}</span><span className="se-tip">{tip}</span></div>))}
      </section>

      <Focus />

      {D.split && <Section title="מי חיפש אתכם, ומי חיפש שירות" sub={D.split.by === 'google' ? 'לפי החלוקה של גוגל. השורה השנייה היא מה שהקידום מביא' : 'לפי מילות החיפוש שגוגל מציג. חיפושים נדירים שהוא מסתיר לא נכללים'}>
        <div className="se-scroll is-cards"><table className="an-table">
          <thead><tr><th>סוג</th><th className="is-num">קליקים</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">מיקום</th></tr></thead>
          <tbody>{[['brand', 'חיפשו את השם: קורקוס, ראיתה'], ['service', 'חיפשו שירות: בניית וילה, פיקוח']].map(([k, t]) => { const x = D.split[k]; return <tr key={k}><td className="an-td-main">{t}</td><td data-l="קליקים" className="is-num">{num(x.cur.clicks)}</td><td data-l="שינוי" className="is-num">{x.prev && <Change cur={x.cur.clicks} prev={x.prev.clicks} />}</td><td data-l="חשיפות" className="is-num">{num(x.cur.impressions)}</td><td data-l="מיקום" className="is-num">{x.cur.impressions ? pos(x.cur.position) : '—'}</td></tr> })}</tbody>
        </table></div>
      </Section>}

      <Section title="החיפושים החשובים לעסק" sub="לכל חיפוש עמוד אחד שאמור להופיע">
        <div className="se-scroll is-cards"><table className="an-table">
          <thead><tr><th>חיפוש</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th>העמוד שמופיע</th></tr></thead>
          <tbody>{D.money.map((m) => <tr key={m.query} className={m.hit ? '' : 'is-empty'}>
            <td className="an-td-main">{m.query}</td><td data-l="מיקום" className="is-num"><Rank v={m.hit?.position} /></td>
            <td data-l="שינוי" className="is-num">{m.hit?.prev && <Change cur={m.hit.position} prev={m.hit.prev.position} position />}</td>
            <td data-l="חשיפות" className="is-num">{m.hit ? num(m.hit.impressions) : '—'}</td><td data-l="קליקים" className="is-num">{m.hit ? num(m.hit.clicks) : '—'}</td>
            <td className="is-page">{m.hit ? <><PageLink path={m.page} />{m.wrongPage && <span className="se-warn">אמור להיות <bdi dir="ltr">{m.target}</bdi></span>}</> : <span className="an-dim">לא נרשמו חשיפות בתקופה</span>}</td>
          </tr>)}</tbody>
        </table></div>
      </Section>

      <Section title="לאורך זמן"><Chart series={D.series} prev={D.seriesPrev} /></Section>

      {/* במסך רחב שתי הטבלאות זו לצד זו, בצר זו מתחת לזו */}
      <div className="se-pair">
      {D.near.length > 0 && <Section title="קרובים לעמוד הראשון" sub="מיקום 10 עד 20: כאן שיפור קטן מביא הכי הרבה קליקים"><Queries rows={D.near.map((q) => ({ ...q, page: D.queries.find((x) => x.key === q.key)?.page }))} /></Section>}
      {D.unclicked.length > 0 && <Section title="רואים ולא לוחצים" sub="בעמוד הראשון עם מעט קליקים: כותרת לשיפור, או תשובת AI מעל התוצאות"><Queries rows={D.unclicked} page={false} /></Section>}
      </div>

      {(D.movers.up.length > 0 || D.movers.down.length > 0) && <div className="an-cols">
        {[['עלו הכי הרבה', D.movers.up], ['ירדו הכי הרבה', D.movers.down]].map(([t, l]) => <Section key={t} title={t}>
          {l.length === 0 ? <p className="an-empty">אין בתקופה הזו</p> : l.map((q) => <div key={q.key} className="an-row"><span>{q.key}</span><span className="se-move"><bdi dir="ltr">{pos(q.prev.position)} → {pos(q.position)}</bdi> <Change cur={q.position} prev={q.prev.position} position /></span></div>)}
        </Section>)}
      </div>}

      {D.ai && <Section title="תשובות ה-AI של גוגל" sub="הופעות של האתר בתוך AI Overviews ו-AI Mode">
        <div className="se-ai"><span><i>חשיפות</i><b>{num(D.ai.cur.impressions)}</b><Change cur={D.ai.cur.impressions} prev={D.ai.prev?.impressions} /></span><span><i>קליקים</i><b>{num(D.ai.cur.clicks)}</b><Change cur={D.ai.cur.clicks} prev={D.ai.prev?.clicks} /></span></div>
        {D.ai.pages.map((x) => <div key={x.key} className="an-row"><PageLink path={x.key} /><b>{num(x.impressions)}</b></div>)}
      </Section>}

      {D.competing.length > 0 && <Section title="עמודים שלנו שמתחרים זה בזה" sub="שני עמודים על אותו חיפוש מחלישים אחד את השני">
        {D.competing.map((x) => <div key={x.query} className="se-comp"><b>{x.query}</b>{x.pages.map((g) => <span key={g.path}><PageLink path={g.path} /> <span className="an-dim">מיקום {pos(g.position)}, {num(g.impressions)} חשיפות</span></span>)}</div>)}
      </Section>}

      <div className="se-pair">
      <Section title="כל החיפושים" sub={`${num(D.firstPage.all)} חיפושים בתקופה${D.firstPage.all > D.queries.length ? `, מוצגים ${D.queries.length} המובילים` : ''}`}>
        <input className="an-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="חיפוש ברשימה" aria-label="חיפוש ברשימת החיפושים" />
        {list.length ? <Queries rows={more || find ? list : list.slice(0, 20)} /> : <p className="an-empty">אין חיפוש כזה בתקופה</p>}
        {!more && !find && list.length > 20 && <button type="button" className="se-btn" onClick={() => setMore(true)}>להציג את כל {list.length}</button>}
      </Section>

      <Section title="עמודים לפי חשיפות"><div className="se-scroll"><table className="an-table">
        <thead><tr><th>עמוד</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th className="is-num">אחוז הקלקה</th></tr></thead>
        <tbody>{D.pages.slice(0, 25).map((g) => <tr key={g.key}><td><PageLink path={g.key} /></td><td className="is-num"><Rank v={g.position} /></td><td className="is-num">{g.prev && <Change cur={g.position} prev={g.prev.position} position />}</td><td className="is-num">{num(g.impressions)}</td><td className="is-num">{num(g.clicks)}</td><td className="is-num">{pct(g.ctr)}</td></tr>)}</tbody>
      </table></div></Section>

      </div>

      <IndexState />
      <Bing />
      <div className="an-cols">
        <Section title="מכשירים">{D.devices.map((d) => <div key={d.key} className="an-row"><span>{DEVICE[d.key] || d.key}</span><span>{num(d.clicks)} קליקים, מיקום {pos(d.position)}</span></div>)}</Section>
        <Section title="מפות אתר">{D.sitemaps.length ? D.sitemaps.map((s) => <div key={s.path} className="an-row"><bdi dir="ltr" className="se-page">{s.path.replace(/^https?:\/\/[^/]+/, '')}</bdi><span className={s.errors ? 'an-delta is-bad' : ''}>{s.errors ? `${s.errors} שגיאות` : `נקראה ${day(s.read)}`}</span></div>) : <p className="an-empty">אין מידע</p>}</Section>
      </div>
      <Account via={D.via} account={D.account} onChange={load} />
    </div>
  )
}
