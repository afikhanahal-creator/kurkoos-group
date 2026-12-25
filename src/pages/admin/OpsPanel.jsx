import { useEffect, useState } from 'react'
import { fetchOps, fetchSearch } from '../../lib/adminApi.js'

/* "מאחורי הקלעים" בסקירה הכללית: דירוגים, פרסומים, כתבות, עלות AI ואחסון. השרת: server/ops.js.
   מקור שלא ענה מוצג כ"אין נתון", אף פעם לא כאפס. */
const num = (n) => Math.round(n).toLocaleString('he-IL')
const mb = (b) => `${num(b / 1048576)} MB`
const when = (t) => new Date(t).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayOf = (d) => d.split('-').reverse().map(Number).join('.')

function Item({ label, value, note, tone = '', bar, onClick }) {
  return (
    <button type="button" className={`ops__item ${tone}`} onClick={onClick}>
      <i>{label}</i><b>{value}</b>
      {bar != null && <span className="ops__bar"><u style={{ width: `${Math.min(100, bar * 100)}%` }} /></span>}
      <span>{note}</span>
    </button>
  )
}

export default function OpsPanel({ onNavigate }) {
  const [ops, setOps] = useState(null)       // null = טוען, false = לא ענה
  const [seo, setSeo] = useState(null)
  useEffect(() => {
    let on = true
    fetchOps().then((d) => on && setOps(d)).catch(() => on && setOps(false))
    fetchSearch(28).then((d) => on && setSeo(d)).catch(() => on && setSeo(false))
    return () => { on = false }
  }, [])
  const go = (id) => () => onNavigate?.(id)
  const idle = (label, src, tab) => <Item key={label} label={label} value="—" note={src === null ? 'טוען…' : 'אין נתון כרגע'} onClick={go(tab)} />

  const items = []
  if (!seo) items.push(idle('קליקים מגוגל · 28 יום', seo, 'seo'))
  else if (!seo.configured) items.push(<Item key="g" label="דירוגים בגוגל" value="לא מחובר" note="שתי פעולות קצרות לחיבור" tone="is-warn" onClick={go('seo')} />)
  else {
    const c = seo.totals.cur, p = seo.totals.prev, first = seo.money.filter((m) => m.hit && m.hit.position <= 10).length
    items.push(<Item key="g" label="קליקים מגוגל · 28 יום" value={num(c.clicks)} note={`${p ? `${num(p.clicks)} בתקופה הקודמת, ` : ''}${num(c.impressions)} חשיפות`} onClick={go('seo')} />)
    items.push(<Item key="m" label="חיפושים חשובים בעמוד הראשון" value={`${first} מתוך ${seo.money.length}`} note={c.position ? `מיקום ממוצע בכל האתר: ${c.position.toFixed(1)}` : 'אין מיקום בתקופה'} onClick={go('seo')} />)
  }
  const P = ops && ops.posts
  if (!P) items.push(idle('פרסומים · 7 ימים', ops ? false : ops, 'social'))
  else {
    const bad = P.failed + P.stuck
    items.push(<Item key="p" label="פרסומים · 7 ימים" value={bad ? `${P.done} עלו, ${bad} לא` : `${P.done} עלו`} note={bad ? 'הפירוט למטה' : 'בלי תקלות'} tone={bad ? 'is-bad' : 'is-good'} onClick={go('social')} />)
  }
  if (ops?.next) items.push(<Item key="n" label="ממתינים לפרסום" value={num(ops.next.count)} note={ops.next.at ? `הבא: ${when(ops.next.at)}` : 'אין פוסט מתוזמן'} tone={ops.next.count ? '' : 'is-warn'} onClick={go('social')} />)
  if (ops?.articles) items.push(<Item key="a" label="כתבות חדשות · 7 ימים" value={num(ops.articles.week)} note={`${num(ops.articles.all)} בסך הכול${ops.articles.last ? `, האחרונה ב-${dayOf(ops.articles.last)}` : ''}`} tone={ops.articles.week ? '' : 'is-warn'} onClick={go('content')} />)
  if (!ops || !ops.ai) items.push(idle('עלות AI · החודש', ops ? false : ops, 'ai'))
  else items.push(<Item key="ai" label="עלות AI · החודש" value={<bdi dir="ltr">${ops.ai.usd.toFixed(2)}</bdi>} note={ops.ai.errors ? `${num(ops.ai.errors)} קריאות נכשלו` : 'לפי מה שהמערכות דיווחו'} onClick={go('ai')} />)
  if (!ops || !ops.storage) items.push(idle('אחסון קבצים', ops ? false : ops, 'overview'))
  else {
    const f = ops.storage.used / ops.storage.quota
    items.push(<Item key="s" label="אחסון קבצים" value={`${Math.round(f * 100)}%`} bar={f} note={`${mb(ops.storage.used)} מתוך ${mb(ops.storage.quota)} בתוכנית החינמית`} tone={f >= 0.75 ? 'is-bad' : f >= 0.7 ? 'is-warn' : 'is-good'} onClick={go('overview')} />)
  }

  return (
    <section className="ovw__card ops">
      <header className="ovw__card-head"><h4>מאחורי הקלעים</h4><span className="ops__sub">לחיצה פותחת את המסך המלא</span></header>
      <div className="ops__grid">{items}</div>
      {P?.problems?.length > 0 && <ul className="ops__bad" aria-label="פרסומים שלא עלו">{P.problems.map((x, i) => <li key={i}><b>{x.label || 'פוסט בלי שם'}</b> · {when(x.at)}{x.why && <> · <bdi>{x.why}</bdi></>}</li>)}</ul>}
    </section>
  )
}
