import { useMemo, useState } from 'react'
import { useFinance } from './FinanceApp.jsx'
import * as api from './api.js'
import { money, signedTotal } from './format.js'
import { Field, Icon, Modal } from './ui.jsx'
import { moments } from './moments.js'
import { saveBlob } from './zip.js'

/* One email with the chosen documents: originals attached, a CSV summary, and a table in the body. */
export default function SendToAccountant({ docs, period, onClose, onSent, markDefault = false }) {
  const { businesses, settings, reload } = useFinance()
  const sendable = docs.filter((d) => !['rejected', 'duplicate', 'archived'].includes(d.status))
  const fixed = typeof settings?.accountant_email === 'string' ? settings.accountant_email : ''
  const suggested = useMemo(() => { const own = [...new Set(sendable.map((d) => businesses.find((b) => b.id === d.business_id)?.accountant_email).filter(Boolean))]; return own.length ? own : fixed ? [fixed] : [] }, [sendable, businesses, fixed])
  const [to, setTo] = useState(suggested.join(', '))
  const [note, setNote] = useState('')
  const [ccMe, setCcMe] = useState(true)
  const [mark, setMark] = useState(markDefault)
  const [bundle, setBundle] = useState(true)
  const [peek, setPeek] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const total = sendable.reduce((s, d) => s + signedTotal(d), 0)
  const notApproved = sendable.filter((d) => !['approved', 'sent'].includes(d.status)).length
  const markable = sendable.filter((d) => d.status === 'approved' && !d.exported_at)

  const send = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const r = await api.callServer('send-to-accountant', { ids: sendable.map((d) => d.id), to, note, cc_me: ccMe, period, mark: mark && markable.length > 0, bundle })
      if (r.marked) await reload()
      moments.send({ from: e.nativeEvent?.submitter || document.activeElement, title: `נשלח לרו״ח: ${r.sent === 1 ? 'מסמך אחד' : `${r.sent} מסמכים`}`, sub: `${r.to.join(', ')}${r.bundled ? ` · קובץ PDF אחד, ${r.bundled.pages} עמודים` : ''}` })
      onSent(r)
    } catch (e2) { setErr(e2.message) } finally { setBusy(false) }
  }

  // look at the bound file before it goes
  const preview = async () => {
    setErr(''); setPeek(true)
    try {
      const r = await api.callServer('bundle-pdf', { ids: sendable.map((d) => d.id), period })
      const bin = atob(r.pdf); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), r.name)
    } catch (e2) { setErr(e2.message) } finally { setPeek(false) }
  }

  return (
    <Modal title="שליחה לרואה החשבון" onClose={onClose} footer={<><button type="submit" form="fin-send" className="fin-btn fin-btn--primary" disabled={busy || !sendable.length}><Icon name="send" size={17} /> {busy ? 'שולח…' : `שליחת ${sendable.length === 1 ? 'מסמך אחד' : `${sendable.length} מסמכים`}`}</button><button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>ביטול</button></>}>
      <div className="fin-send__sum">
        <div><span>מסמכים</span><strong>{sendable.length}</strong></div>
        <div><span>סה״כ</span><strong>{money(total)}</strong></div>
        {period && <div><span>תקופה</span><strong>{period}</strong></div>}
      </div>
      {docs.length > sendable.length && <p className="fin-muted fin-small">{docs.length - sendable.length === 1 ? 'מסמך אחד כפול, נדחה או בארכיון לא יישלח.' : `${docs.length - sendable.length} מסמכים כפולים, נדחים או בארכיון לא יישלחו.`}</p>}
      {notApproved > 0 && <p className="fin-note fin-note--warn"><Icon name="alert" size={16} /> {notApproved === 1 ? 'מסמך אחד עוד לא אושר' : `${notApproved} מסמכים עוד לא אושרו`}. הם יישלחו, ובמייל יצוין שהם ממתינים לאישור.</p>}
      <form id="fin-send" className="fin-form__grid" onSubmit={send} noValidate>
        <Field label="אל" wide tone={err ? 'error' : undefined} hint={err || (suggested.length ? 'המייל של רו״ח מההגדרות. אפשר להוסיף כתובות, מופרדות בפסיק' : 'אין מייל רו״ח קבוע בהגדרות. הקלידו כתובת')}>
          <input type="email" multiple dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} placeholder="cpa@example.co.il" required autoComplete="email" />
        </Field>
        <Field label="הודעה (לא חובה)" wide><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="שלום, מצורפות החשבוניות של החודש." /></Field>
        <div className="fin-field--wide fin-send__bundle">
          <label className="fin-check"><input type="checkbox" checked={bundle} onChange={(e) => setBundle(e.target.checked)} /> כל המסמכים בקובץ PDF אחד מאוגד: תוכן עניינים בהתחלה, וכל מסמך בעמוד משלו</label>
          {bundle && sendable.length > 0 && <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" disabled={peek} onClick={preview}><Icon name="download" size={15} /> {peek ? 'מאגד…' : 'הורדת ה-PDF לבדיקה'}</button>}
        </div>
        <label className="fin-check fin-field--wide"><input type="checkbox" checked={ccMe} onChange={(e) => setCcMe(e.target.checked)} /> לשלוח לי עותק</label>
        {markable.length > 0 && <label className="fin-check fin-field--wide"><input type="checkbox" checked={mark} onChange={(e) => setMark(e.target.checked)} /> לסמן את {markable.length === 1 ? 'המסמך המאושר' : `${markable.length} המסמכים המאושרים`} כ"נשלח לרו״ח" (נרשם בהיסטוריית הייצוא)</label>}
      </form>
      <p className="fin-muted fin-small">{bundle ? 'המסמכים יוצאו בקובץ PDF אחד, יחד עם קובץ Excel (סיכום לפי קטגוריה וספק) וקובץ CSV לקליטה בתוכנה. מסמך שאי אפשר לשלב (Word, PDF מוצפן) מצורף בנפרד. אם הקובץ המאוגד גדול מ-25MB, המסמכים נשלחים כקבצים נפרדים.' : 'הקבצים המקוריים מצורפים למייל עם קובץ Excel (סיכום לפי קטגוריה וספק) וקובץ CSV לקליטה בתוכנה. אם הם גדולים מ-25MB ביחד, השאר נשלחים כקישורים בתוקף 7 ימים.'}</p>
    </Modal>
  )
}
