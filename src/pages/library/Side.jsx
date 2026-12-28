import { useEffect, useRef, useState } from 'react'
import { hitsIn } from '../../lib/library/core.js'
import { Btn, Icon } from './ui.jsx'
import './side.css'
/* Beside the document: a search in its words, and what the reader wrote and marked. A column on a computer, a sheet from below on a phone */
export function Find({ doc, onJump }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState(null), pages = useRef(null), box = useRef(null)
  useEffect(() => { box.current?.focus() }, [])
  useEffect(() => {
    const w = q.trim(); if (w.length < 2 || !doc) { setHits(null); return undefined } let off = false
    const t = setTimeout(async () => { pages.current ||= Promise.all(Array.from({ length: doc.n }, async (_, i) => (await (await doc.pdf.getPage(i + 1)).getTextContent()).items.map((x) => x.str + (x.hasEOL ? ' ' : '')).join(''))); const all = await pages.current.catch(() => null); if (!off) setHits(all ? hitsIn(all, w) : []) }, 250)
    return () => { off = true; clearTimeout(t) }
  }, [q, doc])
  return <div className="sd-b"><label className="sd-find"><Icon n="find" /><input ref={box} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="מילה או משפט" aria-label="חיפוש במסמך" /></label>
    <p className="sd-dim" role="status">{!hits ? 'מחפשים בתוך המסמך, ולוחצים על תוצאה כדי לעבור לעמוד.' : hits.length ? `${hits.length === 1 ? 'תוצאה אחת' : `${hits.length} תוצאות`}` : 'לא מצאנו את זה במסמך. מנסים מילה קצרה יותר.'}</p>
    {hits?.length > 0 && <ul className="sd-hits">{hits.map((h, i) => <li key={i}><button type="button" onClick={() => onJump(h.page)}><b>עמוד {h.page}</b><span>{h.a}<mark>{h.m}</mark>{h.z}</span></button></li>)}</ul>}</div>
}
export function Mine({ at, save, pages, cur, onJump, near }) {
  const [t, setT] = useState(at?.t || ''), last = useRef(at?.t || ''), now = useRef(t), wait = useRef(0), put = useRef(save), [st, setSt] = useState('')
  now.current = t; put.current = save
  const keep = () => { clearTimeout(wait.current); if (now.current === last.current) return; last.current = now.current; put.current({ t: now.current }); setSt('נשמר') }
  useEffect(() => () => keep(), []) // eslint-disable-line react-hooks/exhaustive-deps
  const marks = at?.m || []
  return <div className="sd-b"><label className="sd-note"><b>ההערה שלי</b><textarea rows={6} maxLength={4000} value={t} placeholder="מה חשוב לזכור מהמסמך הזה?" onChange={(e) => { setT(e.target.value); setSt(''); clearTimeout(wait.current); wait.current = setTimeout(keep, 1200) }} onBlur={keep} /></label><p className="sd-dim" role="status">{st || 'נשמר לבד, ומופיע גם במחברת שלכם.'}</p>
    {pages > 0 && <section><h2>עמודים שסימנתי</h2>{marks.length ? <ul className="sd-marks">{marks.map((n) => <li key={n}><button type="button" aria-current={n === cur ? 'true' : undefined} onClick={() => onJump(n)}><Icon n="marked" size={18} /> עמוד {n}</button><Btn icon="close" label={`הסרת הסימון מעמוד ${n}`} onClick={() => save({ m: marks.filter((x) => x !== n) })} /></li>)}</ul> : <p className="sd-dim">לוחצים על הסימנייה שליד מספר העמוד, והוא יחכה כאן.</p>}</section>}
    {near?.length > 0 && <section><h2>עוד לפרק הזה</h2><ul className="sd-near">{near.map((x) => <li key={x.id}><button type="button" onClick={x.open}><span><b>{x.title}</b>{x.desc && <small>{x.desc}</small>}</span><Icon n="next" size={18} /></button></li>)}</ul></section>}</div>
}
