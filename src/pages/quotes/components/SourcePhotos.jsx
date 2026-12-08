import { useState } from 'react'
import { PhotoPane } from './PhotoPane.jsx'
import { Modal } from './ui.jsx'

/** The photographed pages of a document that came from handwriting, one at a time, with zoom. */
export function SourcePhotos({ pages, onClose }) {
  const [open, setOpen] = useState(0)
  const page = pages[open]
  return (
    <Modal title="צילום המקור" onClose={onClose} wide>
      {pages.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {pages.map((p, i) => (
            <button key={p.pageNo} type="button" aria-pressed={i === open} onClick={() => setOpen(i)} className={`min-h-11 rounded-lg border px-4 font-semibold ${i === open ? 'border-navy bg-navy text-white' : 'border-rule hover:border-navy'}`}>
              עמוד {p.pageNo}
            </button>
          ))}
        </div>
      )}
      <div className="h-[68dvh]">
        <PhotoPane pageNo={page.pageNo} originalId={page.originalId} enhancedId={page.enhancedId} />
      </div>
    </Modal>
  )
}
