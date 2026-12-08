import { useCallback, useEffect, useState } from 'react'
import { SharedEditor } from './components/SharedEditor.jsx'
import { SharedView } from './components/SharedView.jsx'
import { UnlockForm } from './components/UnlockForm.jsx'
import { api, messageOf } from './lib/client.js'
import { withBuiltin } from './lib/files.js'
import { docRef, DOC_TYPES } from './lib/model.js'

/** What a customer sees when opening a link. No account, and nothing of the admin. */
export default function SharedPage({ token }) {
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => api(`/shared/${token}`).then(setDoc, (e) => setError(messageOf(e))), [token])
  useEffect(() => { load() }, [load])
  const title = doc?.type ? `${DOC_TYPES[doc.type].label} ${docRef(doc.number, doc.data)}` : 'מסמך'
  useEffect(() => { document.title = title }, [title])
  if (error || !doc) return <main className="mx-auto max-w-xl px-4 py-16 text-center text-lg" role="status">{error || 'טוען'}</main>
  if (doc.locked) return <UnlockForm token={token} onOpen={load} />
  const assets = withBuiltin(doc.assets)
  return doc.permission === 'edit' ? (
    <SharedEditor token={token} title={title} type={doc.type} number={doc.number} rev={doc.rev} data={doc.data} branding={doc.branding} assets={assets} />
  ) : (
    <SharedView title={title} type={doc.type} view={{ number: doc.number, data: doc.data, branding: doc.branding, assets }} />
  )
}
