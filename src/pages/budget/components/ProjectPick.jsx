import { FolderPlus, ScanSearch } from 'lucide-react'
import { useId, useState } from 'react'
import { nameTaken, newProject } from '../lib/places.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { AmountInput, Dialog, Field, parseAmount, Picker } from './Ui.jsx'

/* opening a project from inside another task: a name is enough. It is a full project at once, everywhere in the system */
export function QuickProject({ onMade, onClose }) {
  const { db, add } = useStore(),
    [name, setName] = useState(''),
    [address, setAddress] = useState(''),
    [budget, setBudget] = useState(''),
    [tried, setTried] = useState(false),
    [busy, setBusy] = useState(false)
  const b = parseAmount(budget || '0'),
    bad = { name: name.trim() ? nameTaken(name, db.bud_projects) : 'תנו שם לפרויקט', budget: b === null || b < 0 ? 'הקלידו סכום' : '' }
  const submit = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    setTried(true)
    if (bad.name || bad.budget || busy) return
    setBusy(true)
    const row = newProject(newId(), stamp(), { name, address, budget: b })
    const ok = await add('bud_projects', [row], `הפרויקט ${row.name} נוצר`)
    setBusy(false)
    if (!ok) return
    onMade(row.id)
    onClose()
  }
  return (
    <Dialog title="פרויקט חדש" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body stack">
          <Field label="שם הפרויקט" error={tried || name.trim().length > 2 ? bad.name : ''}>
            <input className="input" data-focus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="כתובת" hint="עוזרת לזהות לבד לאיזה פרויקט שייכת חשבונית">
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="לא חובה" />
          </Field>
          <Field label="תקציב לפני מע״מ" error={tried ? bad.budget : ''} hint="לא חובה. אפשר להשלים אחר כך בדף הפרויקט">
            <AmountInput value={budget} onChange={setBudget} />
          </Field>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main" disabled={busy}>
            {busy ? 'יוצר…' : 'יצירת הפרויקט'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/* every active project, a new one, or "several": value is an id, 'mixed' or '' */
export function ProjectPick({ value, onChange, labelledby, disabled }) {
  const { db } = useStore(),
    [making, setMaking] = useState(false),
    name = useId(),
    active = db.bud_projects.filter((p) => p.status === 'active'),
    many = active.length > 8
  const card = (id, title, text, Icon) => (
    <label key={id}>
      <input type="radio" name={name} className="sr" checked={value === id} disabled={disabled} onChange={() => onChange(id)} />
      <span>
        <b>
          {Icon && <Icon size={18} aria-hidden />} {title}
        </b>
        {text && <small>{text}</small>}
      </span>
    </label>
  )
  return (
    <>
      {many && <Picker label="פרויקט" placeholder="בחירת פרויקט" value={value === 'mixed' ? '' : value} options={active.map((p) => ({ id: p.id, name: p.name }))} onPick={(id) => id && onChange(id)} />}
      <div className="assign__list" role="radiogroup" aria-labelledby={labelledby}>
        {!many && active.map((p) => card(p.id, p.name, p.address !== p.name && p.address))}
        {active.length > 1 && card('mixed', 'כמה פרויקטים', 'המערכת תציע פרויקט לכל מסמך', ScanSearch)}
        <button type="button" className="assign__new" disabled={disabled} onClick={() => setMaking(true)}>
          <FolderPlus size={20} aria-hidden /> פרויקט חדש
        </button>
      </div>
      {making && <QuickProject onMade={onChange} onClose={() => setMaking(false)} />}
    </>
  )
}
