import { keep } from './ui.jsx'
/* where a PDF was left, on this device only: { id: [page, pages, when] }. The last forty documents */
export const readAt = () => { const x = keep.get('lb-read', {}); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} }
export function keepPage(id, page, pages) { if (!id || pages < 2) return; const x = { ...readAt(), [id]: [page, pages, Date.now()] }; keep.set('lb-read', Object.fromEntries(Object.entries(x).sort((a, b) => b[1][2] - a[1][2]).slice(0, 40))) }
