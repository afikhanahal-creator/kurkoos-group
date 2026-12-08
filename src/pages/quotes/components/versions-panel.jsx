import { useEffect, useState } from 'react'
import { get, messageOf, post } from '../lib/client.js'
import { formatMoney } from '../lib/money.js'
import { Button, Modal, toast } from './ui.jsx'

export function VersionsPanel({ docId, onClose, onRestored }) {
  const [versions, setVersions] = useState(null)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    get('versions', { id: docId }).then(setVersions, (e) => {
      toast(messageOf(e), { bad: true })
      setVersions([])
    })
  }, [docId])
  return (
    <Modal title="גרסאות קודמות" onClose={onClose}>
      {!versions ? (
        <p className="text-soft">טוען</p>
      ) : versions.length === 0 ? (
        <p className="text-soft">עוד אין גרסאות קודמות. הן נשמרות לבד בזמן העריכה.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-4 py-3">
              <span>
                <span className="block font-semibold">
                  {new Date(v.createdAt).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })}
                </span>
                <span className="text-[0.9375rem] text-soft">
                  {v.lines} שורות, <span className="num">{formatMoney(v.total)}</span>
                </span>
              </span>
              <Button
                variant="secondary"
                busy={busy === v.id}
                disabled={busy !== ''}
                onClick={async () => {
                  setBusy(v.id)
                  try {
                    onRestored(await post('restore', { id: docId, versionId: v.id }))
                  } catch (e) {
                    toast(messageOf(e), { bad: true })
                    setBusy('')
                  }
                }}
              >
                שחזור
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
