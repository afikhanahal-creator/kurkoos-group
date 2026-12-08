import { Pencil, RotateCcw, Trash2 } from 'lucide-react'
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
      <IconButton label={`שינוי השם: ${name || fallback}`} className="last:me-1 sm:last:me-2" onClick={() => setEditing(true)}>
        <Pencil className="size-5" aria-hidden />
      </IconButton>
      {children}
      {editing && <RenameDialog name={name} placeholder={fallback} onSave={onRename} onClose={() => setEditing(false)} />}
    </div>
  )
}

export function DocumentRow({ doc }) {
  const [name, setName] = useState(doc.name)
  const [gone, setGone] = useState(false)
  // no question first: it goes to the recycle bin, and comes back with one click
  const remove = async (deleted) => {
    try {
      await api(`/documents/${doc.id}`, 'PATCH', { deleted })
      setGone(deleted)
      if (deleted) toast('המסמך הועבר לסל המחזור.', { action: { label: 'ביטול', run: () => remove(false) } })
    } catch (error) {
      toast(messageOf(error), { bad: true })
    }
  }
  if (gone) return null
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
    >
      <IconButton label={`מחיקה: ${name || known || doc.number}`} className="me-1 hover:text-bad sm:me-2" onClick={() => remove(true)}>
        <Trash2 className="size-5" aria-hidden />
      </IconButton>
    </Row>
  )
}

/** A document in the recycle bin: what it was, and the way back. */
export function DeletedRow({ doc }) {
  const [busy, setBusy] = useState(false)
  const [back, setBack] = useState(false)
  const title = `${DOC_TYPES[doc.type].label} ${doc.number}`
  const name = doc.name || doc.clientName || doc.subject
  if (back) return null
  return (
    <div className="flex min-h-20 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-lg leading-snug font-semibold">{name || title}</span>
        <span className="block text-[0.9375rem] text-soft">
          {name && `${title}, `}<span className="num">{formatMoney(doc.total)}</span>, <span className="num">{formatDate(doc.date)}</span>
        </span>
      </span>
      <Button
        variant="secondary"
        busy={busy}
        aria-label={`שחזור: ${name || title}`}
        onClick={async () => {
          setBusy(true)
          try {
            await api(`/documents/${doc.id}`, 'PATCH', { deleted: false })
            setBack(true)
            toast('המסמך שוחזר וחזר לרשימה.')
          } catch (error) {
            toast(messageOf(error), { bad: true })
            setBusy(false)
          }
        }}
      >
        <RotateCcw className="size-5" aria-hidden />
        שחזור
      </Button>
    </div>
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
