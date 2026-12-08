import { useEffect, useState } from 'react'
import { get, messageOf } from '../lib/client.js'
import { useFileUrl } from './stored-image.jsx'
import { Modal, toast } from './ui.jsx'

export function SourcePhotos({ scanId, onClose }) {
  const [pages, setPages] = useState([])
  useEffect(() => {
    get('scan', { id: scanId }).then(
      (scan) => setPages(scan.pages),
      (e) => toast(messageOf(e), { bad: true }),
    )
  }, [scanId])
  return (
    <Modal title="צילום המקור" onClose={onClose} wide>
      <div className="space-y-5">
        {pages.map((p) => (
          <Photo key={p.pageNo} page={p} />
        ))}
      </div>
    </Modal>
  )
}

function Photo({ page }) {
  const url = useFileUrl(page.originalId)
  return (
    <figure>
      <figcaption className="mb-1 font-semibold">עמוד {page.pageNo}</figcaption>
      {url && (
        <a href={url} target="_blank" rel="noreferrer" title="פתיחה בגודל מלא">
          <img src={url} alt={`צילום עמוד ${page.pageNo}`} className="w-full rounded-lg border border-rule" />
        </a>
      )}
    </figure>
  )
}
