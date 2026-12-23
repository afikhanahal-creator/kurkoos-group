import { FileDown, FileText, Link2, MessageCircle, Share } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, copyText, messageOf, saveToDevice } from '../lib/client.js'
import { pdfFile, wordFile } from '../lib/exports.js'
import { loadAssets } from '../lib/files.js'
import { docRef, DOC_TYPES } from '../lib/model.js'
import { Button, Modal, toast } from './ui.jsx'

/** 052-1234567 → 972521234567, the form WhatsApp expects. Anything unclear opens WhatsApp without a recipient. */
export function whatsappNumber(phone) {
  const digits = phone.replace(/\D/g, '')
  if (/^0\d{8,9}$/.test(digits)) return `972${digits.slice(1)}`
  return phone.trim().startsWith('+') || digits.startsWith('972') ? digits : ''
}

export function SharePanel({ doc, clientPhone, businessName, onSent, onClose }) {
  const base = `/documents/${doc.id}`
  const [links, setLinks] = useState([])
  const [busy, setBusy] = useState('')
  const [newEdit, setNewEdit] = useState(null)
  const [manual, setManual] = useState('')
  const [pdf, setPdf] = useState(null)
  const localOnly = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(window.location.hostname)
  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })
  const makePdf = async () => pdfFile(doc, await loadAssets(doc.branding))
  const urlOf = (l) => `${window.location.origin}/q/${l.token}`

  useEffect(() => {
    api(`${base}/links`).then(setLinks, (e) => toast(messageOf(e), { bad: true }))
    // Prepared ahead, because phones only open the share sheet right after a tap.
    makePdf().then(setPdf, () => {})
  }, [base])

  const run = async (name, action) => {
    setBusy(name)
    try {
      await action()
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast(messageOf(error), { bad: true })
    } finally {
      setBusy('')
    }
  }
  const copy = async (link) => {
    const copied = await copyText(urlOf(link))
    setManual(copied ? '' : urlOf(link))
    if (copied) toast('הקישור הועתק.')
  }
  const create = async (permission) => {
    const link = await api(`${base}/links`, 'POST', { permission })
    setLinks((all) => [...all.filter((l) => l.id !== link.id), link])
    return link
  }

  return (
    <Modal title={doc.data.internal ? 'שליחה או הורדה' : 'שליחה ללקוח'} onClose={onClose}>
      {localOnly && (
        <p className="mb-4 rounded-lg border border-check-rule bg-check-bg px-4 py-3 text-check">המערכת רצה כרגע על המחשב הזה בלבד, ולכן קישור לא ייפתח אצל הלקוח. בינתיים שולחים קובץ PDF.</p>
      )}
      <div className="space-y-2">
        <Button
          className="w-full justify-start text-lg"
          busy={busy === 'pdf'}
          onClick={() =>
            run('pdf', async () => {
              const file = pdf ?? (await makePdf())
              if (canShareFiles) await navigator.share({ files: [file], title: file.name })
              else {
                saveToDevice(file)
                toast('ה-PDF ירד למכשיר. אפשר לצרף אותו להודעה.')
              }
              onSent()
            })
          }
        >
          {canShareFiles ? <Share className="size-6" aria-hidden /> : <FileDown className="size-6" aria-hidden />}
          {canShareFiles ? 'שליחת קובץ PDF' : 'הורדת PDF'}
        </Button>
        <Button
          variant="secondary"
          className="w-full justify-start text-lg"
          busy={busy === 'whatsapp'}
          onClick={() => {
            // Opened inside the tap, before any waiting, or the browser blocks it as a pop-up.
            const tab = window.open('', '_blank')
            void run('whatsapp', async () => {
              try {
                const link = await create('view')
                const text = `שלום, זה הקישור אל ${DOC_TYPES[doc.type].label} ${docRef(doc.number, doc.data)}${businessName && ` מאת ${businessName}`}:\n${urlOf(link)}`
                const target = `https://wa.me/${whatsappNumber(clientPhone)}?text=${encodeURIComponent(text)}`
                if (tab) {
                  tab.opener = null
                  tab.location.href = target
                } else window.location.href = target
                onSent()
              } catch (error) {
                tab?.close()
                throw error
              }
            })
          }}
        >
          <MessageCircle className="size-6" aria-hidden />
          קישור ב-WhatsApp
        </Button>
        <Button
          variant="secondary"
          className="w-full justify-start text-lg"
          busy={busy === 'copy'}
          onClick={() =>
            run('copy', async () => {
              await copy(await create('view'))
            })
          }
        >
          <Link2 className="size-6" aria-hidden />
          העתקת קישור לצפייה
        </Button>
        {canShareFiles && (
          <Button variant="secondary" className="w-full justify-start text-lg" busy={busy === 'save'} onClick={() => run('save', async () => saveToDevice(pdf ?? (await makePdf())))}>
            <FileDown className="size-6" aria-hidden />
            הורדת PDF
          </Button>
        )}
        <Button variant="secondary" className="w-full justify-start text-lg" busy={busy === 'word'} onClick={() => run('word', async () => saveToDevice(await wordFile(doc, await loadAssets(doc.branding))))}>
          <FileText className="size-6" aria-hidden />
          הורדת קובץ Word לעריכה
        </Button>
      </div>

      <section className="mt-6 border-t border-rule pt-4" aria-labelledby="links-title">
        <h3 id="links-title" className="font-bold">
          קישורים פעילים
        </h3>
        {manual && (
          <label className="my-2 block">
            <span className="text-[0.9375rem] text-soft">הדפדפן לא מאפשר העתקה אוטומטית. מסמנים ומעתיקים מכאן:</span>
            <input readOnly dir="ltr" className="input text-left" value={manual} onFocus={(e) => e.currentTarget.select()} />
          </label>
        )}
        {links.length === 0 && <p className="text-soft">עוד לא נוצרו קישורים למסמך הזה.</p>}
        <ul className="divide-y divide-rule">
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 py-2">
              <span>{l.permission === 'view' ? 'צפייה בלבד' : 'עריכה, עם קוד'}</span>
              <span className="flex">
                <Button variant="quiet" className="px-2 whitespace-nowrap" onClick={() => void copy(l)}>
                  העתקה
                </Button>
                <Button
                  variant="quiet"
                  className="px-2 whitespace-nowrap text-bad!"
                  busy={busy === l.id}
                  onClick={() =>
                    run(l.id, async () => {
                      await api(`${base}/links/${l.id}`, 'DELETE')
                      setLinks((all) => all.filter((x) => x.id !== l.id))
                      if (newEdit?.id === l.id) setNewEdit(null)
                      toast('הגישה בוטלה. הקישור הפסיק לעבוד.')
                    })
                  }
                >
                  ביטול גישה
                </Button>
              </span>
            </li>
          ))}
        </ul>
        {newEdit ? (
          <div className="mt-3 rounded-lg bg-ground p-4">
            <p className="font-semibold">
              קוד הגישה: <span className="num text-2xl font-bold tracking-widest text-navy">{newEdit.code}</span>
            </p>
            <p className="mt-1 text-[0.9375rem] text-soft">הקוד מוצג רק עכשיו. שולחים אותו בנפרד מהקישור, רק למי שמותר לו לשנות את המסמך.</p>
          </div>
        ) : (
          <Button variant="quiet" className="mt-1 px-2" busy={busy === 'edit'} onClick={() => run('edit', async () => setNewEdit(await create('edit')))}>
            יצירת קישור לעריכה
          </Button>
        )}
      </section>
    </Modal>
  )
}
