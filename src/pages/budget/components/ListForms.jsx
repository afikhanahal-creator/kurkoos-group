import { useState } from 'react'
import { OTHER_GROUP } from '../lib/categories.js'
import { addDays } from '../lib/format.js'
import { maybeSame, sameSupplier } from '../lib/suppliers.js'
import { changed, newId, stamp, useStore } from '../lib/store.jsx'
import { useBooks } from './Books.jsx'
import { Dialog, Field, Select, Suggest } from './Ui.jsx'
import { DateField } from './DateField.jsx'

export function SupplierForm({ supplier: s, onClose }) {
  const { db, add, edit } = useStore(),
    [v, setV] = useState({ name: s?.name ?? '', phone: s?.phone ?? '', email: s?.email ?? '', vat_id: s?.vat_id ?? '', trade: s?.trade ?? '', notes: s?.notes ?? '' }),
    [tried, setTried] = useState(false)
  const twin = db.bud_suppliers.find((x) => x.id !== s?.id && sameSupplier(x, v))
  const near = !s && !twin && v.name.trim().length > 2 && db.bud_suppliers.find((x) => maybeSame(x, v))
  const known = useBooks()?.of({ ...v, fin_supplier_id: s?.fin_supplier_id }),
    offer = (k, t) => (!v[k] && t ? <button type="button" className="othernum" onClick={() => setV((o) => ({ ...o, [k]: t }))}>מהנהלת החשבונות: <span dir="ltr">{t}</span></button> : null)
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (!v.name.trim() || twin) return
    const row = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]))
    if (
      s
        ? await edit('bud_suppliers', [s.id], changed(s, row), 'הספק עודכן')
        : await add('bud_suppliers', [{ ...row, id: newId(), fin_supplier_id: null, created_at: stamp() }], 'הספק נוסף')
    )
      onClose()
  }
  const f = (k) => ({ className: 'input', value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) })
  return (
    <Dialog title={s ? 'עריכת ספק' : 'ספק חדש'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="שם" error={tried && !v.name.trim() ? 'תנו שם לספק' : twin ? `הספק ״${twin.name}״ כבר ברשימה` : ''} hint={near ? `דומה ל״${near.name}״ שכבר ברשימה. בדקו שזה לא אותו ספק.` : undefined}>
              <input data-focus {...f('name')} />
            </Field>
            <Field label="טלפון">
              <input type="tel" dir="ltr" {...f('phone')} />
              {offer('phone', known?.phone)}
            </Field>
            <Field label="מייל">
              <input type="email" dir="ltr" {...f('email')} />
              {offer('email', known?.email)}
            </Field>
            <Field label="ח״פ או עוסק מורשה">
              <input inputMode="numeric" dir="ltr" {...f('vat_id')} />
              {offer('vat_id', known?.vat_number || known?.vat_id)}
            </Field>
            <Field label="תחום פעילות">
              <Suggest value={v.trade} placeholder="למשל: חשמל" onChange={(trade) => setV({ ...v, trade })} list={db.bud_suppliers.map((x) => x.trade)} />
            </Field>
            <Field label="הערות" wide>
              <textarea {...f('notes')} />
            </Field>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main">{s ? 'שמירת השינויים' : 'הוספת הספק'}</button>
        </div>
      </form>
    </Dialog>
  )
}

export function CategoryForm({ category: c, onClose }) {
  const { db, add, edit } = useStore(),
    [name, setName] = useState(c?.name ?? ''),
    [group, setGroup] = useState(c?.group_name ?? OTHER_GROUP),
    [tried, setTried] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (!name.trim() || !group.trim()) return
    const same = db.bud_categories.filter((x) => x.group_name === group.trim()),
      sort = c?.group_name === group.trim() ? c.sort : Math.max(...(same.length ? same : db.bud_categories).map((x) => x.sort), 0) + (same.length ? 1 : 10)
    const row = { name: name.trim(), group_name: group.trim(), sort }
    if (
      c ? await edit('bud_categories', [c.id], changed(c, row), 'הקטגוריה עודכנה') : await add('bud_categories', [{ ...row, id: newId(), created_at: stamp() }], 'הקטגוריה נוספה')
    )
      onClose()
  }
  return (
    <Dialog title={c ? 'עריכת קטגוריה' : 'קטגוריה חדשה'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="שם" error={tried && !name.trim() ? 'תנו שם לקטגוריה' : ''}>
              <input className="input" data-focus value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="קבוצה" hint="אפשר לבחור קבוצה קיימת או לכתוב חדשה" error={tried && !group.trim() ? 'בחרו קבוצה' : ''}>
              <Suggest required value={group} onChange={setGroup} list={db.bud_categories.map((x) => x.group_name)} />
            </Field>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main">{c ? 'שמירת השינויים' : 'הוספת הקטגוריה'}</button>
        </div>
      </form>
    </Dialog>
  )
}

export function ReminderForm({ reminder: r, onClose }) {
  const { db, today, add, edit } = useStore(),
    [title, setTitle] = useState(r?.title ?? ''),
    [date, setDate] = useState(r?.remind_on ?? addDays(today, 1)),
    [project, setProject] = useState(r?.project_id ?? ''),
    [wa, setWa] = useState(r?.wa ?? true),
    [tried, setTried] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (!title.trim() || !date) return
    const row = { title: title.trim(), remind_on: date, project_id: project || null, wa }
    if (
      r
        ? await edit('bud_reminders', [r.id], changed(r, row), 'התזכורת עודכנה')
        : await add('bud_reminders', [{ ...row, id: newId(), done: false, created_at: stamp() }], 'התזכורת נוספה')
    )
      onClose()
  }
  return (
    <Dialog title={r ? 'עריכת תזכורת' : 'תזכורת חדשה'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="dialog__body">
          <div className="grid2">
            <Field label="מה לזכור" wide error={tried && !title.trim() ? 'כתבו מה להזכיר' : ''}>
              <input className="input" data-focus value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="מתי" error={tried && !date ? 'בחרו תאריך' : ''}>
              <DateField value={date} onChange={setDate} />
            </Field>
            <Field label="פרויקט">
              <Select label="פרויקט" value={project} onChange={setProject} options={[{ id: '', name: 'כללי' }, ...db.bud_projects.map((p) => ({ id: p.id, name: p.name }))]} />
            </Field>
            <label className="check wide">
              <input type="checkbox" checked={wa} onChange={(e) => setWa(e.target.checked)} /> לשלוח גם בוואטסאפ
            </label>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose}>
            ביטול
          </button>
          <button className="btn btn--main">{r ? 'שמירת השינויים' : 'הוספת התזכורת'}</button>
        </div>
      </form>
    </Dialog>
  )
}
