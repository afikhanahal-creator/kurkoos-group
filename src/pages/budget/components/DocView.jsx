import { ExternalLink, FileText, Pencil, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { docBlob, explain, financeFile, fileBlob } from '../lib/backend.js'
import { isWaiting } from '../lib/calc.js'
import { moneyExact, showDate } from '../lib/format.js'
import { Link } from '../lib/nav.jsx'
import { loadPdf } from '../lib/pages.js'
import { useStore } from '../lib/store.jsx'
import { HistoryTab } from './ProjectLists.jsx'
import { Dialog } from './Ui.jsx'

/* The paper itself, inside the system, on a computer and on a phone. get() -> a Blob: a PDF of any length, or a picture */
export function Paper({ get, id, title = 'המסמך המקורי' }) {
  const box = useRef(null),
    [file, setFile] = useState(null), // { url, pdf | null }
    [problem, setProblem] = useState(''),
    [zoom, setZoom] = useState(1)
  useEffect(() => {
    let off = false,
      url = '',
      task
    setFile(null)
    setProblem('')
    setZoom(1)
    ;(async () => {
      const blob = await get(),
        head = new TextDecoder('latin1').decode(await blob.slice(0, 1024).arrayBuffer()),
        isPdf = head.includes('%PDF')
      if (off) return
      url = URL.createObjectURL(isPdf ? new Blob([blob], { type: 'application/pdf' }) : blob)
      if (!isPdf) return setFile({ url, pdf: null })
      task = (await loadPdf()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
      const pdf = await task.promise
      if (!off) setFile({ url, pdf })
    })().catch((e) => off || setProblem(e?.code === 'read' ? explain(e) : 'המסמך לא נפתח. בדקו את החיבור ונסו שוב.'))
    return () => {
      off = true
      if (url) URL.revokeObjectURL(url)
      void task?.destroy()
    }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="doc" aria-label={title}>
      <div className="doc__bar">
        <span>{file?.pdf ? (file.pdf.numPages === 1 ? 'עמוד אחד' : `${file.pdf.numPages} עמודים`) : title}</span>
        <span className="grow" />
        <button type="button" className="icon" aria-label="הקטנה" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}>
          <ZoomOut size={19} />
        </button>
        <span className="num doc__z">{Math.round(zoom * 100)}%</span>
        <button type="button" className="icon" aria-label="הגדלה" disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom + 0.5))}>
          <ZoomIn size={19} />
        </button>
        {file && (
          <a className="icon" href={file.url} target="_blank" rel="noopener" aria-label="פתיחה בלשונית חדשה" title="פתיחה בלשונית חדשה">
            <ExternalLink size={18} />
          </a>
        )}
      </div>
      <div className="doc__pages" ref={box} tabIndex={0} role="group" aria-label={title}>
        {problem ? (
          <p className="doc__say">{problem}</p>
        ) : !file ? (
          <div className="skeleton" role="status" aria-label="פותח את המסמך" />
        ) : file.pdf ? (
          Array.from({ length: file.pdf.numPages }, (_, i) => <Sheet key={i} pdf={file.pdf} n={i + 1} zoom={zoom} />)
        ) : (
          <img src={file.url} alt={title} style={{ width: `${zoom * 100}%` }} />
        )}
      </div>
    </section>
  )
}
/* one page, drawn when it comes near the screen and again when it is enlarged */
function Sheet({ pdf, n, zoom }) {
  const ref = useRef(null),
    [near, setNear] = useState(n === 1),
    [shape, setShape] = useState(1.414)
  useEffect(() => {
    const o = new IntersectionObserver(([x]) => x.isIntersecting && setNear(true), { rootMargin: '400px' })
    o.observe(ref.current)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    if (!near) return
    let job,
      off = false
    void pdf.getPage(n).then((page) => {
      if (off || !ref.current) return
      const base = page.getViewport({ scale: 1 }),
        wide = Math.min(3200, ref.current.clientWidth * Math.min(2.5, window.devicePixelRatio || 1)),
        viewport = page.getViewport({ scale: wide / base.width }),
        c = document.createElement('canvas') // drawn aside and then swapped, so enlarging does not blink
      setShape(base.height / base.width)
      c.width = viewport.width
      c.height = viewport.height
      job = page.render({ canvasContext: c.getContext('2d'), viewport })
      job.promise.then(
        () => off || ref.current?.replaceChildren(c),
        () => {},
      )
    }, () => {})
    return () => {
      off = true
      job?.cancel()
    }
  }, [pdf, n, zoom, near])
  return <div ref={ref} className="doc__sheet" style={{ width: `${zoom * 100}%`, aspectRatio: `1 / ${shape}` }} role="img" aria-label={`עמוד ${n}`} />
}

export const hasDoc = (e) => !!(e.doc_path || e.fin_document_id || e.doc_url)

/* opens the expense with its paper. Where there is only a link to somewhere else, it is followed */
export function DocButton({ e, text, onEdit }) {
  const [open, setOpen] = useState(false)
  if (!hasDoc(e)) return null
  return (
    <>
      <button type="button" className={text ? 'btn btn--s seedoc' : 'icon'} onClick={() => setOpen(true)} aria-label={text ? undefined : 'צפה בחשבונית'} title={text ? undefined : 'צפה בחשבונית'}>
        <FileText size={text ? 16 : 18} aria-hidden />
        {text && 'צפה בחשבונית'}
      </button>
      {open && <ExpenseCard e={e} onClose={() => setOpen(false)} onEdit={onEdit} />}
    </>
  )
}

/* everything about one expense: the paper beside the details, and what happened to it since it was recorded */
export function ExpenseCard({ e, onClose, onEdit }) {
  const { db } = useStore(),
    of = (t, id) => db[t].find((x) => x.id === id)?.name,
    stored = e.doc_path || e.fin_document_id
  const state = e.approval === 'cancelled' ? 'בוטל' : e.status === 'paid' ? `שולם${e.paid_date ? ` ב-${showDate(e.paid_date)}` : ''}` : isWaiting(e) ? 'ממתין לאישור' : 'עוד לא שולם'
  const rows = [
    ['ספק', e.supplier_id ? <Link href={`/suppliers/${e.supplier_id}`}>{of('bud_suppliers', e.supplier_id)}</Link> : 'בלי ספק'],
    ['פרויקט', of('bud_projects', e.project_id)],
    ['קטגוריה', of('bud_categories', e.category_id)],
    ['מספר חשבונית', e.invoice_no && <bdi>{e.invoice_no}</bdi>],
    ['תאריך', showDate(e.date)],
    ['מועד תשלום', e.due_date && showDate(e.due_date)],
    ['מצב', state],
    ['אמצעי תשלום', e.pay_method],
    ['לפני מע״מ', moneyExact(e.net)],
    [e.vat_rate ? `מע״מ ${e.vat_rate}%` : 'מע״מ', e.vat_rate ? moneyExact(e.vat) : 'פטור'],
  ].filter(([, v]) => v)
  return (
    <Dialog title={of('bud_suppliers', e.supplier_id) ?? of('bud_categories', e.category_id) ?? 'הוצאה'} onClose={onClose} wide>
      <div className="dialog__body duo">
        {stored ? (
          <Paper id={stored} get={async () => (e.doc_path ? docBlob(e.doc_path) : fileBlob(await financeFile(e.fin_document_id)))} />
        ) : (
          <section className="doc doc--none">
            {e.doc_url ? (
              <a className="btn" href={e.doc_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={18} aria-hidden /> פתיחת המסמך באתר שבו הוא שמור
              </a>
            ) : (
              <p className="muted">לא צורף מסמך להוצאה הזו.</p>
            )}
          </section>
        )}
        <div className="duo__side">
          <div className="duo__sum">
            <small>סה״כ כולל מע״מ</small>
            <b className="num">{moneyExact(e.gross)}</b>
          </div>
          <dl className="facts">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {e.notes && <p className="duo__note">{e.notes}</p>}
          <details className="duo__log">
            <summary>מי רשם ומה השתנה</summary>
            <HistoryTab project={{ id: e.project_id }} row={e.id} />
          </details>
        </div>
      </div>
      <div className="dialog__foot">
        <button type="button" className="btn" onClick={onClose}>
          סגירה
        </button>
        {onEdit && (
          <button
            type="button"
            className="btn btn--main"
            onClick={() => {
              onClose()
              onEdit(e)
            }}
          >
            <Pencil size={17} aria-hidden /> עריכה
          </button>
        )}
      </div>
    </Dialog>
  )
}
