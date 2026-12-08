import { FileDown } from 'lucide-react'
import { useRef } from 'react'
import { fetchFile, messageOf, post, saveToDevice } from '../lib/client.js'
import { useAutosave } from '../lib/use-autosave.js'
import { printDocument } from '../lib/print.js'
import { EditorLayout } from './editor-layout.jsx'
import { SaveBadge } from './save-badge.jsx'
import { Button, toast } from './ui.jsx'

export function SharedEditor({ token, title, number, rev: startRev, data: start, branding, assets }) {
  const rev = useRef(startRev)
  const { value, change, flush, state } = useAutosave(
    start,
    async (data) => {
      rev.current = (await post('shared-save', { token, rev: rev.current, data })).rev
    },
    true,
  )
  const pdf = (
    <Button
      onClick={async () => {
        try {
          await flush()
        } catch (e) {
          return toast(messageOf(e), { bad: true })
        }
        try {
          saveToDevice(await fetchFile('shared-pdf', { token }))
        } catch (e) {
          // the server could not make the PDF: the browser's own print dialog, from the same template
          toast(`${messageOf(e)} נפתח חלון ההדפסה, ושם אפשר לשמור כ-PDF.`)
          await printDocument({ number, data: value, branding, assets }, title).catch(() => {})
        }
      }}
    >
      <FileDown className="size-5" aria-hidden />
      הורדת PDF
    </Button>
  )
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-rule bg-white">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
          <SaveBadge state={state} />
          <div className="hidden lg:block">{pdf}</div>
        </div>
      </header>
      <EditorLayout
        view={{ number, data: value, branding, assets }}
        onChange={change}
        action={pdf}
        notice={
          state === 'conflict' && (
            <div role="alert" className="mb-4 rounded-xl border border-check-rule bg-check-bg p-4">
              <p className="mb-3 font-semibold text-check">המסמך עודכן בינתיים ממקום אחר, ולכן השינויים האחרונים כאן לא נשמרו.</p>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                טעינת הגרסה המעודכנת
              </Button>
            </div>
          )
        }
      />
    </>
  )
}
