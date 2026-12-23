import { ArrowLeft, ArrowRight, Camera, Images, LoaderCircle, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { api, messageOf } from '../lib/client.js'
import { newId } from '../lib/model.js'
import { uploadFile } from '../lib/files.js'
import { cleanPage, preparePages, thumbnail } from '../lib/images.js'
import { ScanRow } from './DocumentRow.jsx'
import { Button, buttonClass, IconButton, Modal, toast } from './ui.jsx'

const MAX_PAGES = 20

/** A button that opens the camera or the file picker. */
function Picker({ variant, Icon, label, hint, className = '', onFiles, ...input }) {
  return (
    <label className={buttonClass(variant, `cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-steel has-disabled:opacity-55 ${className}`)}>
      <Icon className="size-7 shrink-0" strokeWidth={1.7} aria-hidden />
      <span>
        {label}
        {hint && <span className="block text-[0.9375rem] font-normal opacity-85">{hint}</span>}
      </span>
      <input
        type="file"
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])]
          e.currentTarget.value = ''
          onFiles(files)
        }}
        {...input}
      />
    </label>
  )
}

export function ScanUpload({ ocrReady, open }) {
  const navigate = useNavigate()
  const [pages, setPages] = useState([])
  const [openScans, setOpenScans] = useState(open)
  const [deleting, setDeleting] = useState(null)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [viewing, setViewing] = useState(null)
  const busy = loading || progress !== null
  const urls = useRef([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const add = async (files) => {
    if (!files.length || busy) return
    setLoading(true)
    try {
      const blobs = await preparePages(files, MAX_PAGES)
      if (pages.length + blobs.length > MAX_PAGES) throw new Error(`אפשר לסרוק עד ${MAX_PAGES} עמודים במסמך אחד.`)
      const added = []
      for (const blob of blobs) added.push({ id: newId(), blob, url: URL.createObjectURL(blob), thumb: URL.createObjectURL(await thumbnail(blob)) })
      urls.current.push(...added.flatMap((p) => [p.url, p.thumb]))
      setPages((all) => [...all, ...added])
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setLoading(false)
    }
  }
  const swap = (i, j) =>
    setPages((all) => {
      const next = [...all]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const remove = (page, at) => {
    setPages((all) => all.filter((p) => p.id !== page.id))
    toast(`עמוד ${at + 1} הוסר.`, { action: { label: 'ביטול ההסרה', run: () => setPages((all) => [...all.slice(0, at), page, ...all.slice(at)]) } })
  }
  const drop = {
    onDragOver: (e) => {
      e.preventDefault()
      if (!busy) setDragging(true)
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false)
    },
    onDrop: (e) => {
      e.preventDefault()
      setDragging(false)
      void add([...e.dataTransfer.files])
    },
  }
  const camera = { Icon: Camera, accept: 'image/*', capture: 'environment', disabled: busy, onFiles: add }
  const gallery = { Icon: Images, accept: 'image/*,application/pdf', multiple: true, disabled: busy, onFiles: add }
  const count = pages.length === 1 ? 'עמוד אחד' : `${pages.length} עמודים`

  const upload = async () => {
    setProgress(0)
    let scanId = ''
    try {
      scanId = (await api('/scans', 'POST')).id
      for (const [i, page] of pages.entries()) {
        setProgress(i + 1)
        const { original, enhanced } = await cleanPage(page.blob)
        const [originalId, enhancedId] = await Promise.all([uploadFile(original), uploadFile(enhanced)])
        await api(`/scans/${scanId}/pages`, 'POST', { originalId, enhancedId })
      }
      navigate(`/scan/${scanId}`)
    } catch (error) {
      if (scanId) void api(`/scans/${scanId}`, 'DELETE').catch(() => {})
      toast(messageOf(error), { bad: true })
      setProgress(null)
    }
  }

  return (
    <>
      {!ocrReady && (
        <div className="mb-5 rounded-xl border border-check-rule bg-check-bg p-4 text-check">
          <p className="font-bold">זיהוי כתב היד עדיין לא הופעל</p>
          <p>חסר מפתח Claude בשרת. עד שיוגדר, אפשר לצלם את הדף ולהקליד את הפרטים לידו.</p>
        </div>
      )}
      {pages.length === 0 ? (
        <section {...drop} aria-labelledby="add-pages" className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors sm:p-10 ${dragging ? 'border-steel bg-steel/8' : 'border-[#9fb0ba] bg-white'}`}>
          <h2 id="add-pages" className="text-2xl font-bold text-navy sm:text-3xl">מוסיפים את כל עמודי ההצעה</h2>
          <p className="mx-auto mt-2 max-w-lg text-lg text-balance">אפשר להעלות עמוד אחד או כמה עמודים יחד, עד {MAX_PAGES}. מכולם נוצרת הצעת מחיר אחת.</p>
          <div className="mx-auto mt-6 grid max-w-2xl gap-3 text-start sm:grid-cols-2">
            <Picker {...gallery} variant="primary" className="min-h-22 justify-start gap-4 px-5 text-xl" label="בחירת תמונות או PDF" hint="אפשר לסמן כמה קבצים יחד" />
            <Picker {...camera} variant="secondary" className="min-h-22 justify-start gap-4 px-5 text-xl" label="צילום במצלמה" hint="עמוד אחרי עמוד" />
          </div>
          <p role="status" className="mt-5 text-soft">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle className="spin size-5" aria-hidden />
                פותח את הקבצים
              </span>
            ) : (
              <>
                <span className="hidden sm:block">במחשב אפשר גם לגרור לכאן את הקבצים.</span>
                <span className="block text-balance">מצלמים מלמעלה, באור טוב, כשכל הדף נכנס לתמונה.</span>
              </>
            )}
          </p>
        </section>
      ) : (
        <section {...drop} aria-labelledby="pages-title" className="pb-28">
          <h2 id="pages-title" role="status" className="text-2xl font-bold text-navy">{count} בהצעה</h2>
          <p className="mt-1 mb-5 text-lg">יש עוד עמודים? מוסיפים את כולם לפני הקריאה, לפי הסדר שבו הם כתובים.</p>
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
            {pages.map((page, i) => (
              <li key={page.id} className="panel flex flex-col overflow-hidden">
                <div className="flex items-center justify-between ps-3">
                  <span className="text-lg font-bold text-navy">עמוד {i + 1}</span>
                  <IconButton label={`עמוד ${i + 1}: הסרה`} className="hover:text-bad" disabled={busy} onClick={() => remove(page, i)}>
                    <Trash2 className="size-5" aria-hidden />
                  </IconButton>
                </div>
                <button type="button" aria-label={`הגדלת עמוד ${i + 1}`} onClick={() => setViewing(i)} className="block w-full cursor-zoom-in bg-ground -outline-offset-3">
                  <img src={page.thumb} alt="" className="aspect-[3/4] w-full object-contain" />
                </button>
                {pages.length > 1 && (
                  <div className="flex items-center justify-between border-t border-rule">
                    <IconButton label={`עמוד ${i + 1}: להקדים`} disabled={i === 0 || busy} onClick={() => swap(i, i - 1)}>
                      <ArrowRight className="size-5" aria-hidden />
                    </IconButton>
                    <span className="text-[0.9375rem] text-soft">שינוי סדר</span>
                    <IconButton label={`עמוד ${i + 1}: לאחר`} disabled={i === pages.length - 1 || busy} onClick={() => swap(i, i + 1)}>
                      <ArrowLeft className="size-5" aria-hidden />
                    </IconButton>
                  </div>
                )}
              </li>
            ))}
            {pages.length < MAX_PAGES && (
              <li className={`flex min-h-64 flex-col items-stretch justify-center gap-3 rounded-xl border-2 border-dashed p-3 text-center transition-colors sm:p-4 ${dragging ? 'border-steel bg-steel/8' : 'border-[#9fb0ba]'}`}>
                {loading ? (
                  <p role="status" className="flex flex-col items-center gap-2 text-soft">
                    <LoaderCircle className="spin size-7" aria-hidden />
                    פותח את הקבצים
                  </p>
                ) : (
                  <>
                    <p className="text-lg font-bold text-navy">הוספת עמוד {pages.length + 1}</p>
                    <Picker {...gallery} variant="secondary" className="gap-1.5! px-1! whitespace-nowrap [&>svg]:size-5" label="תמונות או PDF" />
                    <Picker {...camera} variant="secondary" className="gap-1.5! px-1! whitespace-nowrap [&>svg]:size-5" label="צילום" />
                  </>
                )}
              </li>
            )}
          </ol>
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-4xl sm:px-2">
              <Button className="min-h-14 w-full text-xl" busy={progress !== null} disabled={loading} onClick={upload}>
                {progress !== null
                  ? `מעלה עמוד ${Math.max(1, progress)} מתוך ${pages.length}`
                  : ocrReady
                    ? pages.length === 1 ? 'זה הכול, לקרוא את העמוד' : `זה הכול, לקרוא את ${pages.length} העמודים`
                    : 'המשך להקלדה ליד הצילום'}
              </Button>
            </div>
          </div>
        </section>
      )}
      {viewing !== null && pages[viewing] && (
        <Modal title={`עמוד ${viewing + 1}`} wide onClose={() => setViewing(null)}>
          <img src={pages[viewing].url} alt={`עמוד ${viewing + 1}`} className="w-full" />
        </Modal>
      )}
      {openScans.length > 0 && pages.length === 0 && (
        <section className="mt-10" aria-labelledby="open-scans">
          <h2 id="open-scans" className="mb-2 text-xl font-bold">
            סריקות שממתינות לבדיקה
          </h2>
          <ul className="panel divide-y divide-rule overflow-hidden">
            {openScans.map((s) => (
              <li key={s.id}>
                <ScanRow scan={s}>
                  <IconButton label="מחיקת הסריקה" className="me-1 hover:text-bad sm:me-2" onClick={() => setDeleting(s.id)}>
                    <Trash2 className="size-5" aria-hidden />
                  </IconButton>
                </ScanRow>
              </li>
            ))}
          </ul>
        </section>
      )}
      {deleting && (
        <Modal title="למחוק את הסריקה?" onClose={() => setDeleting(null)}>
          <p className="mb-5">הצילומים והתיקונים שנעשו בהם יימחקו. אי אפשר לבטל את המחיקה.</p>
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await api(`/scans/${deleting}`, 'DELETE')
                  setOpenScans((all) => all.filter((s) => s.id !== deleting))
                } catch (error) {
                  toast(messageOf(error), { bad: true })
                }
                setDeleting(null)
              }}
            >
              מחיקה
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              ביטול
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
