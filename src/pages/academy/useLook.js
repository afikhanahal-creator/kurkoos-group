import { useEffect, useMemo, useState } from 'react'
import { fontOf, keepLook, PLAIN, scalePage } from '../../lib/look.js'
/* The look on the page: what the person chose, over the default of the course, over the plain one. `scale` is off inside the office preview */
export function useLook(mine, fallback, scale = true) {
  const look = useMemo(() => ({ ...PLAIN, ...fallback, ...mine }), [mine, fallback]), [night, setNight] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => { const q = window.matchMedia('(prefers-color-scheme: dark)'), f = () => setNight(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f) }, [])
  useEffect(() => (scale ? scalePage(look) : undefined), [look.font, look.size, scale]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (scale) keepLook('acad', look) }, [look, scale])
  const dark = look.theme === 'dark' || (look.theme === 'auto' && night)
  return [look, { 'data-theme': dark ? 'dark' : 'light', 'data-space': look.space, 'data-calm': look.calm ? 1 : 0, style: { '--ac-font': fontOf(look.font).stack } }]
}
