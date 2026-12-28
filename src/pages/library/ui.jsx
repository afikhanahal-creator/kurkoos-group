import { useCallback, useEffect, useState } from 'react'
import { ACTIONS } from '../../lib/icons/icons.js'
import './glyphs.css'
/** A sign of an action, from the one library of icons (docs/academy/ICONS.md) */
export const Icon = ({ n, size = 20 }) => <svg className="ic" width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d={ACTIONS[n].d} transform={ACTIONS[n].flip ? 'matrix(-1 0 0 1 256 0)' : undefined} /></svg>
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
