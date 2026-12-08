import { useEffect, useState } from 'react'
import { fileUrl } from './client.js'

/** The logo, signature and stamp of a branding as URLs the preview can show (id → blob URL). */
export function useAssets(branding) {
  const ids = [branding.logoId, branding.signatureId, branding.stampId].filter(Boolean)
  const key = ids.join(',')
  const [assets, setAssets] = useState({})
  useEffect(() => {
    let current = true
    Promise.all(ids.map(async (id) => [id, await fileUrl(id).catch(() => null)])).then((pairs) => {
      if (current) setAssets(Object.fromEntries(pairs.filter(([, url]) => url)))
    })
    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return assets
}
