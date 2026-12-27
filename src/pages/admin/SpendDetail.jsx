import { useState, useEffect } from 'react'
import { cheaperModels, spendHours, inBillProject, modelLabel, cronHuman, daysBetween, DETAIL_MAX_DAYS, MEASURED_FROM } from '../../lib/aiControl/logic.js'

/* What the money of the chosen days and projects went to. Two sources, kept apart: Anthropic knows the model and the tokens of
   every dollar but not which task spent it; our own systems report the task. What nobody reported is written as such. */

const usd = (v) => (v > 0 && v < 0.01 ? '<$0.01' : `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const Money = ({ v }) => <bdi dir="ltr">{usd(v)}</bdi>
const Num = ({ v }) => (v >= 1e6 ? <><bdi dir="ltr">{(v / 1e6).toLocaleString('en-US', { maximumFractionDigits: v < 1e7 ? 1 : 0 })}</bdi> מיליון</> : <bdi dir="ltr">{Math.round(v).toLocaleString('en-US')}</bdi>)
const Model = ({ m }) => <bdi dir="ltr">{modelLabel(m)}</bdi>
const KINDS = { in: 'טקסט חדש שנשלח', out: 'תשובות של המודל', cache_read: 'היסטוריה שנקראת שוב', cache_write: 'היסטוריה שנשמרת', search: 'חיפוש באינטרנט' }
const TOKENS = ['in', 'out', 'cache_read', 'cache_write']
const RUNS = { on_demand: 'כשמשתמשים בה', webhook: 'כשמגיעה הודעה או אירוע' }
const when = (j) => (j?.live_schedule || j?.trigger_schedule ? `מתוזמן: ${cronHuman(j.live_schedule || j.trigger_schedule)}` : RUNS[j?.trigger] || 'לא ידוע מתי')
const pct = (n, all) => (n / all < 0.01 ? 'פחות מ-1%' : `${Math.round((n / all) * 100)}%`)
const hh = (h) => `${String(h).padStart(2, '0')}:00`

function Bars({ rows }) {   // [{ id, name, usd, say }]
  const all = rows.reduce((a, r) => a + r.usd, 0)
  return <ul className="aic-det__list">{rows.map((r) => <li key={r.id}><span>{r.name}</span><i aria-hidden="true"><i style={{ inlineSize: `${(r.usd / all) * 100}%` }} /></i><b>{pct(r.usd, all)}</b><small>{r.say}</small></li>)}</ul>
}

/* a schedule shows as one tall hour, people as a spread over the day: the only trace of it in a project that does not report */
function Hours({ hours }) {
  const top = Math.max(...hours), all = hours.reduce((a, b) => a + b, 0), peak = hours.indexOf(top)
  if (!(all > 0)) return null
  return (
    <div>
      <h4>באילו שעות ביום</h4>
      <div className="aic-hours" role="img" aria-label={`השעה היקרה ביותר היא ${hh(peak)}, ${pct(top, all)} מההוצאה`}>
        {hours.map((v, h) => <span key={h} title={`${hh(h)}: ${usd(v)}`}><i style={{ blockSize: `${v > 0 ? Math.max(4, (v / top) * 100) : 0}%` }} />{h % 6 === 0 && <small>{h}</small>}</span>)}
      </div>
      <p className="aic-muted">השעה היקרה ביותר: <bdi dir="ltr">{hh(peak)}</bdi>, {pct(top, all)} מההוצאה.</p>
    </div>
  )
}

export default function SpendDetail({ load, from, to, chosen, sum, months, jobs, inUse, onManage, refreshedAt }) {
  const [got, setGot] = useState(null)   // { id, ...answer }
  const [again, setAgain] = useState(0)
  const id = `${from}|${to}`, tooLong = daysBetween(from, to) > DETAIL_MAX_DAYS
  useEffect(() => {
    if (tooLong) return undefined
    let live = true
    const t = setTimeout(() => load(from, to).catch(() => ({ status: 'error' })).then((r) => live && setGot({ ...r, id })), 500)   // the second click of a span is usually on its way
    return () => { live = false; clearTimeout(t) }
  }, [id, tooLong, again, refreshedAt])   // eslint-disable-line react-hooks/exhaustive-deps

  const title = <h3>על מה הלך הכסף{chosen.length > 0 && <>: {chosen.map((p, i) => <span key={p}>{i > 0 && ' + '}<bdi>{p}</bdi></span>)}</>}</h3>
  const box = (x) => <div className="aic-det aic-spent">{title}{x}</div>
  if (tooLong) return box(<p className="aic-muted">הפירוט זמין לטווח של עד {DETAIL_MAX_DAYS} ימים. הסכום למעלה מלא.</p>)
  if (got?.id !== id) return box(<p className="aic-muted" aria-live="polite">טוען את הפירוט…</p>)
  if (got.status !== 'ok') return box(<p className="aic-muted">הפירוט לא הגיע מ-Anthropic. <button type="button" className="aic-link" onClick={() => { setGot(null); setAgain((n) => n + 1) }}>לנסות שוב</button></p>)

  const names = Object.keys(got.projects).filter((p) => !chosen.length || chosen.includes(p))
  const models = {}, kinds = {}
  for (const p of names) {
    for (const [m, v] of Object.entries(got.projects[p].models)) {
      const x = models[m] || (models[m] = { usd: 0, requests: null, in: 0, out: 0, cache_read: 0, cache_write: 0, projects: [] })
      for (const f of ['usd', ...TOKENS]) x[f] += v[f] || 0
      if (v.requests != null) x.requests = (x.requests || 0) + v.requests
      if (v.usd > 0) x.projects.push(p)
    }
    for (const [k, v] of Object.entries(got.projects[p].kinds)) kinds[k] = (kinds[k] || 0) + v
  }
  const byModel = Object.entries(models).filter(([, v]) => v.usd > 0).sort((a, b) => b[1].usd - a[1].usd)
  const byKind = Object.entries(kinds).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
  if (!byModel.length && !byKind.length) return box(<p className="aic-muted">לא הייתה הוצאה בבחירה הזו.</p>)
  const tokens = (k) => byModel.reduce((a, [, v]) => a + (v[k] || 0), 0)
  const allKinds = byKind.reduce((a, [, v]) => a + v, 0)

  const groups = names.map((p) => {
    const mine = jobs.filter((j) => inBillProject(p, j.project))
    const ops = mine.filter((j) => got.ops?.[j.id]).map((j) => ({ j, ...got.ops[j.id] })).sort((a, b) => b.usd - a.usd || b.calls - a.calls)
    const total = sum?.projects[p] || 0
    return { p, total, ops, rest: total - ops.reduce((a, o) => a + o.usd, 0) }
  }).filter((g) => g.total > 0).sort((a, b) => b.total - a.total)

  const stopped = (m, v) => !!inUse && !v.projects.some((p) => inUse[p]?.includes(modelLabel(m)))   // a switch already made
  const tips = byModel.map(([m, v]) => ({ m, v, to: stopped(m, v) ? [] : cheaperModels(m, v) })).filter((x) => x.to.length)
  const past = byModel.filter(([m, v]) => stopped(m, v) && cheaperModels(m, v).length)
  const fresh = allKinds > 0 && (kinds.in || 0) / allKinds >= 0.4

  return box(<>
    <div className="aic-det__cols">
      <div><h4>באיזה מודל</h4><Bars rows={byModel.map(([m, v]) => ({ id: m, name: <Model m={m} />, usd: v.usd, say: <><Money v={v.usd} />{v.requests > 0 && <> · <Num v={v.requests} /> קריאות</>} · <Num v={TOKENS.reduce((a, k) => a + v[k], 0)} /> טוקנים</> }))} /></div>
      {byKind.length > 0 && <div><h4>על איזה סוג טוקנים</h4><Bars rows={byKind.map(([k, v]) => ({ id: k, name: KINDS[k] || k, usd: v, say: <><Money v={v} />{tokens(k) > 0 && <> · <Num v={tokens(k)} /> טוקנים</>}</> }))} /></div>}
    </div>

    <h4>איזו פעולה הוציאה אותו, ומתי היא רצה</h4>
    {got.ops === null ? <p className="aic-muted">רשימת הפעולות לא נטענה. הסכומים למעלה מלאים.</p> : groups.map((g) => (
      <details key={`${g.p}:${groups.length}`} className="aic-spent__group" open={groups.length === 1}>
        <summary className="aic-spent__name"><span className="aic-sum__chev" aria-hidden="true" /><b><bdi>{g.p}</bdi></b><small>{g.ops.length === 0 ? 'לא ידוע איזו פעולה' : g.ops.length === 1 ? 'פעולה אחת ידועה' : `${g.ops.length} פעולות ידועות`}</small><b><Money v={g.total} /></b></summary>
        <ul className="aic-det__ops">
          {g.ops.map((o) => (
            <li key={o.j.id}>
              <span><button type="button" className="aic-link" onClick={() => onManage(o.j)}>{o.j.name}</button><small className="aic-spent__when">{when(o.j)}{o.models.length > 0 && <> · {o.models.map((m, i) => <span key={m}>{i > 0 && ', '}<Model m={m} /></span>)}</>}</small></span>
              <span>{o.callsUnknown > 0 && 'לפחות '}<Num v={o.calls + o.callsUnknown} /> קריאות{o.tokens > 0 && <> · <Num v={o.tokens} /> טוקנים</>} · <b><Money v={o.usd} /></b></span>
            </li>
          ))}
          {g.rest >= 0.01 && <li className="aic-muted"><span>{g.ops.length ? 'השאר: לא ידוע איזו פעולה' : 'לא ידוע איזו פעולה. הפרויקט לא דיווח לנו בתאריכים האלה'}</span><b><Money v={g.rest} /></b></li>}
        </ul>
      </details>
    ))}
    {from < MEASURED_FROM && <p className="aic-muted aic-det__tip">רוב הפעולות מדווחות לנו רק מ-{+MEASURED_FROM.slice(8)}.{+MEASURED_FROM.slice(5, 7)}. על הימים שלפני כן Anthropic יודעים את המודל והטוקנים, ולא את הפעולה.</p>}
    <Hours hours={spendHours(months, from, to, chosen)} />

    <h4>איפה אפשר להוזיל</h4>
    {tips.length > 0 ? (
      <ul className="aic-det__ops">{tips.map(({ m, v, to: list }) => (
        <li key={m}>
          <span><Model m={m} />, <Money v={v.usd} /><small className="aic-spent__when">{v.projects.map((p, i) => <span key={p}>{i > 0 && ', '}<bdi>{p}</bdi></span>)}</small></span>
          <span className="aic-spent__to">{list.map((x) => <span key={x.to}>{x.kind === 'newer' ? 'לעבור לגרסה החדשה, ' : 'לנסות מודל קל יותר, '}<Model m={x.to} />: <b>כ-<Money v={x.save} /> פחות</b> ({pct(x.save, v.usd)})</span>)}</span>
        </li>
      ))}</ul>
    ) : <p className="aic-muted">לא מצאתי מודל זול יותר לפי המחירון.</p>}
    {past.length > 0 && <p className="aic-muted aic-det__tip">לא היו בשימוש ב-7 הימים האחרונים, ולכן אין להם הצעה: {past.map(([m], i) => <span key={m}>{i > 0 && ', '}<Model m={m} /></span>)}.</p>}
    {fresh && <p className="aic-det__tip">{pct(kinds.in, allKinds)} מההוצאה היא על טקסט חדש שנשלח בכל קריאה. אם אותן הוראות נשלחות שוב ושוב, שמירה שלהן במטמון (cache) תוזיל אותן.</p>}
    {tips.length > 0 && <p className="aic-muted aic-det__tip">הערכה לפי המחירון ואותה כמות טוקנים. האפשרויות לאותו מודל הן חלופות, ולא מצטברות. מודל קל יותר חלש יותר, ולכן כדאי לבדוק קודם את איכות התשובות.{tips.some((t) => t.to.some((x) => x.to === 'claude-haiku-5-5')) && <> ב-<bdi dir="ltr">Haiku 5.5</bdi> בקשות של יותר מ-100 אלף טוקנים יקרות יותר, ושם החיסכון קטן יותר.</>}</p>}
  </>)
}
