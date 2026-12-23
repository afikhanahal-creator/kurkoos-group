import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase.js'
import { BUILTIN_LOGO, BUILTIN_LOGO_URL } from './model.js'

/* Pictures live in the private bucket `quote-files` under a random id and are never changed, only replaced by a new one.
   So a picture is downloaded once per visit and kept. */
const BUCKET = 'quote-files'
const cache = new Map()

export async function uploadFile(blob) {
  const id = crypto.randomUUID()
  const { error } = await supabase.storage.from(BUCKET).upload(id, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (error) throw new Error('התמונה לא עלתה. אפשר לנסות שוב.')
  cache.set(id, Promise.resolve(URL.createObjectURL(blob)))
  return id
}

export function fileUrl(id) {
  if (id === BUILTIN_LOGO) return Promise.resolve(BUILTIN_LOGO_URL)
  if (!cache.has(id)) {
    const loading = supabase.storage.from(BUCKET).download(id).then(({ data, error }) => {
      if (error) throw new Error('אחת התמונות לא נטענה. אפשר לנסות שוב.')
      return URL.createObjectURL(data)
    })
    loading.catch(() => cache.delete(id))
    cache.set(id, loading)
  }
  return cache.get(id)
}

const brandIds = (b) => [b.logoId, b.signatureId, b.stampId].filter(Boolean)

/** id → address of the logo, signature and stamp. Throws when one cannot be loaded: a file is never sent without it. */
export const loadAssets = async (b) => Object.fromEntries(await Promise.all(brandIds(b).map(async (id) => [id, await fileUrl(id)])))

/** The same for the screen: pictures appear as they arrive. */
export function useFiles(ids) {
  const key = ids.filter(Boolean).join()
  const [urls, setUrls] = useState({})
  useEffect(() => {
    let live = true
    for (const id of key ? key.split(',') : []) fileUrl(id).then((url) => live && setUrls((u) => (u[id] === url ? u : { ...u, [id]: url })), () => {})
    return () => { live = false }
  }, [key])
  return urls
}
export const useAssets = (b) => useFiles(brandIds(b))

/** What the server sends to a customer link, plus the built-in logo, which is a plain file of the site. */
export const withBuiltin = (assets) => ({ ...assets, [BUILTIN_LOGO]: BUILTIN_LOGO_URL })
