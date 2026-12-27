import { useEffect, useState } from 'react'
import { fetchSettings, setSetting } from '../../lib/cms.js'
import { CARD, PARTNERS, PARTNER_PAGES, PLACES, REVIEW_KINDS, cardText, isReviewUrl, loadOffsite, partnerText, removeOffsite, reviewText, saveOffsite, waLink } from '../../lib/offsite.js'
import { toast } from '../../lib/toast.js'
import site from '../../data/site.js'
import './AnalyticsTab.css'
import './SearchTab.css'
import './OffsiteTab.css'

/* ============================================================
   ביקורות וקישורים: שלוש רשימות עבודה (לקוחות, אינדקסים, שותפים).
   שום הודעה לא נשלחת לבד: כל כפתור פותח וואטסאפ עם טקסט מוכן, והאדם שולח.
   הנוסחים והכללים: src/lib/offsite.js
   ============================================================ */
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
const day = (d) => (d ? d.split('-').reverse().map(Number).join('.') : '')
const copy = (t) => navigator.clipboard.writeText(t).then(() => toast.success('הועתק')).catch(() => toast.error('ההעתקה נחסמה בדפדפן'))
const PLACE_STATES = [['', 'עוד לא'], ['sent', 'נשלח'], ['live', 'באוויר']]
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

function Card({ title, sub, children }) {
  return <section className="an-section"><div className="an-sect-head"><h4 className="an-h5">{title}</h4>{sub && <span className="an-sub">{sub}</span>}</div>{children}</section>
}

function ReviewLink({ url, onSave }) {
  const [v, setV] = useState(url)
  const [open, setOpen] = useState(!url)
  useEffect(() => { setV(url); setOpen(!url) }, [url])
  const bad = v.trim() && !isReviewUrl(v)
  if (!open) return <p className="os-link"><span className="se-ok">קישור הביקורות מוגדר ✓</span> <a href={url} target="_blank" rel="noopener noreferrer">בדיקה ↗</a> <button type="button" className="os-text" onClick={() => setOpen(true)}>החלפה</button></p>
  return (
    <form className="os-form" onSubmit={(e) => { e.preventDefault(); if (!bad && v.trim()) onSave(v.trim()) }}>
      <ol className="an-steps">
        <li>במחשב, פותחים את <a href="https://business.google.com/" target="_blank" rel="noopener noreferrer">פרופיל העסק בגוגל</a>.</li>
        <li>לוחצים "קריאת ביקורות", ואז "קבלת ביקורות נוספות", ומעתיקים את הקישור.</li>
        <li>מדביקים כאן. הכפתור לבקשת ביקורת יופיע גם בלידים שנסגרו בהצלחה.</li>
      </ol>
      <label className="os-field"><span>קישור הביקורות</span><input dir="ltr" type="url" value={v} onChange={(e) => setV(e.target.value)} placeholder="https://g.page/r/…/review" aria-invalid={!!bad} /></label>
      {bad && <p className="an-error" role="alert">זה לא נראה כמו קישור ביקורות של גוגל. הוא מתחיל ב-g.page/r או ב-search.google.com.</p>}
      <button type="submit" className="se-btn" disabled={!v.trim() || !!bad}>שמירת הקישור</button>
    </form>
  )
}

function Reviews({ rows, url, save, remove }) {
  const [f, setF] = useState({ name: '', phone: '', kind: 'project' })
  const ok = f.name.trim() && waLink(f.phone, 'x')
  const add = (e) => { e.preventDefault(); if (ok) save(`review:${uid()}`, { ...f, name: f.name.trim(), added: today() }).then((done) => done && setF({ ...f, name: '', phone: '' })) }
  const wrote = rows.filter(([, r]) => r.wrote).length
  return <>
    <p className="an-footnote">מבקשים מכל לקוח אמיתי, גם ממי שהיו לו הערות. גוגל אוסר לתת תמורה על ביקורת או לבקש רק מלקוחות מרוצים, וביקורות כאלה נמחקות.</p>
    <form className="os-form os-form--row" onSubmit={add}>
      <label className="os-field"><span>שם הלקוח</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="os-field"><span>טלפון</span><input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <label className="os-field"><span>מה עשינו יחד</span><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{REVIEW_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <button type="submit" className="se-btn" disabled={!ok}>הוספה</button>
    </form>
    {rows.length > 0 && <p className="an-sub">{rows.filter(([, r]) => r.asked).length} מתוך {rows.length} קיבלו בקשה, {wrote} כתבו</p>}
    <ul className="os-list">{rows.map(([id, r]) => (
      <li key={id}>
        <div><b>{r.name}</b><small>{REVIEW_KINDS.find((k) => k[0] === r.kind)?.[1]}{r.asked && ` · נשלח ב-${day(r.asked)}`}</small></div>
        <div className="os-acts">
          {url ? <a className="se-ask" href={waLink(r.phone, reviewText(r, url))} target="_blank" rel="noopener noreferrer" onClick={() => save(id, { ...r, asked: today() })}>{r.asked ? 'שליחה שוב' : 'בקשה בוואטסאפ'} ↗</a> : <span className="an-dim">קודם מגדירים קישור</span>}
          <label className="an-check"><input type="checkbox" checked={!!r.wrote} onChange={(e) => save(id, { ...r, wrote: e.target.checked })} /> כתבו</label>
          <button type="button" className="os-text" aria-label={`הסרת ${r.name}`} onClick={() => window.confirm(`להסיר את ${r.name} מהרשימה?`) && remove(id)}>הסרה</button>
        </div>
      </li>))}</ul>
  </>
}

function Places({ data, save }) {
  return <ul className="os-list">{PLACES.map((p) => {
    const d = data[`place:${p.id}`] || {}
    return (
      <li key={p.id} className={d.state === 'live' ? 'is-live' : ''}>
        <div><a href={p.to} target="_blank" rel="noopener noreferrer"><b>{p.name}</b> ↗</a><small>{p.why}. {p.todo}.</small></div>
        <div className="os-acts an-seg" role="group" aria-label={`מצב הרישום ב-${p.name}`}>{PLACE_STATES.map(([k, l]) => <button key={k} type="button" className={(d.state || '') === k ? 'is-on' : ''} aria-pressed={(d.state || '') === k} onClick={() => save(`place:${p.id}`, { ...d, state: k, at: today() })}>{l}</button>)}</div>
      </li>)
  })}</ul>
}

function Partners({ data, rows, save, remove }) {
  const [f, setF] = useState({ name: '', role: '', phone: '', page: 'szold' })
  const add = (e) => { e.preventDefault(); if (f.name.trim()) save(`partner:${uid()}`, { ...f, name: f.name.trim() }).then((done) => done && setF({ ...f, name: '', role: '', phone: '' })) }
  const all = [...PARTNERS.map((p) => [`partner:${p.id}`, { ...p, ...data[`partner:${p.id}`] }, true]), ...rows.filter(([id]) => !PARTNERS.some((p) => id === `partner:${p.id}`))]
  return <>
    <ul className="os-list">{all.map(([id, r, fixed]) => {
      const text = partnerText(r), wa = waLink(r.phone, text)
      return (
        <li key={id} className={r.linked ? 'is-live' : ''}>
          <div><b>{r.name}</b><small>{[r.role, PARTNER_PAGES.find((p) => p[0] === r.page)?.[1], r.asked && `נשלח ב-${day(r.asked)}`].filter(Boolean).join(' · ')}</small></div>
          <div className="os-acts">
            {wa ? <a className="se-ask" href={wa} target="_blank" rel="noopener noreferrer" onClick={() => save(id, { ...r, asked: today() })}>{r.asked ? 'שליחה שוב' : 'בקשה בוואטסאפ'} ↗</a> : <button type="button" className="se-ask" onClick={() => copy(text)}>העתקת ההודעה</button>}
            <label className="an-check"><input type="checkbox" checked={!!r.linked} onChange={(e) => save(id, { ...r, linked: e.target.checked })} /> יש קישור</label>
            {!fixed && <button type="button" className="os-text" aria-label={`הסרת ${r.name}`} onClick={() => window.confirm(`להסיר את ${r.name} מהרשימה?`) && remove(id)}>הסרה</button>}
          </div>
        </li>)
    })}</ul>
    <form className="os-form os-form--row" onSubmit={add}>
      <label className="os-field"><span>שם</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="os-field"><span>תפקיד</span><input value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} placeholder="מהנדס, ספק אלומיניום…" /></label>
      <label className="os-field"><span>טלפון (לא חובה)</span><input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <label className="os-field"><span>פרויקט משותף</span><select value={f.page} onChange={(e) => setF({ ...f, page: e.target.value })}>{PARTNER_PAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <button type="submit" className="se-btn" disabled={!f.name.trim()}>הוספת שותף</button>
    </form>
  </>
}

export default function OffsiteTab() {
  const [data, setData] = useState(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const load = () => { setError(''); Promise.all([loadOffsite(), fetchSettings()]).then(([d, s]) => { setData(d); setUrl(String(s?.google_review_url || site.googleReviewUrl)) }).catch((e) => setError(e.message)) }
  useEffect(load, [])
  const save = async (id, v) => { try { await saveOffsite(id, v); setData((d) => ({ ...d, [id]: v })); return true } catch (e) { toast.error(e.message); return false } }
  const remove = async (id) => { try { await removeOffsite(id); setData((d) => { const n = { ...d }; delete n[id]; return n }) } catch (e) { toast.error(e.message) } }
  const saveUrl = (u) => setSetting('google_review_url', u).then(() => { setUrl(u); toast.success('הקישור נשמר') }).catch(() => toast.error('הקישור לא נשמר. מנסים שוב'))
  if (error) return <div className="an"><section className="an-setup"><p className="an-error" role="alert">{error}</p><button type="button" className="se-btn" onClick={load}>ניסיון נוסף</button></section></div>
  if (!data) return <div className="an"><div className="an-skeleton" role="status">טוען…</div></div>
  const of = (k) => Object.entries(data).filter(([id]) => id.startsWith(`${k}:`))
  return (
    <div className="an">
      <Card title="ביקורות בגוגל" sub="המשקל הכי גדול בחיפושים כמו &quot;וילות בהוד השרון&quot;"><ReviewLink url={url} onSave={saveUrl} /><Reviews rows={of('review').reverse()} url={url} save={save} remove={remove} /></Card>
      <Card title="קישורים משותפים לפרויקטים" sub="אדריכלים, מהנדסים וספקים שעבדו איתנו"><Partners data={data} rows={of('partner')} save={save} remove={remove} /></Card>
      <Card title="רישום באינדקסים" sub="אותם פרטים בדיוק בכל מקום">
        <div className="os-card"><dl>{CARD.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd><button type="button" className="os-text" aria-label={`העתקת ${k}`} onClick={() => copy(v)}>העתקה</button></div>)}</dl><button type="button" className="se-btn" onClick={() => copy(cardText())}>העתקת כל הפרטים</button></div>
        <Places data={data} save={save} />
      </Card>
    </div>
  )
}
