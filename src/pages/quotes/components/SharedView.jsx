import { FileDown } from 'lucide-react'
import { useState } from 'react'
import { messageOf, saveToDevice } from '../lib/client.js'
import { pdfFile } from '../lib/exports.js'
import { DocPreview } from './DocPreview.jsx'
import { Button, toast } from './ui.jsx'

export function SharedView({ title, type, view }) {
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    try {
      saveToDevice(await pdfFile({ type, ...view }, view.assets))
    } catch (error) {
      toast(messageOf(error), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-rule bg-white">
        <div className="mx-auto flex min-h-16 max-w-4xl items-center justify-between gap-3 px-4">
          <h1 className="truncate text-lg font-bold">{title}</h1>
          <Button busy={busy} onClick={download}>
            {!busy && <FileDown className="size-5" aria-hidden />}
            הורדת PDF
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-2 py-4 sm:py-8">
        <DocPreview view={view} />
      </main>
    </>
  )
}
