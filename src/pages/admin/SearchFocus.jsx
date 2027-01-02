import { useCallback, useEffect, useState } from 'react'
import { plainError } from '../../lib/toast.js'
import { fetchRanks, runRanks } from '../../lib/adminApi.js'
import { Rank } from './SearchFigures.jsx'
import { trend } from '../../lib/searchConsole/focus.js'

/* The ten searches that matter most, by the page that should answer them: where each stands, how it moved, and what to do next.
   Written once a day by the agent (scripts/index-agent.mjs), so opening the screen asks Google nothing */
const when = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t))
function Move({ v }) { return v === null || v === undefined ? null : v === 'new' ? <em className="is-up">חדש השבוע</em> : Math.abs(v) < 0.5 ? <em>בלי שינוי השבוע</em> : <em className={v > 0 ? 'is-up' : 'is-down'}>{v > 0 ? 'עלה' : 'ירד'} {Math.abs(v)} מקומות השבוע</em> }
export default function Focus() {
  const [d, setD] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const load = useCallback(() => fetchRanks().then((r) => { setD(r); setErr('') }).catch((e) => setErr(plainError(e))), []); useEffect(() => { load() }, [load])
  const run = async () => { setBusy(true); setErr(''); try { await runRanks(); await load() } catch (e) { setErr(plainError(e)) } finally { setBusy(false) } }
  const ranks = Object.values(d?.ranks || {}), first = ranks.filter((r) => r && r[0] <= 10).length, top = ranks.filter((r) => r && r[0] <= 3).length, shown = ranks.filter(Boolean).length
  return <section className="an-section sf"><div className="an-sect-head"><h4 className="an-h5">הסוכן של עשרת החיפושים</h4><span className="an-sub">{d?.at ? `נבדק ב-${when(d.at)}. בודק לבד כל יום` : 'בודק כל יום איפה אנחנו עומדים, ומה הצעד הבא'}</span></div>
    {err && <p className="an-error" role="alert">{err}</p>}
    {d && (d.pages.length ? <>
      <div className="sf-head"><p className="sf-sum"><span><b>{shown}</b> מתוך {ranks.length} מופיעים בגוגל</span><span><b>{first}</b> בעמוד הראשון</span><span><b>{top}</b> במקומות 1 עד 3</span></p><button type="button" className="se-btn is-quiet" disabled={busy} onClick={run}>{busy ? 'בודק מול גוגל…' : 'בדיקה עכשיו'}</button></div>
      <ol className="sf-list">{d.pages.map((p) => <li key={p.path}>
        <a href={p.path} target="_blank" rel="noopener noreferrer" dir="ltr">{p.path}</a>
        <ul className="sf-q">{p.searches.map((q) => { const r = d.ranks[q]; return <li key={q}><span>{q}</span>{r ? <Rank v={r[0]} /> : <b className="is-none">עוד לא מופיע</b>}<Move v={trend(d.days, q)} /></li> })}</ul>
        {p.steps.length > 0 && <div className="sf-next"><small>הצעד הבא</small><p>{p.steps[0]}</p>{p.steps.length > 1 && <details><summary>עוד {p.steps.length - 1}</summary><ul>{p.steps.slice(1).map((x) => <li key={x}>{x}</li>)}</ul></details>}</div>}
        {p.page && <p className="an-sub">{p.page.words.toLocaleString('he-IL')} מילים, {p.page.photos} תמונות{p.index?.crawled ? `. גוגל ביקר ב-${when(p.index.crawled).split(',')[0]}` : ''}</p>}
      </li>)}</ol></> : <><p className="an-empty">הבדיקה הראשונה עוד לא רצה.</p><button type="button" className="se-btn" disabled={busy} onClick={run}>{busy ? 'בודק מול גוגל…' : 'בדיקה עכשיו'}</button></>)}
  </section>
}
