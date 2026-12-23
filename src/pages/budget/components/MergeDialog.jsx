import { useState } from 'react'
import * as api from '../lib/backend.js'
import { moment } from '../lib/moments.js'
import { supplierKey } from '../lib/suppliers.js'
import { useStore } from '../lib/store.jsx'
import { Dialog, Field, Picker } from './Ui.jsx'

/* two categories or suppliers become one, under the name that is chosen: either of the two, or a new one.
   start: the other one, when it is already known. onDone gets the id of the row that is gone */
export function MergeDialog({ table, from, options, start = null, onDone, onClose }) {
  const { work } = useStore(),
    [other, setOther] = useState(start),
    [keep, setKeep] = useState('other'), // whose name stays: other | from | new
    [name, setName] = useState(''),
    [tried, setTried] = useState(false),
    [busy, setBusy] = useState(false)
  const supplier = table === 'bud_suppliers',
    target = options.find((o) => o.id === other),
    text = name.trim(),
    key = (t) => (supplier && supplierKey(t)) || t,
    twin = text && options.find((o) => o.id !== from.id && o.id !== other && key(o.name) === key(text)),
    final = keep === 'new' ? text : keep === 'from' ? from.name : target?.name,
    bad = keep === 'new' && (!text ? 'כתבו את השם' : twin ? `״${twin.name}״ כבר קיים ברשימה` : '')
  const go = async () => {
    setTried(true)
    if (!target || bad) return
    /* the row whose name was chosen is the one that stays */
    const [gone, stays] = keep === 'from' ? [target, from] : [from, target]
    setBusy(true)
    const ok = await work(async () => {
      await api.merge(table, gone.id, stays.id)
      if (final !== stays.name) await api.patch(table, [stays.id], { name: final })
    }, `אוחדו תחת השם ״${final}״`, undefined, moment('merge', table))
    setBusy(false)
    if (ok) {
      onDone?.(gone.id)
      onClose()
    }
  }
  const choice = (id, title) => (
    <label className="choice">
      <input type="radio" name="merge-name" checked={keep === id} onChange={() => setKeep(id)} />
      <b>{title}</b>
    </label>
  )
  return (
    <Dialog title={supplier ? 'איחוד ספקים' : 'איחוד קטגוריות'} onClose={onClose}>
      <div className="dialog__body">
        <Field label={`את מי לאחד עם ״${from.name}״?`}>
          <Picker label={supplier ? 'ספק' : 'קטגוריה'} placeholder={supplier ? 'בחירת ספק' : 'בחירת קטגוריה'} value={other} options={options.filter((o) => o.id !== from.id)} onPick={setOther} />
        </Field>
        {target && (
          <fieldset className="choices">
            <legend>איזה שם יישאר?</legend>
            {choice('other', target.name)}
            {choice('from', from.name)}
            {choice('new', 'שם אחר')}
            {keep === 'new' && (
              <Field label="השם החדש" error={tried || twin ? bad : ''}>
                <input className="input" data-focus value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            )}
          </fieldset>
        )}
        {target && <p className="muted small">כל ההוצאות וההוצאות המתוכננות של שניהם יופיעו תחת השם שבחרתם. אי אפשר לבטל איחוד.</p>}
      </div>
      <div className="dialog__foot">
        <button className="btn" onClick={onClose}>
          ביטול
        </button>
        <button className="btn btn--main" disabled={!target || busy} onClick={() => void go()}>
          {busy ? 'מאחד…' : 'איחוד'}
        </button>
      </div>
    </Dialog>
  )
}
