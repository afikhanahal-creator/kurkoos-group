import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon.jsx'
import { isoToIsrael, israelToIso } from '../../lib/socialVideos/core.js'
import { PUB_NETS, REC_HOURS, addDays, dayOf, monthGrid, parseTime } from '../../lib/socialVideos/schedule.js'
import './SchedulePicker.css'

/* ============================================================
   בורר התאריך והשעה של חלון התזמון: אותו לוח של מנוע התוכן (public/engine, V191).
   הערך הוא "2026-12-30T19:00" בשעון ישראל. busy: מה כבר בתור, לפי יום (busyDays).
   ============================================================ */
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש']
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
const QUARTERS = [0, 15, 30, 45]
const pad = (n) => String(n).padStart(2, '0')
const long = (ds) => `יום ${DAYS[dayOf(ds)]}, ${+ds.slice(8)} ב${MONTHS[+ds.slice(5, 7) - 1]}`
export const whenText = (at) => `${long(at.slice(0, 10))} ${at.slice(0, 4)}, ${at.slice(11, 16)}`
const count = (n) => (n === 1 ? 'פרסום אחד' : `${n} פרסומים`)

export default function SchedulePicker({ value, busy, onPick, onClose }) {
  const ref = useRef(null), done = useRef(false), opener = useRef(null)
  const now = isoToIsrael(new Date()), today = now.slice(0, 10)
  const [ds, setDs] = useState(value.slice(0, 10))
  const [month, setMonth] = useState(value.slice(0, 7))
  const [time, setTime] = useState([+value.slice(11, 13), +value.slice(14, 16)])
  const [text, setText] = useState(value.slice(11, 16))
  const [pane, setPane] = useState('date')          // בטלפון מוצג חלק אחד בכל פעם
  const [bad, setBad] = useState('')
  const focus = useRef('')
  const [h, m] = time
  const rec = REC_HOURS[dayOf(ds)] || []
  const posts = busy[ds] || []
  const late = (hour) => ds === today && hour < +now.slice(11, 13)

  useEffect(() => {
    const d = ref.current
    if (!opener.current) opener.current = document.activeElement
    if (!d.open) d.showModal()
    d.querySelector('.svp-day.is-sel')?.focus()
    return () => { if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }) }
  }, [])
  // אחרי תנועה במקלדת המיקוד עובר לתא שנבחר
  useEffect(() => { if (focus.current) { ref.current.querySelector(focus.current)?.focus(); focus.current = '' } })
  const close = () => { if (!done.current) { done.current = true; onClose() } }

  const day = (next, go) => { if (next < today) return; setBad(''); setDs(next); setMonth(next.slice(0, 7)); if (go) setPane('time') }
  const clock = (a, b) => { setBad(''); setTime([a, b]); setText(`${pad(a)}:${pad(b)}`) }
  const step = (d) => { const t = (h * 60 + m + d + 1440) % 1440; clock(Math.floor(t / 60), t % 60) }
  const typed = (s) => { setText(s); setBad(''); const t = /^\d{1,2}:\d\d$/.test(s.trim()) && parseTime(s); if (t) setTime(t) }
  const ok = () => {
    const t = parseTime(text)
    if (!t) { setPane('time'); setBad('כותבים שעה כמו 14:35'); return }
    const at = `${ds}T${pad(t[0])}:${pad(t[1])}`
    if (Date.parse(israelToIso(at)) <= Date.now()) { setPane('time'); setBad('השעה הזאת כבר עברה'); return }
    done.current = true; onPick(at)
  }
  const shift = (n) => { const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + n, 1)); setMonth(d.toISOString().slice(0, 7)) }
  const dayKey = (e) => {
    const mv = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 }[e.key]
    if (!mv) return
    e.preventDefault(); const next = addDays(ds, mv)
    if (next >= today) { focus.current = '.svp-day.is-sel'; day(next) }
  }
  const hourKey = (e) => {
    const mv = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 6, ArrowUp: -6 }[e.key]
    if (!mv) return
    e.preventDefault(); const next = (h + mv + 24) % 24
    if (!late(next)) { focus.current = '.svp-hour.is-sel'; clock(next, m) }
  }
  const quick = [['היום', today], ['מחר', addDays(today, 1)], ['ראשון הבא', addDays(today, 7 - dayOf(today))], ['בעוד שבוע', addDays(today, 7)]]
  const cells = monthGrid(month), hasSel = cells.includes(ds)

  return (
    <dialog ref={ref} className="svp" aria-labelledby="svp-h" onClose={close} onCancel={(e) => { e.preventDefault(); close() }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }} onMouseDown={(e) => { if (e.target === ref.current) close() }}>
      <div className="svp-box">
        <header className="svp-head">
          <button type="button" className="svp-txt" onClick={close}>ביטול</button>
          <h2 id="svp-h" aria-live="polite"><b>מתי לפרסם</b><span>{long(ds)} {ds.slice(0, 4)}, <bdi dir="ltr">{pad(h)}:{pad(m)}</bdi></span></h2>
          <button type="button" className="svp-ok" onClick={ok}>אישור</button>
        </header>
        <div className="svp-tabs" role="group" aria-label="מה בוחרים">
          <button type="button" aria-pressed={pane === 'date'} onClick={() => setPane('date')}><Icon name="calendar" size={18} /> {long(ds)}</button>
          <button type="button" aria-pressed={pane === 'time'} onClick={() => setPane('time')}><Icon name="clock" size={18} /> <span dir="ltr">{pad(h)}:{pad(m)}</span></button>
        </div>
        <div className="svp-body" data-pane={pane}>
          <section className="svp-date" aria-label="תאריך">
            <div className="svp-quick" role="group" aria-label="בחירה מהירה">
              {quick.map(([l, d]) => <button key={l} type="button" aria-pressed={d === ds} onClick={() => day(d)}>{l}</button>)}
            </div>
            <div className="svp-month">
              <b aria-live="polite">{MONTHS[+month.slice(5) - 1]} {month.slice(0, 4)}</b>
              <button type="button" className="svp-nav is-prev" aria-label="החודש הקודם" disabled={month <= today.slice(0, 7)} onClick={() => shift(-1)}><Icon name="chevron" size={20} /></button>
              <button type="button" className="svp-nav" aria-label="החודש הבא" onClick={() => shift(1)}><Icon name="chevron" size={20} /></button>
            </div>
            <div className="svp-week" aria-hidden="true">{LETTERS.map((l) => <span key={l}>{l}</span>)}</div>
            <div className="svp-days" role="group" aria-label={`${MONTHS[+month.slice(5) - 1]} ${month.slice(0, 4)}`} onKeyDown={dayKey}>
              {cells.map((d) => {
                const n = (busy[d] || []).length, sel = d === ds
                return (
                  <button key={d} type="button" disabled={d < today} aria-pressed={sel} tabIndex={sel || (!hasSel && d.endsWith('-01') && d.startsWith(month)) ? 0 : -1}
                    className={`svp-day${d.startsWith(month) ? '' : ' is-out'}${d === today ? ' is-today' : ''}${sel ? ' is-sel' : ''}`}
                    aria-label={`${long(d)}${d === today ? ', היום' : ''}${n ? `, ${count(n)} בתור` : ''}`} onClick={() => day(d, true)}>
                    <span>{+d.slice(8)}</span>{n > 0 && <i aria-hidden="true">{Array.from({ length: Math.min(n, 3) }, (_, k) => <u key={k} />)}</i>}
                  </button>
                )
              })}
            </div>
          </section>
          <section className="svp-time" aria-label="שעה">
            <div className="svp-big">
              <button type="button" className="svp-nav" aria-label="חמש דקות אחורה" onClick={() => step(-5)}>−</button>
              <input value={text} inputMode="numeric" autoComplete="off" maxLength={5} dir="ltr" aria-label="שעה מדויקת, למשל 14:35" aria-invalid={!!bad} aria-describedby="svp-bad"
                onChange={(e) => typed(e.target.value)} onBlur={() => { const t = parseTime(text); if (t) clock(...t) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok() } }} />
              <button type="button" className="svp-nav" aria-label="חמש דקות קדימה" onClick={() => step(5)}>+</button>
            </div>
            <p className="svp-bad" id="svp-bad" role="alert">{bad}</p>
            <div className="svp-lab"><b>שעה</b>{rec.length > 0 && <span><i aria-hidden="true" /> שעה מומלצת</span>}</div>
            <div className="svp-hours" role="group" aria-label="שעה" onKeyDown={hourKey}>
              {Array.from({ length: 24 }, (_, x) => {
                const n = posts.filter((p) => +p.time.slice(0, 2) === x).length
                return (
                  <button key={x} type="button" disabled={late(x)} aria-pressed={x === h} tabIndex={x === h ? 0 : -1} className={`svp-hour${x === h ? ' is-sel' : ''}${rec.includes(x) ? ' is-rec' : ''}`}
                    aria-label={`${pad(x)}:00${rec.includes(x) ? ', שעה מומלצת' : ''}${n ? `, ${count(n)} בתור` : ''}`} onClick={() => clock(x, m)}>{pad(x)}{n > 0 && <i aria-hidden="true"><u /></i>}</button>
                )
              })}
            </div>
            <div className="svp-lab"><b>דקות</b><span>דקה מדויקת כותבים למעלה</span></div>
            <div className="svp-mins" role="group" aria-label="דקות">
              {QUARTERS.map((x) => <button key={x} type="button" dir="ltr" aria-pressed={x === m} onClick={() => clock(h, x)}>:{pad(x)}</button>)}
            </div>
          </section>
        </div>
        <section className="svp-list" aria-label="מה כבר בתור ביום שנבחר">
          <p><b>{posts.length ? `כבר בתור ב${long(ds)}` : `${long(ds)}: אין פרסומים בתור`}</b></p>
          {posts.length > 0 && (
            <ul>{posts.map((p) => (
              <li key={p.id} className={+p.time.slice(0, 2) === h ? 'is-hit' : undefined}>
                <b dir="ltr">{p.time}</b> <span>{p.label}</span> <small title={p.nets.map((n) => PUB_NETS[n].name).join(", ")}>{p.nets.map((n) => <Icon key={n} name={PUB_NETS[n].icon} size={14} />)}</small>
              </li>
            ))}</ul>
          )}
        </section>
      </div>
    </dialog>
  )
}
