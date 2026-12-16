import { Copy, MessageCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { sha256 } from '../lib/backend.js'
import { money, pct, showDate } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { Dialog, Field } from './Ui.jsx'

const secret = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

export function ShareDialog({ project: p, stats: s, onClose }) {
  const { db, add, del, toast } = useStore(),
    [label, setLabel] = useState(''),
    [days, setDays] = useState(30),
    [payments, setPayments] = useState(false),
    [link, setLink] = useState(''),
    [busy, setBusy] = useState(false)
  const live = db.bud_shares.filter((x) => x.project_id === p.id)
  const text = [
    `*${p.name}*, מצב תקציב`,
    `תקציב: ${money(s.budget)}`,
    `שולם: ${money(s.paid)}`,
    ...(s.pending ? [`ממתין לתשלום: ${money(s.pending)}`] : []),
    s.left < 0 ? `חריגה: ${money(-s.left)}` : `נשאר: ${money(s.left)}`,
    `ניצול: ${pct(s.usedPct)}`,
    ...(s.over.length ? [`מעל התקציב: ${s.over.map((r) => r.name).join(', ')}`] : []),
    ...(link ? ['', link] : []),
    '',
    'קבוצת קורקוס',
  ].join('\n')
  const make = async () => {
    setBusy(true)
    const token = secret()
    const ok = await add('bud_shares', [
      {
        id: newId(),
        project_id: p.id,
        token_hash: await sha256(token),
        label: label.trim(),
        show_payments: payments,
        expires_at: new Date(Date.now() + days * 864e5).toISOString(),
        created_at: stamp(),
      },
    ])
    setBusy(false)
    if (ok) {
      setLink(`${location.origin}/b/${token}`)
      setLabel('')
    }
  }
  const copy = async (t, said) => {
    try {
      await navigator.clipboard.writeText(t)
      toast(said)
    } catch {
      toast('ההעתקה נחסמה. סמנו את הטקסט והעתיקו ידנית.', { bad: true })
    }
  }
  return (
    <Dialog title={`שיתוף ${p.name}`} onClose={onClose}>
      <div className="dialog__body">
        <section className="stack stack--s">
          <h3>סיכום בוואטסאפ</h3>
          <pre className="notice" style={{ background: 'var(--mist-2)', color: 'var(--ink)', margin: 0, whiteSpace: 'pre-wrap', font: 'inherit' }}>
            {text.replace(/\*/g, '')}
          </pre>
          <div className="row">
            <a className="btn btn--main" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={18} aria-hidden />
              בחירת נמען ושליחה
            </a>
            <button className="btn" onClick={() => void copy(text, 'הסיכום הועתק')}>
              <Copy size={18} aria-hidden />
              העתקה
            </button>
          </div>
        </section>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%', margin: 0 }} />
        <section className="stack stack--s">
          <h3>קישור לצפייה בלבד</h3>
          <p className="muted">מי שמקבל את הקישור רואה את הדוח המעודכן, בלי להיכנס לחשבון ובלי אפשרות לשנות.</p>
          <div className="grid2">
            <Field label="למי הקישור">
              <input className="input" placeholder="למשל שותף, בנק" value={label} onChange={(e) => setLabel(e.target.value)} />
            </Field>
            <Field label="בתוקף">
              <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={7}>שבוע</option>
                <option value={30}>חודש</option>
                <option value={90}>3 חודשים</option>
                <option value={365}>שנה</option>
              </select>
            </Field>
          </div>
          <label className="check">
            <input type="checkbox" checked={payments} onChange={(e) => setPayments(e.target.checked)} /> להראות גם את רשימת התשלומים והספקים
          </label>
          <div>
            <button className="btn" disabled={busy} onClick={() => void make()}>
              יצירת קישור
            </button>
          </div>
          {link && (
            <div className="row" role="status" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>
              <input className="input grow" dir="ltr" readOnly aria-label="הקישור לשיתוף" value={link} onFocus={(e) => e.target.select()} />
              <button className="btn btn--main" onClick={() => void copy(link, 'הקישור הועתק')}>
                העתקה
              </button>
              <small className="muted">הקישור המלא מוצג רק עכשיו. שמרו אותו.</small>
            </div>
          )}
          {live.length > 0 && (
            <ul>
              {live.map((x) => {
                const over = new Date(x.expires_at) < new Date()
                return (
                  <li key={x.id} className="row row--between">
                    <span>
                      {x.label || 'קישור בלי שם'}{' '}
                      <span className="muted small">
                        {over ? 'פג תוקף' : `עד ${showDate(x.expires_at.slice(0, 10))}`}
                        {x.show_payments && ', כולל תשלומים'}
                      </span>
                    </span>
                    <button className="icon" aria-label={`ביטול הקישור ${x.label}`} onClick={() => void del('bud_shares', [x.id], 'הקישור בוטל')}>
                      <Trash2 size={18} />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </Dialog>
  )
}
