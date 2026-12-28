import { useCallback, useEffect, useState } from 'react'
const P = {
  exit: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10',
  close: 'M6 6l12 12M18 6 6 18', next: 'M15 5l-7 7 7 7', prev: 'M9 5l7 7-7 7', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', unfull: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  zin: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4M11 8v6M8 11h6', zout: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4M8 11h6', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', check: 'M5 12.5 10 17.5 19.5 7', play: 'M16 5.5v13l-10-6.5 10-6.5Z', pause: 'M9 6v12M15 6v12', reset: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v4h4', screen: 'M3 5h18v11H3zM9 20h6M12 16v4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', mark: 'M7 4h10v16l-5-4-5 4Z', marked: 'M7 4h10v16l-5-4-5 4ZM9 8h6M9 11h6', home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6', map: 'M9 5 3 7v12l6-2 6 2 6-2V5l-6 2-6-2ZM9 5v12M15 7v12', tools: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16M12 12v2', files: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0', folder: 'M3 6h6l2 2h10v11H3zM8 13h8', words: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z', find: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4', up: 'M12 20V9M7 13l5-5 5 5M5 4h14', text: 'M4 18 9 6l5 12M6 14h6M16 18l2.5-6 2.5 6M17 16h3',
}
export const Icon = ({ n, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill={n === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
export const Btn = ({ icon, label, text, on, className = '', ...p }) => <button type="button" className={`lb-b${text ? ' has-text' : ''}${on ? ' is-on' : ''} ${className}`} aria-label={text ? undefined : label} title={label} aria-pressed={on === undefined ? undefined : on} {...p}>{icon && <Icon n={icon} />}{text && <span>{text}</span>}</button>
/* מסך מלא אמיתי של הדפדפן. באייפון אין, ושם החלון ממילא על כל המסך */
export function useFull(ref) {
  const [full, setFull] = useState(false)
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  const toggle = useCallback(() => { if (document.fullscreenElement) document.exitFullscreen(); else ref.current?.requestFullscreen?.().catch(() => {}) }, [ref])
  return [full, toggle, typeof document !== 'undefined' && !!document.fullscreenEnabled]
}
/* מקשים, רק כשלא מקלידים בשדה */
export function useKeys(map) {
  useEffect(() => { const f = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, dialog.rk-modal')) return; if (e.key === ' ' && e.target.closest?.('button, a, summary')) return; const h = map[e.key]; if (h) { e.preventDefault(); h() } }; document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f) })
}
export const keep = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* חלון פרטי */ } } }
