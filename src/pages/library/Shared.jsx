import { useEffect, useState } from 'react'
import { Icon } from './ui.jsx'
import Viewer from './Viewer.jsx'

/* /k/<token>: מסמך אחד לפי קישור שיתוף, בלי התחברות ובלי שאר האתר. הקישור נבדק בשרת (server/library.js) */
export default function Shared() {
  const [d, setD] = useState(null), [err, setErr] = useState('')
  useEffect(() => {
    let m = document.head.querySelector('meta[name="robots"]'); if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.append(m) } m.content = 'noindex, nofollow'
    fetch('/api/library', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'open', token: window.location.pathname.split('/')[2] || '' }) })
      .then(async (r) => { const x = await r.json().catch(() => ({})); if (!r.ok) throw new Error(x.error || 'המסמך לא נטען. מנסים שוב'); document.title = `${x.title} | קבוצת קורקוס`; setD(x) }).catch((e) => setErr(e.message))
  }, [])
  if (err) return <div className="lb-gone" dir="rtl"><img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" /><h1>המסמך לא זמין</h1><p>{err}</p><a href="/">לאתר קבוצת קורקוס</a></div>
  return <Viewer item={d || { title: 'טוען…' }} source={d && (d.course ? { course: d.course } : { url: d.url })} actions={d?.download && <a className="lb-b has-text" href={d.download}><Icon n="down" /><span>הורדה</span></a>} />
}
