import { FileDown } from 'lucide-react'
import { useRef } from 'react'
import { api, messageOf, saveToDevice } from '../lib/client.js'
import { pdfFile } from '../lib/exports.js'

import { useAutosave } from '../lib/useAutosave.js'
import { EditorLayout } from './EditorLayout.jsx'
import { SaveBadge } from './SaveBadge.jsx'
import { Button, toast } from './ui.jsx'

export function SharedEditor({ token, title, type, number, rev: startRev, data: start, branding, assets }) {
  const rev = useRef(startRev)
  const { value, change, flush, state } = useAutosave(
    start,
    async (data) => {
      rev.current = (await api(`/shared/${token}`, 'PUT', { rev: rev.current, data })).rev
    },
    true,
  )
  const pdf = (
    <Button
      onClick={async () => {
        try {
          await flush()
          saveToDevice(await pdfFile({ type, number, data: value, branding }, assets))
        } catch (e) {
          toast(messageOf(e), { bad: true })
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
        <div className="mx-auto flex min-h-16 max-w-page items-center gap-3 px-4 sm:px-6">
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
