import {
  Archive,
  ArchiveRestore,
  Copy,
  EllipsisVertical,
  FileText,
  History,
  Image as ImageIcon,
  Palette,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useRef, useState } from 'react'
import { get, messageOf, post } from '../lib/client.js'
import { Q } from '../lib/paths.js'
import { useAssets } from '../lib/use-assets.js'
import { DOC_TYPES } from '../lib/model.js'
import { useAutosave } from '../lib/use-autosave.js'
import { EditorLayout } from './editor-layout.jsx'
import { SaveBadge } from './save-badge.jsx'
import { SharePanel } from './share-panel.jsx'
import { SourcePhotos } from './source-photos.jsx'
import { TopBar } from './top-bar.jsx'
import { Button, buttonClass, IconButton, Modal, toast } from './ui.jsx'
import { VersionsPanel } from './versions-panel.jsx'

export function OwnerEditor({ doc, type, blank, branding: startBranding, heading }) {
  const navigate = useNavigate()
  const [record, setRecord] = useState(doc)
  const [branding, setBranding] = useState(startBranding)
  const [panel, setPanel] = useState(null)
  const [busy, setBusy] = useState(false)
  const current = useRef(doc)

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
        const saved = await post('save', { id: existing.id, rev: existing.rev, data: value })
        keep({ ...saved, status: existing.status, archived: existing.archived })
      } else {
        // A number is taken only when something was actually written.
        const created = await post('create', { type, data: value })
        keep(created)
        if (window.location.pathname === Q('/documents/new'))
          // the address changes without leaving the screen: the editor keeps what is being typed
          window.history.replaceState(window.history.state, '', Q(`/documents/${created.id}`))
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
      await post('flags', { id: d.id, flags: change })
      keep({ ...current.current, ...change })
      if (message) toast(message)
    })

  const assets = useAssets(branding)
  const view = { number: record?.number ?? null, data, branding, assets }
  const shareButton = (
    <Button busy={busy && panel === null} onClick={() => withSaved(() => setPanel('share'))}>
      <Send className="size-5 -scale-x-100" aria-hidden />
      שליחה ללקוח
    </Button>
  )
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
      <TopBar title={record ? `${DOC_TYPES[record.type].label} ${record.number}` : heading}>
        <SaveBadge state={state} />
        <div className="hidden lg:block">{shareButton}</div>
        {record && (
          <IconButton label="פעולות נוספות" onClick={() => setPanel('menu')}>
            <EllipsisVertical className="size-6" aria-hidden />
          </IconButton>
        )}
      </TopBar>

      <EditorLayout
        view={view}
        onChange={change}
        action={shareButton}
        notice={
          <>
            {!record && (
              <p className="mb-4 text-[0.9375rem]">
                <a
                  className="inline-flex min-h-11 items-center font-semibold text-steel hover:underline"
                  href={type === 'quote' ? Q('/documents/new?type=work_account') : Q('/documents/new')}
                >
                  {type === 'quote' ? 'צריך חשבון עבודה במקום הצעת מחיר?' : 'צריך הצעת מחיר במקום חשבון עבודה?'}
                </a>
              </p>
            )}
            {state === 'conflict' && (
              <div role="alert" className="mb-4 rounded-xl border border-check-rule bg-check-bg p-4">
                <p className="mb-3 font-semibold text-check">המסמך עודכן בינתיים ממכשיר אחר, ולכן השינויים האחרונים כאן לא נשמרו.</p>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    try {
                      load(await get('document', { id: record.id }))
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

      {panel === 'menu' && record && (
        <Modal title="פעולות נוספות" onClose={() => setPanel(null)}>
          {menuItem('יצירת עותק', Copy, () =>
            withSaved(async (d) => {
              const copy = await post('copy', { id: d.id })
              toast(`נוצר עותק, מספר ${copy.number}.`)
              navigate(Q(`/documents/${copy.id}`))
            }),
          )}
          {menuItem('גרסאות קודמות', History, () => withSaved(() => setPanel('versions')))}
          {record.scanId && menuItem('צילום המקור', ImageIcon, () => setPanel('photos'))}
          {menuItem('עדכון למיתוג הנוכחי', Palette, () =>
            withSaved(async (d) => {
              load(await post('flags', { id: d.id, flags: { refreshBranding: true } }))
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
      {panel === 'delete' && record && (
        <Modal title="למחוק את המסמך?" onClose={() => setPanel(null)}>
          <p className="mb-5">
            {DOC_TYPES[record.type].label} <span className="num">{record.number}</span> {data.clientName && `עבור ${data.clientName}`}:
            המסמך יימחק, והקישורים ששותפו יפסיקו לעבוד. אם רק רוצים לפנות מקום ברשימה, עדיף להעביר לארכיון.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="danger"
              busy={busy}
              onClick={() =>
                withSaved(async (d) => {
                  await post('flags', { id: d.id, flags: { deleted: true } })
                  toast('המסמך נמחק.', {
                    action: {
                      label: 'ביטול המחיקה',
                      run: () =>
                        void post('flags', { id: d.id, flags: { deleted: false } })
                          .then(() => navigate(Q(`/documents/${d.id}`)))
                          .catch((e) => toast(messageOf(e), { bad: true })),
                    },
                  })
                  navigate(Q('/documents'))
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
      {panel === 'share' && record && (
        <SharePanel
          doc={record}
          clientPhone={data.clientPhone}
          businessName={branding.businessName}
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
      {panel === 'photos' && record?.scanId && <SourcePhotos scanId={record.scanId} onClose={() => setPanel(null)} />}
    </>
  )
}
