import { useCallback, useEffect, useState } from 'react'
import { fetchRanks, runRanks } from '../../lib/adminApi.js'
import { plainError } from '../../lib/toast.js'
import { HOLD, KINDS } from '../../lib/searchConsole/engine.js'
import { CHANGES } from '../../lib/searchConsole/changes.js'
import { day, num, pos, Rank } from './SearchFigures.jsx'

/* The recommendations: what only a person can do, what the agent does next, and what happened to the pages that were changed.
   Written once a day (engine.js), so opening the screen asks Google nothing */
const YOU = {
  index: (x) => ['לבקש אינדוקס מגוגל', `${x.n === 1 ? 'עמוד אחד' : `${x.n} עמודים`} עוד לא באינדקס. הכפתורים נמצאים ב"עמודים".`],
  reviews: (x) => ['לבקש ביקורות בגוגל מלקוחות אמיתיים', `רק ${x.n} מתוך ${x.of} החיפושים החשובים בעמוד הראשון. ביקורות עוזרות במפות ובחיפושים עם שם עיר.`, '/admin?tab=offsite', 'לשליחת בקשות'],
  links: (x) => ['קישור לאתר מאדריכל, מהנדס או ספק', x.n ? `ב-${x.n} חיפושים חשובים האתר עוד לא מופיע. קישור מאתר מקצועי הוא מה שהאתר לא יכול לתת לעצמו.` : 'קישור מאתר מקצועי מחזק את העמודים שכבר מופיעים.'],
}
const AGENTS = [
  ['המנוע', 'קורא את נתוני גוגל, מחשב את ההמלצות ומודד מה עבד. בלי עלות', 'כל יום'],
  ['סוכן האינדקס', 'בודק אילו עמודים גוגל מכיר, ומגיש לו את מפת האתר', 'כל יום'],
  ['סוכן השיפורים', 'לוקח את ההמלצה הראשונה, משפר עמוד אחד בתוכן ובעיצוב ומעלה אחרי בדיקות', 'ראשון, שלישי וחמישי'],
  ['סוכני הכתיבה', 'כתבה חדשה בכל אחד מחמשת הטורים, לפי מה שמחפשים', 'כל יום ראשון'],
]
const VERDICT = { up: ['עלה', 'is-good'], down: ['ירד', 'is-bad'], same: ['בלי שינוי', ''], few: ['מעט מדי נתונים', ''] }
const Path = ({ p }) => <a className="se-page" href={p} target="_blank" rel="noopener noreferrer" dir="ltr">{p}</a>
export default function SearchPlan() {
  const [d, setD] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const load = useCallback(() => fetchRanks().then((r) => { setD(r); setErr('') }).catch((e) => setErr(plainError(e))), []); useEffect(() => { load() }, [load])
  const run = async () => { setBusy(true); setErr(''); try { await runRanks(); await load() } catch (e) { setErr(plainError(e)) } finally { setBusy(false) } }
  const go = <button type="button" className="se-btn is-quiet" disabled={busy} onClick={run}>{busy ? 'בודק מול גוגל…' : 'חישוב מחדש'}</button>, E = d?.engine
  if (!d && !err) return <div className="se-load" role="status"><span className="se-sr">טוען המלצות</span><i /><i className="is-tall" /></div>
  if (!E) return <section className="an-section">{err ? <p className="an-error" role="alert">{err}</p> : <p className="an-empty">ההמלצות הראשונות יחושבו בריצה הבאה של הסוכן, או עכשיו.</p>}{go}</section>
  const next = E.agent.filter((x) => !x.hold), held = E.agent.filter((x) => x.hold), done = d.results || [], wait = CHANGES.filter((c) => !done.some((r) => r.day === c.day && r.path === c.path))
  return <>
    {err && <p className="an-error" role="alert">{err}</p>}
    {E.you.length > 0 && <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">מה שרק אתם יכולים לעשות</h4></div>
      <ol className="sp-you">{E.you.map((x) => { const [t, why, href, say] = YOU[x.kind](x); return <li key={x.kind}><b>{t}</b><p>{why}</p>{href && <a className="se-ask" href={href}>{say}</a>}</li> })}</ol></section>}
    <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">מה הסוכן עושה הלאה</h4><span className="an-sub">{`חושב ב-${day(d.at)} לפי 28 הימים האחרונים. סוגי שינוי שעזרו בעבר מקבלים עדיפות`}</span></div>
      {next.length ? <ol className="sp-next">{next.map((x) => <li key={x.path}><div><b>{KINDS[x.kind][0]}</b><Path p={x.path} /><p>{KINDS[x.kind][1]}</p></div><ul>{x.searches.map((s) => <li key={s.q}><span>{s.q}</span><small>{num(s.impressions)} חשיפות</small><Rank v={s.position} /></li>)}</ul></li>)}</ol> : <p className="an-empty">אין עמוד שכדאי לשנות עכשיו.</p>}
      {held.length > 0 && <p className="se-none"><b>{held.length === 1 ? 'עמוד אחד מחכה' : `${held.length} עמודים מחכים`} למדידה, ולא נוגעים בהם</b>{held.map((x, i) => <span key={x.path}>{i > 0 && ', '}<bdi dir="ltr">{x.path}</bdi> עד {day(x.hold)}</span>)}</p>}{go}</section>
    <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">מי עובד ומתי</h4></div><ul className="sp-wait">{AGENTS.map(([a, b, c]) => <li key={a}><span><b>{a}</b><small>{b}</small></span><small>{c}</small></li>)}</ul></section>
    <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">מה קרה לעמודים ששינינו</h4><span className="an-sub">{HOLD} ימים לפני השינוי מול {HOLD} ימים אחריו. זו השוואה, לא הוכחה</span></div>
      {done.length > 0 && <div className="se-scroll is-cards"><table className="an-table"><thead><tr><th>עמוד</th><th className="is-num">מיקום לפני</th><th className="is-num">מיקום אחרי</th><th className="is-num">חשיפות</th><th className="is-num">קליקים</th><th>תוצאה</th></tr></thead><tbody>{done.map((r) => <tr key={r.day + r.path}><td className="an-td-main"><Path p={r.path} /><small className="se-was">{r.what}, {day(r.day)}</small></td><td data-l="לפני" className="is-num">{pos(r.before.position)}</td><td data-l="אחרי" className="is-num"><Rank v={r.after.position} /></td><td data-l="חשיפות" className="is-num">{num(r.before.impressions)}, {num(r.after.impressions)}</td><td data-l="קליקים" className="is-num">{num(r.before.clicks)}, {num(r.after.clicks)}</td><td data-l="תוצאה" className={`an-delta ${VERDICT[r.verdict][1]}`}>{VERDICT[r.verdict][0]}</td></tr>)}</tbody></table></div>}
      {wait.length > 0 && <ul className="sp-wait">{wait.slice(0, 12).map((c) => <li key={c.day + c.path}><span><Path p={c.path} /><small>{c.what}</small></span><small>שונה ב-{day(c.day)}, נמדד ב-{day(new Date(Date.parse(c.day) + (HOLD + 4) * 864e5).toISOString())}</small></li>)}</ul>}</section>
  </>
}
