import { ArrowDown, ArrowUp, Camera, Images, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { messageOf, post, toBase64 } from '../lib/client.js'
import { preparePage } from '../lib/images.js'
import { Q } from '../lib/paths.js'
import { newId } from '../lib/model.js'
import { preparePages } from '../lib/prepare-upload.js'
import { Button, buttonClass, IconButton, Modal, toast } from './ui.jsx'

const MAX_PAGES = 20

export function ScanUpload({ ocrReady, open }) {
  const navigate = useNavigate()
  const [pages, setPages] = useState([])
  const [openScans, setOpenScans] = useState(open)
  const [deleting, setDeleting] = useState(null)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(null)
  const urls = useRef([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const add = async (input) => {
    const files = [...(input.files ?? [])]
    input.value = ''
    if (!files.length) return
    setLoading(true)
    try {
      const blobs = await preparePages(files, MAX_PAGES)
      if (pages.length + blobs.length > MAX_PAGES) throw new Error(`אפשר לסרוק עד ${MAX_PAGES} עמודים במסמך אחד.`)
      const added = blobs.map((blob) => ({ id: newId(), blob, url: URL.createObjectURL(blob) }))
      urls.current.push(...added.map((p) => p.url))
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

  const upload = async () => {
    setProgress(0)
    let scanId = ''
    try {
      scanId = (await post('scan-create')).id
      for (const [i, page] of pages.entries()) {
        setProgress(i + 1)
        // straightened and cleaned here, on this device; both pictures are kept
        const { original, enhanced } = await preparePage(page.blob)
        await post('scan-page', { id: scanId, original: await toBase64(original), enhanced: await toBase64(enhanced) })
      }
      navigate(Q(`/scan/${scanId}`))
    } catch (error) {
      if (scanId) void post('scan-delete', { id: scanId }).catch(() => {})
      toast(messageOf(error), { bad: true })
      setProgress(null)
    }
  }

  return (
    <>
      {!ocrReady && (
        <div className="mb-5 rounded-xl border border-check-rule bg-check-bg p-4 text-check">
          <p className="font-bold">זיהוי כתב היד עדיין לא הופעל</p>
          <p>חסר מפתח API בשרת. עד שיוגדר, אפשר לצלם את הדף ולהקליד את הפרטים לידו.</p>
        </div>
      )}
      <p className="mb-4 text-lg">מצלמים כל עמוד מלמעלה, באור טוב, כשכל הדף נכנס לתמונה. בהצעה של כמה עמודים מוסיפים את כולם לפי הסדר.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label
          className={buttonClass('primary', 'min-h-20 cursor-pointer text-xl has-focus-visible:outline-3 has-focus-visible:outline-steel')}
        >
          <Camera className="size-8" strokeWidth={1.7} aria-hidden />
          צילום דף
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={loading || progress !== null}
            onChange={(e) => void add(e.currentTarget)}
          />
        </label>
        <label
          className={buttonClass(
            'secondary',
            'min-h-20 cursor-pointer text-xl has-focus-visible:outline-3 has-focus-visible:outline-steel',
          )}
        >
          <Images className="size-8" strokeWidth={1.7} aria-hidden />
          תמונות או PDF
          <input
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="sr-only"
            disabled={loading || progress !== null}
            onChange={(e) => void add(e.currentTarget)}
          />
        </label>
      </div>
      {loading && (
        <p role="status" className="mt-4 text-soft">
          פותח את הקבצים
        </p>
      )}

      {pages.length > 0 && (
        <>
          <ul className="mt-6 space-y-3">
            {pages.map((page, i) => (
              <li key={page.id} className="panel flex items-center gap-1 p-3 sm:gap-4">
                <img src={page.url} alt={`עמוד ${i + 1}`} className="h-28 w-20 rounded border border-rule object-cover object-top" />
                <span className="flex-1 ps-2 text-lg font-semibold whitespace-nowrap">עמוד {i + 1}</span>
                <IconButton label={`עמוד ${i + 1}: להקדים`} disabled={i === 0 || progress !== null} onClick={() => swap(i, i - 1)}>
                  <ArrowUp className="size-5" aria-hidden />
                </IconButton>
                <IconButton
                  label={`עמוד ${i + 1}: לאחר`}
                  disabled={i === pages.length - 1 || progress !== null}
                  onClick={() => swap(i, i + 1)}
                >
                  <ArrowDown className="size-5" aria-hidden />
                </IconButton>
                <IconButton
                  label={`עמוד ${i + 1}: הסרה`}
                  disabled={progress !== null}
                  onClick={() => setPages((all) => all.filter((p) => p.id !== page.id))}
                >
                  <Trash2 className="size-5" aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
          <Button className="mt-5 min-h-14 w-full text-xl" busy={progress !== null} onClick={upload}>
            {progress !== null
              ? `מעלה עמוד ${Math.max(1, progress)} מתוך ${pages.length}`
              : ocrReady
                ? 'קריאת כתב היד'
                : 'המשך להקלדה ליד הצילום'}
          </Button>
        </>
      )}

      {openScans.length > 0 && pages.length === 0 && (
        <section className="mt-10" aria-labelledby="open-scans">
          <h2 id="open-scans" className="mb-2 text-xl font-bold">
            סריקות שממתינות לבדיקה
          </h2>
          <ul className="panel divide-y divide-rule">
            {openScans.map((s) => (
              <li key={s.id} className="flex items-center gap-2 px-4 py-2">
                <Link to={Q(`/scan/${s.id}`)} className="flex min-h-14 flex-1 items-center font-semibold hover:underline">
                  {new Date(s.createdAt).toLocaleString('he-IL', { dateStyle: 'medium', timeStyle: 'short' })},{' '}
                  {s.pages === 1 ? 'עמוד אחד' : `${s.pages} עמודים`}
                </Link>
                <IconButton label="מחיקת הסריקה" onClick={() => setDeleting(s.id)}>
                  <Trash2 className="size-5" aria-hidden />
                </IconButton>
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
                  await post('scan-delete', { id: deleting })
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
