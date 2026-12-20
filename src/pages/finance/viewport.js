import { useEffect, useState } from 'react'
// is this a phone (≤ 700px, the finance screens' phone width)? Follows rotation and resizing.
const Q = '(max-width: 700px)'
export const isPhone = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(Q).matches
export function usePhone() {
  const [phone, setPhone] = useState(isPhone)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const m = window.matchMedia(Q); const on = () => setPhone(m.matches)
    m.addEventListener('change', on); return () => m.removeEventListener('change', on)
  }, [])
  return phone
}
