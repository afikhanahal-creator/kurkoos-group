import { Check, ScanText, TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { explain, readDoc, uploadDoc } from '../lib/backend.js'
import { adds, payChange, whoIs } from '../lib/docs.js'
import { money, showDate } from '../lib/format.js'
import { newId, stamp, useStore } from '../lib/store.jsx'
import { FilePick, Select } from './Ui.jsx'

const DOC_TYPES = 'application/pdf,image/jpeg,image/png,image/webp'

/* An attached invoice is read as soon as it is chosen. done(reading) fills the form; what a person wrote already stays */
export function useReader(first, done) {
  const [file, setFile] = useState(first?.file ?? null),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(first?.reading ?? null),
    [problem, setProblem] = useState(''),
    run = useRef(0),
    tell = useRef(done)
  tell.current = done // the answer arrives seconds later, and must see what was typed meanwhile
  const pick = async (f) => {
    const mine = ++run.current
    setFile(f)
    setReading(null)
    setProblem('')
    setBusy(!!f)
    if (!f) return tell.current?.(null)
    try {
      const r = await readDoc(f)
      if (mine !== run.current) return
      setReading(r)
      tell.current?.(r)
    } catch (e) {
      if (mine === run.current) setProblem(explain(e))
    }
    if (mine === run.current) setBusy(false)
  }
  return { file, reading, problem, busy, pick }
}

export function DocPick({ reader, text, children }) {
  const { file, reading: r, problem, busy, pick } = reader
  return (
    <div className="docread">
      <FilePick label="חשבונית או קבלה" accept={DOC_TYPES} file={file} text={text} onPick={(f) => void pick(f)} />
      <div aria-live="polite">
        {busy && (
          <p className="docread__say">
            <ScanText size={18} aria-hidden className="docread__scan" /> קורא את המסמך. זה לוקח כמה שניות, ואפשר להמשיך למלא.
          </p>
        )}
        {problem && (
          <p className="docread__say">
            <TriangleAlert size={18} aria-hidden /> {problem}
          </p>
        )}
        {r && (
          <p className="docread__say">
            {r.unsure || !r.invoice || r.foreign ? <TriangleAlert size={18} aria-hidden /> : <Check size={18} aria-hidden className="ok" />}
            {!r.invoice
              ? 'זה לא נראה כמו חשבונית או קבלה. בדקו שבחרתם את הקובץ הנכון.'
              : r.foreign
                ? 'הסכום במסמך הוא במטבע זר, ולכן לא מילאנו אותו.'
                : r.unsure
                  ? 'המסמך לא לגמרי ברור. בדקו את הסכום ואת שם הספק מול המקור.'
                  : 'הפרטים נקראו מהמסמך. בדקו אותם לפני השמירה.'}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}

/* ---------- who the document is from ---------- */
const told = (c) =>
  [c.vat_id && `ח״פ ${c.vat_id}`, c.phone && `טלפון ${c.phone}`, c.email].filter(Boolean).map((t, i, all) => (
    <span key={t} className="keep">
      <bdi>{t}</bdi>
      {i < all.length - 1 && ',\u00a0'}
    </span>
  ))
/* the answer before anybody chose: somebody who is here for certain, a new one, or a question */
export const firstWho = (from, suppliers) => {
  const w = whoIs(from, suppliers)
  return w.id ?? (w.near.length || !w.fresh ? null : 'new')
}
export function Who({ from, value, onChange }) {
  const { db } = useStore(),
    w = whoIs(from, db.bud_suppliers),
    s = db.bud_suppliers.find((x) => x.id === value)
  if (!from.name && !from.vat_id) return <p className="muted small">שם הספק לא נמצא במסמך.</p>
  const more = s ? told(adds(from, s)) : []
  return (
    <div className="docread__who">
      {w.near.length > 0 && !w.id && (
        <div className="field">
          <span>
            במסמך כתוב {from.name || from.vat_id}. מי זה?
          </span>
          <Select label={`מי זה ${from.name}`} placeholder="בחירה" value={value} onChange={onChange} options={[...w.near.map((n) => ({ id: n.id, name: `זה ${n.name}` })), ...(w.fresh ? [{ id: 'new', name: 'ספק חדש, להוסיף' }] : [])]} />
        </div>
      )}
      {value === 'new' && (
        <p>
          ספק חדש: <b>{from.name}</b>
          {told(from).length > 0 && <>, {told(from)}</>}. ייכנס לרשימת הספקים בשמירה.
        </p>
      )}
      {s && (
        <p>
          ספק: <b>{s.name}</b>
          {more.length ? <>. יושלמו: {more}.</> : ', כבר ברשימה.'}
        </p>
      )}
    </div>
  )
}

/* writing: the supplier (new, or what is missing on one that is here) and the document on an expense that is here */
export function useIntake() {
  const { db, add, edit, toast } = useStore()
  /* -> the id of the supplier, or null when the write failed */
  const keepSupplier = async (from, who) => {
    if (who === 'new') {
      const id = newId(),
        name = db.bud_suppliers.some((s) => s.name === from.name) ? `${from.name} (${from.vat_id || 2})` : from.name
      return (await add('bud_suppliers', [{ id, name, phone: from.phone, email: from.email, vat_id: from.vat_id, notes: '', fin_supplier_id: null, created_at: stamp() }], '')) ? id : null
    }
    const s = db.bud_suppliers.find((x) => x.id === who),
      c = s ? adds(from, s) : {}
    return !Object.keys(c).length || (await edit('bud_suppliers', [s.id], c, '')) ? who : null
  }
  const store = async (file) => {
    try {
      return await uploadDoc(file)
    } catch (x) {
      toast(x instanceof Error && x.message === 'too big' ? 'הקובץ גדול מ-4MB. צמצמו אותו ונסו שוב.' : `המסמך לא עלה. ${explain(x)}`, { bad: true })
      return null
    }
  }
  const attach = async (file, e, { invoice_no = '', fin_document_id = null, pay = null } = {}) => {
    const doc_path = await store(file)
    return !!doc_path && (await edit('bud_expenses', [e.id], { ...payChange(e, pay), doc_path, ...(!e.invoice_no && invoice_no && { invoice_no }), ...(!e.fin_document_id && fin_document_id && { fin_document_id }) }, 'המסמך צורף להוצאה'))
  }
  return { keepSupplier, store, attach }
}

/* an expense that is here already, in one line */
export function ExpenseLine({ e }) {
  const { db } = useStore(),
    of = (t, id) => db[t].find((x) => x.id === id)?.name
  return (
    <span>
      <b className="num">{money(e.gross)}</b> {[of('bud_categories', e.category_id), of('bud_projects', e.project_id), showDate(e.paid_date ?? e.due_date ?? e.date), e.invoice_no && `חשבונית ${e.invoice_no}`].filter(Boolean).join(', ')}
    </span>
  )
}
