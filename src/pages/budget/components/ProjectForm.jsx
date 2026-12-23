import { Copy, FileSpreadsheet, ListChecks } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { money } from '../lib/format.js'
import { nameTaken } from '../lib/places.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { AmountInput, Dialog, Field, parseAmount, Segments, Select } from './Ui.jsx'
import { DateField } from './DateField.jsx'

export function ProjectForm({ project: p, onClose }) {
  const { db, add, edit } = useStore(),
    navigate = useNavigate()
  const [name, setName] = useState(p?.name ?? ''),
    [address, setAddress] = useState(p?.address ?? ''),
    [budget, setBudget] = useState(p ? String(p.budget) : '')
  const [vat, setVat] = useState(p?.budget_vat ?? 'excl'),
    [extra, setExtra] = useState(p ? String(p.contingency_pct) : '5'),
    [status, setStatus] = useState(p?.status ?? 'active')
  const [start, setStart] = useState(p?.start_date ?? ''),
    [end, setEnd] = useState(p?.end_date ?? ''),
    [notes, setNotes] = useState(p?.notes ?? ''),
    [from, setFrom] = useState(''),
    [way, setWay] = useState('build')
  const [tried, setTried] = useState(false),
    [busy, setBusy] = useState(false)
  const [near, setNear] = useState(p?.near_pct ? String(p.near_pct) : ''),
    locked = !!p && db.bud_baselines.some((x) => x.project_id === p.id)
  const b = parseAmount(budget || '0'),
    x = parseAmount(extra || '0')
  const plans = db.bud_projects.filter((o) => db.bud_lines.some((l) => l.project_id === o.id))
  const errors = {
    from: !p && way === 'copy' && !from ? 'בחרו פרויקט' : '',
    name: !name.trim() ? 'תנו שם לפרויקט' : p?.name === name.trim() ? '' : nameTaken(name, db.bud_projects, p?.id),
    budget: b === null || b < 0 ? 'הקלידו סכום' : '',
    extra: x === null || x < 0 || x > 100 ? 'אחוז בין 0 ל-100' : '',
    near: near && !/^([1-9]\d?|100)$/.test(near.trim()) ? 'מספר בין 1 ל-100' : '',
    end: start && end && end < start ? 'הסיום לפני ההתחלה' : '',
  }
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(errors).some(Boolean) || busy) return
    setBusy(true)
    const row = {
      name: name.trim(),
      address: address.trim(),
      budget: b,
      budget_vat: vat,
      contingency_pct: x,
      status,
      start_date: start || null,
      end_date: end || null,
      notes: notes.trim(),
      near_pct: near ? Number(near) : null,
    }
    let ok
    if (p) ok = await edit('bud_projects', [p.id], changed(p, row), 'הפרויקט עודכן')
    else {
      const id = newId()
      ok = await add('bud_projects', [{ ...row, id, legacy_id: null, final_cost: null, low_pct: 5, high_pct: 10, created_at: stamp() }], 'הפרויקט נוצר')
      if (ok && way === 'copy') {
        // units first: the lines point at them
        const ids = new Map(db.bud_units.filter((u) => u.project_id === from).map((u) => [u.id, newId()]))
        const units = db.bud_units.filter((u) => ids.has(u.id)).map((u) => ({ ...u, id: ids.get(u.id), project_id: id, created_at: stamp() }))
        const lines = db.bud_lines
          .filter((l) => l.project_id === from)
          .map((l) => ({ ...l, id: newId(), project_id: id, unit_id: l.unit_id ? ids.get(l.unit_id) : null, planned_date: null, created_at: stamp() }))
        if (units.length) await add('bud_units', units)
        if (lines.length) await add('bud_lines', lines)
      }
      if (ok) navigate(`/projects/${id}?tab=budget${way === 'copy' ? '' : `&start=${way}`}`)
    }
    setBusy(false)
    if (ok) onClose()
  }
  const err = (k) => (tried ? errors[k] : '')
  return (
    <Dialog title={p ? 'עריכת הפרויקט' : 'פרויקט חדש'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="שם הפרויקט" error={err('name')}>
              <input className="input" data-focus value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="כתובת">
              <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="לא חובה" />
            </Field>
            <Field label="תקציב" error={err('budget')}>
              <AmountInput value={budget} onChange={setBudget} />
            </Field>
            <div className="field">
              <span>התקציב נכתב</span>
              <Segments
                label="התקציב נכתב"
                value={vat}
                onChange={(x) => !locked && setVat(x)}
                options={[
                  ['excl', 'לפני מע״מ'],
                  ['incl', 'כולל מע״מ'],
                ]}
              />
              <small>{locked ? 'התקציב המקורי ננעל בשיטה הזו, ולכן אי אפשר להחליף.' : 'ההוצאות יושוו לתקציב באותה שיטה.'}</small>
            </div>
            <Field
              label="בצ״מ באחוזים"
              error={err('extra')}
              hint={b && x ? `רזרבה של ${money((b * x) / 100)}, תקרה כוללת ${money(b + (b * x) / 100)}` : 'רזרבה לבלתי צפוי, מעל התקציב'}
            >
              <input className="input input--num" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />
            </Field>
            <Field label="התראה כשנוצלו (%)" error={err('near')} hint={`ריק = ההגדרה הכללית, ${db.bud_settings[0]?.near_pct ?? 85}%`}>
              <input className="input input--num" inputMode="numeric" value={near} placeholder={String(db.bud_settings[0]?.near_pct ?? 85)} onChange={(e) => setNear(e.target.value)} />
            </Field>
            {p && (
              <Field label="מצב">
                <Select label="מצב" value={status} onChange={setStatus} options={[['active', 'פעיל'], ['completed', 'הסתיים'], ['archived', 'בארכיון']]} />
              </Field>
            )}
            <Field label="תחילת הפרויקט">
              <DateField to={end} value={start} onChange={setStart} />
            </Field>
            <Field label="סיום מתוכנן" error={err('end')} hint="כך המערכת משווה את קצב ההוצאות לזמן שעבר">
              <DateField from={start} value={end} onChange={setEnd} />
            </Field>
            {!p && (
              <div className="field wide">
                <span>איך בונים את התקציב</span>
                <div className="ways" role="radiogroup" aria-label="איך בונים את התקציב">
                  {[
                    ['build', ListChecks, 'ממלאים רשימה', 'כל הקטגוריות מוכנות, נשאר למלא סכומים'],
                    ['excel', FileSpreadsheet, 'טוענים מאקסל', 'תבנית מוכנה, או קובץ שלכם'],
                    ...(plans.length ? [['copy', Copy, 'כמו פרויקט קודם', 'אותן קטגוריות ואותם סכומים']] : []),
                  ].map(([id, Icon, title, text]) => (
                    <label key={id} className="way">
                      <input type="radio" name="way" className="sr" checked={way === id} onChange={() => setWay(id)} />
                      <Icon size={22} aria-hidden />
                      <b>{title}</b>
                      <small>{text}</small>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {!p && way === 'copy' && (
              <Field label="איזה פרויקט להעתיק" wide error={err('from')} hint="מעתיקים את התקציב בלבד, בלי ההוצאות">
                <Select label="איזה פרויקט להעתיק" value={from} onChange={setFrom} placeholder="בחירת פרויקט" options={plans.map((o) => [o.id, o.name])} />
              </Field>
            )}
            <Field label="הערות" wide>
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main" disabled={busy}>
            {busy ? 'שומר…' : p ? 'שמירת השינויים' : 'יצירת הפרויקט'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
