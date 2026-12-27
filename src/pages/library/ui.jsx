import { useCallback, useEffect, useState } from 'react'
const P = {
  close: 'M6 6l12 12M18 6 6 18', next: 'M15 5l-7 7 7 7', prev: 'M9 5l7 7-7 7', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', unfull: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  zin: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4M11 8v6M8 11h6', zout: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4M8 11h6', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', check: 'M5 12.5 10 17.5 19.5 7', play: 'M8 5.5v13l10-6.5-10-6.5Z', pause: 'M9 6v12M15 6v12', reset: 'M5 12a7 7 0 1 0 2.5-5.4M5 4v4h4', screen: 'M3 5h18v11H3zM9 20h6M12 16v4', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', up: 'M12 20V9M7 13l5-5 5 5M5 4h14', text: 'M4 18 9 6l5 12M6 14h6M16 18l2.5-6 2.5 6M17 16h3',
}
export const Icon = ({ n, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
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
