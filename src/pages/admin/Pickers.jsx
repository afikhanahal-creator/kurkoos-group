import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { daysOf, hourOf, shiftMonth } from '../../lib/academy/meetInvite.js'
import { Ic } from './offsiteUi.jsx'
import './Pickers.css'

/* Our own pickers, in place of the browser's: an hour, one of a list, a day. Each is a button that says the value, and a panel in the top
   layer of the browser (the popover attribute), so it is never cut by a card and it works inside a dialog. Esc and a press outside close it,
   and the focus goes back to the button. On a phone the panel is a sheet from the bottom. */
function Pop({ label, value, icon, hint, wide, onOpen, children }) {
  const btn = useRef(null), box = useRef(null), [open, setOpen] = useState(false), id = useId()
  const place = () => {
    const b = btn.current, p = box.current; if (!b || !p) return
    if (window.innerWidth <= 640) { p.style.cssText = ''; return }
    const r = b.getBoundingClientRect(); p.style.minWidth = `${Math.min(r.width, 400)}px`
    const h = p.offsetHeight, w = p.offsetWidth, below = window.innerHeight - r.bottom - 16, up = below < h && r.top > below
    p.style.top = `${Math.max(8, up ? r.top - h - 6 : Math.min(r.bottom + 6, window.innerHeight - h - 8))}px`; p.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`; p.style.transformOrigin = up ? 'bottom right' : 'top right'
  }
  useLayoutEffect(() => { if (!open) return undefined; place(); const on = box.current.querySelector('[aria-selected="true"], [aria-pressed="true"]') || box.current.querySelector('button:not(:disabled)'); on?.focus({ preventScroll: true }); on?.scrollIntoView({ block: 'center' }); window.addEventListener('resize', place); window.addEventListener('scroll', place, true); return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) } }, [open])
  const close = () => { box.current?.hidePopover(); btn.current?.focus({ preventScroll: true }) }
  return <>
    <button ref={btn} type="button" className={`pk-b${open ? ' is-open' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${value}`} popoverTarget={id}><span>{value}</span><Ic n={icon || 'caret'} size={18} /></button>
    <div ref={box} id={id} popover="auto" role="dialog" aria-label={label} className={`pk-p${wide ? ' is-wide' : ''}`} onToggle={(e) => { const now = e.newState === 'open'; setOpen(now); if (now) onOpen?.() }}>{open && <><header><b>{label}</b>{hint && <small>{hint}</small>}</header>{children(close)}</>}</div>
  </>
}
/* the arrows walk between the choices. `cols` is how many stand in a row; right is back, as Hebrew is read */
const walk = (cols = 1) => (e) => {
  const step = { ArrowDown: cols, ArrowUp: -cols, ArrowLeft: 1, ArrowRight: -1, Home: -999, End: 999 }[e.key]; if (!step) return
  const all = [...e.currentTarget.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement); if (i < 0) return
  e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + step))].focus()
}

/** One of a list. options: [[value, text, small?], ...] */
export function Choice({ label, value, options, onChange, onOpen }) {
  const now = options.find((o) => o[0] === value)
  return <Pop label={label} value={now?.[1] || 'בחירה'} onOpen={onOpen}>{(close) => <ul className="pk-l" role="listbox" aria-label={label} onKeyDown={walk()}>{options.map(([v, t, s]) => <li key={v} role="presentation"><button type="button" role="option" aria-selected={v === value} onClick={() => { onChange(v); close() }}><span>{t}{s && <small>{s}</small>}</span>{v === value && <Ic n="check" size={18} />}</button></li>)}</ul>}</Pop>
}

/** A few short choices, all in sight */
export const Segment = ({ label, value, options, onChange }) => <div className="pk-s" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{t}</button>)}</div>

const pad = (n) => String(n).padStart(2, '0'), PARTS = [['בוקר', 8, 12], ['צהריים', 12, 16], ['אחר הצהריים וערב', 16, 22]]
/** An hour of the day. Every half hour is one press; any other hour is typed. `state(time)` says 'busy' or 'past' for an hour */
export function TimePick({ label = 'שעה', value, onChange, onOpen, state, minutes }) {
  const [own, setOwn] = useState(''), typed = hourOf(own), end = (t) => { const [h, m] = t.split(':').map(Number), x = (h * 60 + m + minutes) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}` }
  return <Pop label={label} value={minutes ? `${value} עד ${end(value)}` : value} icon="clock" wide onOpen={() => { setOwn(''); onOpen?.() }} hint={minutes ? `המפגש נמשך ${minutes} דקות` : ''}>{(close) => { const set = (t) => { onChange(t); close() }; return <>
    {PARTS.map(([name, a, b]) => <section key={name}><h5>{name}</h5><div className="pk-t" onKeyDown={walk(4)}>{Array.from({ length: (b - a) * 2 }, (_, k) => `${pad(a + Math.floor(k / 2))}:${k % 2 ? '30' : '00'}`).map((t) => { const s = state?.(t); return <button key={t} type="button" aria-pressed={t === value} disabled={s === 'past'} className={s === 'busy' ? 'is-busy' : ''} aria-label={`${t}${s === 'busy' ? ', תפוס ביומן' : ''}`} onClick={() => set(t)}>{t}{s === 'busy' && <small>תפוס</small>}</button> })}</div></section>)}
    <div className="pk-own"><label><span>שעה אחרת</span><input inputMode="numeric" dir="ltr" placeholder="18:15" maxLength={5} value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (typed) set(typed) } }} /></label><button type="button" disabled={!typed} onClick={() => set(typed)}>{typed ? `לבחור ${typed}` : 'לבחור'}</button></div></> }}</Pop>
}

const heDay = (d, o) => new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`))
/** A day, from a small month */
export function DayPick({ label, value, min, onChange }) {
  const [m, setM] = useState((value || min).slice(0, 7)), days = daysOf(m, min), here = m === min.slice(0, 7), last = days.at(-1).slice(0, 7), name = (x) => heDay(`${x}-15`, { month: 'long', year: 'numeric' })
  return <Pop label={label} value={value ? heDay(value, { weekday: 'long', day: 'numeric', month: 'long' }) : 'בחירת יום'} icon="day" onOpen={() => setM((value || min).slice(0, 7))}>{(close) => <div className="pk-m"><div className="pk-m__h"><button type="button" aria-label="החודש הקודם" disabled={m <= min.slice(0, 7)} onClick={() => setM(shiftMonth(m, -1))}><Ic n="prev" /></button><b aria-live="polite">{here && last !== m ? `${name(m)} עד ${name(last)}` : name(m)}</b><button type="button" aria-label="החודש הבא" onClick={() => setM(shiftMonth(m, 1))}><Ic n="next" /></button></div>
    <div className="pk-m__w" aria-hidden="true">{[...'אבגדהוש'].map((x) => <span key={x}>{x}</span>)}</div>
    <div className="pk-m__g" onKeyDown={walk(7)}>{days.map((d) => <button key={d} type="button" disabled={d < min} aria-pressed={d === value} className={`${!here && d.slice(0, 7) !== m ? 'is-out' : ''}${d === min ? ' is-today' : ''}`} aria-label={heDay(d, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => { onChange(d); close() }}>{+d.slice(8)}</button>)}</div></div>}</Pop>
}
