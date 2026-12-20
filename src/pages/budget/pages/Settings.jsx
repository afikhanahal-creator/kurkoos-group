import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { Field } from '../components/Ui.jsx'
import { supabase } from '../../../lib/supabase.js'
import { saveFile } from '../lib/excel.js'
import { normalizePhone } from '../lib/format.js'
import { adopt } from '../lib/import.js'
import { useStore } from '../lib/store.jsx'

const PROBLEMS = {
  missing_credentials: 'בשרת חסרים פרטי החיבור ל-Green API. הוסיפו אותם במשתני הסביבה.',
  no_recipients: 'הוסיפו קודם מספר טלפון.',
  unauthorized: 'החשבון הזה לא מורשה לשלוח.',
}
const showPhone = (p) => (p.startsWith('972') ? `0${p.slice(3, 5)}-${p.slice(5)}` : `+${p}`)

export default function SettingsPage() {
  const { db, today, edit, restore, confirm, toast } = useStore(),
    s = db.bud_settings[0],
    [phone, setPhone] = useState(''),
    [bad, setBad] = useState(''),
    [near, setNear] = useState(String(s.near_pct)),
    [sending, setSending] = useState(false)
  const save = (change, said = 'נשמר') => void edit('bud_settings', [1], change, said)
  const addPhone = (e) => {
    e.preventDefault()
    const n = normalizePhone(phone)
    if (!n) {
      setBad('מספר לא תקין. למשל 050-1234567')
      return
    }
    if (s.recipients.includes(n)) {
      setBad('המספר כבר ברשימה')
      return
    }
    setBad('')
    setPhone('')
    save({ recipients: [...s.recipients, n], ...(s.recipients.length ? {} : { wa_enabled: true }) }, 'המספר נוסף')
  }
  const test = async () => {
    setSending(true)
    try {
      const { data } = await supabase.auth.getSession(),
        r = await fetch('/api/budget?action=test', { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token}` } }),
        j = await r.json()
      if (r.ok) toast(j.delivered === j.total ? 'הודעת הבדיקה נשלחה' : `נשלחה ל-${j.delivered} מתוך ${j.total}`, { art: 'send', big: true })
      else toast(PROBLEMS[j.error] ?? 'ההודעה לא נשלחה. בדקו שחשבון הוואטסאפ מחובר ב-Green API.', { bad: true })
    } catch {
      toast('ההודעה לא נשלחה. בדקו את החיבור ונסו שוב.', { bad: true })
    }
    setSending(false)
  }
  const load = async (f) => {
    if (!f) return
    let b
    try {
      b = JSON.parse(await f.text())
      if (!Array.isArray(b.bud_projects) || !Array.isArray(b.bud_expenses)) throw new Error('shape')
    } catch {
      toast('זה לא קובץ גיבוי של המערכת.', { bad: true })
      return
    }
    if (
      await confirm({
        title: 'טעינת גיבוי',
        body: `${b.bud_projects.length} פרויקטים ו-${b.bud_expenses.length} הוצאות ייטענו. פרויקט שכבר קיים כאן יחזור בדיוק למה שבגיבוי, ומה שנוסף בו מאז יימחק. גם ההגדרות יוחלפו. מומלץ להוריד קודם גיבוי של המצב הנוכחי.`,
        action: 'טעינה',
      })
    )
      void restore(adopt(b, db))
  }
  const toggle = (k, text, note, off = false) => (
    <div>
      <label className="check">
        <input type="checkbox" checked={s[k]} disabled={off} onChange={(e) => save({ [k]: e.target.checked })} /> <b>{text}</b>
      </label>
      <p className="muted small" style={{ paddingInlineStart: 28 }}>
        {note}
      </p>
    </div>
  )
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <h1>הגדרות</h1>
      <section className="sheet">
        <div className="sheet__head">
          <h2>הודעות וואטסאפ</h2>
        </div>
        <div className="sheet__body stack stack--s">
          <div>
            <h3>מי מקבל</h3>
            <ul>
              {s.recipients.map((r) => (
                <li key={r} className="row row--between" style={{ borderBottom: '1px solid var(--line)' }}>
                  <span dir="ltr" className="num">
                    {showPhone(r)}
                  </span>
                  <button
                    className="icon"
                    aria-label={`הסרת ${showPhone(r)}`}
                    onClick={() => save({ recipients: s.recipients.filter((x) => x !== r), ...(s.recipients.length === 1 ? { wa_enabled: false } : {}) }, 'המספר הוסר')}
                  >
                    <Trash2 size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={addPhone}>
            <Field label="מספר טלפון" error={bad}>
              <input className="input" type="tel" dir="ltr" placeholder="050-1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <button className="btn">
              <Plus size={18} aria-hidden />
              הוספה
            </button>
          </form>
          {toggle(
            'wa_enabled',
            'לשלוח הודעה בבוקר',
            'כל הוצאה שממתינה לתשלום ויש לה תאריך מקבלת תזכורת עם הסכום, יום לפני וביום התשלום. הכול מגיע בהודעה אחת בבוקר.',
            !s.recipients.length,
          )}
          {toggle('wa_overrun', 'להודיע גם על חריגה מהתקציב', 'פעם אחת לכל קטגוריה שעברה את התקציב שלה.')}
          <div>
            <button className="btn" disabled={sending || !s.recipients.length} onClick={() => void test()}>
              {sending ? 'שולח…' : 'שליחת הודעת בדיקה'}
            </button>
          </div>
        </div>
      </section>
      <section className="sheet">
        <div className="sheet__head">
          <h2>תקציב ותשלומים</h2>
        </div>
        <div className="sheet__body stack stack--s">
          <div style={{ maxWidth: 280 }}>
            <Field label="להזהיר כשקטגוריה מגיעה ל (%)" hint="מהאחוז הזה היא תסומן ״קרוב לתקרה״">
              <input
                className="input input--num"
                inputMode="numeric"
                value={near}
                onChange={(e) => setNear(e.target.value)}
                onBlur={() => {
                  const n = Number(near)
                  if (Number.isInteger(n) && n >= 50 && n <= 100) {
                    if (n !== s.near_pct) save({ near_pct: n })
                  } else {
                    setNear(String(s.near_pct))
                    toast('אחוז בין 50 ל-100', { bad: true })
                  }
                }}
              />
            </Field>
          </div>
          {toggle('auto_mark_paid', 'לסמן ״שולם״ אוטומטית אחרי מועד התשלום', 'כך עבדה המערכת הקודמת. כשזה כבוי, תשלום שעבר מועדו מסומן באיחור עד שתאשרו ששולם.')}
        </div>
      </section>
      <section className="sheet">
        <div className="sheet__head">
          <h2>גיבוי</h2>
        </div>
        <div className="sheet__body stack stack--s">
          <p className="muted">קובץ אחד עם כל הנתונים: פרויקטים, תקציבים, הוצאות, ספקים ותזכורות. מסמכים מצורפים לא נכללים בו.</p>
          <div className="row">
            <button className="btn" onClick={() => saveFile(JSON.stringify({ ...db, bud_shares: [] }), `גיבוי תקציב ${today}.json`, 'application/json')}>
              <Download size={18} aria-hidden />
              הורדת גיבוי
            </button>
            <label className="btn" style={{ cursor: 'pointer', position: 'relative' }}>
              <Upload size={18} aria-hidden />
              טעינת גיבוי
              <input
                type="file"
                accept=".json,application/json"
                className="sr"
                onChange={(e) => {
                  void load(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
          </div>
        </div>
      </section>
    </div>
  )
}
