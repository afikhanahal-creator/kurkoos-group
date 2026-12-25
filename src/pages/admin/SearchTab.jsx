import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchIndexState, fetchSearch } from '../../lib/adminApi.js'
import './AnalyticsTab.css'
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
    <div className="se-scroll"><table className="an-table">
      <thead><tr><th>חיפוש</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th className="is-num">אחוז הקלקה</th>{page && <th>העמוד שמופיע</th>}</tr></thead>
      <tbody>{rows.map((q) => (
        <tr key={q.key}>
          <td className="an-td-main">{q.key}</td><td className="is-num"><Rank v={q.position} /></td>
          <td className="is-num">{q.prev ? <Change cur={q.position} prev={q.prev.position} position /> : <span className="se-new">חדש</span>}</td>
          <td className="is-num">{num(q.impressions)}</td><td className="is-num">{num(q.clicks)}</td><td className="is-num">{pct(q.ctr)}</td>
          {page && <td><PageLink path={q.page} /></td>}
        </tr>))}</tbody>
    </table></div>
  )
}

function Section({ title, sub, children }) {
  return <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">{title}</h4>{sub && <span className="an-sub">{sub}</span>}</div>{children}</section>
}

function Setup({ state, onRetry }) {
  const [copied, setCopied] = useState(false)
  const { missing, email, project } = state
  const api = `https://console.cloud.google.com/apis/library/searchconsole.googleapis.com${project ? `?project=${project}` : ''}`
  const copy = () => navigator.clipboard?.writeText(email).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }).catch(() => {})
  return (
    <section className="an-setup">
      <h3>חיבור Google Search Console</h3>
      {missing === 'credentials'
        ? <p className="an-muted">קודם צריך לחבר את Google Analytics (לשונית "תנועה וסטטיסטיקות"). הדירוגים משתמשים באותו חיבור.</p>
        : <>
          <p className="an-muted">החיבור הקיים ל-Google Analytics יכול לקרוא גם את הדירוגים. נשארו שתי פעולות חד פעמיות, בערך שתי דקות, בלי מפתח חדש:</p>
          <ol className="an-steps">
            <li>{missing === 'access' && <b className="se-done">בוצע ✓ </b>}פותחים את <a href={api} target="_blank" rel="noopener noreferrer">Google Search Console API</a> ולוחצים Enable.</li>
            <li>פותחים את <a href="https://search.google.com/search-console/users" target="_blank" rel="noopener noreferrer">משתמשים והרשאות ב-Search Console</a>, בוחרים את האתר, לוחצים "הוספת משתמש", מדביקים את הכתובת הזו ובוחרים הרשאה "מלאה":
              <span className="an-inline"><input dir="ltr" readOnly value={email} aria-label="כתובת חשבון השירות" onFocus={(e) => e.target.select()} /><button type="button" onClick={copy}>{copied ? 'הועתק ✓' : 'העתקה'}</button></span></li>
          </ol>
          <button type="button" className="se-btn" onClick={onRetry}>סיימתי, לבדוק חיבור</button>
          <p className="an-footnote">אחרי ההפעלה לפעמים לוקח לגוגל כמה דקות. הנתונים עצמם מוכנים, כי גוגל שומר 16 חודשים אחורה.</p>
        </>}
    </section>
  )
}

const VERDICT = { PASS: ['באינדקס', 'is-good'], NEUTRAL: ['לא באינדקס', 'is-bad'], FAIL: ['בעיה', 'is-bad'], PARTIAL: ['חלקי', 'is-bad'] }
function IndexState() {
  const [s, setS] = useState({ phase: 'idle' })
  const run = () => { setS({ phase: 'loading' }); fetchIndexState().then((d) => setS({ phase: 'ready', pages: d.pages || [] })).catch((e) => setS({ phase: 'error', message: e.message })) }
  return (
    <Section title="האם עמודי הליבה באינדקס" sub="בדיקה ישירה מול גוגל">
      {s.phase !== 'ready' && <button type="button" className="se-btn" disabled={s.phase === 'loading'} onClick={run}>{s.phase === 'loading' ? 'בודק מול גוגל…' : 'בדיקה עכשיו'}</button>}
      {s.phase === 'error' && <p className="an-error" role="alert">הבדיקה נכשלה: {s.message}</p>}
      {s.phase === 'ready' && <div className="se-scroll"><table className="an-table"><thead><tr><th>עמוד</th><th>מצב</th><th>מה גוגל אומר</th><th className="is-num">סריקה אחרונה</th></tr></thead>
        <tbody>{s.pages.map((p) => { const [t, c] = VERDICT[p.verdict] || ['לא ידוע', '']; return <tr key={p.path}><td><PageLink path={p.path} /></td><td><b className={`an-delta ${c}`}>{t}</b></td><td>{p.error || p.state || '—'}</td><td className="is-num">{day(p.crawled)}</td></tr> })}</tbody></table></div>}
    </Section>
  )
}

export default function SearchTab() {
  const [days, setDays] = useState(28)
  const [st, setSt] = useState({ phase: 'loading' })
  const [find, setFind] = useState('')
  const [more, setMore] = useState(false)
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
  if (st.phase === 'setup') return <div className="an"><Setup state={st} onRetry={load} /></div>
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
        <div className="an-seg" role="group" aria-label="תקופה">{DAYS.map(([d, l]) => <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'is-on' : ''} onClick={() => setDays(d)}>{l}</button>)}</div>
      </header>

      <section className="an-metrics se-metrics">{tiles.map(([l, v, ch, tip]) => (
        <div key={l} className="an-metric"><span className="an-metric__label">{l}</span><span className="an-metric__value">{v}</span><span className="an-metric__foot">{ch}</span><span className="se-tip">{tip}</span></div>))}
      </section>

      <Section title="החיפושים החשובים לעסק" sub="לכל חיפוש עמוד אחד שאמור להופיע">
        <div className="se-scroll"><table className="an-table">
          <thead><tr><th>חיפוש</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th>העמוד שמופיע</th></tr></thead>
          <tbody>{D.money.map((m) => <tr key={m.query}>
            <td className="an-td-main">{m.query}</td><td className="is-num"><Rank v={m.hit?.position} /></td>
            <td className="is-num">{m.hit?.prev && <Change cur={m.hit.position} prev={m.hit.prev.position} position />}</td>
            <td className="is-num">{m.hit ? num(m.hit.impressions) : '—'}</td><td className="is-num">{m.hit ? num(m.hit.clicks) : '—'}</td>
            <td>{m.hit ? <><PageLink path={m.page} />{m.wrongPage && <span className="se-warn">אמור להיות <bdi dir="ltr">{m.target}</bdi></span>}</> : <span className="an-dim">לא נרשמו חשיפות בתקופה</span>}</td>
          </tr>)}</tbody>
        </table></div>
      </Section>

      <Section title="לאורך זמן"><Chart series={D.series} prev={D.seriesPrev} /></Section>

      {D.near.length > 0 && <Section title="קרובים לעמוד הראשון" sub="מיקום 10 עד 20: כאן שיפור קטן מביא הכי הרבה קליקים"><Queries rows={D.near.map((q) => ({ ...q, page: D.queries.find((x) => x.key === q.key)?.page }))} /></Section>}
      {D.unclicked.length > 0 && <Section title="רואים ולא לוחצים" sub="בעמוד הראשון עם מעט קליקים: כותרת לשיפור, או תשובת AI מעל התוצאות"><Queries rows={D.unclicked} page={false} /></Section>}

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

      <Section title="כל החיפושים" sub={`${num(D.firstPage.all)} חיפושים בתקופה${D.firstPage.all > D.queries.length ? `, מוצגים ${D.queries.length} המובילים` : ''}`}>
        <input className="an-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="חיפוש ברשימה" aria-label="חיפוש ברשימת החיפושים" />
        {list.length ? <Queries rows={more || find ? list : list.slice(0, 20)} /> : <p className="an-empty">אין חיפוש כזה בתקופה</p>}
        {!more && !find && list.length > 20 && <button type="button" className="se-btn" onClick={() => setMore(true)}>להציג את כל {list.length}</button>}
      </Section>

      <Section title="עמודים לפי חשיפות"><div className="se-scroll"><table className="an-table">
        <thead><tr><th>עמוד</th><th className="is-num">מיקום</th><th className="is-num">שינוי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th className="is-num">אחוז הקלקה</th></tr></thead>
        <tbody>{D.pages.slice(0, 25).map((g) => <tr key={g.key}><td><PageLink path={g.key} /></td><td className="is-num"><Rank v={g.position} /></td><td className="is-num">{g.prev && <Change cur={g.position} prev={g.prev.position} position />}</td><td className="is-num">{num(g.impressions)}</td><td className="is-num">{num(g.clicks)}</td><td className="is-num">{pct(g.ctr)}</td></tr>)}</tbody>
      </table></div></Section>

      <IndexState />
      <div className="an-cols">
        <Section title="מכשירים">{D.devices.map((d) => <div key={d.key} className="an-row"><span>{DEVICE[d.key] || d.key}</span><span>{num(d.clicks)} קליקים, מיקום {pos(d.position)}</span></div>)}</Section>
        <Section title="מפות אתר">{D.sitemaps.length ? D.sitemaps.map((s) => <div key={s.path} className="an-row"><bdi dir="ltr" className="se-page">{s.path.replace(/^https?:\/\/[^/]+/, '')}</bdi><span className={s.errors ? 'an-delta is-bad' : ''}>{s.errors ? `${s.errors} שגיאות` : `נקראה ${day(s.read)}`}</span></div>) : <p className="an-empty">אין מידע</p>}</Section>
      </div>
    </div>
  )
}
