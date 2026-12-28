import { useEffect, useState } from 'react'
import { fetchSettings, setSetting } from '../../lib/cms.js'
import { CARD, PARTNERS, PARTNER_PAGES, PLACES, cardText, loadOffsite, partnerText, removeOffsite, saveOffsite, waLink } from '../../lib/offsite.js'
import { plainError, toast } from '../../lib/toast.js'
import { Copy, Field, Ic, Menu, Modal } from './offsiteUi.jsx'
import ReviewsPanel from './ReviewsPanel.jsx'
import './AnalyticsTab.css'
import './OffsiteTab.css'

/* ============================================================
   ביקורות וקישורים: שלושה מסכים קצרים, אחד בכל פעם.
   ביקורות: ReviewsPanel.jsx, נשלחות מהקו של המשרד. שותפים: ההודעה נפתחת בוואטסאפ, והאדם שולח. אינדקסים: מצב הרישום בכל מקום.
   הנוסחים והכללים: src/lib/reviews/core.js ו-src/lib/offsite.js
   ============================================================ */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
const day = (d) => (d ? d.split('-').reverse().map(Number).join('.') : '')
const PLACE_STATES = [['', 'עוד לא'], ['sent', 'נשלח'], ['live', 'באוויר']]
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const VIEW = 'kc-offsite-view'
const lastView = () => { try { const v = sessionStorage.getItem(VIEW); return ['reviews', 'partners', 'places'].includes(v) ? v : 'reviews' } catch { return 'reviews' } }

function AddPartner({ onAdd, onClose }) {
  const [f, setF] = useState({ name: '', role: '', phone: '', page: 'szold' })
  const [busy, setBusy] = useState(false)
  return <Modal title="הוספת שותף" sub="אדריכל, מהנדס או ספק שעבד איתנו על פרויקט" onClose={onClose} foot={<button type="submit" form="rk-partner" className="rk-btn is-main" disabled={busy || !f.name.trim()}>הוספה</button>}>
    <form id="rk-partner" className="rk-stack" onSubmit={async (e) => { e.preventDefault(); if (!f.name.trim()) return; setBusy(true); const ok = await onAdd({ ...f, name: f.name.trim() }); setBusy(false); if (ok) onClose() }}>
      <div className="rk-two"><Field label="שם"><input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="תפקיד"><input value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} placeholder="מהנדס, ספק אלומיניום" /></Field></div>
      <div className="rk-two"><Field label="טלפון (לא חובה)" hint="עם מספר, ההודעה נפתחת ישר בוואטסאפ"><input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label="פרויקט משותף"><select value={f.page} onChange={(e) => setF({ ...f, page: e.target.value })}>{PARTNER_PAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></div>
    </form>
  </Modal>
}

function Partners({ all, save, remove }) {
  const [adding, setAdding] = useState(false)
  return <section className="rk-card">
    <header className="rk-head"><div><h4>קישורים משותפים לפרויקטים</h4><p>מבקשים ממי שעבד איתנו לקשר מהאתר שלו לעמוד הפרויקט. קישור כזה מחזק את האתר בגוגל.</p></div><button type="button" className="rk-btn" onClick={() => setAdding(true)}><Ic n="plus" /> הוספת שותף</button></header>
    <ul className="rk-partners">{all.map(([id, r, fixed]) => {
      const text = partnerText(r), wa = waLink(r.phone, text)
      return <li key={id}>
        <div className="rk-who"><b>{r.name}</b><small>{[r.role, PARTNER_PAGES.find((p) => p[0] === r.page)?.[1]].filter(Boolean).join(' · ')}</small></div>
        <span className={`rk-state is-${r.linked ? 'good' : r.asked ? 'sent' : 'new'}`}>{r.linked ? 'יש קישור' : r.asked ? `נשלחה בקשה ב-${day(r.asked)}` : 'עוד לא ביקשנו'}</span>
        <div className="rk-row">
          {!r.linked && (wa ? <a className="rk-btn is-small" href={wa} target="_blank" rel="noopener noreferrer" onClick={() => save(id, { ...r, asked: today() })}>{r.asked ? 'שליחה שוב' : 'בקשה בוואטסאפ'} <Ic n="out" size={14} /></a> : <Copy text={text} className="rk-btn is-small" label={`העתקת ההודעה ל${r.name}`}>העתקת ההודעה</Copy>)}
          <Menu label={`עוד פעולות: ${r.name}`} items={[[r.linked ? 'אין קישור' : 'יש כבר קישור', () => save(id, { ...r, linked: !r.linked })], !r.asked && !wa && ['סימון שנשלחה בקשה', () => save(id, { ...r, asked: today() })], !fixed && ['הסרה מהרשימה', () => window.confirm(`להסיר את ${r.name} מהרשימה?`) && remove(id), true]]} />
        </div>
      </li>
    })}</ul>
    {adding && <AddPartner onClose={() => setAdding(false)} onAdd={(f) => save(`partner:${uid()}`, f)} />}
  </section>
}

function Places({ data, save, live }) {
  return <div className="rk-places">
    <section className="rk-card">
      <header className="rk-head"><div><h4>איפה העסק רשום</h4><p>לפי הסדר: מתחילים מלמעלה.</p></div><div className="rk-meter is-wide" role="img" aria-label={`${live} מתוך ${PLACES.length} באוויר`}><span style={{ transform: `scaleX(${live / PLACES.length})` }} /><small>{live} מתוך {PLACES.length} באוויר</small></div></header>
      <ol className="rk-dirs">{PLACES.map((p) => {
        const d = data[`place:${p.id}`] || {}, s = d.state || ''
        return <li key={p.id} className={s ? `is-${s}` : ''}>
          <a href={p.to} target="_blank" rel="noopener noreferrer"><b>{p.name}</b> <Ic n="out" size={14} /></a>
          <p>{p.why}</p><p className="rk-todo">{p.todo}</p>
          <div className="rk-seg is-small" role="group" aria-label={`מצב הרישום ב-${p.name}`}>{PLACE_STATES.map(([k, l]) => <button key={k} type="button" className={s === k ? 'is-on' : ''} aria-pressed={s === k} onClick={() => save(`place:${p.id}`, { ...d, state: k, at: today() })}>{l}</button>)}</div>
        </li>
      })}</ol>
    </section>
    <aside className="rk-card rk-bizcard">
      <header className="rk-head"><div><h4>פרטי העסק</h4><p>לוחצים על שורה כדי להעתיק. אותם פרטים בדיוק בכל מקום.</p></div></header>
      <div>{CARD.map(([k, v]) => <Copy key={k} text={v} className="rk-line" label={`העתקת ${k}: ${v}`}><small>{k}</small><span>{v}</span></Copy>)}</div>
      <Copy text={cardText()} className="rk-btn is-main">העתקת כל הפרטים</Copy>
    </aside>
  </div>
}

export default function OffsiteTab() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [view, setView] = useState(lastView)
  const load = () => { setError(''); Promise.all([loadOffsite(), fetchSettings().catch(() => null)]).then(([d]) => setData(d)).catch((e) => setError(plainError(e))) }
  useEffect(load, [])
  const go = (v) => { setView(v); try { sessionStorage.setItem(VIEW, v) } catch { /* חלון פרטי */ } }
  // מוצג מיד, וחוזר אחורה אם השמירה נכשלה
  const save = async (id, v) => { const before = data[id]; setData((d) => ({ ...d, [id]: v })); try { await saveOffsite(id, v); return true } catch (e) { setData((d) => { const n = { ...d }; if (before) n[id] = before; else delete n[id]; return n }); toast.error(e.message); return false } }
  const remove = async (id) => { try { await removeOffsite(id); setData((d) => { const n = { ...d }; delete n[id]; return n }) } catch (e) { toast.error(e.message) } }
  if (error) return <div className="an rk"><div className="rk-card rk-blank"><b>המסך לא נטען</b><p>{error}</p><button type="button" className="rk-btn" onClick={load}>ניסיון נוסף</button></div></div>
  const of = (k) => Object.entries(data || {}).filter(([id]) => id.startsWith(`${k}:`))
  const partners = [...PARTNERS.map((p) => [`partner:${p.id}`, { ...p, ...data?.[`partner:${p.id}`] }, true]), ...of('partner').filter(([id]) => !PARTNERS.some((p) => id === `partner:${p.id}`))]
  const live = PLACES.filter((p) => data?.[`place:${p.id}`]?.state === 'live').length
  const tabs = [['reviews', 'ביקורות בגוגל', ''], ['partners', 'קישורים משותפים', data && `${partners.filter(([, r]) => r.linked).length}/${partners.length}`], ['places', 'אינדקסים', data && `${live}/${PLACES.length}`]]
  return (
    <div className="an rk">
      <nav className="rk-nav" aria-label="ביקורות וקישורים">{tabs.map(([k, l, n]) => <button key={k} type="button" className={view === k ? 'is-on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => go(k)}>{l}{n && <i>{n}</i>}</button>)}</nav>
      {!data ? <div className="rk-card rk-ghost" role="status" aria-label="טוען">{[1, 2, 3, 4].map((i) => <i key={i} />)}</div>
        : view === 'partners' ? <Partners all={partners} save={save} remove={remove} />
          : view === 'places' ? <Places data={data} save={save} live={live} />
            : <ReviewsPanel legacy={of('review')} onLegacyMoved={(ids) => ids.forEach(remove)} onUrl={(u) => setSetting('google_review_url', u)} />}
    </div>
  )
}
