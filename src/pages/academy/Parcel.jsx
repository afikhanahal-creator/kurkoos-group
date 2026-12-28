import { useEffect, useRef, useState } from 'react'
import { parcelIn } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import './parcel.css'

const digits = (s, n) => s.replace(/\D/g, '').slice(0, n)
/** Gush and helka of the deal. When both are written the place is found by itself, and one tap opens it on the government map */
export default function Parcel({ cx, v }) {
  const first = useRef(v.g || v.h ? { g: v.g || '', h: v.h || '' } : parcelIn(v.t) || { g: '', h: '' }).current, [x, setX] = useState(first), [r, setR] = useState(null), [copied, setCopied] = useState(false), turn = useRef(0), can = cx.rights.tools
  const put = (p) => { const n = { ...x, ...p }; setX(n); setR(null); setCopied(false); cx.save({ deal: { 1: { g: n.g, h: n.h } } }) }
  useEffect(() => {
    if (!x.g || !x.h) return undefined
    const me = ++turn.current, t = setTimeout(async () => { setR({ wait: true }); let a; try { a = await cx.call('parcel', { g: +x.g, h: +x.h }) } catch (e) { a = { error: e.message } } if (me === turn.current) setR(a) }, 700)
    return () => { clearTimeout(t); turn.current++ }
  }, [x.g, x.h]) // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async () => { try { await navigator.clipboard.writeText(r.url); setCopied(true) } catch { setCopied(false) } }
  return <div className="pc"><div className="pc-in">{[['g', 'גוש', 6], ['h', 'חלקה', 5]].map(([k, t, n]) => <label key={k}><span>{t}</span><input inputMode="numeric" autoComplete="off" value={x[k]} disabled={!can} onChange={(e) => put({ [k]: digits(e.target.value, n) })} /></label>)}</div>
    <div className="pc-out" role="status">{!x.g || !x.h ? <p>ממלאים גוש וחלקה, והמגרש נפתח במפה הממשלתית.</p> : !r || r.wait ? <p>מאתרים את המגרש…</p> : r.error ? <p>{r.error}</p>
      : r.found === false ? <><p><b>אין במפה חלקה {x.h} בגוש {x.g}.</b> בודקים שוב בנסח הטאבו.</p>{r.near.length > 0 && <div className="pc-near"><span>אולי חלקה</span>{r.near.map((h) => <button type="button" key={h} disabled={!can} onClick={() => put({ h: String(h) })}>{h}</button>)}</div>}</>
        : <><p>{r.found ? <><Icon n="check" size={20} /> <b>מצאנו את גוש {x.g}, חלקה {x.h}</b></> : 'המפה לא ענתה עכשיו. אפשר לפתוח אותה ולחפש שם את הגוש והחלקה.'}</p><div className="pc-go"><a className="ac-btn is-main" href={r.url} target="_blank" rel="noopener noreferrer">{r.found ? 'פתיחת המגרש ב-GovMap' : 'פתיחת GovMap'}</a>{r.found && <button type="button" className="ac-btn" onClick={copy}>{copied ? 'הקישור הועתק' : 'העתקת הקישור'}</button>}</div></>}</div></div>
}
