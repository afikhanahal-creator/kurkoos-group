import { FileDown } from 'lucide-react'
import { useState } from 'react'
import { fetchFile, messageOf, saveToDevice } from '../lib/client.js'
import { printDocument } from '../lib/print.js'
import { DocPreview } from './doc-preview.jsx'
import { Button, toast } from './ui.jsx'

export function SharedView({ token, title, view }) {
  const [busy, setBusy] = useState(false)
  const download = async () => {
    setBusy(true)
    try {
      saveToDevice(await fetchFile('shared-pdf', { token }))
    } catch (error) {
      // the server could not make the PDF: the browser's own print dialog, from the same template
      toast(`${messageOf(error)} נפתח חלון ההדפסה, ושם אפשר לשמור כ-PDF.`)
      await printDocument(view, title).catch(() => {})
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
            <FileDown className="size-5" aria-hidden />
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
