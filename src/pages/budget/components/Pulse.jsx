import { ArrowLeft, Check, ChevronDown, CircleHelp, Eye, Lightbulb, Lock, Scale, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { basis, groupBy, sum } from '../lib/calc.js'
import { control } from '../lib/control.js'
import { lifeline } from '../lib/evm.js'
import { addMonths, daysBetween, money, moneyExact, monthName, pct, showDate } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { byRisk, SURE, TRACK, track } from '../lib/pulse.js'
import { useStore } from '../lib/store.jsx'
import { FixButton, LockDialog } from './Actions.jsx'
import { GapPanel, payees, STATE, useGap } from './Gap.jsx'
import { gapOf } from '../lib/gap.js'
import { BudgetBar } from './Bars.jsx'
import { BarTip, moneyRows } from './BarTip.jsx'
import { CurveChart } from './Chart.jsx'
import { DocButton } from './DocView.jsx'
import { HealthTag, Money, Segments } from './Ui.jsx'
import { DateField } from './DateField.jsx'

const MARK = { ok: Check, warn: Eye, bad: TriangleAlert, idle: CircleHelp, info: Lightbulb, good: Lightbulb }
const monthsTo = (p, today) => (p.end_date && p.end_date > today ? Math.max(1, Math.ceil(daysBetween(today, p.end_date) / 30.4)) : null)

/* ---------- what is left, first. The way to the number opens on demand ---------- */
export function Balance({ p, c, actions }) {
  const { today } = useStore(),
    minus = c.free < -0.5,
    left = monthsTo(p, today),
    where = p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ',
    mood = minus ? 'bad' : c.deviation > 0.5 || c.level === 'near' ? 'warn' : 'ok',
    end = c.original - c.forecast
  return (
    <section className={`bal bal--${mood}`}>
      <div className="bal__top">
        <h2>{minus ? 'עברתם את התקציב ב-' : 'נשאר לכם להוציא'}</h2>
        {actions}
      </div>
      <p className="bal__n">
        <Money n={Math.abs(c.free)} />
      </p>
      <p className="bal__say">
        {minus ? (
          <>מתוך תקציב של {money(c.original)}, {where}.</>
        ) : (
          <>
            מתוך {money(c.original)}, אחרי כל מה ששולם וכל מה שכבר התחייבתם עליו.
            {left && c.free > 0 && <> זה בערך <b className="num">{money(c.free / left)}</b> לחודש עד המסירה.</>}
          </>
        )}
      </p>
      <BudgetBar c={c} />
      <Split c={c} />
      <details className="steps">
        <summary>
          איך הגענו למספר הזה, ומה יישאר בסוף <ChevronDown size={18} aria-hidden />
        </summary>
        <ol>
          <Step t={c.base ? 'תקציב מקורי, נעול' : 'תקציב'} n={c.original} from={0} to={c.original} of={c} k="plan" />
          <Step t="שולם" n={-c.paid} from={c.original - c.paid} to={c.original} of={c} k="paid" />
          <Step t="יתרה מהתקציב המקורי" n={c.unspent} from={0} to={c.unspent} of={c} k="sum" strong />
          <Step t="התחייבויות שעוד לא שולמו" n={-c.pending} from={c.free} to={c.unspent} of={c} k="open" />
          <Step t="יתרה פנויה" n={c.free} from={0} to={c.free} of={c} k="sum" strong />
          <Step t="עלות צפויה להשלמה" n={-(c.remaining + c.waiting)} from={end} to={c.free} of={c} k="rest" />
          <Step t={end < -0.5 ? 'חריגה צפויה בסיום' : 'צפוי להישאר בסיום'} n={end} from={0} to={end} of={c} k="sum" strong />
        </ol>
        <p className="muted small">
          הסכומים {where}. {c.waiting > 0.5 && `בתוך העלות הצפויה יש ${money(c.waiting)} של חשבוניות שממתינות לאישור. `}העלות הצפויה היא {c.manual ? 'האומדן שהזנתם' : 'התקציב שעוד לא נוצל בכל קטגוריה'}, ואפשר לתקן אותה במסך <Link href={`/projects/${p.id}?tab=forecast`}>התחזית</Link>.
        </p>
      </details>
    </section>
  )
}
/* the three parts of the bar, each with its own number */
export function Split({ c }) {
  return (
    <dl className="split">
      <div className="split__paid">
        <dt>שולם</dt>
        <dd>
          <Money n={c.paid} />
        </dd>
      </div>
      <div className="split__open">
        <dt>התחייבתם, עוד לא שולם</dt>
        <dd>
          <Money n={c.pending} />
        </dd>
      </div>
      <div className="split__end">
        <dt>צפוי בסוף</dt>
        <dd className={c.forecast > c.original + 0.5 ? 'red' : ''}>
          <Money n={c.forecast} />
        </dd>
      </div>
    </dl>
  )
}
function Step({ t, n, from, to, of: c, k, strong }) {
  const low = Math.min(0, c.free, c.original - c.forecast, c.unspent),
    all = Math.max(c.original, 1) - low,
    a = Math.min(from, to),
    b = Math.max(from, to)
  return (
    <li className={strong ? 'strong' : ''}>
      <span>{t}</span>
      <span className="steps__track">
        <i className={`steps__${n < 0 && k === 'sum' ? 'minus' : k}`} style={{ right: `${((a - low) / all) * 100}%`, width: `${((b - a) / all) * 100}%` }} />
      </span>
      <Money n={n} sign={strong} />
    </li>
  )
}

/* ---------- are we on track? ---------- */
const ARC = 2 * Math.PI * 42
export function TrackRing({ t, size = 132, children }) {
  return (
    <svg className="tring" viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${TRACK[t.level]}: ${t.dims.map((d) => `${d.title}, ${TRACK[d.level]}`).join('. ')}`}>
      <g transform="rotate(-90 50 50)">
        {t.dims.map((d, i) => (
          <circle key={d.key} cx="50" cy="50" r="42" className={`tring__${d.level}`} strokeDasharray={`${ARC / 4 - 9} ${ARC}`} strokeDashoffset={-(ARC / 4) * i - 4.5} />
        ))}
      </g>
      {children ?? (
        <>
          <text x="50" y="52" textAnchor="middle" className="tring__n">
            {t.known ? `${t.good}/${t.known}` : '?'}
          </text>
          <text x="50" y="66" textAnchor="middle" className="tring__t">
            במסלול
          </text>
        </>
      )}
    </svg>
  )
}
export const TrackTag = ({ level }) => {
  const I = MARK[level]
  return (
    <span className={`mood mood--${level}`}>
      <I size={15} aria-hidden /> {TRACK[level]}
    </span>
  )
}
export function OnTrack({ p, c }) {
  const t = track(c, p)
  return (
    <section className="sheet ontrack">
      <div className="sheet__head">
        <h2>האם אנחנו במסלול?</h2>
        <TrackTag level={t.level} />
      </div>
      <div className="ontrack__body">
        <TrackRing t={t} />
        <ul>
          {t.dims.map((d) => {
            const I = MARK[d.level]
            return (
              <li key={d.key}>
                <Link href={d.href} className="ontrack__row">
                  <span className={`blob blob--${d.level}`}>
                    <I size={16} aria-label={TRACK[d.level]} />
                  </span>
                  <span className="grow">
                    <b>{d.title}</b>
                    <small>{d.text}</small>
                  </span>
                  {d.fix ? <span className="ontrack__fix">{d.fix}</span> : <ArrowLeft size={16} aria-hidden />}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------- insights ---------- */
const WORD = { bad: 'דחוף', warn: 'לבדיקה', info: 'לידיעה', good: 'הזדמנות' }
export function Insight({ a, showProject, grouped }) {
  const { db, today } = useStore(),
    [lock, setLock] = useState(false),
    I = a.level === 'bad' || a.level === 'warn' ? TriangleAlert : Lightbulb,
    [sure, how] = SURE[a.sure]
  return (
    <li className={`ins ins--${a.level}`}>
      <div className="ins__top">
        <span className={`blob blob--${a.level}`}>
          <I size={17} aria-hidden />
        </span>
        <span className="small">
          {grouped ? showProject && <b>{a.project.name}</b> : WORD[a.level]}
          {!grouped && showProject && <b>, {a.project.name}</b>}
        </span>
      </div>
      <h3>{a.title}</h3>
      <p>{a.why}</p>
      <details>
        <summary>
          מה זה אומר ומה לבדוק <ChevronDown size={16} aria-hidden />
        </summary>
        <dl>
          <dt>המשמעות</dt>
          <dd>{a.means}</dd>
          <dt>כדאי לבדוק</dt>
          <dd>{a.check}</dd>
          <dt>רמת הוודאות: {sure}</dt>
          <dd>{how}</dd>
        </dl>
      </details>
      <div className="row">
        {a.lock ? (
          <button className="btn btn--s" onClick={() => setLock(true)}>
            <Lock size={16} aria-hidden />
            נעילת התקציב
          </button>
        ) : (
          <Link className="btn btn--s" href={a.href}>
            לנתונים
          </Link>
        )}
        {a.row && ['over', 'unplanned', 'full'].includes(a.kind) && <FixButton project={a.project} row={a.row} label="טיפול" />}
      </div>
      {lock && <LockDialog project={a.project} c={control(db, a.project, today)} onClose={() => setLock(false)} />}
    </li>
  )
}
/* ---------- the life of the project: plan, money, work ---------- */
const PERF = [
  ['ac', 'שולם בפועל', '#16688c', ''],
  ['ev', 'ערך העבודה שבוצעה', '#8fb6c8', ''],
  ['pv', 'לפי התוכנית', 'var(--navy)', '2 5'],
]
const dayName = (r, long) => (long ? showDate(r.at) : monthName(r.at.slice(0, 7))),
  weekName = (r, long) => (long ? `עד ${showDate(r.at)}` : `${+r.at.slice(8, 10)}.${+r.at.slice(5, 7)}`)
export function Performance({ p, c, onEdit }) {
  const { today } = useStore(),
    x = c.evm,
    [unit, setUnit] = useState('month'),
    [span, setSpan] = useState('all'),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('')
  const range = span === 'own' ? { from: from || undefined, to: to || undefined } : span === 'all' ? {} : { from: addMonths(today, -Number(span)), to: today }
  const rows = useMemo(() => lifeline(c, p, basis(p), today, { unit, ...range }), [c, p, today, unit, span, from, to]) // eslint-disable-line react-hooks/exhaustive-deps
  const rate = (n) => (n === null ? 'idle' : n >= 0.95 ? 'ok' : n >= 0.85 ? 'warn' : 'bad')
  const facts = [
    ['יעילות הכסף', 'CPI', x.cpi === null ? null : x.cpi.toFixed(2), rate(x.cpi), x.cpi === null ? (x.ev === null ? 'צריך שלבי בנייה' : 'עוד לא שולם כלום') : `על כל שקל ששולם בוצעה עבודה בשווי ₪${x.cpi.toFixed(2)}`],
    ['עמידה בזמנים', 'SPI', x.spi === null ? null : x.spi.toFixed(2), rate(x.spi), x.spi === null ? 'צריך שלבי בנייה ותאריכים' : `בוצעו ${pct(x.spi * 100)} ממה שתוכנן עד היום`],
    ['פער בכסף', 'CV', x.cv === null ? null : money(x.cv), x.cv === null ? 'idle' : rate(x.cpi), x.cv === null ? 'ערך העבודה פחות מה ששולם' : x.cv >= 0 ? 'העבודה שווה יותר ממה ששולם' : 'שולם יותר מערך העבודה'],
    ['פער בעבודה', 'SV', x.sv === null ? null : money(x.sv), x.sv === null ? 'idle' : rate(x.spi), x.sv === null ? 'ערך העבודה פחות התוכנית' : x.sv >= 0 ? 'בוצע יותר מהמתוכנן' : 'עבודה שהייתה אמורה להתבצע'],
  ]
  return (
    <section className="sheet">
      <div className="sheet__head">
        <div>
          <h2>גרף החיים של הפרויקט</h2>
          <p className="muted small">תכנון, כסף ועבודה על ציר אחד{x.side.length > 0 && `, בלי ${x.side.join(', ')}`}</p>
        </div>
        <div className="row noprint">
          <Segments label="טווח" value={span} onChange={setSpan} options={[['all', 'הכול'], ['12', 'שנה'], ['6', 'חצי שנה'], ['3', '3 חודשים'], ['own', 'תאריכים']]} />
          <Segments label="תצוגה" value={unit} onChange={setUnit} options={[['month', 'חודשים'], ['week', 'שבועות']]} />
        </div>
      </div>
      <div className="sheet__body stack stack--s">
        {span === 'own' && (
          <div className="row noprint">
            <span className="row">
              מתאריך <DateField small value={from} max={to || undefined} to={to} label="מתאריך" onChange={setFrom} />
            </span>
            <span className="row">
              עד תאריך <DateField small value={to} min={from || undefined} from={from} label="עד תאריך" onChange={setTo} />
            </span>
          </div>
        )}
        {rows.length ? <CurveChart rows={rows} lines={PERF} name={unit === 'week' ? weekName : dayName} today={today} area="ac" label="תכנון מול תשלומים מול ערך העבודה" /> : <p className="muted">אין נתונים בטווח הזה.</p>}
        {x.ev === null && (
          <p className="notice">
            כדי לראות את ערך העבודה שבוצעה צריך <Link href={`/projects/${p.id}?tab=progress`}>להגדיר שלבי בנייה</Link> ולעדכן אחוזי ביצוע.
          </p>
        )}
        {x.mode === null && (
          <p className="notice">
            אין קו תוכנית בלי תאריכי התחלה וסיום.{' '}
            <button className="linkish" onClick={onEdit}>
              הוספת תאריכים
            </button>
          </p>
        )}
        <ul className="rates">
          {facts.map(([t, short, n, level, say]) => (
            <li key={short} className={`rate rate--${level}`}>
              <span>
                {t} <abbr>{short}</abbr>
              </span>
              <b className="num">{n ?? 'אין נתון'}</b>
              <small>{say}</small>
            </li>
          ))}
        </ul>
        <details className="how">
          <summary>
            איך זה מחושב <ChevronDown size={16} aria-hidden />
          </summary>
          <ul>
            <li>
              <b>ערך העבודה</b> הוא תקציב הבנייה, {money(x.bac)}, כפול אחוז הבנייה שבוצע לפי משקלי השלבים{x.ev !== null && ` (${pct(c.physical)})`}. הקו בין התחלת שלב להיום הוא הערכה בקצב אחיד. הנקודה של היום מדויקת.
            </li>
            <li>
              <b>שולם בפועל</b> הוא כסף שיצא, {p.budget_vat === 'incl' ? 'כולל מע״מ' : 'לפני מע״מ'}. {x.open > 0.5 && `עוד ${money(x.open)} אושרו ולא שולמו, והם לא בקו.`}
            </li>
            <li>
              <b>התוכנית</b> {x.mode === 'stages' ? 'נבנית מהתאריכים המתוכננים של כל שלב ומהמשקל שלו.' : x.mode === 'dates' ? 'נבנית מסעיפי תקציב עם מועד, והשאר מתחלק שווה בין תאריכי הפרויקט. תאריכים לכל השלבים ייתנו קו מדויק יותר.' : 'דורשת תאריכים.'}
            </li>
            <li>יעילות הכסף = ערך העבודה חלקי מה ששולם. עמידה בזמנים = ערך העבודה חלקי התוכנית. 1.00 הוא בדיוק לפי התכנון.</li>
            {x.side.length > 0 && <li>{x.side.join(', ')} לא נכללים כאן, כי הם משולמים בלי קשר לקצב הבנייה. הם כן נכללים ביתרה ובתחזית.</li>}
          </ul>
        </details>
      </div>
    </section>
  )
}

/* ---------- budget health: one statement. The state is said once for a group, and every row under it is numbers on the same lines ---------- */
const GROUPS = [
  ['gap', 'לטיפול', ['unplanned', 'over'], 'unplanned'],
  ['near', 'קרוב לתקרה', ['near'], 'near'],
  ['ok', 'בתקציב', ['ok'], 'ok'],
  ['idle', 'טרם התחיל', ['idle'], 'idle'],
  ['full', 'נוצל במלואו', ['full'], 'full'],
]
export function Health({ p, c, go }) {
  const list = useMemo(() => byRisk(c), [c]),
    gap = useGap(p, c),
    [open, setOpen] = useState(null),
    [only, setOnly] = useState(null),
    [shut, setShut] = useState({})
  const groups = GROUPS.map(([id, text, kinds, look]) => ({ id, text, look, rows: list.filter((r) => kinds.includes(r.risk)).sort((a, b) => (id === 'gap' ? gapOf(b) - gapOf(a) : b.planned - a.planned)) })).filter((g) => g.rows.length),
    on = groups.find((g) => g.id === only),
    shown = on ? [on] : groups
  return (
    <section className="block">
      <div className="block__head">
        <h2>בריאות התקציב</h2>
        <button className="btn btn--s" onClick={() => go('budget')}>
          לעמוד התקציב
        </button>
      </div>
      {!c.allocated ? (
        <section className="gap">
          <span className="gap__icon">
            <Scale size={24} aria-hidden />
          </span>
          <div className="gap__say">
            <h2>עוד אין תקציב לפי קטגוריות</h2>
            <p>{list.length ? `נרשמו ${money(c.used)} ב-${list.length} קטגוריות. כשיהיה תקציב, תראו כאן מה חורג ומה לא תוכנן.` : 'כשיהיה תקציב, תראו כאן מה חורג ומה לא תוכנן.'}</p>
          </div>
          <button className="btn btn--main gap__all" onClick={() => go('budget&start=build')}>
            בניית תקציב
          </button>
        </section>
      ) : (
        <>
          <GapPanel c={c} gap={gap} />
          <div className="ledger">
            <div className="ledger__pick" role="group" aria-label="סינון לפי מצב">
              {[{ id: null, text: 'כל הקטגוריות', rows: list }, ...groups].map((g) => (
                <button key={g.id ?? ''} aria-pressed={(on?.id ?? null) === g.id} onClick={() => setOnly(g.id)}>
                  {g.text} <b className="num">{g.rows.length}</b>
                </button>
              ))}
            </div>
            <div className="ledger__cols" aria-hidden>
              <span>קטגוריה</span>
              <span>ניצול</span>
              <span>נוצל</span>
              <span>תקציב</span>
              <span>נשאר</span>
            </div>
            {shown.map((g) => {
              const closed = !on && (shut[g.id] ?? (g.id === 'full' && groups.length > 1)),
                [tone, , Icon] = STATE[g.look],
                left = sum(g.rows, (r) => r.left)
              return (
                <section key={g.id} className={`ledger__g ledger__g--${tone}`}>
                  <h3>
                    <button aria-expanded={!closed} disabled={!!on} onClick={() => setShut({ ...shut, [g.id]: !closed })}>
                      <span className="ledger__mark">
                        <Icon size={16} aria-hidden />
                      </span>
                      <span className="ledger__name">
                        {g.text} <small>{g.rows.length === 1 ? 'קטגוריה אחת' : `${g.rows.length} קטגוריות`}</small>
                      </span>
                      <span className="ledger__sum">
                        {g.id === 'gap' ? 'בפער' : g.id === 'full' ? 'נוצלו' : g.id === 'idle' ? 'תקציב' : 'נשארו'} <b className="num">{money(g.id === 'gap' ? sum(g.rows, gapOf) : g.id === 'full' ? sum(g.rows, (r) => r.used) : g.id === 'idle' ? sum(g.rows, (r) => r.planned) : left)}</b>
                      </span>
                      <ChevronDown size={18} aria-hidden className="ledger__v" />
                    </button>
                  </h3>
                  {!closed && (
                    <ul>
                      {g.rows.map((r) => (
                        <HealthRow key={r.id} p={p} r={r} gap={gap} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} />
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}
      {gap.dialogs}
    </section>
  )
}
function HealthRow({ p, r, gap, open, onToggle }) {
  const { db } = useStore(),
    value = basis(p),
    names = new Map(db.bud_suppliers.map((s) => [s.id, s.name])),
    out = gapOf(r),
    of = Math.max(r.planned, r.used, 1),
    wide = (n) => `${Math.max(0, (n / of) * 100)}%`,
    over = r.planned > 0 ? Math.max(0, r.used - r.planned) : 0,
    paid = Math.min(r.paid, r.planned),
    owed = Math.max(0, Math.min(r.used, r.planned) - paid)
  const bills = open ? [...r.expenses].sort((a, b) => (a.date < b.date ? 1 : -1)) : [],
    by = open ? [...groupBy(bills, (e) => e.supplier_id)].map(([id, es]) => ({ id, name: names.get(id) ?? 'בלי ספק', n: sum(es, value) })).sort((a, b) => b.n - a.n) : []
  return (
    <li className={`lrow${open ? ' is-open' : ''}`}>
      <button className="lrow__top" aria-expanded={open} onClick={onToggle}>
        <span className="lrow__name">
          <b>{r.name}</b>
          <small>{payees(db, r) || (r.used > 0 ? 'בלי ספק' : 'אין עדיין הוצאות')}</small>
        </span>
        {r.planned > 0 ? (
          <BarTip as="span" className="lrow__bar" title={r.name} rows={moneyRows({ paid: r.paid, pending: r.used - r.paid, budget: r.planned })}>
            <span className="lrow__track" aria-hidden data-k="free">
              <i className="is-paid" data-k="paid" style={{ width: wide(paid) }} />
              <i className="is-owed" data-k="open" style={{ width: wide(owed) }} />
              <i className="is-over" data-k="over" style={{ width: wide(over) }} />
            </span>
            <b className="num">{pct(r.share)}</b>
          </BarTip>
        ) : (
          <span className="lrow__bar lrow__none">בלי תקציב</span>
        )}
        <span className="lrow__n lrow__used">
          <span className="lrow__l">נוצל </span>
          {money(r.used)}
        </span>
        <span className="lrow__n lrow__plan">
          {r.planned > 0 && (
            <>
              <span className="lrow__l">מתוך </span>
              {money(r.planned)}
            </>
          )}
        </span>
        <span className={`lrow__n lrow__left${out > 0 ? ' red' : ''}`}>
          {out > 0 ? (
            <>
              {money(out)} <small>{r.planned > 0 ? 'מעל התקציב' : 'לא תוכנן'}</small>
            </>
          ) : Math.abs(r.left) <= 0.5 ? (
            <small>נוצל במלואו</small>
          ) : (
            <>
              {money(r.left)} <small className="lrow__l">נשאר</small>
              {r.risk === 'near' && r.health !== 'near' && <small>צפויה חריגה</small>}
            </>
          )}
        </span>
        <ChevronDown size={18} aria-hidden className="ledger__v" />
      </button>
      {open && out > 0 && (
        <div className="hcard__do">
          <button className="btn btn--s btn--main" onClick={() => gap.cover([r])}>
            הוספה לתקציב
            <span className="sr"> של {r.name}</span>
          </button>
          <button className="btn btn--s" onClick={() => gap.move(r)}>
            שיוך אחר
            <span className="sr"> של {r.name}</span>
          </button>
        </div>
      )}
      {open && (
        <div className="hcard__more">
          <dl>
            {[
              ['תקציב מקורי', r.original],
              ['שולם', r.paid],
              ['התחייבויות', r.pending],
              ['צפוי להמשך', r.remaining + r.waiting],
              ['תחזית', r.forecast],
              ['סטייה', r.deviation, r.deviation > 0.5],
            ].map(([t, n, red]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd className={red ? 'red' : ''}>
                  <Money n={n} />
                </dd>
              </div>
            ))}
          </dl>
          {by.length > 0 && (
            <>
              <h3>ספקים</h3>
              <ul className="hlist">
                {by.slice(0, 4).map((s) => (
                  <li key={s.id ?? ''}>
                    {s.id ? <Link href={`/suppliers/${s.id}`}>{s.name}</Link> : <span>{s.name}</span>}
                    <Money n={s.n} />
                  </li>
                ))}
              </ul>
              <h3>חשבוניות אחרונות</h3>
              <ul className="hlist">
                {bills.slice(0, 4).map((e) => (
                  <li key={e.id}>
                    <span>
                      <span className="num">{showDate(e.date)}</span> {names.get(e.supplier_id) ?? ''} <small className={e.status === 'paid' ? 'paid' : 'muted'}>{e.status === 'paid' ? 'שולם' : e.approval === 'waiting' ? 'לאישור' : 'לתשלום'}</small>
                    </span>
                    <span className="row">
                      <DocButton e={e} />
                      <span className="num">{moneyExact(value(e))}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="row">
            <Link className="btn btn--s" href={`/projects/${p.id}?tab=expenses&cat=${r.id}`}>
              כל ההוצאות
            </Link>
            {!r.gone && !out && <FixButton project={p} row={r} label="העברה או תקציב" />}
          </div>
        </div>
      )}
    </li>
  )
}
