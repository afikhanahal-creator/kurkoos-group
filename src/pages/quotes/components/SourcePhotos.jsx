import { useEffect, useState } from 'react'
import { api, messageOf } from '../lib/client.js'
import { useFiles } from '../lib/files.js'
import { Modal, toast } from './ui.jsx'

export function SourcePhotos({ scanId, onClose }) {
  const [pages, setPages] = useState([])
  const files = useFiles(pages.map((p) => p.originalId))
  useEffect(() => {
    api(`/scans/${scanId}`).then(
      (scan) => setPages(scan.pages),
      (e) => toast(messageOf(e), { bad: true }),
    )
  }, [scanId])
  return (
    <Modal title="צילום המקור" onClose={onClose} wide>
      <div className="space-y-5">
        {pages.map((p) => (
          <figure key={p.pageNo}>
            <figcaption className="mb-1 font-semibold">עמוד {p.pageNo}</figcaption>
            <a href={files[p.originalId]} target="_blank" rel="noreferrer" title="פתיחה בגודל מלא">
              <img src={files[p.originalId]} alt={`צילום עמוד ${p.pageNo}`} className="w-full rounded-lg border border-rule" />
            </a>
          </figure>
        ))}
      </div>
    </Modal>
  )
}
