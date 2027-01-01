import { FONTS, SIZES, THEMES } from '../../lib/look.js'
import '../../styles/ui-fonts.css'
import './look.css'
/* The chooser. Every choice is applied at once, so the screen itself is the preview */
const Pick = ({ label, list, value, on, big, Choose }) => <div className="lk-row"><b id={`lk-${label}`}>{label}</b>{Choose ? <Choose label={label} list={list} value={value} on={on} /> : <div className="lk-seg" role="radiogroup" aria-labelledby={`lk-${label}`}>{list.map(([k, t, n]) => <button type="button" key={String(k)} role="radio" aria-checked={value === k} className={value === k ? 'is-on' : ''} onClick={() => on(k)}>{big && <span aria-hidden="true" style={{ fontSize: `${n}em` }}>א</span>}{t}</button>)}</div>}</div>
export default function Look({ look, Choose, onChange, onReset, themes = true, more = true, first, sample = 'בונים קומה אחרי קומה, 24 מ"ר' }) {
  const set = (p) => onChange({ ...look, ...p }), fonts = first ? [first, ...FONTS] : FONTS
  return <div className="lk"><div className="lk-row"><b id="lk-f">פונט</b><div className="lk-fonts" role="radiogroup" aria-labelledby="lk-f">{fonts.map((f) => <button type="button" key={f.name} role="radio" aria-checked={look.font === f.id} className={look.font === f.id ? 'is-on' : ''} onClick={() => set({ font: f.id })}><span style={{ fontFamily: f.stack, fontSize: `${1.32 * f.scale}rem`, ...(f.bold ? { fontWeight: 800 } : {}) }}>{sample}</span><small>{f.name} · {f.note}</small></button>)}</div></div>
    <Pick Choose={Choose} label="גודל הטקסט" list={SIZES} value={look.size} on={(size) => set({ size })} big />
    {more && <Pick Choose={Choose} label="ריווח בין השורות" list={[['normal', 'רגיל'], ['wide', 'מרווח']]} value={look.space} on={(space) => set({ space })} />}{themes && <Pick Choose={Choose} label="צבעים" list={THEMES} value={look.theme} on={(theme) => set({ theme })} />}{more && <Pick Choose={Choose} label="אנימציות" list={[[false, 'מלאות'], [true, 'מופחתות']]} value={look.calm} on={(calm) => set({ calm })} />}
    {onReset && <button type="button" className="lk-reset" onClick={onReset}>חזרה לברירת המחדל</button>}</div>
}
