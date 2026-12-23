import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { supabase } from '../../lib/supabase.js'
import { toast } from '../../lib/toast.js'
import { REGISTRY, SYSTEMS } from '../../lib/aiControl/registry.js'
import { cronHuman, cronNext, cadenceHuman, cleanCadence, projectChange, runsPerMonth, fmtUsd, fmtInt, DAY_NAMES, PRICE_AS_OF, projectUsage, billRows, MEASURED_FROM, modelAdvice, modelLabel, monthForecast } from '../../lib/aiControl/logic.js'
import './AiControlTab.css'

/* ============================================================
   מרכז הבקרה של AI (/admin?tab=ai) — docs/ai-control/README.md
   כמה עולה, מי צורך, מה אפשר להפסיק / להפעיל פחות / להחליף למודל זול.
   שלושה סוגי מספרים, תמיד מסומנים: נמדד בפועל · מחושב לפי מחירון · הערכה.
   נתון שאין → "—" (חסר), אף פעם לא 0. שום שינוי לא קורה בלי לחיצה ואישור.
   ============================================================ */

async function api(action, payload = {}) {
  const { data } = supabase ? await supabase.auth.getSession() : { data: null }
  const r = await fetch('/api/ai-control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.session?.access_token || ''}` },
    body: JSON.stringify({ action, ...payload }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || `שגיאה ${r.status}`)
  return d
}

const REFRESH_MS = 20_000
const PERIODS = [{ id: 'today', label: 'היום' }, { id: 'week', label: 'השבוע' }, { id: 'month', label: 'החודש' }]
const VIEWS = [{ id: 'sum', label: 'סיכום לפי פרויקט' }, { id: 'dash', label: 'פירוט פעולות ומודלים' }, { id: 'recs', label: 'המלצות' }, { id: 'log', label: 'יומן פעילות' }, { id: 'budget', label: 'תקציב והתראות' }]
const STATUS = {
  active: { label: 'פעיל', tone: 'ok' }, paused: { label: 'מושהה', tone: 'warn' }, stopped: { label: 'נעצר', tone: 'bad' },
  unassigned: { label: 'לא משויך', tone: 'info' }, system: { label: 'מערכתי', tone: 'muted' },
}
const KIND = { agent: 'Agent', cron: 'מתוזמן', workflow: 'Workflow', webhook: 'Webhook', on_demand: 'לפי דרישה', local: 'מקומי', system: 'מערכתי' }
const PROVIDER = { anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', 'claude-code': 'Claude Code', meta: 'Meta', metricool: 'Metricool', 'green-api': 'Green API', indexnow: 'IndexNow', vercel: 'Vercel', make: 'Make' }
const AUTO_KINDS = new Set(['agent', 'cron', 'workflow', 'local'])
const LOCAL_TZ_TRIGGERS = new Set(['claude_scheduled', 'windows_task'])

const ago = (iso) => {
  if (!iso) return '—'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 0) return 'בעוד ' + until(iso)
  if (s < 60) return 'עכשיו'
  if (s < 3600) return `לפני ${Math.round(s / 60)} דק׳`
  if (s < 86400) return `לפני ${Math.round(s / 3600)} שע׳`
  return `לפני ${Math.round(s / 86400)} ימים`
}
const until = (iso) => {
  if (!iso) return '—'
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  if (s <= 60) return 'עכשיו'
  if (s < 3600) return `${Math.round(s / 60)} דק׳`
  if (s < 86400) return `${Math.round(s / 3600)} שע׳`
  return `${Math.round(s / 86400)} ימים`
}
/** a count with records that did not report it: only unknown → "—"; partly unknown → "N+"; never a 0 that is really "missing" */
const known = (n, unknown) => (n ? fmtInt(n) + (unknown ? '+' : '') : unknown ? '—' : '0')
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
/** the next run of a job's trigger. Vercel / pg_cron / GitHub crons are UTC; the office computer's tasks are Israel time */
function nextRun(j) {
  if (j.status !== 'active') return null
  const expr = j.live_schedule || j.trigger_schedule
  if (!expr) return null
  if (!LOCAL_TZ_TRIGGERS.has(j.trigger)) return cronNext(expr)
  const off = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' })).getTime() - new Date(new Date().toLocaleString('en-US', { timeZone: 'UTC' })).getTime()
  const n = cronNext(expr, Date.now() + off)
  return n ? new Date(new Date(n).getTime() - off).toISOString() : null
}
const isSub = (j) => j.provider === 'claude-code'
// how heavy a row is in the period: the money paid, or the API value of what the subscription covered (always labelled "שווי").
// A job is one or the other, so the two never mix inside a row. Used to sort and to find the heavy ones, never as money paid.
const costOfPeriod = (u) => (u ? (u.cost || 0) + (u.sub || 0) : 0)
const efficiency = (j) => {
  const r = j.runs
  if (!r || !r.effect30) return null
  return Math.round((r.withEffect30 / r.effect30) * 100)
}

export default function AiControlTab() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const [at, setAt] = useState(0)
  const [, tick] = useState(0)
  const [view, setView] = useState('sum')
  const [manage, setManage] = useState(null)   // { job, preset }
  const busy = useRef(false)

  const load = useCallback(async (quiet) => {
    if (busy.current) return
    busy.current = true
    if (!quiet) setLoading(true)
    try { const d = await api('overview'); setData(d); setErr(''); setAt(Date.now()) } catch (e) { setErr(e.message) } finally { busy.current = false; setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  // live: refresh every 20 s while the tab is visible, and at once when it comes back
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(true) }, REFRESH_MS)
    const s = setInterval(() => tick((x) => x + 1), 5000)
    const v = () => { if (document.visibilityState === 'visible' && Date.now() - at > REFRESH_MS) load(true) }
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(t); clearInterval(s); document.removeEventListener('visibilitychange', v) }
  }, [load, at])

  const open = (job, preset) => setManage({ job, preset })
  const saved = () => { setManage(null); load(true) }

  return (
    <div className="aic" dir="rtl">
      <header className="aic-head">
        <div>
          <h1 className="aic-title">מרכז הבקרה של AI</h1>
          <p className="aic-sub">כמה אנחנו מוציאים על API היום, השבוע והחודש, ועל איזה פרויקט.</p>
        </div>
        <div className="aic-live">
          <span className={`aic-dot ${err ? 'is-bad' : ''}`} aria-hidden="true" />
          <span>{err ? 'אין חיבור' : at ? `מתעדכן אוטומטית · ${ago(new Date(at).toISOString())}` : 'טוען…'}</span>
          <button type="button" className="aic-btn aic-btn--ghost" onClick={() => load()} disabled={loading}>רענון</button>
        </div>
      </header>

      <nav className="aic-seg" role="tablist" aria-label="תצוגות">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'is-on' : ''} onClick={() => setView(v.id)}>
            {v.label}
            {v.id === 'recs' && data?.recommendations?.length ? <span className="aic-count">{data.recommendations.length}</span> : null}
          </button>
        ))}
      </nav>

      {err && !data && <div className="aic-error">לא הצלחתי לטעון את הנתונים: {err}</div>}
      {loading && !data && <Skeleton />}
      {data && !data.installed && <NotInstalled />}
      {data?.installed && view === 'sum' && <Summary data={data} go={setView} onManage={open} />}
      {data?.installed && view === 'dash' && <Dashboard data={data} onManage={open} goRecs={() => setView('recs')} />}
      {data?.installed && view === 'recs' && <Recommendations data={data} onManage={open} />}
      {data?.installed && view === 'log' && <ActivityLog jobs={data.jobs} />}
      {data?.installed && view === 'budget' && <Budget data={data} onSaved={() => load(true)} />}
      {manage && <JobModal job={manage.job} preset={manage.preset} data={data} onClose={() => setManage(null)} onSaved={saved} />}
    </div>
  )
}

function Skeleton() {
  return <div className="aic-skel" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <div key={i} className="aic-skel__card" />)}<div className="aic-skel__wide" /></div>
}

/* ---------------- not installed: the SQL is the owner's to run ---------------- */
function NotInstalled() {
  return (
    <section className="aic-card aic-setup">
      <h2>שלב אחד לפני שהמספרים מופיעים</h2>
      <ol>
        <li>להריץ את <code>supabase/ai_control.sql</code> בעורך ה-SQL של Supabase (יוצר את טבלאות הצריכה ומייבא את היסטוריית הנהלת החשבונות).</li>
        <li>להוסיף ב-Vercel משתנה <code>AI_CONTROL_SECRET</code> (מחרוזת אקראית ארוכה), ואותו ערך כ-Secret ב-GitHub, כדי שסוכני הכתבות והמחשב המקומי ידווחו.</li>
      </ol>
      <p className="aic-muted">בינתיים, אלה {REGISTRY.length} הפעולות שזוהו במיפוי:</p>
      <div className="aic-table-wrap">
        <table className="aic-table">
          <thead><tr><th>מזהה</th><th>מערכת</th><th>פעולה</th><th>ספק</th><th>תזמון</th><th>ניטור</th></tr></thead>
          <tbody>{REGISTRY.map((j) => (
            <tr key={j.id}><td className="aic-mono">{j.id}</td><td>{j.system}</td><td>{j.name}</td><td>{PROVIDER[j.provider] || j.provider || '—'}</td><td>{j.trigger_schedule ? cronHuman(j.trigger_schedule) : KIND[j.kind]}</td><td><MonBadge m={j.monitored} /></td></tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  )
}

function MonBadge({ m, gap }) {
  if (m === 'yes') return <span className="aic-tag aic-tag--ok">מנוטר</span>
  if (m === 'partial') return <span className="aic-tag aic-tag--muted" title={gap || 'נספרות הפעלות/קריאות, בלי טוקנים או עלות'}>חלקי</span>
  return <span className="aic-tag aic-tag--bad" title={gap || ''}>לא מנוטר</span>
}

/* ---------------- first screen: calls, use and money per project ---------------- */
const Calls = ({ x }) => (x.calls > 0 ? <><bdi dir="ltr">{fmtInt(x.calls)}</bdi>{x.atLeast && <small className="aic-muted"> לפחות</small>}</> : '0')
const Tokens = ({ x }) => (!x.calls ? '0' : x.tokens >= 1e6 ? <><bdi dir="ltr">{Math.round(x.tokens / 1e6).toLocaleString('en-US')}{x.tokensUnknown ? '+' : ''}</bdi> מיליון</> : <bdi dir="ltr">{known(x.tokens, x.tokensUnknown)}</bdi>)
const FREE = new Set(['indexnow', 'meta', 'google'])
const STATE_ORDER = { used: 0, zero: 1, none: 2 }
/* the three number cells of a project or of one job in it. Not measured → said in words, never a 0 */
function UseCells({ r, period, part, since }) {
  const x = r[period]
  const providers = r.items ? r.items.map((i) => i.provider) : [r.provider]
  const runs = r.items ? r.items.reduce((a, i) => a + (i.state === 'none' ? i.runs || 0 : 0), 0) : r.runs
  const pay = part === 'plan' ? <span className="aic-muted">כלול במנוי</span>
    : part === 'other' ? <span className="aic-muted">{providers.every((p) => FREE.has(p)) ? 'חינם' : 'מנוי של השירות'}</span>
      : r.state === 'none' || (since && !x.calls && !x.usd) ? <span className="aic-sum__off">לא ידוע</span> : <b><bdi dir="ltr">{fmtUsd(x.usd)}</bdi></b>
  if (r.state === 'none') return <><td className="aic-num"><span className="aic-sum__off">לא נמדד</span>{runs > 0 && <small className="aic-sum__runs">כ-{fmtInt(runs)} הפעלות בחודש</small>}</td><td className="aic-num">—</td><td className="aic-num">{pay}</td></>
  return <><td className="aic-num"><Calls x={x} />{!x.calls && since && part === 'paid' && <small className="aic-muted"> מאז {since}</small>}</td><td className="aic-num"><Tokens x={x} /></td><td className="aic-num">{pay}</td></>
}
const COST_PAGE = 'https://platform.claude.com/spending/cost'
const BILL_ERROR = {
  auth: 'Anthropic דחו את מפתח הניהול. צריך מפתח Admin, או מפתח שה-Scope שלו הוא Organization ולא Default',
  unavailable: 'דוחות העלויות לא זמינים לחשבון הזה',
  busy: 'Anthropic מגבילים כרגע את קצב הבקשות. ננסה שוב בעוד כמה דקות',
  network: 'אין כרגע תשובה מ-Anthropic. ננסה שוב בעוד כמה דקות',
}
/* the real bill is not here: say that the money on the screen is only what was measured, and where the real number is */
function BillNotice({ billing }) {
  if (billing.status === 'ok') return null
  return (
    <p className="aic-bill-note" role="status">
      <b>ההוצאה האמיתית לא ידועה כרגע.</b> מה שמופיע למטה הוא רק חלק ממנה: קריאות שהמערכות שלנו דיווחו עליהן.{' '}
      {billing.status === 'off' ? <>כדי לראות את החיוב המלא של Claude, צריך להגדיר ב-Vercel את <bdi dir="ltr">ANTHROPIC_ADMIN_KEY</bdi>.</> : <>החיוב של Anthropic לא נקרא: {BILL_ERROR[billing.code] || 'התקבלה תשובה לא צפויה'}.</>}{' '}
      <a href={COST_PAGE} target="_blank" rel="noreferrer">לסכום המלא באתר של Anthropic</a>
      {billing.tried?.length > 0 && <small className="aic-bill-note__code">פרטים טכניים: <bdi dir="ltr">{billing.tried.join(' · ')}</bdi></small>}
    </p>
  )
}
/* money to read at a glance: always cents, and a sum too small for them says so instead of $0.00 */
const money = (v) => (v == null ? '—' : v === 0 ? '$0' : v < 0.01 ? '<$0.01' : `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const dm = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}`

/* dollars per day of this month, the 1st on the right. One tab stop: the arrows move between the days */
function DayBars({ days, today }) {
  const [at, setAt] = useState(null)
  const [y, m] = today.split('-').map(Number)
  const list = Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)
  const past = list.filter((d) => d <= today)
  const top = past.reduce((a, d) => ((days[d] || 0) > (days[a] || 0) ? d : a), past[0])
  const max = days[top] || 0
  if (!max) return null
  const say = (d) => `${dm(d)}${d === today ? ' (היום, עד כה)' : ''}`
  const move = (e) => {
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    setAt((v) => past[Math.min(past.length - 1, Math.max(0, past.indexOf(v ?? today) + (v ? step : 0)))])
  }
  return (
    <div className="aic-daily">
      <div className="aic-daily__head"><h3>הוצאה לפי יום</h3><p aria-live="polite">{at ? <>{say(at)}: <b><bdi dir="ltr">{money(days[at] || 0)}</bdi></b></> : <>היום היקר ביותר: {say(top)}, <b><bdi dir="ltr">{money(max)}</bdi></b></>}</p></div>
      <div className="aic-daily__plot" tabIndex={0} role="group" aria-label="הוצאה לפי יום. חצים ימינה ושמאלה עוברים בין הימים" onKeyDown={move} onBlur={() => setAt(null)} onMouseLeave={() => setAt(null)}>
        {list.map((d) => <span key={d} className={`aic-daily__day ${d === (at || top) ? 'is-on' : ''}`} onMouseEnter={() => setAt(d <= today ? d : null)} onClick={() => setAt(d <= today ? d : null)}><i style={{ blockSize: `${((days[d] || 0) / max) * 100}%` }} /></span>)}
      </div>
      <div className="aic-daily__axis" aria-hidden="true">{list.map((d, i) => <span key={d}>{i % 7 === 0 ? dm(d) : ''}</span>)}</div>
    </div>
  )
}

/* the answer the screen exists for: how much, on what, today / this week / this month side by side */
function Bill({ billing, paid, usage, forecast }) {
  const billed = billing.status === 'ok'
  const today = usage.days[usage.days.length - 1]
  const weekFrom = usage.days[usage.days.length - 1 - new Date(`${today}T12:00:00Z`).getUTCDay()]
  const range = { today: dm(today), week: weekFrom === today ? dm(today) : `${dm(weekFrom)} עד ${dm(today)}`, month: `1.${+today.slice(5, 7)} עד ${dm(today)}` }
  const total = Object.fromEntries(PERIODS.map(({ id }) => [id, billed ? billing.periods[id]?.usd ?? null : null]))
  const rows = billed ? billRows(billing.keys)
    : paid.rows.filter((r) => r.state === 'used').map((r) => ({ project: r.project, keys: [], today: r.today.usd, week: r.week.usd, month: r.month.usd })).sort((a, b) => b.month - a.month)
  const daily = billed ? billing.days : null   // a chart of a part would read as the whole
  const late = billed && PERIODS.some(({ id }) => total[id] == null)
  return (
    <section className="aic-card aic-bill" aria-labelledby="aic-bill-h">
      <div className="aic-card__head">
        <h2 id="aic-bill-h">כמה חויבנו על Claude API</h2>
        {billed && billing.refreshedAt && <span className="aic-muted">לפי Anthropic, נכון ל-{fmtTime(billing.refreshedAt)}</span>}
      </div>
      <table className="aic-bill__table">
        <thead><tr><td />{PERIODS.map((p) => <th key={p.id} scope="col">{p.label}<small><bdi>{range[p.id]}</bdi></small></th>)}</tr></thead>
        <tbody>
          <tr className="aic-bill__total"><th scope="row">סה״כ</th>{PERIODS.map((p) => <td key={p.id}>{billed ? <bdi dir="ltr">{money(total[p.id])}</bdi> : <span className="aic-bill__unknown">לא ידוע</span>}</td>)}</tr>
          {!billed && rows.length > 0 && <tr className="aic-bill__part"><th scope="rowgroup" colSpan={4}>מתוך זה, מה שנמדד אצלנו</th></tr>}
          {rows.map((r) => {
            const share = total.month > 0 ? Math.min(1, r.month / total.month) : 0
            return (
              <tr key={r.project}>
                <th scope="row">
                  <bdi>{r.project}</bdi>
                  {r.keys.length > 0 && <small>{r.keys.length === 1 ? 'מפתח' : 'מפתחות'}: <bdi>{r.keys.join(', ')}</bdi></small>}
                  {share > 0 && <span className="aic-bill__share"><i><i style={{ inlineSize: `${share * 100}%` }} /></i><small>{share < 0.01 ? 'פחות מ-1%' : `${Math.round(share * 100)}%`} מהחודש</small></span>}
                </th>
                {PERIODS.map((p) => <td key={p.id} className={r[p.id] ? '' : 'is-zero'}><bdi dir="ltr">{billed && total[p.id] == null ? '—' : money(r[p.id])}</bdi></td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
      {!rows.length && <p className="aic-muted">עוד אין הוצאה החודש.</p>}
      {billed && billing.source === 'older' && <p className="aic-muted">{billing.billedUntil ? <>הסכומים עד {dm(new Date(Date.parse(billing.billedUntil) - 1).toISOString())} (כולל) הם מה ש-Anthropic חייבו. מאז הם מחושבים לפי השימוש והמחירון, עד שהחיוב מתעדכן. החלוקה בין הפרויקטים היא לפי השימוש של כל מפתח.</> : 'הסכומים מחושבים לפי השימוש ש-Anthropic מדווחים והמחירון, כי דוח החיוב עצמו לא התקבל.'}{billing.unpriced?.length > 0 && <> חסר עדיין הסכום של <bdi dir="ltr">{billing.unpriced.join(', ')}</bdi>, כי אין לנו מחיר למודל.</>}</p>}
      {late && <p className="aic-muted">"—": החיוב של התקופה הזו עוד לא הגיע מ-Anthropic. זה לוקח בדרך כלל כמה שעות.</p>}
      {daily && <DayBars days={daily} today={today} />}
      <p className="aic-bill__foot">{forecast > 0 && total.month > 0 && <>בקצב הזה, עד סוף החודש: בערך <b><bdi dir="ltr">{money(forecast)}</bdi></b> (הערכה). </>}{billed && 'לא כולל את המנוי של Claude, את OpenAI ואת Gemini, שמחויבים בנפרד.'}</p>
    </section>
  )
}
function Summary({ data, go, onManage }) {
  const { usage, jobs, alerts, unassigned } = data
  const billing = data.billing || { status: 'off' }
  const billed = billing.status === 'ok'
  const [period, setPeriod] = useState('month')
  const [open, setOpen] = useState({})
  const s = useMemo(() => projectUsage({ jobs, usage: usage.jobs, folders: usage.folders || {}, fixed: data.settings?.fixed_costs || [] }), [jobs, usage, data.settings])
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]))
  const planPaid = s.fixed.rows.filter((f) => /claude|anthropic|קלוד/i.test(f.name)).reduce((a, f) => a + f.usd, 0)
  const pcAt = jobs.filter(isSub).map((j) => j.last_run_at).filter(Boolean).sort().pop()
  const urgent = alerts.filter((a) => a.level === 'crit').length
  // a period that began before the recording did: its 0 is "since then", not a whole month of nothing
  const days = usage.days; const today = days[days.length - 1]
  const from = { today, week: days[days.length - 1 - new Date(`${today}T12:00:00Z`).getUTCDay()], month: `${today.slice(0, 7)}-01` }[period]
  const since = from < MEASURED_FROM ? MEASURED_FROM.slice(5).split('-').reverse().join('.') : null
  const blind = s.paid.rows.filter((r) => r.state === 'none').map((r) => r.project)
  const parts = [
    { key: 'paid', by: 'usd', cls: 'aic-is-paid', title: 'בתשלום לפי שימוש (API)', hint: 'כל קריאה עולה כסף', ...s.paid },
    { key: 'plan', by: 'calls', cls: 'aic-is-sub', title: 'Claude Code, כלול במנוי', hint: 'אין תשלום על קריאה, רק מחיר המנוי הקבוע', ...s.plan },
    { key: 'other', by: 'calls', cls: 'aic-is-other', title: 'API בחינם או במנוי אחר', hint: 'לא משלמים על כל קריאה', ...s.other },
  ]
  return (
    <>
      <BillNotice billing={billing} />
      <Bill billing={billing} paid={s.paid} usage={usage} forecast={billed ? monthForecast(billing.periods.month?.usd) : null} />

      <section className="aic-card aic-sum">
        <div className="aic-card__head"><div><h2>קריאות וטוקנים לפי פרויקט</h2><p className="aic-muted aic-sum__lead">מה שהמערכות שלנו מדווחות. לחיצה על פרויקט פותחת את הפעולות שבו.</p></div>
          <div className="aic-seg aic-seg--small" role="group" aria-label="תקופה">{PERIODS.map((p) => <button key={p.id} type="button" className={period === p.id ? 'is-on' : ''} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</button>)}</div></div>
        <div className="aic-table-wrap">
          <table className="aic-table aic-sum__table">
            <thead><tr><th>פרויקט</th><th>קריאות</th><th>טוקנים</th><th>עלות שנמדדה</th></tr></thead>
            {parts.map((g) => {
              const order = (a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || b[period][g.by] - a[period][g.by] || b[period].calls - a[period].calls
              const rows = [...g.rows].sort(order)
              return (
                <tbody key={g.key} className={g.cls}>
                  <tr className="aic-group"><td colSpan={4}><span className="aic-swatch" aria-hidden="true" /><b>{g.title}</b> <span className="aic-muted">{g.hint}</span></td></tr>
                  {rows.map((r) => {
                    const id = `${g.key}:${r.project}`
                    return [
                      <tr key={id} className="aic-row">
                        <td><button type="button" className="aic-sum__name" aria-expanded={!!open[id]} onClick={() => setOpen({ ...open, [id]: !open[id] })}><span className="aic-sum__chev" aria-hidden="true" />{r.project}</button>{r.state === 'used' && r.unmeasured > 0 && <small className="aic-sum__more">{r.unmeasured === 1 ? 'ועוד פעולה אחת שלא נמדדת' : `ועוד ${r.unmeasured} פעולות שלא נמדדות`}</small>}</td>
                        <UseCells r={r} period={period} part={g.key} since={since} />
                      </tr>,
                      ...(open[id] ? [...r.items].sort(order).map((it) => (
                        <tr key={`${id}:${it.id}`} className="aic-sum__item">
                          <td>{byId[it.id] ? <button type="button" className="aic-link" onClick={() => onManage(byId[it.id])}>{it.name}</button> : it.name}</td>
                          <UseCells r={it} period={period} part={g.key} since={since} />
                        </tr>
                      )) : []),
                    ]
                  })}
                  {!rows.length && <tr><td colSpan={4} className="aic-muted">אין עדיין נתונים</td></tr>}
                  {g.key !== 'other' && <tr className="aic-sum__total"><td>סה״כ {g.key === 'paid' ? 'API שנמדד' : 'Claude Code'}</td><td className="aic-num"><Calls x={g.total[period]} /></td><td className="aic-num"><Tokens x={g.total[period]} /></td>
                    <td className="aic-num">{g.key === 'paid' ? <bdi dir="ltr">{fmtUsd(g.total[period].usd)}</bdi> : planPaid > 0 ? <><bdi dir="ltr">{fmtUsd(planPaid)}</bdi> <small className="aic-muted">לחודש</small></> : <button type="button" className="aic-link" onClick={() => go('budget')}>להזין את מחיר המנוי</button>}</td></tr>}
                  {g.key === 'paid' && billed && billing.periods[period] && <>
                    <tr className="aic-row"><td className="aic-sum__plain"><b>חויב ולא דווח</b><small className="aic-sum__runs">החלוקה לפי פרויקט בטבלה למעלה</small></td><td className="aic-num">—</td><td className="aic-num">—</td><td className="aic-num"><b className={billing.periods[period].gap > 0 ? 'aic-sum__off' : ''}><bdi dir="ltr">{fmtUsd(billing.periods[period].gap)}</bdi></b></td></tr>
                    <tr className="aic-sum__total"><td>החיוב של Claude API</td><td className="aic-num">{fmtInt(billing.periods[period].requests)}</td><td className="aic-num">—</td><td className="aic-num"><bdi dir="ltr">{fmtUsd(billing.periods[period].usd)}</bdi></td></tr>
                  </>}
                </tbody>
              )
            })}
          </table>
        </div>
        <p className="aic-sum__pay">
          <b>{billed && billing.periods.month ? 'סך ההוצאה החודש' : 'נמדד עד עכשיו החודש'}: <bdi dir="ltr">{fmtUsd(usage.total.month.cost + s.fixed.total)}</bdi></b>{' '}
          <span className="aic-muted">API <bdi dir="ltr">{fmtUsd(usage.total.month.cost)}</bdi> + {s.fixed.rows.length ? <>מנויים <bdi dir="ltr">{fmtUsd(s.fixed.total)}</bdi> ({s.fixed.rows.map((f) => f.name).join(', ')})</> : 'מנויים קבועים שעוד לא הוזנו'}{!(billed && billing.periods.month) && blind.length > 0 && <>. לא כולל, כי לא נמדד: {blind.join(', ')}</>}</span>
        </p>
        <details className="aic-how"><summary>איך המספרים מחושבים</summary><p>"לפחות": בחלק מההיסטוריה נשמרה העלות בלי מספר הקריאות, ולכן המספר האמיתי גבוה יותר. "לא נמדד": יש שם פעילות, אבל היא לא מדווחת לכאן. מספר ההפעלות מחושב לפי התזמון. העלות לפי פרויקט מחושבת לפי המחירון.{billed && ' החיוב מגיע מ-Anthropic באיחור של כמה שעות, אחרי הנחות ולפני זיכויים. OpenAI ו-Gemini לא כלולים בו: מהם נספר רק מה שנמדד.'}{pcAt && <> נתוני Claude Code מעודכנים עד {fmtTime(pcAt)}.</>}</p></details>
      </section>

      {(urgent > 0 || unassigned.jobs.length > 0) && <button type="button" className="aic-link" onClick={() => go('dash')}>{[urgent > 0 && plural(urgent, 'התראה דחופה אחת', 'התראות דחופות'), unassigned.jobs.length > 0 && plural(unassigned.jobs.length, 'פעולה אחת לא משויכת', 'פעולות לא משויכות')].filter(Boolean).join(' · ')}: לפירוט</button>}
    </>
  )
}

/* ---------------- dashboard ---------------- */
function Dashboard({ data, onManage, goRecs }) {
  const { usage, jobs, alerts, recommendations: recs, saving, unassigned } = data
  const fixedTotal = (data.settings?.fixed_costs || []).reduce((a, f) => a + (Number(f?.usd) > 0 ? Number(f.usd) : 0), 0)
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]))
  const [period, setPeriod] = useState('month')
  const topCalls = jobs.filter((j) => usage.jobs[j.id]?.[period].calls > 0).sort((a, b) => usage.jobs[b.id][period].calls - usage.jobs[a.id][period].calls)[0]
  const crit = alerts.filter((a) => a.level === 'crit').length
  const warn = alerts.filter((a) => a.level === 'warn').length
  const bg = jobs.filter((j) => j.status === 'active' && AUTO_KINDS.has(j.kind)).sort((a, b) => String(b.last_run_at || '').localeCompare(String(a.last_run_at || '')))   // the latest to run first
  const failed = jobs.filter((j) => (usage.jobs[j.id]?.today.errors || 0) > 0 || (j.runs?.failStreak || 0) > 0 || (j.cron_today?.failed || 0) > 0)
  const overBudget = [...new Set(alerts.filter((a) => /budget_100|quota_|total_.*_100|project_100/.test(a.code)).map((a) => a.job || a.project || 'total'))]

  return (
    <>
      <section className="aic-kpis" aria-label="צריכה לפי תקופה">
        {PERIODS.map((p) => <PeriodCard key={p.id} p={p} usage={usage} billed={!!data.billing?.periods?.[p.id]} fixed={fixedTotal} on={period === p.id} onClick={() => setPeriod(p.id)} />)}
        <SavingCard saving={saving} recs={recs} onClick={goRecs} />
      </section>

      <Consumers jobs={jobs} usage={usage} period={period} onManage={onManage} />

      <Chart usage={usage} />

      <section className="aic-card">
        <div className="aic-card__head"><h2>מה דורש תשומת לב</h2></div>
        <div className="aic-answers">
          <Answer q="האם הכול מתנהל ביעילות" a={crit ? plural(crit, 'התראה דחופה אחת', 'התראות דחופות') : warn ? plural(warn, 'דבר אחד לבדוק', 'דברים לבדוק') : 'כן, אין חריגות'} tone={crit ? 'bad' : warn ? 'warn' : 'ok'} />
          <Answer q="מה אפשר להפסיק" a={countOf(recs, 'stop', data.jobs)} onClick={goRecs} />
          <Answer q="מה אפשר להפעיל פחות" a={countOf(recs, 'frequency', data.jobs)} onClick={goRecs} />
          <Answer q={`מי מייצר הכי הרבה קריאות (${PERIODS.find((p) => p.id === period).label})`} a={topCalls ? `${topCalls.name} (${fmtInt(usage.jobs[topCalls.id][period].calls)})` : '—'} onClick={topCalls ? () => onManage(topCalls) : null} />
        </div>
      </section>

      <section className="aic-statusrow">
        <StatusBox title="תהליכים פעילים ברקע" items={bg} empty="אין" render={(j) => `${j.name} · ${j.last_run_at ? ago(j.last_run_at) : 'לא רץ עדיין'}`} onPick={onManage} />
        <StatusBox title="נכשלו היום / ברצף" items={failed} empty="אין כשלים" tone="bad" render={(j) => `${j.name} · ${usage.jobs[j.id]?.today.errors || j.cron_today?.failed || j.runs?.failStreak} כשלים`} onPick={onManage} />
        <StatusBox title="חורגים מתקציב או מכסה" items={overBudget.map((x) => byId[x] || { id: x, name: x === 'total' ? 'התקציב הכולל' : x })} empty="אין חריגה" tone="warn" render={(j) => j.name} onPick={(j) => byId[j.id] && onManage(j)} />
      </section>

      {(unassigned.jobs.length > 0 || unassigned.usage) && (
        <section className="aic-card aic-unassigned">
          <div className="aic-card__head"><h2>פעולות לא משויכות</h2><span className="aic-muted">קריאות שהגיעו בלי שיוך לפרויקט. אסור שתהיה צריכה שלא יודעים מאיפה היא באה.</span></div>
          <ul>
            {unassigned.jobs.map((id) => <li key={id}><span className="aic-mono">{id}</span> <button type="button" className="aic-btn aic-btn--small" onClick={() => onManage(byId[id], { tab: 'assign' })}>לשייך</button></li>)}
            {unassigned.usage && <li>קריאות בלי מזהה כלל: {fmtInt(unassigned.usage.month.calls)} החודש, {fmtUsd(unassigned.usage.month.cost)}. מופיעות ביומן הפעילות תחת "לא משויך".</li>}
          </ul>
        </section>
      )}

      {alerts.length > 0 && <Alerts alerts={alerts} byId={byId} onManage={onManage} />}

      <JobsTable data={data} onManage={onManage} period={period} setPeriod={setPeriod} />
    </>
  )
}
/* one item: its name (and what it saves); several: how many */
const countOf = (recs, type, jobs = []) => {
  const list = recs.filter((r) => r.type === type)
  if (!list.length) return 'אין כרגע'
  if (list.length === 1) { const r = list[0]; return `${jobs.find((j) => j.id === r.job)?.name || r.job}${r.saveUsd ? ` (${fmtUsd(r.saveUsd)}${r.sub ? ' במנוי' : ''})` : ''}` }
  return `${list.length} פעולות`
}
const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`)

/* one period: what was paid, what the subscription covered, and how it compares. A click sets the period of the whole screen */
function PeriodCard({ p, usage, billed, fixed, on, onClick }) {
  const x = usage.total[p.id]
  const days = usage.days
  const value = (d) => { const v = usage.total.byDay[d]; return v ? v.cost + v.sub : 0 }
  const now = x.cost + x.sub
  let note = null
  if (p.id === 'today') {
    const avg = days.slice(0, -1).reduce((s, d) => s + value(d), 0) / (days.length - 1)
    if (avg > 0) note = <>ממוצע ליום: <bdi dir="ltr">{fmtUsd(avg)}</bdi></>
  } else if (p.id === 'week') {
    // the same days of last week (Sunday until today)
    const dow = new Date(`${days[days.length - 1]}T12:00:00Z`).getUTCDay()
    const prev = days.slice(days.length - 8 - dow, days.length - 7).reduce((s, d) => s + value(d), 0)
    if (prev > 0) { const k = Math.round((now / prev - 1) * 100); note = <>{k === 0 ? 'כמו' : <b className={k > 0 ? 'aic-up' : 'aic-down'}>{k > 0 ? '▲' : '▼'} {Math.abs(k)}%</b>} {k === 0 ? 'באותם ימים בשבוע שעבר' : 'מול אותם ימים בשבוע שעבר'}</> }
  } else note = <>צפי לסוף החודש: <bdi dir="ltr">{fmtUsd(monthForecast(now))}</bdi> <Basis k="estimate" /></>
  return (
    <button type="button" className={`aic-kpi aic-period ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="aic-kpi__label">{p.label}</span>
      <span className="aic-period__pair">
        <span className="aic-period__fig aic-is-sub"><small>שווי במנוי Claude</small><strong dir="ltr">{fmtUsd(x.sub)}</strong></span>
        <span className="aic-period__fig aic-is-paid"><small>{billed ? 'הוצאה על API' : 'נמדד על API'}</small><strong dir="ltr">{fmtUsd(x.cost)}{x.costUnknown > 0 ? '+' : ''}</strong></span>
      </span>
      <span className="aic-kpi__note">{fmtInt(x.tokens)} טוקנים · {fmtInt(x.calls)} קריאות{p.id === 'month' && fixed > 0 ? <> · מנויים <bdi dir="ltr">{fmtUsd(fixed)}</bdi></> : null}</span>
      <span className="aic-kpi__note">{note || '\u00a0'}</span>
    </button>
  )
}
function SavingCard({ saving, recs, onClick }) {
  return (
    <button type="button" className="aic-kpi aic-period aic-period--save" onClick={onClick}>
      <span className="aic-kpi__label">אפשר לחסוך בחודש <Basis k="estimate" /></span>
      <span className="aic-period__pair">
        <span className="aic-period__fig aic-is-sub"><small>שווי במנוי Claude</small><strong dir="ltr">{fmtUsd(saving.sub)}</strong></span>
        <span className="aic-period__fig aic-is-paid"><small>כסף על API</small><strong dir="ltr">{fmtUsd(saving.month)}</strong></span>
      </span>
      <span className="aic-kpi__note">{plural(recs.length, 'המלצה אחת', 'המלצות')}</span>
      <span className="aic-kpi__note aic-period__go">לכל ההמלצות</span>
    </button>
  )
}

/* "what is it going on": the heaviest jobs of the period, each with its model now and the one that would do.
   Two groups, each with its own scale: the subscription's API value and the money paid are never on one axis. */
function Consumers({ jobs, usage, period, onManage }) {
  const [more, setMore] = useState(false)
  const label = PERIODS.find((p) => p.id === period).label
  // the office computer reports when its script runs, not by itself: say how fresh its numbers are
  const pcAt = jobs.filter(isSub).map((j) => j.last_run_at).filter(Boolean).sort().pop()
  const silent = silentSystems(jobs, usage)
  const blind = jobs.filter((j) => j.status === 'active' && j.monitored === 'no' && !silent.includes(j.system))
  const group = (key) => {
    const list = jobs.map((j) => ({ j, v: usage.jobs[j.id]?.[period]?.[key] || 0, x: usage.jobs[j.id]?.[period] })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v)
    return { list, sum: list.reduce((s, r) => s + r.v, 0), max: list[0]?.v || 1 }
  }
  const groups = [
    { key: 'sub', cls: 'aic-is-sub', title: 'Claude Code, על המנוי', hint: 'שווי לפי מחירון ה-API. לא משולם, אבל אוכל מהמכסה של המנוי', at: pcAt, ...group('sub') },
    { key: 'cost', cls: 'aic-is-paid', title: 'האתר והמערכות, חיוב API', hint: 'כסף שיוצא בפועל', ...group('cost') },
  ]
  return (
    <section className="aic-card aic-cons">
      <div className="aic-card__head"><h2>על מה זה הולך <span className="aic-muted">{label}</span></h2><span className="aic-muted">מהכבד לקל</span></div>
      <div className="aic-table-wrap">
        <table className="aic-table aic-cons__table">
          <thead><tr><th>פעולה</th><th>צריכה</th><th>המודל היום</th><th>מודל מומלץ</th><th>חיסכון בחודש</th><th><span className="aic-sr">ניהול</span></th></tr></thead>
          {groups.map((g) => (
            <tbody key={g.key} className={g.cls}>
              <tr className="aic-group"><td colSpan={6}><span className="aic-swatch" aria-hidden="true" /><b>{g.title}: <bdi dir="ltr">{fmtUsd(g.sum)}</bdi></b> <span className="aic-muted">{g.hint}{g.at ? ` · מעודכן עד ${fmtTime(g.at)}` : ''}</span></td></tr>
              {(more ? g.list : g.list.slice(0, 5)).map(({ j, v, x }) => {
                const adv = modelAdvice(j, usage.jobs[j.id])
                return (
                  <tr key={j.id} className="aic-row">
                    <td className="aic-cons__name"><button type="button" className="aic-name__btn" onClick={() => onManage(j)}>{j.name}</button><span className="aic-name__meta">{j.project} · {j.trigger_schedule ? cronHuman(j.live_schedule || j.trigger_schedule) : KIND[j.kind] || '—'}</span></td>
                    <td className="aic-cons__use" title={`${fmtInt(x.tokens)} טוקנים · ${fmtInt(x.calls)} קריאות`}>
                      <span className="aic-cons__val"><b><bdi dir="ltr">{fmtUsd(v)}</bdi></b> <span className="aic-muted">{Math.round((v / g.sum) * 100)}%{x.tokens > 0 ? ` · ${fmtInt(x.tokens)} טוקנים` : ''}</span></span>
                      <span className="aic-cons__track"><span style={{ inlineSize: `${Math.max(1, (v / g.max) * 100)}%` }} /></span>
                    </td>
                    <td><ModelNow adv={adv} /></td>
                    <td><ModelTo adv={adv} /></td>
                    <td className="aic-cons__save">{adv.save > 0 ? <><b><bdi dir="ltr">{fmtUsd(adv.save)}</bdi></b> <span className="aic-muted">({Math.round(adv.pct * 100)}%)</span></> : <span className="aic-muted">—</span>}</td>
                    <td><button type="button" className="aic-btn aic-btn--small" onClick={() => onManage(j)} aria-label={`ניהול ${j.name}`}>ניהול</button></td>
                  </tr>
                )
              })}
              {!g.list.length && <tr><td colSpan={6} className="aic-muted">אין צריכה בתקופה הזו</td></tr>}
            </tbody>
          ))}
        </table>
      </div>
      {groups.some((g) => g.list.length > 5) && <button type="button" className="aic-link aic-cons__more" onClick={() => setMore(!more)}>{more ? 'רק הכבדות' : 'להציג את כולן'}</button>}
      <p className="aic-hint">החיסכון הוא הערכה: אותם טוקנים מ-30 הימים האחרונים, במחיר של המודל המומלץ. מודל זול יותר מוריד את העלות ואת השימוש במכסה, לא את מספר הטוקנים.{silent.length > 0 && <> <b>עוד לא התקבלו נתונים מ: {silent.join(', ')}</b>, ולכן הצריכה שם לא מופיעה כאן.</>}{blind.length > 0 && <> לא נמדד גם: {blind.map((j) => j.name).join(', ')}.</>}</p>
    </section>
  )
}
/** systems that never reported anything: their use is unknown, not 0 */
const silentSystems = (jobs, usage) => [...new Set(jobs.map((j) => j.system))].filter((sys) => !jobs.some((j) => j.system === sys && usage.jobs[j.id]))
function ModelNow({ adv }) {
  if (!adv.now.length) return <span className="aic-muted">—</span>
  if (!adv.measured) return <span className="aic-mdl" title="המודל שמוגדר בקוד. עוד לא נמדדה צריכה"><bdi dir="ltr">{String(adv.now[0].model).split(' → ').map((m) => modelLabel(/^(opus|sonnet|haiku)-/.test(m) ? `claude-${m}` : m)).join(' → ')}</bdi></span>
  const top = adv.now.filter((x) => x.share >= 0.01).slice(0, 3)
  return <span className="aic-mdls">{top.map((x) => <span key={x.model} className="aic-mdl"><bdi dir="ltr">{modelLabel(x.model)}</bdi>{top.length > 1 && <small>{Math.round(x.share * 100)}%</small>}</span>)}</span>
}
function ModelTo({ adv }) {
  if (adv.to) return <span className="aic-to"><span className="aic-tag aic-tag--ok">לעבור ל-<bdi dir="ltr">{modelLabel(adv.to)}</bdi></span><small>{adv.why}{adv.save == null && adv.pct ? `. זול ב-${Math.round(adv.pct * 100)}% לפי המחירון` : ''}</small></span>
  if (adv.known) return <span className="aic-to"><span className="aic-tag aic-tag--muted">להישאר</span><small>{adv.why}</small></span>
  return <span className="aic-muted">—</span>
}
function Answer({ q, a, sub, onClick, tone }) {
  const C = onClick ? 'button' : 'div'
  return <C type={onClick ? 'button' : undefined} className={`aic-answer ${tone ? 'is-' + tone : ''}`} onClick={onClick || undefined}><span className="aic-answer__q">{q}</span><span className="aic-answer__a">{a}</span>{sub && <span className="aic-answer__sub">{sub}</span>}</C>
}
function Basis({ k }) {
  const t = { measured: ['נמדד', 'ok'], list_price: ['מחושב לפי מחירון', 'muted'], estimate: ['הערכה', 'warn'], reported: ['דווח ע״י המערכת', 'muted'], subscription: ['מנוי (שווה ערך API)', 'info'] }[k]
  return t ? <span className={`aic-tag aic-tag--${t[1]}`}>{t[0]}</span> : null
}
function StatusBox({ title, items, empty, render, tone, onPick }) {
  return (
    <div className={`aic-card aic-sbox ${tone ? 'aic-sbox--' + tone : ''}`}>
      <h3>{title} <span className="aic-count">{items.length}</span></h3>
      {items.length ? <ul>{items.slice(0, 6).map((j) => <li key={j.id}><button type="button" className="aic-link" onClick={() => onPick(j)}>{render(j)}</button></li>)}{items.length > 6 && <li className="aic-muted">ועוד {items.length - 6}</li>}</ul> : <p className="aic-muted">{empty}</p>}
    </div>
  )
}

function Alerts({ alerts, byId, onManage }) {
  const [all, setAll] = useState(false)
  const list = all ? alerts : alerts.slice(0, 5)
  return (
    <section className="aic-card">
      <div className="aic-card__head"><h2>התראות</h2><span className="aic-muted">{alerts.length} פעילות</span></div>
      <ul className="aic-alerts">
        {list.map((a, i) => (
          <li key={i} className={`aic-alert aic-alert--${a.level}`}>
            <span>{a.text}</span>
            {a.job && byId[a.job] && <button type="button" className="aic-btn aic-btn--small" onClick={() => onManage(byId[a.job])}>ניהול</button>}
          </li>
        ))}
      </ul>
      {alerts.length > 5 && <button type="button" className="aic-link" onClick={() => setAll(!all)}>{all ? 'פחות' : `כל ${alerts.length} ההתראות`}</button>}
    </section>
  )
}

/* ---------------- chart: 30 days ---------------- */
function Chart({ usage }) {
  const [metric, setMetric] = useState('tokens')
  const [hover, setHover] = useState(null)
  const pts = usage.days.map((d) => ({ d, v: usage.total.byDay[d] || null }))
  const val = (p) => (p.v ? (metric === 'cost' ? p.v.cost : metric === 'sub' ? p.v.sub : metric === 'tokens' ? p.v.tokens : p.v.calls) : 0)
  const max = Math.max(...pts.map(val), 0) || 1
  const fmt = (v) => (metric === 'cost' || metric === 'sub' ? fmtUsd(v) : fmtInt(v))
  const W = 720, H = 180, bw = W / pts.length
  return (
    <section className="aic-card">
      <div className="aic-card__head">
        <h2>צריכה ב-30 הימים האחרונים</h2>
        <div className="aic-seg aic-seg--small">
          {[['tokens', 'טוקנים'], ['sub', 'שווי במנוי Claude'], ['cost', 'נמדד על API'], ['calls', 'קריאות']].map(([k, l]) => <button key={k} className={metric === k ? 'is-on' : ''} onClick={() => setMetric(k)}>{l}</button>)}
        </div>
      </div>
      <div className="aic-chart">
        <svg viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label={`גרף ${metric} יומי`} preserveAspectRatio="none">
          {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={H - H * f} y2={H - H * f} className="aic-chart__grid" />)}
          {pts.map((p, i) => {
            const h = (val(p) / max) * (H - 6)
            return (
              <g key={p.d} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={W - (i + 1) * bw} y={0} width={bw} height={H} fill="transparent" />
                <rect x={W - (i + 1) * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={Math.max(h, p.v ? 1 : 0)} rx="2" className={`aic-chart__bar ${hover === i ? 'is-on' : ''} ${i === pts.length - 1 ? 'is-today' : ''}`} />
              </g>
            )
          })}
          {[0, 7, 14, 21, 29].map((i) => <text key={i} x={W - (i + 0.5) * bw} y={H + 16} className="aic-chart__x" textAnchor="middle">{pts[i].d.slice(8, 10)}.{pts[i].d.slice(5, 7)}</text>)}
        </svg>
        <div className="aic-chart__tip" aria-live="polite">
          {hover != null ? <><b>{pts[hover].d.split('-').reverse().join('.')}</b> · {fmt(val(pts[hover]))}{pts[hover].v?.errors ? ` · ${pts[hover].v.errors} שגיאות` : ''}</> : <>שיא: {fmt(max === 1 && !pts.some(val) ? 0 : max)} ביום · מעבר עכבר על עמודה לפרטים</>}
        </div>
      </div>
    </section>
  )
}

/* ---------------- the main table ---------------- */
function JobsTable({ data, onManage, period, setPeriod }) {
  const { jobs, usage } = data
  const silent = silentSystems(jobs, usage)
  const [idle, setIdle] = useState(false)   // also the jobs with no use in 30 days
  const [q, setQ] = useState('')
  const [f, setF] = useState({ system: '', project: '', provider: '', model: '', status: '', type: '', heavy: false })
  const [sort, setSort] = useState({ by: 'cost', dir: -1 })
  const [all, setAll] = useState(false)
  const opts = (k) => [...new Set(jobs.map((j) => j[k]).filter(Boolean))].sort()
  const filtering = !!q.trim() || Object.values(f).some(Boolean)
  const rows = useMemo(() => {
    const u = (j) => usage.jobs[j.id]?.[period]
    const metric = (j) => {
      const x = u(j)
      if (sort.by === 'cost') return costOfPeriod(x, isSub(j))
      if (sort.by === 'tokens') return x?.tokens || 0
      if (sort.by === 'calls') return x?.calls || 0
      if (sort.by === 'last') return j.last_run_at ? new Date(j.last_run_at).getTime() : 0
      return 0
    }
    const costs = jobs.map((j) => costOfPeriod(u(j), isSub(j))).sort((a, b) => b - a)
    const heavyLine = costs[Math.max(0, Math.floor(costs.length * 0.2) - 1)] || 0
    const ql = q.trim().toLowerCase()
    return jobs.filter((j) => {
      if (ql && !`${j.id} ${j.name} ${j.project} ${j.model || ''}`.toLowerCase().includes(ql)) return false
      if (f.system && j.system !== f.system) return false
      if (f.project && j.project !== f.project) return false
      if (f.provider && j.provider !== f.provider) return false
      if (f.model && !String(j.model || '').includes(f.model)) return false
      if (f.status === 'active' && j.status !== 'active') return false
      if (f.status === 'inactive' && j.status === 'active') return false
      if (f.type === 'agents' && j.kind !== 'agent') return false
      if (f.type === 'auto' && !AUTO_KINDS.has(j.kind) && j.kind !== 'webhook') return false
      if (f.type === 'scheduled' && !j.trigger_schedule) return false
      if (f.type === 'ondemand' && j.kind !== 'on_demand') return false
      if (!idle && !filtering && !usage.jobs[j.id]?.last30.calls && !(costOfPeriod(usage.jobs[j.id]?.last30) > 0) && j.status !== 'unassigned') return false
      if (f.heavy && !(costOfPeriod(u(j), isSub(j)) >= heavyLine && heavyLine > 0)) return false
      return true
    }).sort((a, b) => (sort.by === 'name' ? a.name.localeCompare(b.name, 'he') * -sort.dir : (metric(a) - metric(b)) * sort.dir))
  }, [jobs, usage, period, q, f, sort, idle, filtering])
  const maxCost = Math.max(...rows.map((j) => usage.jobs[j.id]?.[period]?.cost || 0), 0.0001)   // the bars compare money paid only
  const groups = useMemo(() => {
    const g = new Map()
    for (const j of rows) { if (!g.has(j.system)) g.set(j.system, []); g.get(j.system).push(j) }
    return [...g.entries()]
  }, [rows])
  const sortBtn = (k, label) => <button type="button" className="aic-th" onClick={() => setSort({ by: k, dir: sort.by === k ? -sort.dir : -1 })}>{label}{sort.by === k ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}</button>
  const th = (k, label) => <th aria-sort={sort.by === k ? (sort.dir < 0 ? 'descending' : 'ascending') : 'none'}>{sortBtn(k, label)}</th>
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const hidden = !filtering && !idle ? jobs.length - rows.length : 0
  const cols = all ? PERIODS : PERIODS.filter((p) => p.id === period)

  return (
    <section className="aic-card aic-jobs">
      <div className="aic-card__head">
        <h2>כל הפעולות <span className="aic-count">{rows.length}</span></h2>
        <div className="aic-head-tools">
          <div className="aic-seg aic-seg--small" role="group" aria-label="תקופה">{PERIODS.map((p) => <button key={p.id} className={period === p.id && !all ? 'is-on' : ''} onClick={() => { setPeriod(p.id); setAll(false) }}>{p.label}</button>)}<button className={all ? 'is-on' : ''} onClick={() => setAll(!all)}>הכול</button></div>
        </div>
      </div>
      <div className="aic-filters">
        <input type="search" placeholder="חיפוש: שם, מזהה, מודל…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש" />
        <select value={f.system} onChange={set('system')} aria-label="מערכת"><option value="">כל המערכות</option>{opts('system').map((x) => <option key={x}>{x}</option>)}</select>
        <select value={f.project} onChange={set('project')} aria-label="פרויקט"><option value="">כל הפרויקטים</option>{opts('project').map((x) => <option key={x}>{x}</option>)}</select>
        <select value={f.provider} onChange={set('provider')} aria-label="ספק"><option value="">כל הספקים</option>{opts('provider').map((x) => <option key={x} value={x}>{PROVIDER[x] || x}</option>)}</select>
        <select value={f.model} onChange={set('model')} aria-label="מודל"><option value="">כל המודלים</option>{['opus', 'sonnet', 'haiku', 'gpt-image', 'dall-e', 'whisper', 'sora', 'veo', 'gemini'].map((x) => <option key={x}>{x}</option>)}</select>
        <select value={f.status} onChange={set('status')} aria-label="סטטוס"><option value="">פעילות ולא פעילות</option><option value="active">פעילות</option><option value="inactive">לא פעילות</option></select>
        <select value={f.type} onChange={set('type')} aria-label="סוג"><option value="">כל הסוגים</option><option value="agents">Agents</option><option value="auto">אוטומטיות</option><option value="scheduled">מתוזמנות</option><option value="ondemand">לפי דרישה</option></select>
        <label className="aic-check"><input type="checkbox" checked={f.heavy} onChange={set('heavy')} /> צריכה גבוהה בלבד</label>
      </div>
      <div className="aic-table-wrap">
        <table className="aic-table">
          <thead>
            <tr>
              {th('name', 'פעולה')}
              <th>ספק</th>
              <th>המודל היום</th>
              <th>מודל מומלץ</th>
              <th>סטטוס</th>
              {cols.map((p) => <th key={p.id} colSpan={3} className="aic-th-group">{p.label}</th>)}
              <th>יעילות</th>
              <th>תדירות</th>
              {th('last', 'הפעלה אחרונה')}
              <th>הבאה</th>
              <th><span className="aic-sr">ניהול</span></th>
            </tr>
            <tr className="aic-subhead">
              <th /><th /><th /><th /><th />
              {cols.map((p) => [<th key={p.id + 'c'}>{sortBtn('calls', 'קריאות')}</th>, <th key={p.id + 't'}>{sortBtn('tokens', 'טוקנים')}</th>, <th key={p.id + '$'}>{sortBtn('cost', 'עלות')}</th>])}
              <th /><th /><th /><th /><th />
            </tr>
          </thead>
          <tbody>
            {groups.map(([system, list]) => {
              const sum = list.reduce((s, j) => { const x = usage.jobs[j.id]?.[period]; return { calls: s.calls + (x?.calls || 0), tokens: s.tokens + (x?.tokens || 0), cost: s.cost + (x?.cost || 0), sub: s.sub + (x?.sub || 0) } }, { calls: 0, tokens: 0, cost: 0, sub: 0 })
              return [
                <tr key={system} className="aic-group"><td colSpan={5 + cols.length * 3 + 5}><b>{system}</b> <span className="aic-muted">{list.length} פעולות · {PERIODS.find((p) => p.id === period).label}: <b className="aic-paid">נמדד {fmtUsd(sum.cost)}</b> · {fmtInt(sum.calls)} קריאות · {fmtInt(sum.tokens)} טוקנים{sum.sub > 0 ? ` · שווי במנוי ${fmtUsd(sum.sub)} (לא משולם)` : ''}</span></td></tr>,
                ...list.map((j) => <JobRow key={j.id} j={j} usage={usage.jobs[j.id]} cols={cols} maxCost={maxCost} period={period} silent={silent.includes(j.system)} onManage={onManage} />),
              ]
            })}
            {!rows.length && <tr><td colSpan={20} className="aic-empty">אין פעולות שמתאימות לסינון</td></tr>}
          </tbody>
        </table>
      </div>
      {!filtering && (idle || hidden > 0) && <button type="button" className="aic-link aic-cons__more" onClick={() => setIdle(!idle)}>{idle ? 'להסתיר פעולות בלי צריכה' : `להציג גם ${hidden} פעולות בלי צריכה שנמדדה ב-30 יום`}</button>}
      <p className="aic-legend"><Basis k="list_price" /> עלות מחושבת מהטוקנים שנמדדו ומהמחירון ({PRICE_AS_OF}) · <b>במנוי</b>: Claude Code רץ על המנוי. "שווי" הוא כמה זה היה עולה לפי מחירון ה-API, ולא נספר בתשלום · "—" = נתון חסר, לא אפס</p>
    </section>
  )
}

function JobRow({ j, usage: u, cols, maxCost, period, silent, onManage }) {
  const sub = isSub(j)
  const eff = efficiency(j)
  const adv = modelAdvice(j, u)
  const cad = cleanCadence(j.cadence)
  const next = nextRun(j)
  return (
    <tr className={`aic-row ${j.status !== 'active' ? 'is-off' : ''}`}>
      <td className="aic-name">
        <button type="button" className="aic-name__btn" onClick={() => onManage(j)}>{j.name}</button>
        <span className="aic-name__meta"><span className="aic-mono">{j.id}</span> · {j.project}{j.critical ? ' · קריטי' : ''}</span>
        {j.monitored !== 'yes' && <MonBadge m={j.monitored} gap={j.gap} />}
      </td>
      <td><span className="aic-prov">{PROVIDER[j.provider] || j.provider || '—'}</span></td>
      <td><ModelNow adv={adv} /></td>
      <td className="aic-tocell"><ModelTo adv={adv} /></td>
      <td><span className={`aic-status aic-status--${STATUS[j.status]?.tone}`}>{STATUS[j.status]?.label || j.status}</span></td>
      {cols.map((p) => {
        const x = u?.[p.id]
        const cost = costOfPeriod(x, sub)
        return [
          <td key={p.id + 'c'} className="aic-num">{x ? known(x.calls, x.callsUnknown) : j.monitored === 'no' || silent ? '—' : '0'}</td>,
          <td key={p.id + 't'} className="aic-num">{x ? known(x.tokens, x.tokensUnknown) : j.monitored === 'yes' && !silent ? '0' : '—'}</td>,
          <td key={p.id + '$'} className="aic-num aic-cost">
            {p.id === period && !sub && <span className="aic-heat" style={{ inlineSize: `${Math.min(100, (cost / maxCost) * 100)}%` }} aria-hidden="true" />}
            {sub
              ? <span className="aic-subcell">במנוי{x?.sub > 0 && <small title="כמה זה היה עולה לפי מחירון ה-API. לא משולם: משלמים את המנוי">שווי <bdi dir="ltr">{fmtUsd(x.sub)}</bdi></small>}</span>
              : <span>{x ? (cost || !(x.costUnknown) ? fmtUsd(cost) : '—') : j.monitored === 'no' || silent ? '—' : '$0'}{x?.costUnknown > 0 && cost > 0 ? '+' : ''}</span>}
          </td>,
        ]
      })}
      <td className="aic-num" title={eff == null ? 'אין נתוני תוצאה להפעלות של הפעולה הזו' : `${j.runs.withEffect30} מתוך ${j.runs.effect30} הפעלות הובילו לתוצאה`}>{eff == null ? '—' : <span className={`aic-eff ${eff < 25 ? 'is-low' : eff < 60 ? 'is-mid' : 'is-high'}`}>{eff}%</span>}</td>
      <td className="aic-freq">
        <span>{j.live_schedule ? cronHuman(j.live_schedule) : j.trigger_schedule ? cronHuman(j.trigger_schedule) : KIND[j.kind] || '—'}{j.live_active === false ? ' (כבוי)' : ''}</span>
        {cad.mode !== 'trigger' && <span className="aic-freq__cad">מוגבל: {cadenceHuman(cad)}</span>}
      </td>
      <td title={fmtTime(j.last_run_at)}>{j.last_run_at ? ago(j.last_run_at) : '—'}{j.last_skip_at && (!j.last_run_at || j.last_skip_at > j.last_run_at) ? <span className="aic-skip" title={j.last_skip_reason}>דולג</span> : null}</td>
      <td title={fmtTime(next)}>{next ? `בעוד ${until(next)}` : '—'}</td>
      <td><button type="button" className="aic-btn aic-btn--small" onClick={() => onManage(j)} aria-label={`ניהול ${j.name}`}>ניהול</button></td>
    </tr>
  )
}

/* ---------------- the management window ---------------- */
const PRESETS = [
  { label: 'כמו שנבנה', c: { mode: 'trigger' } },
  { label: 'כל 15 דקות', c: { mode: 'every', hours: 0.25 } },
  { label: 'כל שעה', c: { mode: 'every', hours: 1 } },
  { label: 'כל 3 שעות', c: { mode: 'every', hours: 3 } },
  { label: 'פעם ביום', c: { mode: 'daily', hour: 7 } },
  { label: 'פעמיים בשבוע', c: { mode: 'weekly', days: [0, 3], hour: 7 } },
  { label: 'פעם בשבוע', c: { mode: 'weekly', days: [0], hour: 7 } },
  { label: 'פעם בחודש', c: { mode: 'monthly', dom: 1, hour: 7 } },
]

function JobModal({ job, preset, data, onClose, onSaved }) {
  const j = job
  const u = data.usage.jobs[j.id]
  const sub = isSub(j)
  const [tab, setTab] = useState(preset?.tab || (j.status === 'unassigned' ? 'assign' : 'run'))
  const [status, setStatus] = useState(preset?.patch?.status || (j.status === 'unassigned' ? 'active' : j.status))
  const [cad, setCad] = useState(cleanCadence(preset?.patch?.cadence || j.cadence))
  const [q, setQ] = useState({ quota_calls_day: j.quota_calls_day ?? '', quota_tokens_day: j.quota_tokens_day ?? '', budget_usd_month: j.budget_usd_month ?? '', alert_factor: j.alert_factor ?? 2, run_condition: j.run_condition || '', critical: !!j.critical })
  const [assign, setAssign] = useState({ system: j.system === 'לא משויך' ? '' : j.system, project: j.project === 'לא משויך' ? '' : j.project, name: j.name, newProject: '' })
  const [note, setNote] = useState(preset?.note || '')
  const [busy, setBusy] = useState(false)
  const [ackCritical, setAckCritical] = useState(false)
  const dlg = useRef(null)
  useEffect(() => { dlg.current?.showModal?.(); const esc = (e) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc) }, [onClose])

  const cost30 = u ? (sub ? u.last30.sub : u.last30.cost) : null
  const runs30 = j.runs?.ran30 || 0
  const proj = projectChange({ cost30, runs30, cadenceNow: j.cadence, cadenceNext: cad, triggerSchedule: j.live_schedule || j.trigger_schedule, statusNext: status === 'active' || status === 'system' ? 'active' : 'paused' })
  const changed = {
    status: status !== j.status && !(j.status === 'unassigned' && tab !== 'assign'),
    cadence: JSON.stringify(cleanCadence(j.cadence)) !== JSON.stringify(cad),
  }
  const patch = {}
  if (changed.status) patch.status = status
  if (changed.cadence) patch.cadence = cad
  for (const k of ['quota_calls_day', 'quota_tokens_day', 'budget_usd_month', 'alert_factor', 'run_condition', 'critical']) if (String(q[k] ?? '') !== String(j[k] ?? (k === 'alert_factor' ? 2 : k === 'critical' ? false : ''))) patch[k] = q[k] === '' ? null : q[k]
  if (tab === 'assign' || j.status === 'unassigned') {
    const project = assign.newProject.trim() || assign.project
    if (status === 'system') { patch.status = 'system'; patch.project = project || 'מערכת'; patch.system = assign.system || 'מערכת' }
    else if (project || assign.system) { if (project) patch.project = project; if (assign.system) patch.system = assign.system; if (j.status === 'unassigned') patch.status = 'active' }
    if (assign.name && assign.name !== j.name) patch.name = assign.name
  }
  const dirty = Object.keys(patch).length > 0
  // turning a critical job off takes an explicit tick (the server refuses it without one)
  const needsAck = j.critical && changed.status && (status === 'paused' || status === 'stopped')

  const save = async () => {
    setBusy(true)
    try {
      const r = await api('update-job', { id: j.id, patch, note, ...(needsAck ? { confirm_critical: true } : {}) })
      toast.success(`נשמר: ${j.name}${r.applied?.length ? ' · ' + r.applied.join(' · ') : ''}`)
      onSaved()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const approveToday = async () => {
    const end = new Date(); end.setHours(23, 59, 0, 0)
    setBusy(true)
    try { await api('update-job', { id: j.id, patch: { approved_until: end.toISOString() }, note: 'אישור הפעלות נוספות עד סוף היום' }); toast.success('אושר עד סוף היום'); onSaved() } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const projects = [...new Set(data.jobs.map((x) => x.project).filter((x) => x && x !== 'לא משויך'))].sort()
  const systems = [...new Set([...Object.values(SYSTEMS), ...data.jobs.map((x) => x.system)].filter((x) => x && x !== 'לא משויך'))]
  const auto = AUTO_KINDS.has(j.kind) || !!j.trigger_schedule

  return (
    <dialog ref={dlg} className="aic-modal" aria-labelledby="aic-modal-title" onClick={(e) => { if (e.target === dlg.current) onClose() }}>
      <div className="aic-modal__box">
        <header className="aic-modal__head">
          <div>
            <h2 id="aic-modal-title">{j.name}</h2>
            <p className="aic-muted"><span className="aic-mono">{j.id}</span> · {j.system} · {j.project} · {PROVIDER[j.provider] || j.provider || '—'} {j.model ? <>· <bdi dir="ltr">{j.model}</bdi></> : ''}</p>
          </div>
          <button type="button" className="aic-x" onClick={onClose} aria-label="סגירה">×</button>
        </header>

        <div className="aic-modal__stats">
          <Stat label="היום" u={u?.today} sub={sub} />
          <Stat label="השבוע" u={u?.week} sub={sub} />
          <Stat label="החודש" u={u?.month} sub={sub} />
          <div className="aic-stat"><span>הפעלות ב-30 יום</span><b>{j.runs ? fmtInt(j.runs.ran30) : '—'}</b><small>{j.runs?.skipped30 ? `${j.runs.skipped30} דולגו` : ' '}</small></div>
        </div>
        {j.description && <p className="aic-desc">{j.description}</p>}
        <p className="aic-control"><b>איך השליטה עובדת כאן:</b> {j.control?.text}</p>

        <nav className="aic-seg aic-seg--small" role="tablist">
          {[['run', 'הפעלה'], ...(auto ? [['freq', 'תדירות']] : []), ['limits', 'מכסות ותקציב'], ['assign', 'שיוך']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </nav>

        {tab === 'run' && (
          <div className="aic-pane">
            <div className="aic-choice">
              {[['active', 'להפעיל', 'רץ כרגיל'], ['paused', 'להשהות', 'עד החלטה חדשה. ההגדרות נשמרות'], ['stopped', 'לעצור לחלוטין', 'לא ירוץ עד שמפעילים מחדש']].map(([k, l, d]) => (
                <label key={k} className={`aic-opt ${status === k ? 'is-on' : ''}`}><input type="radio" name="st" checked={status === k} onChange={() => setStatus(k)} /><b>{l}</b><small>{d}</small></label>
              ))}
            </div>
            {j.critical && status !== 'active' && <p className="aic-warn">זו פעולה קריטית (קליטת חשבוניות/מסמכים). השהיה תעכב את העבודה עד שמפעילים אותה מחדש.</p>}
            {needsAck && <label className="aic-check"><input type="checkbox" checked={ackCritical} onChange={(e) => setAckCritical(e.target.checked)} /> הבנתי: הפעולה הקריטית לא תרוץ עד שאפעיל אותה מחדש</label>}
            {!auto && status !== 'active' && <p className="aic-warn">פעולה שמופעלת ע״י אדם: ההשהיה נרשמת ומסומנת, אבל הכפתור במסך המקורי ימשיך לעבוד. כדי לחסום בפועל, הגדירו מכסה יומית 0.</p>}
            {j.approved_until !== undefined && data.settings?.budget?.policy === 'approve' && <button type="button" className="aic-btn" onClick={approveToday} disabled={busy}>לאשר הפעלות נוספות עד סוף היום</button>}
          </div>
        )}

        {tab === 'freq' && (
          <div className="aic-pane">
            <p className="aic-muted">המתזמן האמיתי: {j.trigger_schedule ? cronHuman(j.live_schedule || j.trigger_schedule) : '—'} ({{ pg_cron: 'pg_cron במסד הנתונים', vercel_cron: 'Vercel Cron', github_actions: 'GitHub Actions', claude_scheduled: 'משימה באפליקציית Claude', windows_task: 'מתזמן המשימות של Windows', webhook: 'Webhook', on_demand: 'לפי דרישה' }[j.trigger] || j.trigger})</p>
            <div className="aic-presets">{PRESETS.map((p) => <button key={p.label} type="button" className={JSON.stringify(cleanCadence(p.c)) === JSON.stringify(cad) ? 'is-on' : ''} onClick={() => setCad(cleanCadence(p.c))}>{p.label}</button>)}</div>
            <CadenceEditor cad={cad} onChange={setCad} />
          </div>
        )}

        {tab === 'limits' && (
          <div className="aic-pane aic-grid2">
            <Field label="מכסת קריאות API ליום" hint="ריק = בלי מכסה"><input type="number" min="0" value={q.quota_calls_day} onChange={(e) => setQ({ ...q, quota_calls_day: e.target.value })} /></Field>
            <Field label="מכסת טוקנים ליום" hint="ריק = בלי מכסה"><input type="number" min="0" step="1000" value={q.quota_tokens_day} onChange={(e) => setQ({ ...q, quota_tokens_day: e.target.value })} /></Field>
            <Field label="תקציב חודשי מקסימלי ($)" hint="התראה ב-70%, 85%, 100%"><input type="number" min="0" step="0.5" value={q.budget_usd_month} onChange={(e) => setQ({ ...q, budget_usd_month: e.target.value })} /></Field>
            <Field label="התראה כשהצריכה היומית גבוהה פי" hint="מהממוצע היומי שלה"><input type="number" min="1.1" step="0.1" value={q.alert_factor} onChange={(e) => setQ({ ...q, alert_factor: e.target.value })} /></Field>
            <Field label="להריץ רק כש…" hint="תנאי בשפה חופשית, מוצג בכרטיס ובדוחות"><input type="text" maxLength={120} value={q.run_condition} onChange={(e) => setQ({ ...q, run_condition: e.target.value })} placeholder="למשל: יש מייל חדש מספק" /></Field>
            <label className="aic-check"><input type="checkbox" checked={q.critical} onChange={(e) => setQ({ ...q, critical: e.target.checked })} /> פעולה קריטית (לעולם לא נעצרת אוטומטית בגלל תקציב)</label>
          </div>
        )}

        {tab === 'assign' && (
          <div className="aic-pane aic-grid2">
            <Field label="מערכת"><select value={assign.system} onChange={(e) => setAssign({ ...assign, system: e.target.value })}><option value="">—</option>{systems.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="פרויקט קיים"><select value={assign.project} onChange={(e) => setAssign({ ...assign, project: e.target.value, newProject: '' })}><option value="">—</option>{projects.map((p) => <option key={p}>{p}</option>)}</select></Field>
            <Field label="או פרויקט חדש"><input type="text" maxLength={80} value={assign.newProject} onChange={(e) => setAssign({ ...assign, newProject: e.target.value })} /></Field>
            <Field label="שם הפעולה"><input type="text" maxLength={120} value={assign.name} onChange={(e) => setAssign({ ...assign, name: e.target.value })} /></Field>
            <label className="aic-check"><input type="checkbox" checked={status === 'system'} onChange={(e) => setStatus(e.target.checked ? 'system' : 'active')} /> לסמן כפעולה מערכתית</label>
          </div>
        )}

        <section className="aic-preview" aria-live="polite">
          <h3>לפני האישור</h3>
          <dl>
            <div><dt>תדירות נוכחית</dt><dd>{j.status !== 'active' ? STATUS[j.status]?.label : cadenceHuman(j.cadence)}{proj.runsNow != null && j.status === 'active' ? ` · עד ${fmtInt(proj.runsNow)} הפעלות בחודש` : ''}</dd></div>
            <div><dt>תדירות חדשה</dt><dd>{status !== 'active' && status !== 'system' ? STATUS[status]?.label : cadenceHuman(cad)}{proj.runsNext != null && (status === 'active') ? ` · עד ${fmtInt(proj.runsNext)} הפעלות בחודש` : ''}</dd></div>
            <div><dt>צריכה חודשית נוכחית</dt><dd>{cost30 != null ? fmtUsd(cost30) : '—'} {sub ? <Basis k="subscription" /> : <Basis k="list_price" />}<small> (30 הימים האחרונים, {fmtInt(runs30)} הפעלות)</small></dd></div>
            <div><dt>צריכה צפויה אחרי השינוי</dt><dd>{proj.next != null ? fmtUsd(proj.next) : 'אין מספיק נתונים'} <Basis k="estimate" /></dd></div>
            <div><dt>חיסכון חודשי משוער</dt><dd className="aic-save">{proj.saving != null ? fmtUsd(proj.saving) : '—'}{sub && proj.saving ? ' (טוקנים מהמנוי)' : ''}</dd></div>
            <div><dt>השפעה אפשרית</dt><dd>{impact(j, status, cad)}</dd></div>
          </dl>
          <label className="aic-note">הערה ליומן השינויים (לא חובה)<input type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        </section>

        <footer className="aic-modal__foot">
          <button type="button" className="aic-btn aic-btn--ghost" onClick={onClose}>ביטול</button>
          <button type="button" className="aic-btn aic-btn--primary" onClick={save} disabled={!dirty || busy || (needsAck && !ackCritical)}>{busy ? 'שומר…' : 'אישור השינוי'}</button>
        </footer>
      </div>
    </dialog>
  )
}
function impact(j, status, cad) {
  if (status === 'stopped' || status === 'paused') return j.critical ? 'הפעולה הקריטית לא תרוץ: מסמכים חדשים יחכו עד ההפעלה מחדש.' : 'הפעולה לא תרוץ. שום דבר אחר לא מושפע.'
  const c = cleanCadence(cad)
  if (c.mode === 'trigger') return 'כמו היום.'
  const runs = runsPerMonth(c, j.live_schedule || j.trigger_schedule)
  return `פחות הפעלות (${runs ?? '?'} בחודש). פריטים חדשים יטופלו בהפעלה הבאה ולא מיד${j.critical ? '. זו פעולה קריטית: מומלץ לא לרדת מתחת לפעם בשעה' : ''}.`
}
function Stat({ label, u, sub }) {
  return <div className="aic-stat"><span>{label}</span><b>{u ? fmtUsd(sub ? u.sub : u.cost) : '—'}</b><small>{u ? `${known(u.calls, u.callsUnknown)} קריאות · ${known(u.tokens, u.tokensUnknown)} טוקנים` : 'אין נתונים'}</small></div>
}
function Field({ label, hint, children }) {
  return <label className="aic-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
function CadenceEditor({ cad, onChange }) {
  const set = (o) => onChange(cleanCadence({ ...cad, ...o }))
  const toggleDay = (d) => set({ days: cad.days?.includes(d) ? cad.days.filter((x) => x !== d) : [...(cad.days || []), d] })
  return (
    <div className="aic-cad">
      <label className="aic-field"><span>סוג</span>
        <select value={cad.mode} onChange={(e) => onChange(cleanCadence({ mode: e.target.value, hour: cad.hour ?? 7, days: cad.days, hours: cad.mode === 'custom' ? cad.hours : undefined }))}>
          <option value="trigger">כמו שנבנה</option><option value="every">כל X שעות</option><option value="daily">יומי</option><option value="weekly">שבועי (ימים נבחרים)</option><option value="monthly">חודשי</option><option value="custom">ימים ושעות ספציפיים</option>
        </select>
      </label>
      {cad.mode === 'every' && <label className="aic-field"><span>כל כמה שעות</span><input type="number" min="0.25" step="0.25" value={cad.hours} onChange={(e) => set({ hours: e.target.value })} /></label>}
      {['daily', 'weekly', 'monthly'].includes(cad.mode) && <label className="aic-field"><span>משעה (שעון ישראל)</span><input type="number" min="0" max="23" value={cad.hour} onChange={(e) => set({ hour: e.target.value })} /></label>}
      {cad.mode === 'monthly' && <label className="aic-field"><span>ביום בחודש</span><input type="number" min="1" max="28" value={cad.dom} onChange={(e) => set({ dom: e.target.value })} /></label>}
      {['weekly', 'custom'].includes(cad.mode) && <div className="aic-days" role="group" aria-label="ימים">{DAY_NAMES.map((n, d) => <button key={d} type="button" aria-pressed={cad.days?.includes(d)} className={cad.days?.includes(d) ? 'is-on' : ''} onClick={() => toggleDay(d)}>{n}</button>)}</div>}
      {cad.mode === 'custom' && <label className="aic-field"><span>שעות (מופרדות בפסיק)</span><input type="text" defaultValue={(cad.hours || []).join(', ')} onBlur={(e) => set({ hours: e.target.value.split(/[,\s]+/).filter(Boolean).map(Number) })} /></label>}
      <p className="aic-muted">{cadenceHuman(cad)}</p>
    </div>
  )
}

/* ---------------- recommendations ---------------- */
const REC_TYPE = { frequency: 'שינוי תדירות', duplicate: 'קריאות כפולות', cache: 'Caching', model: 'מודל חסכוני', context: 'קיצור Prompt / Context', batch: 'Batch', stop: 'הפסקה' }
function Recommendations({ data, onManage }) {
  const { recommendations: recs, jobs } = data
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]))
  const [type, setType] = useState('')
  const list = recs.filter((r) => !type || r.type === type)
  return (
    <section className="aic-recs">
      <div className="aic-card aic-card--flat">
        <p>ההמלצות נבנות מכללים על הנתונים שנמדדו, בלי לנחש. כל המלצה מסומנת: <Basis k="measured" /> כשהיא מבוססת על ספירה בפועל, <Basis k="estimate" /> כשהחיסכון הוא הערכה. שום דבר לא משתנה בלי שתאשרו.</p>
        <div className="aic-seg aic-seg--small"><button className={!type ? 'is-on' : ''} onClick={() => setType('')}>הכול ({recs.length})</button>{Object.entries(REC_TYPE).map(([k, l]) => { const n = recs.filter((r) => r.type === k).length; return n ? <button key={k} className={type === k ? 'is-on' : ''} onClick={() => setType(k)}>{l} ({n})</button> : null })}</div>
      </div>
      {!list.length && <div className="aic-card aic-empty">אין כרגע המלצות. הן מופיעות כשיש מספיק נתונים (בדרך כלל אחרי כמה ימים של מדידה).</div>}
      {list.map((r) => {
        const j = byId[r.job]
        return (
          <article key={r.id} className="aic-card aic-rec">
            <header><span className="aic-tag aic-tag--info">{REC_TYPE[r.type]}</span><h3>{r.title}</h3><Basis k={r.confidence === 'measured' ? 'measured' : 'estimate'} /></header>
            <dl>
              <div><dt>הבעיה</dt><dd>{r.problem}</dd></div>
              <div><dt>ההצעה</dt><dd>{r.proposal}</dd></div>
              <div><dt>חיסכון בטוקנים</dt><dd>{r.saveTokens != null ? `${fmtInt(r.saveTokens)} בחודש` : '—'}</dd></div>
              <div><dt>חיסכון בכסף</dt><dd className="aic-save">{r.saveUsd != null ? `${fmtUsd(r.saveUsd)} בחודש` : '—'}{r.sub ? ' (שווה ערך במנוי)' : ''}</dd></div>
              <div><dt>סיכון / השפעה</dt><dd>{r.risk}</dd></div>
              <div><dt>מבוסס על</dt><dd className="aic-muted">{r.basis}</dd></div>
            </dl>
            <footer>
              {j && (r.action.kind === 'cadence' || r.action.kind === 'status')
                ? <button type="button" className="aic-btn aic-btn--primary" onClick={() => onManage(j, { tab: r.action.kind === 'cadence' ? 'freq' : 'run', patch: r.action.kind === 'cadence' ? { cadence: r.action.cadence } : { status: r.action.status }, note: `לפי המלצה: ${r.title}` })}>לבצע את השינוי…</button>
                : <span className="aic-muted">דורש שינוי בקוד: {r.action.text}. אפשר לבקש מ-Claude Code לבצע.</span>}
            </footer>
          </article>
        )
      })}
    </section>
  )
}

/* ---------------- activity log ---------------- */
function ActivityLog({ jobs }) {
  const [f, setF] = useState({ from: '', to: '', job: '', provider: '', status: '', q: '' })
  const [page, setPage] = useState(0)
  const [res, setRes] = useState({ rows: [], more: false })
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(null)
  const byId = Object.fromEntries(jobs.map((j) => [j.id, j]))
  const run = useCallback(async (p = 0) => {
    setBusy(true)
    try { setRes(await api('log', { ...f, page: p })); setPage(p) } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }, [f])
  useEffect(() => { const t = setTimeout(() => run(0), 250); return () => clearTimeout(t) }, [run])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <section className="aic-card">
      <div className="aic-filters">
        <label className="aic-field aic-field--inline"><span>מתאריך</span><input type="date" value={f.from} onChange={set('from')} /></label>
        <label className="aic-field aic-field--inline"><span>עד</span><input type="date" value={f.to} onChange={set('to')} /></label>
        <select value={f.job} onChange={set('job')} aria-label="פעולה"><option value="">כל הפעולות</option><option value="__unassigned__">לא משויך</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}</select>
        <select value={f.provider} onChange={set('provider')} aria-label="ספק"><option value="">כל הספקים</option>{Object.entries(PROVIDER).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={f.status} onChange={set('status')} aria-label="סטטוס"><option value="">כל הסטטוסים</option><option value="ok">הצליח</option><option value="error">נכשל</option></select>
        <input type="search" placeholder="חיפוש: מודל, סיבה, מזהה ביצוע" value={f.q} onChange={set('q')} aria-label="חיפוש" />
      </div>
      <div className="aic-table-wrap">
        <table className="aic-table aic-log">
          <thead><tr><th>זמן</th><th>פרויקט</th><th>פעולה</th><th>ספק</th><th>מודל</th><th>Input</th><th>Output</th><th>Cache</th><th>עלות</th><th>משך</th><th>סטטוס</th><th>מקור</th></tr></thead>
          <tbody>
            {res.rows.map((r) => {
              const j = byId[r.job_id]
              return [
                <tr key={r.id} className="aic-row aic-clickable" onClick={() => setOpen(open === r.id ? null : r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(open === r.id ? null : r.id) }}>
                  <td>{fmtTime(r.at)}</td><td>{j?.project || 'לא משויך'}</td><td>{j?.name || r.job_id || '—'}{r.feature ? <span className="aic-model">{r.feature}</span> : null}</td>
                  <td>{PROVIDER[r.provider] || r.provider}</td><td className="aic-mono">{r.model || '—'}</td>
                  <td className="aic-num">{r.in_tokens != null ? fmtInt(r.in_tokens) : r.units != null ? `${+Number(r.units).toFixed(2)} ${r.unit || ''}` : '—'}</td>
                  <td className="aic-num">{r.out_tokens != null ? fmtInt(r.out_tokens) : '—'}</td>
                  <td className="aic-num">{r.cache_read != null ? fmtInt((r.cache_read || 0) + (r.cache_write || 0)) : '—'}</td>
                  <td className="aic-num">{r.cost_usd != null ? fmtUsd(r.cost_usd) : '—'}{r.cost_basis === 'subscription' ? '*' : ''}</td>
                  <td className="aic-num">{r.duration_ms != null ? `${(r.duration_ms / 1000).toFixed(1)}ש׳` : '—'}</td>
                  <td><span className={`aic-status aic-status--${r.status === 'ok' ? 'ok' : 'bad'}`}>{r.status === 'ok' ? 'הצליח' : r.status === 'error' ? 'נכשל' : r.status}</span></td>
                  <td>{{ server: 'שרת', github: 'GitHub', afik: 'אפיק', collector: 'מחשב', backfill: 'היסטוריה' }[r.source] || r.source}</td>
                </tr>,
                open === r.id && <tr key={r.id + 'd'} className="aic-detail"><td colSpan={12}>
                  <dl className="aic-kv">
                    <div><dt>מזהה ביצוע</dt><dd className="aic-mono">{r.run_id || r.id}</dd></div>
                    <div><dt>מזהה פעולה</dt><dd className="aic-mono">{r.job_id || '—'}</dd></div>
                    <div><dt>סיבת ההפעלה</dt><dd>{r.reason || '—'}</dd></div>
                    <div><dt>בסיס העלות</dt><dd>{r.cost_basis ? <Basis k={r.cost_basis} /> : '—'}</dd></div>
                    <div><dt>קריאות ברשומה</dt><dd>{r.calls ?? '—'}</dd></div>
                    <div><dt>Hash של הבקשה</dt><dd className="aic-mono">{r.prompt_hash || '—'}</dd></div>
                    {r.error && <div><dt>שגיאה</dt><dd>{r.error}</dd></div>}
                    {r.meta && <div><dt>פרטים</dt><dd className="aic-mono">{JSON.stringify(r.meta)}</dd></div>}
                  </dl>
                </td></tr>,
              ]
            })}
            {!res.rows.length && <tr><td colSpan={12} className="aic-empty">{busy ? 'טוען…' : 'אין רשומות בטווח הזה'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="aic-pager">
        <button type="button" className="aic-btn aic-btn--ghost" disabled={page === 0 || busy} onClick={() => run(page - 1)}>הקודם</button>
        <span className="aic-muted">עמוד {page + 1}</span>
        <button type="button" className="aic-btn aic-btn--ghost" disabled={!res.more || busy} onClick={() => run(page + 1)}>הבא</button>
      </div>
    </section>
  )
}

/* ---------------- budget & alerts ---------------- */
function Budget({ data, onSaved }) {
  const s = data.settings || {}
  const [b, setB] = useState({ day_usd: '', week_usd: '', month_usd: '', policy: 'alert', ...(s.budget || {}) })
  const [a, setA] = useState({ spike_factor: 2, fail_streak: 3, calls_spike_factor: 3, ...(s.alerts || {}) })
  const projects = useMemo(() => {
    const m = {}
    for (const j of data.jobs) { const u = data.usage.jobs[j.id]; const p = m[j.project] || (m[j.project] = { cost: 0, jobs: 0 }); p.jobs++; p.cost += u?.month.cost || 0 }
    return Object.entries(m).sort((x, y) => y[1].cost - x[1].cost)
  }, [data])
  const [pb, setPb] = useState({ ...(s.project_budgets || {}) })
  const [fixed, setFixed] = useState(() => (s.fixed_costs || []).map((f) => ({ ...f, usd: f.usd ?? '' })))
  const projectNames = useMemo(() => [...new Set(data.jobs.map((j) => j.project).filter(Boolean))].sort(), [data.jobs])
  const setFx = (i, k, v) => setFixed(fixed.map((f, n) => (n === i ? { ...f, [k]: v } : f)))
  const [busy, setBusy] = useState(false)
  const t = data.usage.total
  const save = async () => {
    setBusy(true)
    try { await api('settings', { budget: b, alerts: a, projects: pb, fixed }); toast.success('ההגדרות נשמרו'); onSaved() } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const Bar = ({ spent, cap }) => {
    if (!(cap > 0)) return <span><bdi dir="ltr">{fmtUsd(spent)}</bdi> <span className="aic-muted">· אין תקציב</span></span>
    const pct = (spent / cap) * 100
    return <span className="aic-bud"><span className={`aic-bud__bar ${pct >= 100 ? 'is-bad' : pct >= 85 ? 'is-warn' : pct >= 70 ? 'is-mid' : ''}`} style={{ inlineSize: `${Math.min(100, pct)}%` }} /><span className="aic-bud__txt"><bdi dir="ltr">{fmtUsd(spent)}</bdi> מתוך <bdi dir="ltr">{fmtUsd(cap)}</bdi> · <bdi dir="ltr">{Math.round(pct)}%</bdi></span></span>
  }
  return (
    <section className="aic-budget">
      <div className="aic-card">
        <div className="aic-card__head"><h2>תקציב כולל</h2><span className="aic-muted">חיוב API בפועל; המנוי של Claude Code לא נספר כאן</span></div>
        <div className="aic-budrows">
          <div><span>יומי</span><Bar spent={t.today.cost} cap={+b.day_usd} /></div>
          <div><span>שבועי</span><Bar spent={t.week.cost} cap={+b.week_usd} /></div>
          <div><span>חודשי</span><Bar spent={t.month.cost} cap={+b.month_usd} /></div>
          <div><span>צפי לסוף החודש</span><b>{fmtUsd(data.forecast.month)}</b> <Basis k="estimate" /></div>
          <div><span>יתרה החודש</span><b>{+b.month_usd > 0 ? fmtUsd(Math.max(0, b.month_usd - t.month.cost)) : '—'}</b></div>
        </div>
        <div className="aic-grid3">
          <Field label="תקציב יומי ($)"><input type="number" min="0" step="0.5" value={b.day_usd ?? ''} onChange={(e) => setB({ ...b, day_usd: e.target.value })} /></Field>
          <Field label="תקציב שבועי ($)"><input type="number" min="0" step="1" value={b.week_usd ?? ''} onChange={(e) => setB({ ...b, week_usd: e.target.value })} /></Field>
          <Field label="תקציב חודשי ($)"><input type="number" min="0" step="1" value={b.month_usd ?? ''} onChange={(e) => setB({ ...b, month_usd: e.target.value })} /></Field>
        </div>
        <fieldset className="aic-policy">
          <legend>מה קורה כשעוברים תקציב</legend>
          {[['alert', 'התראה בלבד', 'שום דבר לא נעצר. מקבלים התראה ב-70%, 85% ו-100%'], ['approve', 'דרישת אישור להפעלות נוספות', 'פעולות אוטומטיות שאינן קריטיות ממתינות לאישור במסך הזה'], ['pause', 'השהיית משימות לא קריטיות', 'פעולות אוטומטיות שאינן קריטיות מושהות עד החודש הבא. אישור מראש של המדיניות הזו']].map(([k, l, d]) => (
            <label key={k} className={`aic-opt ${b.policy === k ? 'is-on' : ''}`}><input type="radio" name="policy" checked={b.policy === k} onChange={() => setB({ ...b, policy: k })} /><b>{l}</b><small>{d}</small></label>
          ))}
          <p className="aic-muted">פעולות קריטיות (קליטת חשבוניות, וואטסאפ) לא נעצרות בשום מדיניות.</p>
        </fieldset>
      </div>
      <div className="aic-card">
        <div className="aic-card__head"><h2>מנויים קבועים</h2><span className="aic-muted">כסף שמשלמים כל חודש בלי קשר לשימוש. נכנס ל"סך ההוצאה" יחד עם הפרויקט שבחרתם</span></div>
        <div className="aic-fixed">
          {fixed.map((f, i) => (
            <div key={i} className="aic-fixed__row">
              <input type="text" value={f.name || ''} onChange={(e) => setFx(i, 'name', e.target.value)} placeholder="שם (למשל מנוי Claude Max)" aria-label="שם המנוי" />
              <select value={f.project || ''} onChange={(e) => setFx(i, 'project', e.target.value)} aria-label="פרויקט"><option value="">כללי (בלי פרויקט)</option>{projectNames.map((p) => <option key={p}>{p}</option>)}</select>
              <label className="aic-fixed__usd"><span>$</span><input type="number" min="0" step="1" value={f.usd} onChange={(e) => setFx(i, 'usd', e.target.value)} aria-label="מחיר חודשי בדולרים" /></label>
              <button type="button" className="aic-btn aic-btn--ghost aic-btn--small" onClick={() => setFixed(fixed.filter((_, n) => n !== i))}>הסרה</button>
            </div>
          ))}
          <button type="button" className="aic-btn aic-btn--small" onClick={() => setFixed([...fixed, { name: '', project: '', usd: '' }])}>+ הוספת מנוי</button>
        </div>
      </div>
      <div className="aic-card">
        <div className="aic-card__head"><h2>תקציב לפי פרויקט</h2></div>
        <div className="aic-table-wrap"><table className="aic-table"><thead><tr><th>פרויקט</th><th>פעולות</th><th>החודש</th><th>תקציב חודשי ($)</th></tr></thead>
          <tbody>{projects.map(([p, v]) => <tr key={p}><td>{p}</td><td className="aic-num">{v.jobs}</td><td><Bar spent={v.cost} cap={+pb[p]} /></td><td><input className="aic-input-sm" type="number" min="0" step="1" value={pb[p] ?? ''} onChange={(e) => setPb({ ...pb, [p]: e.target.value })} aria-label={`תקציב ל-${p}`} /></td></tr>)}</tbody>
        </table></div>
      </div>
      <div className="aic-card">
        <div className="aic-card__head"><h2>ספי התראה</h2></div>
        <div className="aic-grid3">
          <Field label="צריכה יומית גבוהה פי (מהממוצע)" hint="ברירת מחדל לכל הפעולות; אפשר לשנות לכל פעולה"><input type="number" min="1.2" step="0.1" value={a.spike_factor} onChange={(e) => setA({ ...a, spike_factor: e.target.value })} /></Field>
          <Field label="קריאות גבוהות פי (מהממוצע)"><input type="number" min="1.2" step="0.1" value={a.calls_spike_factor} onChange={(e) => setA({ ...a, calls_spike_factor: e.target.value })} /></Field>
          <Field label="כשלים ברצף עד התראה"><input type="number" min="1" step="1" value={a.fail_streak} onChange={(e) => setA({ ...a, fail_streak: e.target.value })} /></Field>
        </div>
      </div>
      <div className="aic-sticky-save"><button type="button" className="aic-btn aic-btn--primary" onClick={save} disabled={busy}>{busy ? 'שומר…' : 'שמירת התקציב וההתראות'}</button></div>
      {data.log?.length > 0 && (
        <div className="aic-card">
          <div className="aic-card__head"><h2>יומן שינויים</h2></div>
          <ul className="aic-changes">{data.log.map((l) => <li key={l.id}><span className="aic-muted">{fmtTime(l.at)}</span> <b>{l.by_email || '—'}</b> · {l.job_id || l.action} · {Object.entries(l.after || {}).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ').slice(0, 160)}{l.note ? ` · ${l.note}` : ''}</li>)}</ul>
        </div>
      )}
    </section>
  )
}
