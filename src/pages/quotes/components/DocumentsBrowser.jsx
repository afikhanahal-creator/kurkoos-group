import { ChevronDown, FilePlus2, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { api, messageOf } from '../lib/client.js'
import { DOC_TYPES } from '../lib/model.js'
import { DocumentRow } from './DocumentRow.jsx'
import { buttonClass, Field, toast } from './ui.jsx'

export function DocumentsBrowser({ initial }) {
  const [docs, setDocs] = useState(initial)
  const [filter, setFilter] = useState({ q: '', type: '', from: '', to: '', archived: false })
  const touched = useRef(false)
  const set = (change) => {
    touched.current = true
    setFilter((f) => ({ ...f, ...change }))
  }
  const filtered = Boolean(filter.q || filter.type || filter.from || filter.to)

  useEffect(() => {
    if (!touched.current) return
    let current = true
    const timer = setTimeout(async () => {
      const query = new URLSearchParams({ q: filter.q, type: filter.type, from: filter.from, to: filter.to, archived: filter.archived ? '1' : '' })
      try {
        const found = await api(`/documents?${query}`)
        if (current) setDocs(found)
      } catch (error) {
        if (current) toast(messageOf(error), { bad: true })
      }
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [filter])

  return (
    <>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-end lg:gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-soft" aria-hidden />
        <input type="search" aria-label="חיפוש" placeholder="חיפוש לפי שם, לקוח, נושא או מספר" className="input min-h-14 ps-12 text-lg" value={filter.q} onChange={(e) => set({ q: e.target.value })} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:mt-0 lg:[&_.input]:min-h-14">
        <Field label="סוג מסמך">
          <select className="input" value={filter.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">הכול</option>
            {Object.entries(DOC_TYPES).map(([key, t]) => (
              <option key={key} value={key}>
                {t.plural}
              </option>
            ))}
          </select>
        </Field>
        <Field label="איפה לחפש">
          <select className="input" value={filter.archived ? '1' : ''} onChange={(e) => set({ archived: e.target.value === '1' })}>
            <option value="">מסמכים פעילים</option>
            <option value="1">ארכיון</option>
          </select>
        </Field>
      </div>
      </div>
      <details className="group mt-1">
        <summary className="inline-flex min-h-11 items-center font-semibold text-steel hover:underline">סינון לפי תאריך{(filter.from || filter.to) && ' (פעיל)'}<ChevronDown className="ms-1 size-5 transition-transform group-open:rotate-180" aria-hidden /></summary>
        <div className="grid max-w-xl grid-cols-2 gap-3">
        <Field label="מתאריך">
          <input type="date" className="input" value={filter.from} max={filter.to || undefined} onChange={(e) => set({ from: e.target.value })} />
        </Field>
        <Field label="עד תאריך">
          <input type="date" className="input" value={filter.to} min={filter.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </Field>
        </div>
      </details>

      {docs.length ? (
        <ul className="panel mt-3 divide-y divide-rule overflow-hidden not-has-[>li:not(:empty)]:hidden">
          {docs.map((doc) => (
            <li key={doc.id}>
              <DocumentRow doc={doc} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel mt-3 px-6 py-10 text-center">
          <p className="mb-5 text-soft">{filtered ? 'לא נמצאו מסמכים שמתאימים לחיפוש.' : filter.archived ? 'הארכיון ריק.' : 'עוד אין מסמכים.'}</p>
          {!filtered && !filter.archived && (
            <Link to="/documents/new" className={buttonClass('primary')}>
              <FilePlus2 className="size-5" aria-hidden />
              הצעת מחיר חדשה
            </Link>
          )}
        </div>
      )}
    </>
  )
}
