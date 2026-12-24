import { Archive, ArchiveRestore, Copy, EllipsisVertical, FileDown, FileText, History, LoaderCircle, Palette, Pencil, PenLine, Send, Trash2, Undo2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { api, messageOf, saveToDevice } from '../lib/client.js'
import { pdfFile, wordFile } from '../lib/exports.js'
import { docRef, DOC_TYPES } from '../lib/model.js'
import { loadAssets, useAssets } from '../lib/files.js'
import { useAutosave } from '../lib/useAutosave.js'
import { BrandPanel } from './BrandPanel.jsx'
import { RenameDialog } from './DocumentRow.jsx'
import { EditorLayout } from './EditorLayout.jsx'
import { SaveBadge } from './SaveBadge.jsx'
import { SharePanel } from './SharePanel.jsx'
import { StartChoice } from './StartChoice.jsx'
import { StepsGuide } from './StepsGuide.jsx'
import { TopBar } from './TopBar.jsx'
import { Button, buttonClass, IconButton, Modal, toast } from './ui.jsx'
import { VersionsPanel } from './VersionsPanel.jsx'

const BASE = '/admin/quotes'

export function OwnerEditor({ doc, type, blank, branding: startBranding, heading }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState(doc)
  const [branding, setBranding] = useState(startBranding)
  const [panel, setPanel] = useState(null)
  const [busy, setBusy] = useState(false)
  // A new document starts with the choice between external and internal, then a guide of three steps.
  const [choosing, setChoosing] = useState(doc === null)
  const [guide, setGuide] = useState(doc === null)
  const [pulse, setPulse] = useState(false)
  const current = useRef(doc)
  const [scan, setScan] = useState(null) // { pages: [] } when it could not be loaded: the form is shown instead of the photo
  const scanId = record?.scanId
  useEffect(() => {
    if (scanId) api(`/scans/${scanId}`).then(setScan, (e) => {
      setScan({ pages: [] })
      toast(messageOf(e), { bad: true })
    })
  }, [scanId])

  const keep = (next) => {
    current.current = next
    setRecord(next)
  }

  const {
    value: data,
    change,
    replace,
    flush,
    state,
  } = useAutosave(
    blank,
    async (value) => {
      const existing = current.current
      if (existing) {
        const saved = await api(`/documents/${existing.id}`, 'PUT', { rev: existing.rev, data: value })
        keep({ ...saved, status: existing.status, archived: existing.archived })
      } else {
        // A number is taken only when something was actually written.
        const created = await api('/documents', 'POST', { type, data: value })
        keep(created)
        if (window.location.pathname === `${BASE}/documents/new`) window.history.replaceState(window.history.state, '', `${BASE}/documents/${created.id}`)
      }
    },
    doc !== null,
  )

  /** Runs an action on the saved document, after everything typed so far has reached the server. */
  const withSaved = async (action) => {
    setBusy(true)
    try {
      await flush()
      if (!current.current) return toast('קודם ממלאים את פרטי המסמך.', { bad: true })
      await action(current.current)
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  const load = (next) => {
    keep(next)
    setBranding(next.branding)
    replace(next.data)
  }
  const flag = (change, message) =>
    withSaved(async (d) => {
      await api(`/documents/${d.id}`, 'PATCH', change)
      keep({ ...current.current, ...change })
      if (message) toast(message)
    })

  /** Before anything is written the choice is only shown, not saved: no number is taken for an empty page. */
  const setInternal = (internal) => {
    if (current.current) change((d) => ({ ...d, internal }))
    else replace({ ...data, internal })
    setPulse(true)
    setTimeout(() => setPulse(false), 3500)
  }
  const switchLink = (
    <Link className="inline-flex min-h-11 items-center font-semibold text-steel hover:underline" to={type === 'quote' ? '/documents/new?type=work_account' : '/documents/new'}>
      {type === 'quote' ? 'צריך חשבון עבודה במקום הצעת מחיר?' : 'צריך הצעת מחיר במקום חשבון עבודה?'}
    </Link>
  )

  const view = { number: record?.number ?? null, data, branding, assets: useAssets(branding) }
  const shareButton = (
    <Button busy={busy && panel === null} onClick={() => withSaved(() => setPanel('share'))}>
      <Send className="size-5 -scale-x-100" aria-hidden />
      {data.internal ? 'שליחה או הורדה' : 'שליחה ללקוח'}
    </Button>
  )
  const [downloading, setDownloading] = useState('')
  const download = (kind) => {
    if (downloading) return
    setDownloading(kind)
    void withSaved(async (d) => {
      const assets = await loadAssets(d.branding)
      saveToDevice(kind === 'pdf' ? await pdfFile(d, assets) : await wordFile(d, assets))
      toast(kind === 'pdf' ? 'ה-PDF ירד למחשב, לתיקיית ההורדות.' : 'קובץ ה-Word ירד למחשב, לתיקיית ההורדות.')
    }).finally(() => setDownloading(''))
  }
  const pdfIcon = downloading === 'pdf' ? <LoaderCircle className="spin size-5" aria-hidden /> : <FileDown className="size-5" aria-hidden />
  const menuItem = (label, Icon, run, danger = false) => (
    <button
      type="button"
      className={`flex min-h-14 w-full items-center gap-4 rounded-lg px-3 text-start text-lg hover:bg-ground ${danger ? 'text-bad' : ''}`}
      onClick={() => {
        setPanel(null)
        run()
      }}
    >
      <Icon className="size-6 shrink-0" strokeWidth={1.7} aria-hidden />
      {label}
    </button>
  )

  return (
    <>
      <TopBar
        wide
        title={record ? `${data.name ? `${data.name}, ` : ''}${DOC_TYPES[record.type].label} ${docRef(record.number, data)}` : heading}
        titleAction={record && (
          <IconButton label="שינוי שם המסמך" className="max-sm:hidden" onClick={() => setPanel('name')}>
            <Pencil className="size-5" aria-hidden />
          </IconButton>
        )}
      >
        <SaveBadge state={state} />
        {record && !choosing && (
          <>
            <Button variant="secondary" className="max-lg:hidden" aria-busy={downloading === 'pdf'} onClick={() => download('pdf')}>
              {pdfIcon}
              הורדת PDF
            </Button>
            <IconButton label="הורדת PDF" className="lg:hidden" aria-busy={downloading === 'pdf'} onClick={() => download('pdf')}>
              {pdfIcon}
            </IconButton>
          </>
        )}
        {!choosing && <div className="hidden lg:block">{shareButton}</div>}
        {record && (
          <IconButton label="מחיקת המסמך" className="hover:text-bad max-sm:hidden" onClick={() => setPanel('delete')}>
            <Trash2 className="size-5" aria-hidden />
          </IconButton>
        )}
        {record && (
          <IconButton label="פעולות נוספות" onClick={() => setPanel('menu')}>
            <EllipsisVertical className="size-6" aria-hidden />
          </IconButton>
        )}
      </TopBar>

      {choosing ? (
        <StartChoice
          typeLabel={DOC_TYPES[type].label}
          switchLink={switchLink}
          onPick={(internal) => {
            setInternal(internal)
            setChoosing(false)
            window.scrollTo(0, 0)
          }}
        />
      ) : (
      <EditorLayout
        view={view}
        onChange={change}
        action={shareButton}
        hasScan={!!scanId}
        scan={scan}
        owner
        onBrand={() => withSaved(() => setPanel('brand'))}
        formTop={
          <>
            {pulse && <span className="q-picked hidden" />}
            {!record && <p className="mb-4 text-[0.9375rem]">{switchLink}</p>}
            {!data.internal && (
              <Button variant="secondary" className="mb-4 w-full" onClick={() => withSaved(() => setPanel('brand'))}>
                <PenLine className="size-5" aria-hidden />
                לוגו, פרטי העסק וחתימה
              </Button>
            )}
          </>
        }
        notice={
          <>
            {guide && (
              <StepsGuide data={data} sent={record?.status === 'sent'} onFlip={() => setInternal(!data.internal)} onClose={() => setGuide(false)} action={shareButton} />
            )}
            {state === 'conflict' && (
              <div role="alert" className="mb-4 rounded-xl border border-check-rule bg-check-bg p-4">
                <p className="mb-3 font-semibold text-check">המסמך עודכן בינתיים ממכשיר אחר, ולכן השינויים האחרונים כאן לא נשמרו.</p>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    try {
                      load(await api(`/documents/${record.id}`))
                    } catch (error) {
                      toast(messageOf(error), { bad: true })
                    }
                  }}
                >
                  טעינת הגרסה המעודכנת
                </Button>
              </div>
            )}
            {record?.archived && <p className="mb-4 rounded-xl bg-[#e4e8ef] px-4 py-3 font-semibold">המסמך נמצא בארכיון.</p>}
          </>
        }
      />
      )}

      {panel === 'menu' && record && (
        <Modal title="פעולות נוספות" onClose={() => setPanel(null)}>
          {menuItem('הורדת PDF', FileDown, () => download('pdf'))}
          {menuItem('הורדת קובץ Word לעריכה', FileText, () => download('word'))}
          {menuItem('שינוי שם המסמך', Pencil, () => setPanel('name'))}
          {menuItem('יצירת עותק', Copy, () =>
            withSaved(async (d) => {
              const copy = await api(`/documents/${d.id}/copy`, 'POST')
              toast(`נוצר עותק, מספר ${copy.number}.`)
              navigate(`/documents/${copy.id}`)
            }),
          )}
          {menuItem('גרסאות קודמות', History, () => withSaved(() => setPanel('versions')))}
          {menuItem('עדכון למיתוג הנוכחי', Palette, () =>
            withSaved(async (d) => {
              load(await api(`/documents/${d.id}`, 'PATCH', { refreshBranding: true }))
              toast('המסמך מציג עכשיו את פרטי העסק והעיצוב העדכניים.')
            }),
          )}
          {record.status === 'sent'
            ? menuItem('סימון כטיוטה', Undo2, () => flag({ status: 'draft' }, 'המסמך סומן כטיוטה.'))
            : menuItem('סימון כנשלח', FileText, () => flag({ status: 'sent' }, 'המסמך סומן כנשלח.'))}
          {record.archived
            ? menuItem('החזרה מהארכיון', ArchiveRestore, () => flag({ archived: false }, 'המסמך הוחזר לרשימה.'))
            : menuItem('העברה לארכיון', Archive, () => flag({ archived: true }, 'המסמך הועבר לארכיון.'))}
          {menuItem('מחיקה', Trash2, () => setPanel('delete'), true)}
        </Modal>
      )}
      {panel === 'name' && record && (
        <RenameDialog name={data.name ?? ''} placeholder={data.clientName || data.subject || `${DOC_TYPES[record.type].label} ${docRef(record.number, data)}`} onSave={async (name) => change((d) => ({ ...d, name }))} onClose={() => setPanel(null)} />
      )}
      {panel === 'delete' && record && (
        <Modal title="למחוק את המסמך?" onClose={() => setPanel(null)}>
          <p className="mb-5">
            {DOC_TYPES[record.type].label} <bdi>{docRef(record.number, data)}</bdi> {data.clientName && `עבור ${data.clientName}`}: המסמך יעבור לסל המחזור, ואפשר לשחזר אותו משם. בינתיים
            הקישורים ששותפו לא יעבדו.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="danger"
              busy={busy}
              onClick={() =>
                withSaved(async (d) => {
                  await api(`/documents/${d.id}`, 'PATCH', { deleted: true })
                  toast('המסמך הועבר לסל המחזור.', {
                    action: {
                      label: 'ביטול המחיקה',
                      run: () =>
                        void api(`/documents/${d.id}`, 'PATCH', { deleted: false })
                          .then(() => navigate(`/documents/${d.id}`))
                          .catch((e) => toast(messageOf(e), { bad: true })),
                    },
                  })
                  navigate('/documents')
                })
              }
            >
              מחיקה
            </Button>
            <button type="button" className={buttonClass('secondary')} onClick={() => setPanel(null)}>
              ביטול
            </button>
          </div>
        </Modal>
      )}
      {panel === 'brand' && record && (
        <BrandPanel
          view={view}
          busy={busy}
          onClose={() => setPanel(null)}
          onSave={(next) =>
            withSaved(async (d) => {
              load(await api(`/documents/${d.id}`, 'PATCH', { branding: next }))
              setPanel(null)
              toast('המסמך עודכן.')
            })
          }
        />
      )}
      {panel === 'share' && record && (
        <SharePanel
          doc={record}
          clientPhone={data.internal ? '' : data.clientPhone}
          businessName={data.internal ? '' : branding.businessName}
          onSent={() => record.status !== 'sent' && void flag({ status: 'sent' })}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'versions' && record && (
        <VersionsPanel
          docId={record.id}
          onClose={() => setPanel(null)}
          onRestored={(next) => {
            load(next)
            setPanel(null)
            toast('הגרסה הקודמת שוחזרה. גם הגרסה שהייתה כאן נשמרה ברשימה.')
          }}
        />
      )}
    </>
  )
}
