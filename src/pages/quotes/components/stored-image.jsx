import { useEffect, useState } from 'react'
import { fileUrl } from '../lib/client.js'

/** A stored picture. Pictures need the admin's session, so each one is fetched once and shown from memory. */
export function useFileUrl(id) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let current = true
    setUrl(null)
    fileUrl(id).then(
      (u) => current && setUrl(u),
      () => {},
    )
    return () => {
      current = false
    }
  }, [id])
  return url
}

export function StoredImage({ id, alt = '', ...rest }) {
  const url = useFileUrl(id)
  return url ? <img src={url} alt={alt} {...rest} /> : <span aria-hidden className={`block bg-[#e4e8ef] ${rest.className ?? ''}`} />
}
