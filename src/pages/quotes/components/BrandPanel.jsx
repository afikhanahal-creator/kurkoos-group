import { useState } from 'react'

import { useAssets } from '../lib/files.js'
import { BrandFields } from './BrandFields.jsx'
import { DocPreview } from './DocPreview.jsx'
import { Button, Modal } from './ui.jsx'

/** Logo, business details, signature and design of one document. Other documents and the settings stay as they are. */
export function BrandPanel({ view, busy, onSave, onClose }) {
  const [value, setValue] = useState(view.branding)
  const assets = useAssets(value)
  return (
    <Modal title="לוגו, פרטי העסק וחתימה" wide onClose={onClose}>
      <p className="mb-4 text-soft">השינויים כאן חלים רק על המסמך הזה. כדי לשנות את כל המסמכים החדשים נכנסים להגדרות העסק.</p>
      <div className="gap-6 lg:grid lg:grid-cols-2">
        <div className="space-y-5">
          <BrandFields value={value} onChange={(change) => setValue((v) => ({ ...v, ...change }))} />
        </div>
        <div className="mt-5 lg:sticky lg:top-4 lg:mt-0 lg:self-start">
          <DocPreview view={{ ...view, branding: value, assets }} />
        </div>
      </div>
      <div className="sticky bottom-0 -mx-5 mt-5 -mb-5 grid grid-cols-2 gap-3 border-t border-rule bg-white p-4 sm:-mx-6 sm:-mb-6">
        <Button busy={busy} onClick={() => onSave(value)}>
          שמירה במסמך
        </Button>
        <Button variant="secondary" onClick={onClose}>
          ביטול
        </Button>
      </div>
    </Modal>
  )
}
