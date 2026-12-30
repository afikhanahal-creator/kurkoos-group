import { useState } from 'react'
import { isMail, mailFix } from '../../lib/academy/meetInvite.js'
import { Button, TextInput } from '../../components/astryx/Office.jsx'

/* The people who get the summaries: add, correct a name or a mail, and remove (owner, 2026-12-30: a mail was typed with .co at its end).
   Removing asks inside the row, never in a window of the browser, which some browsers do not show */
export function PersonForm({ first, busy, onSave, onClose }) {
  const [f, setF] = useState({ name: first?.name || '', email: first?.email || '' }), fix = mailFix(f.email), same = first && f.name.trim() === first.name && f.email.trim().toLowerCase() === first.email
  return <form className="rcp-add" onSubmit={(e) => { e.preventDefault(); onSave({ name: f.name.trim(), email: f.email.trim() }) }}>
    {first ? first.app && <p>זה גם המייל שאיתו נכנסים לקורס. אם משנים אותו, הכניסה תהיה עם המייל החדש, והחיבורים הפתוחים ייסגרו.</p> : <p><b>מישהו שיקבל סיכומים במייל, בלי גישה לקורס.</b> אין סיסמה, ואין כניסה לאפליקציה.</p>}
    <TextInput label="שם" hasAutoFocus value={f.name} onChange={(name) => setF({ ...f, name })} /><TextInput label="מייל" type="email" value={f.email} onChange={(email) => setF({ ...f, email })} />
    {fix && <p className="rcp-fix" role="status">אולי יש טעות בכתובת. <button type="button" className="ap-link" onClick={() => setF({ ...f, email: fix })}>לתקן ל-<bdi dir="ltr">{fix}</bdi></button></p>}
    <div className="rcp-acts"><Button type="submit" variant="primary" label={first ? 'שמירה' : 'הוספה'} isLoading={busy} isDisabled={busy || same || f.name.trim().length < 2 || !isMail(f.email)} /><Button variant="ghost" label="ביטול" isDisabled={busy} onClick={onClose} /></div>
  </form>
}
export default function People({ list, sent, busy, onSave, onRemove }) {
  const [at, setAt] = useState(null), is = (k, how) => at?.how === how && at.email === k.email
  if (!list.length) return <p className="rcp-none">עוד אין אנשים ברשימה.</p>
  return <ul className="rcp-people" aria-label="האנשים ברשימה">{list.map((k) => { const n = sent.filter((x) => x.email === k.email && x.state === 'sent').length; return <li key={k.email}>
    {is(k, 'edit') ? <PersonForm first={k} busy={busy} onClose={() => setAt(null)} onSave={async (p) => { if (await onSave(p, k)) setAt(null) }} /> : is(k, 'cut') ? <div className="rcp-cut" role="alert"><p><b>למחוק את {k.name}?</b> <bdi dir="ltr">{k.email}</bdi> יוסר גם מהרשימה של הזימונים. מיילים וזימונים שכבר נשלחו לא מתבטלים.</p><div className="rcp-acts"><Button variant="destructive" label="מחיקה" isLoading={busy} isDisabled={busy} onClick={async () => { if (await onRemove(k)) setAt(null) }} /><Button variant="ghost" label="ביטול" isDisabled={busy} onClick={() => setAt(null)} /></div></div>
      : <div className="rcp-p"><span><b>{k.name}</b><bdi dir="ltr">{k.email}</bdi><small>{k.app ? 'סטודנט עם גישה לקורס' : 'סיכומים בלבד'}{n ? `, ${n === 1 ? 'סיכום אחד נשלח' : `${n} סיכומים נשלחו`}` : ''}</small>{mailFix(k.email) && <em>אולי יש טעות בכתובת</em>}</span><div><Button size="sm" label="עריכה" aria-label={`עריכת ${k.name}, ${k.email}`} isDisabled={busy} onClick={() => setAt({ how: 'edit', email: k.email })} />{k.app ? <small>מוחקים בטאב סטודנטים</small> : <Button size="sm" variant="ghost" label="מחיקה" aria-label={`מחיקת ${k.name}, ${k.email}`} isDisabled={busy} onClick={() => setAt({ how: 'cut', email: k.email })} />}</div></div>}
  </li> })}</ul>
}
