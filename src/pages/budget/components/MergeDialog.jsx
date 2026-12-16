import { useState } from 'react'
import { useStore } from '../lib/store.jsx'
import { Dialog, Picker } from './Ui.jsx'

/* moves everything from one category or supplier to another, and removes the first */
export function MergeDialog({ table, from, uses, options, start = null, onDone, onClose }) {
  const { merge } = useStore(),
    [into, setInto] = useState(start),
    [busy, setBusy] = useState(false),
    target = options.find((o) => o.id === into)
  const go = async () => {
    if (!target) return
    setBusy(true)
    const ok = await merge(table, from.id, target.id, `״${from.name}״ אוחד לתוך ״${target.name}״`)
    setBusy(false)
    if (ok) {
      onDone?.()
      onClose()
    }
  }
  return (
    <Dialog title={`איחוד של ״${from.name}״`} onClose={onClose}>
      <div className="dialog__body">
        <p>
          {uses === 1 ? 'רשומה אחת תעבור' : `${uses} רשומות יעברו`} לשם שתבחרו, ו״{from.name}״ יימחק. אי אפשר לבטל איחוד.
        </p>
        <div className="field">
          <span>לאחד לתוך</span>
          <Picker label="לאחד לתוך" value={into} options={options.filter((o) => o.id !== from.id)} onPick={setInto} />
        </div>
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
