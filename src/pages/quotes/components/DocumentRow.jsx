import { Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { api, messageOf } from '../lib/client.js'
import { DOC_TYPES } from '../lib/model.js'
import { formatDate, formatMoney } from '../lib/money.js'
import { Button, Field, IconButton, Modal, toast } from './ui.jsx'

/** The name a document has in the lists. It is never printed on the document and never reaches the customer. */
export function RenameDialog({ name, placeholder, onSave, onClose }) {
  const [value, setValue] = useState(name)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  // after the dialog has opened, which puts the focus on its close button
  useEffect(() => input.current.select(), [])
  return (
    <Modal title="שם המסמך" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await onSave(value.trim())
            onClose()
          } catch (error) {
            toast(messageOf(error), { bad: true })
            setBusy(false)
          }
        }}
      >
        <Field label="איך לקרוא למסמך ברשימה?" hint="השם הזה מופיע רק אצלכם. הלקוח לא רואה אותו.">
          <input ref={input} className="input text-lg" autoComplete="off" maxLength={120} placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button type="submit" busy={busy}>
            שמירה
          </Button>
          <Button variant="secondary" onClick={onClose}>
            ביטול
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function Row({ to, name, fallback, details, end, children, onRename }) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="flex items-center transition-colors hover:bg-ground">
      <Link to={to} className="flex min-h-20 min-w-0 flex-1 items-center gap-3 py-3 ps-4 -outline-offset-3 sm:gap-4 sm:ps-5">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg leading-snug font-semibold">{name || fallback}</span>
          <span className="block truncate text-[0.9375rem] text-soft">{details}</span>
        </span>
        <span className="shrink-0 text-left">{end}</span>
      </Link>
      <IconButton label={`שינוי השם: ${name || fallback}`} className="mx-1 sm:mx-2" onClick={() => setEditing(true)}>
        <Pencil className="size-5" aria-hidden />
      </IconButton>
      {children}
      {editing && <RenameDialog name={name} placeholder={fallback} onSave={onRename} onClose={() => setEditing(false)} />}
    </div>
  )
}

export function DocumentRow({ doc }) {
  const [name, setName] = useState(doc.name)
  const number = (
    <>
      {DOC_TYPES[doc.type].label} <span className="num">{doc.number}</span>
    </>
  )
  const known = doc.clientName || doc.subject
  const more = [name && doc.clientName, (name || doc.clientName) && doc.subject].filter(Boolean)
  return (
    <Row
      to={`/documents/${doc.id}`}
      name={name}
      fallback={known || `${DOC_TYPES[doc.type].label} ${doc.number}`}
      details={
        <>
          {name || known ? number : 'בלי שם לקוח'}
          {more.length > 0 && `, ${more.join(', ')}`}
        </>
      }
      end={
        <>
          <span className="num block text-lg font-bold">{formatMoney(doc.total)}</span>
          <span className="block text-[0.9375rem] text-soft">
            {doc.internal && 'פנימי, '}
            <span className={doc.status === 'sent' ? 'font-semibold text-good' : ''}>{doc.status === 'sent' ? 'נשלח' : 'טיוטה'}</span> <span className="num">{formatDate(doc.date)}</span>
          </span>
        </>
      }
      onRename={async (next) => {
        await api(`/documents/${doc.id}`, 'PATCH', { name: next })
        setName(next)
      }}
    />
  )
}

/** Photos that were uploaded and are not a document yet. */
export function ScanRow({ scan, children }) {
  const [name, setName] = useState(scan.name)
  const when = new Date(scan.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  return (
    <Row
      to={`/scan/${scan.id}`}
      name={name}
      fallback="סריקה בכתב יד"
      details={`${scan.pages === 1 ? 'עמוד אחד' : `${scan.pages} עמודים`}, הועלה ${when}`}
      end={<span className="rounded-md bg-check-bg px-2 py-1 text-[0.9375rem] font-semibold text-check">לבדיקה</span>}
      onRename={async (next) => {
        await api(`/scans/${scan.id}`, 'PATCH', { name: next })
        setName(next)
      }}
    >
      {children}
    </Row>
  )
}
