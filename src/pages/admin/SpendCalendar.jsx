import { useState, useEffect, useMemo, useRef } from 'react'
import SpendDetail from './SpendDetail.jsx'
import { addDays, addMonths, daysBetween, monthsBetween, daySpend, spendBetween, firstSpendMonth, DAY_NAMES } from '../../lib/aiControl/logic.js'

/* The spend calendar: the calendar is the chart. Every day carries what it cost, the chosen days light up, and the projects
   are switches that recolour the days. One question on top ("how much was it"), always answered for exactly what is lit. */

const usd = (v) => (v > 0 && v < 0.01 ? '<$0.01' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const short = (v) => (v >= 100 ? `$${Math.round(v)}` : v >= 0.05 ? `$${v.toFixed(1)}` : v > 0 ? '<$0.1' : '$0')
const dm = (iso) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}`
const monthName = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayName = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('he-IL', { weekday: 'long', timeZone: 'UTC' })
const Money = ({ v }) => <bdi dir="ltr">{usd(v)}</bdi>
const Chevron = ({ back }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'} /></svg>
const Box = ({ on }) => <span className="aic-cal__box" aria-hidden="true">{on && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3l2.4 2.4 4.6-5.2" /></svg>}</span>
/* keeps what is being typed until the field is left: a year passes through 0002 and 0020 on its way to 2026 */
function DateField({ label, value, onPick, ...rest }) {
  const [draft, setDraft] = useState(null)
  return <label>{label}<input type="date" {...rest} value={draft ?? value} onChange={(e) => { setDraft(e.target.value); onPick(e.target.value) }} onBlur={() => setDraft(null)} /></label>
}
const COMPARE_MAX = 62   // days; a longer span would load months only for one line

export default function SpendCalendar({ load, loadDetail, jobs, inUse, onManage, today, refreshedAt }) {
  const thisMonth = today.slice(0, 7), first = firstSpendMonth(today)
  const [months, setMonths] = useState({})   // { month: { days } | { failed } }
  const [span, setSpan] = useState([`${thisMonth}-01`, today])
  const [anchor, setAnchor] = useState(null)   // the first click of a span
  const [over, setOver] = useState(null)
  const [view, setView] = useState(thisMonth)
  const [chosen, setChosen] = useState([])   // nobody = everybody
  const [cursor, setCursor] = useState(null)
  const grid = useRef(null), asked = useRef({}), moved = useRef(false)

  const [from, to] = span
  const length = daysBetween(from, to)
  const before = [addDays(from, -length), addDays(from, -1)]
  const compare = length <= COMPARE_MAX && before[0] >= `${first}-01`
  const need = [...new Set([view, ...monthsBetween(from, to), ...(compare ? monthsBetween(...before) : [])])].filter((m) => m >= first && m <= thisMonth)
  const next = need.find((m) => !months[m])   // one at a time: Anthropic allows 60 requests a minute

  const read = async (m) => {
    const mine = asked.current[m] = {}
    let r = null
    try { r = await load(m) } catch { /* shown as failed */ }
    if (asked.current[m] !== mine) return
    asked.current[m] = null
    setMonths((all) => ({ ...all, [m]: r?.status === 'ok' ? { days: r.days, hours: r.hours } : all[m]?.days ? all[m] : { failed: true } }))
  }
  useEffect(() => { if (next && !asked.current[next]) read(next) }, [next])   // eslint-disable-line react-hooks/exhaustive-deps
  // newer figures at Anthropic: read this month again, the old ones stay on the screen meanwhile
  const seen = useRef(refreshedAt)
  useEffect(() => { if (seen.current !== refreshedAt) { seen.current = refreshedAt; read(thisMonth) } }, [refreshedAt])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (moved.current) { moved.current = false; grid.current?.querySelector(`[data-day="${cursor}"]`)?.focus() } }, [cursor, view])

  const sum = useMemo(() => spendBetween(months, from, to, chosen), [months, from, to, chosen])
  const past = compare ? spendBetween(months, ...before, chosen) : null
  const failed = need.filter((m) => months[m]?.failed)
  const projects = useMemo(() => {
    const all = {}
    for (const m of Object.values(months)) for (const d of Object.values(m.days || {})) for (const p of Object.keys(d)) all[p] = 0
    return Object.keys({ ...all, ...sum?.projects }).map((name) => ({ name, usd: sum?.projects[name] || 0 })).sort((a, b) => b.usd - a.usd || a.name.localeCompare(b.name))
  }, [months, sum])
  const top = Math.max(0, ...projects.map((p) => p.usd))

  /* the grid */
  const cells = Array.from({ length: daysBetween(`${view}-01`, addDays(`${addMonths(view, 1)}-01`, -1)) }, (_, i) => addDays(`${view}-01`, i))
  const lead = new Date(`${view}-01T12:00:00Z`).getUTCDay()
  const days = months[view]?.days
  const max = days ? Math.max(0, ...cells.map((d) => daySpend(days[d], chosen))) : 0
  const lit = anchor && over ? [anchor, over].sort() : span
  const stop = cursor?.startsWith(view) ? cursor : to.startsWith(view) ? to : `${view}-01`

  const pick = (d) => {
    setCursor(d)
    if (!anchor) { setAnchor(d); setSpan([d, d]); return }
    setSpan([anchor, d].sort()); setAnchor(null); setOver(null)
  }
  const jump = (a, b, at = b) => { setSpan([a, b]); setAnchor(null); setOver(null); setView(at.slice(0, 7)); setCursor(null) }
  // typed dates: a half-typed year or a day outside the report changes nothing; a start after the end moves the end along
  const type = (which, d) => {
    if (!d || d < `${first}-01` || d > today) return
    jump(...(which === 'from' ? [d, d > to ? d : to] : [d < from ? d : from, d]), d)
  }
  const keys = (e) => {
    if (e.key === 'Escape' && anchor) { setAnchor(null); setOver(null); return }
    const step = { ArrowLeft: 1, ArrowRight: -1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!step) return
    e.preventDefault()
    const d = addDays(stop, step)
    if (d > today || d < `${first}-01`) return
    moved.current = true
    setCursor(d); setView(d.slice(0, 7)); setOver(d)
  }
  const toggle = (p) => setChosen((c) => {
    const n = c.includes(p) ? c.filter((x) => x !== p) : [...c, p]
    return n.length === projects.length ? [] : n
  })

  const presets = [
    { label: 'אתמול', at: [addDays(today, -1), addDays(today, -1)] },
    { label: '7 ימים', at: [addDays(today, -6), today] },
    { label: '30 ימים', at: [addDays(today, -29), today] },
    { label: 'החודש', at: [`${thisMonth}-01`, today] },
    ...(thisMonth > first ? [{ label: 'החודש הקודם', at: [`${addMonths(thisMonth, -1)}-01`, addDays(`${thisMonth}-01`, -1)] }] : []),
  ]
  const parts = (d) => Object.entries(days?.[d] || {}).filter(([p, v]) => v > 0 && (!chosen.length || chosen.includes(p))).sort((a, b) => b[1] - a[1])
  const change = sum && past && past.usd > 0 ? Math.round((sum.usd / past.usd - 1) * 100) : null

  return (
    <section className="aic-card aic-cal" aria-labelledby="aic-cal-h">
      <div className="aic-cal__head">
        <h2 id="aic-cal-h">כמה זה עלה, לפי ימים ופרויקטים</h2>
        <div className="aic-seg aic-seg--small" role="group" aria-label="טווח מהיר">
          {presets.map((p) => { const on = !anchor && p.at[0] === from && p.at[1] === to; return <button key={p.label} type="button" className={on ? 'is-on' : ''} aria-pressed={on} onClick={() => jump(...p.at)}>{p.label}</button> })}
        </div>
      </div>

      <div className="aic-cal__body">
        <div className="aic-cal__side">
          <div className="aic-cal__dates">
            <DateField label="מתאריך" value={from} min={`${first}-01`} max={today} onPick={(d) => type('from', d)} />
            <DateField label="עד תאריך" value={to} min={`${first}-01`} max={today} onPick={(d) => type('to', d)} />
          </div>
          <div className="aic-cal__answer" aria-live="polite">
            <p>{from === to ? <>{dayName(from)}, {dm(from)}</> : <>{dm(from)} עד {dm(to)}</>}, {chosen.length ? chosen.map((p, i) => <span key={p}>{i > 0 && ' + '}<bdi>{p}</bdi></span>) : 'כל הפרויקטים'}</p>
            <strong>{sum ? <Money v={sum.usd} /> : failed.length ? <span className="aic-cal__none">לא ידוע</span> : <span className="aic-cal__wait">מחשב…</span>}</strong>
            <p className="aic-muted">
              {sum && length > 1 && <>בממוצע <Money v={sum.usd / length} /> ליום. </>}
              {/* from a small base a percentage says nothing ("735% more"): the two sums do */}
              {change != null && (change === 0 ? 'כמו ' : Math.abs(change) <= 200 ? <>{change > 0 ? 'יותר' : 'פחות'} ב-<bdi dir="ltr">{Math.abs(change)}%</bdi> מאשר </> : 'הרבה יותר מאשר ')}
              {change != null && <>{length === 1 ? 'ביום שלפני' : length === 2 ? 'ביומיים שלפני' : `ב-${length} הימים שלפני`} (<Money v={past.usd} />).</>}
            </p>
          </div>
          <div className="aic-cal__who">
            <h3>על אילו פרויקטים לחשב</h3>
            <ul>
              <li>
                <button type="button" className="aic-cal__proj is-on" aria-pressed={!chosen.length} onClick={() => setChosen([])}>
                  <Box on={!chosen.length} /><span>כל הפרויקטים</span><b>{sum ? <Money v={daySpend(sum.projects)} /> : '…'}</b>
                </button>
              </li>
              {projects.map((p) => {
                const on = !chosen.length || chosen.includes(p.name)
                return (
                  <li key={p.name}>
                    <button type="button" className={`aic-cal__proj ${on ? 'is-on' : ''}`} aria-pressed={chosen.includes(p.name)} onClick={() => toggle(p.name)}>
                      <Box on={chosen.includes(p.name)} />
                      <bdi>{p.name}</bdi><b>{sum ? <Money v={p.usd} /> : '…'}</b>
                      <i aria-hidden="true"><i style={{ '--part': top > 0 ? p.usd / top : 0 }} /></i>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="aic-muted">מסמנים פרויקט אחד או יותר, והסכום והפירוט שלמטה מתעדכנים.</p>
          </div>
        </div>

        <div className="aic-cal__cal">
          <p className="aic-cal__tip">
            {months[view]?.failed ? <>הנתונים של {monthName(view)} לא הגיעו מ-Anthropic. <button type="button" className="aic-link" onClick={() => setMonths((all) => { const n = { ...all }; for (const m of failed) delete n[m]; return n })}>לנסות שוב</button></>
              : anchor ? <b>עכשיו לוחצים על יום הסיום.</b>
                : 'בחירת טווח: לוחצים על יום התחלה ואז על יום סיום. צבע חזק יותר הוא יום יקר יותר.'}
          </p>
          <div className="aic-cal__nav">
            <button type="button" aria-label="החודש שלפני" disabled={view <= first} onClick={() => setView(addMonths(view, -1))}><Chevron back /></button>
            <h3 aria-live="polite">{monthName(view)}</h3>
            <button type="button" aria-label="החודש שאחרי" disabled={view >= thisMonth} onClick={() => setView(addMonths(view, 1))}><Chevron /></button>
          </div>
          <div className="aic-cal__week" aria-hidden="true">{DAY_NAMES.map((d) => <span key={d}>{d}</span>)}</div>
          <div className={`aic-cal__grid ${days || months[view]?.failed ? '' : 'is-loading'}`} ref={grid} role="group" aria-label={`${monthName(view)}. לחיצה על יום התחלה ואז על יום סיום`} onKeyDown={keys} onMouseLeave={() => setOver(null)}>
            {cells.map((d, i) => {
              const v = days ? daySpend(days[d], chosen) : null
              const inside = d >= lit[0] && d <= lit[1], edge = d === lit[0] || d === lit[1], future = d > today
              return (
                <button key={d} type="button" data-day={d} disabled={future} tabIndex={d === stop ? 0 : -1} aria-pressed={inside}
                  className={`aic-cal__day ${inside && !future ? 'is-in' : ''} ${edge && !future ? 'is-edge' : ''}`}
                  style={{ ...(i === 0 && { gridColumnStart: lead + 1 }), '--heat': `${v > 0 && max > 0 ? Math.round(14 + 46 * (v / max)) : 7}%` }}
                  aria-label={`${dayName(d)} ${dm(d)}${v == null || future ? '' : `, ${usd(v)}`}`}
                  onClick={() => pick(d)} onMouseEnter={() => setOver(future ? null : d)} onFocus={() => setOver(d)} onBlur={() => setOver(null)}>
                  <span>{+d.slice(8)}</span>{!future && v != null && <b><bdi dir="ltr">{short(v)}</bdi></b>}
                  {d === over && !future && v != null && (
                    <span className={`aic-cal__pop ${(lead + i) % 7 < 2 ? 'at-start' : (lead + i) % 7 > 4 ? 'at-end' : ''}`} aria-hidden="true">
                      <small>{dayName(d)}, {dm(d)}{d === today && ' (עד כה)'}</small>
                      <strong><Money v={v} /></strong>
                      {chosen.length !== 1 && parts(d).map(([p, x]) => <span key={p}><bdi>{p}</bdi><Money v={x} /></span>)}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {failed.length > 0 && !months[view]?.failed && <p className="aic-cal__tip">חלק מהחודשים לא הגיעו מ-Anthropic. <button type="button" className="aic-link" onClick={() => setMonths((all) => { const n = { ...all }; for (const m of failed) delete n[m]; return n })}>לנסות שוב</button></p>}
        </div>
      </div>
      <SpendDetail load={loadDetail} from={from} to={to} chosen={chosen} sum={sum} months={months} jobs={jobs} inUse={inUse} onManage={onManage} refreshedAt={refreshedAt} />
    </section>
  )
}
