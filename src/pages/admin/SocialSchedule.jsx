import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../../components/ui/Icon.jsx'
import { israelDate, israelToIso, isoToIsrael } from '../../lib/socialVideos/core.js'
import { PUB_IDS, PUB_NETS, busyDays, connected, isFile, mcProblem, pending, queueItems, scheduleProblem, bridged, onlyBridge, tiktokDraft } from '../../lib/socialVideos/schedule.js'
import { cancelQueued, channels, enqueue, retryQueued, uploadReel } from '../../lib/socialVideos/api.js'
import SchedulePicker, { whenText } from './SchedulePicker.jsx'

/* ============================================================
   חלון התזמון של סרטון, והשורה שמראה את התזמון על הכרטיס.
   התור הוא של מנוע התוכן (פונקציית השרת social). הכללים: src/lib/socialVideos/schedule.js
   ============================================================ */

/** חלון מודאלי: נפתח, נועל את הגלילה ומחזיר את המיקוד לכפתור שפתח אותו */
export function useModal(ref) {
  const opener = useRef(null)
  useEffect(() => {
    const d = ref.current, root = document.documentElement, was = root.style.overflow
    if (!opener.current) opener.current = document.activeElement
    if (!d.open) d.showModal()
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = was; if (opener.current?.isConnected) opener.current.focus({ preventScroll: true }) }
  }, [ref])
}

const names = (list) => list.map((n) => PUB_NETS[n].name).join(', ')
const STATE = { wait: 'מתוזמן', handed: 'נמסר ל-Metricool, יעלה בזמן', done: 'נשלח', error: 'לא עלה' }
const tomorrow = () => `${isoToIsrael(new Date(Date.now() + 86400000)).slice(0, 10)}T19:00`

export function PlanLine({ plan }) {
  if (!pending(plan)) return null
  const bad = plan.failed.length > 0
  return (
    <p className={`sv-plan${bad ? ' is-bad' : ''}`}>
      <Icon name="clock" size={16} />
      <span>{bad ? `לא עלה: ${names(plan.failed.map((x) => x.net))}` : <>מתוזמן ל-<time dateTime={plan.at}>{israelDate(plan.at)}</time></>}</span>
    </p>
  )
}

export function ScheduleDialog({ v, plan, queue, onClose, onChange, onFile }) {
  const ref = useRef(null), pick = useRef(null)
  useModal(ref)
  const live = pending(plan) ? plan : null            // תזמון פתוח. תזמון שהסתיים לא חוסם תזמון נוסף
  const locked = !!live && !live.edit
  const out = new Set(v.pub.map((p) => p.net))
  const [st, setSt] = useState(null)                  // תשובת social {a:'status'}
  const [stErr, setStErr] = useState('')
  const [nets, setNets] = useState(() => (live ? live.nets.map((x) => x.net) : null))
  const [at, setAt] = useState(() => (live && Date.parse(live.at) > Date.now() ? isoToIsrael(live.at) : tomorrow()))
  const [busy, setBusy] = useState('')                // 'save' | 'now' | 'cancel' | 'retry' | 'file'
  const [msg, setMsg] = useState(null)
  const [picking, setPicking] = useState(false)       // הלוח פתוח
  const [sure, setSure] = useState(false)             // "פרסום עכשיו" יוצא לרשתות, ולכן לוחצים פעמיים
  const on = st ? connected(st) : {}
  const file = isFile(v.file)
  const busyBy = useMemo(() => busyDays(queue, live?.base), [queue, live?.base])
  const cut = st ? ['tt', 'yt'].filter((n) => !on[n]) : []

  useEffect(() => {
    let ok = true
    channels().then((s) => {
      if (!ok) return
      setSt(s)
      const c = connected(s)
      // ברירת מחדל: כל הערוצים המחוברים שבהם הסרטון עוד לא פורסם
      setNets((x) => x || PUB_IDS.filter((n) => c[n] && !out.has(n)))
    }).catch((e) => ok && setStErr(e.message))
    return () => { ok = false }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => { if (!busy) onClose() }
  const run = async (what, fn, done) => {
    setBusy(what); setMsg(null); setSure(false)
    try { await fn(); await onChange(); setMsg({ ok: true, text: done }) } catch (e) { onChange().catch(() => {}); setMsg({ ok: false, text: e.message }) } finally { setBusy('') }
  }
  const send = (now) => {
    const iso = now ? new Date().toISOString() : israelToIso(at)
    const chosen = (nets || []).filter((n) => on[n])
    const bad = scheduleProblem({ nets: chosen, at: iso, caption: v.caption, bridge: bridged(st) })
    if (bad) { setMsg({ ok: false, text: bad }); return }
    if (now && !sure) { setSure(true); setMsg(null); return }
    const items = queueItems(v.id, v, { nets: chosen, at: iso, base: live?.base })
    const gone = (live?.rows || []).map((r) => r.item_id).filter((id) => !items.some((x) => x.item_id === id))
    run(now ? 'now' : 'save', async () => { if (gone.length) await cancelQueued(gone); await enqueue(items) },
      now ? 'נשלח לפרסום. הסרטון יעלה תוך כמה דקות' : `תוזמן ל-${israelDate(iso)}`)
  }
  const retry = () => run('retry', async () => {
    const errs = []
    for (const r of live.rows) {
      if (!r.nets.some((n) => live.failed.some((x) => x.net === n))) continue
      for (const x of (await retryQueued(r.item_id)).ran || []) errs.push(...(x.errors || []))
    }
    if (errs.length) throw new Error(errs.join(' · '))
  }, 'נשלח שוב')
  const upload = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f) run('file', async () => onFile(await uploadReel(f)), 'הסרטון עלה, ואפשר לתזמן')
  }

  return (
    <>
    <dialog ref={ref} className="sv-dlg sv-dlg--plan" aria-labelledby="sv-plan-h" onClose={onClose} onCancel={(e) => { e.preventDefault(); close() }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }} onMouseDown={(e) => { if (e.target === ref.current) close() }}>
      <div className="sv-dlg__box">
        <header className="sv-dlg__head">
          <h2 id="sv-plan-h">תזמון: {v.title}</h2>
          <button type="button" className="sv-dlg__x" onClick={close} aria-label="סגירה"><Icon name="close" size={20} /></button>
        </header>
        <div className="sv-dlg__body">
          {!file ? (
            <div className="sv-plan__file">
              <p>כדי לתזמן צריך את קובץ הסרטון עצמו. מורידים אותו מהדרייב ובוחרים אותו כאן, פעם אחת.</p>
              <button type="button" className="sv-btn sv-btn--pri" disabled={!!busy} onClick={() => pick.current?.click()}>{busy === 'file' ? 'מעלה את הסרטון…' : 'בחירת קובץ MP4'}</button>
              {v.drive && <a className="sv-btn" href={v.drive} target="_blank" rel="noopener noreferrer">פתיחה בדרייב</a>}
              <input ref={pick} type="file" accept="video/mp4" hidden onChange={upload} />
            </div>
          ) : (
            <>
              {locked && (
                <div className="sv-note is-warn"><p>{onlyBridge(live, st)
                  ? `${names(live.failed.map((x) => x.net))} לא עלו. בודקים בערוץ שהסרטון באמת לא שם, ואז מבקשים מ-Claude להעלות אותו.`
                  : live.failed.length
                  ? 'חלק מהערוצים כבר יצאו. "ניסיון נוסף" שולח רק את מה שלא עלה.'
                  : 'הסרטון כבר בדרך לפרסום, ולכן אי אפשר לשנות אותו מכאן. ערוץ שנמסר ל-Metricool אפשר לבטל רק שם.'}</p></div>
              )}
              <fieldset className="sv-plan__nets" disabled={!!busy || locked}>
                <legend>איפה לפרסם</legend>
                {PUB_IDS.map((n) => {
                  const x = live?.nets.find((y) => y.net === n), off = !!st && !on[n]
                  const note = x && (locked || x.state === 'error') ? STATE[x.state] : off ? 'לא מחובר' : out.has(n) ? 'כבר פורסם' : n === 'gmb' ? 'תמונה וקישור, בלי וידאו' : n === 'tt' && st && tiktokDraft(st) ? 'טיוטה באפליקציה, מאשרים שם' : bridged(st).includes(n) ? `${n === 'yt' ? 'שורט, ' : ''}דרך Metricool, נמסר פעמיים ביום` : n === 'yt' ? 'שורט' : 'ריל'
                  return (
                    <label key={n} className={off ? 'is-off' : undefined}>
                      <input type="checkbox" checked={!!nets?.includes(n) && !off} disabled={!st || off} onChange={(e) => { setSure(false); setNets((l) => (e.target.checked ? [...(l || []), n] : l.filter((y) => y !== n))) }} />
                      <Icon name={PUB_NETS[n].icon} size={18} /> <b>{PUB_NETS[n].name}</b> <span className={x?.state === 'error' ? 'is-bad' : undefined}>{note}</span>
                      {x?.error && <small>{x.error}</small>}
                    </label>
                  )
                })}
              </fieldset>
              {stErr ? <p className="sv-plan__p is-bad" role="alert">הערוצים לא נטענו. {stErr}</p> : !st && <p className="sv-plan__p">בודק אילו ערוצים מחוברים…</p>}
              {cut.length > 0 && !locked && (
                <div className="sv-note is-warn">
                  <p><b>{names(cut)} לא יעלו לבד.</b> {mcProblem(st)} עד שזה מסודר מעלים אותם ידנית מהדרייב.</p>
                  <a className="sv-link" href="/engine/" target="_blank" rel="noopener noreferrer">חיבור במנוע התוכן</a>
                </div>
              )}
              {!locked && (
                <div className="sv-plan__at"><span id="sv-when-l">תאריך ושעה (שעון ישראל)</span>
                  <button type="button" className="sv-when" aria-haspopup="dialog" aria-labelledby="sv-when-l sv-when-v" disabled={!!busy} onClick={() => setPicking(true)}>
                    <Icon name="calendar" size={20} /> <span id="sv-when-v">{whenText(at)}</span> <em>שינוי</em>
                  </button>
                </div>
              )}
              <details className="sv-plan__cap"><summary>הכיתוב שיעלה</summary><p>{v.caption || 'אין עדיין כיתוב'}</p></details>
            </>
          )}
        </div>
        <footer className="sv-dlg__foot">
          {file && !locked && <button type="button" className="sv-btn sv-btn--pri" disabled={!!busy || !st} onClick={() => send(false)}>{busy === 'save' ? 'מתזמן…' : live ? 'עדכון התזמון' : 'תזמון'}</button>}
          {file && !locked && <button type="button" className="sv-btn" disabled={!!busy || !st} onClick={() => send(true)}>{busy === 'now' ? 'שולח…' : sure ? 'כן, לפרסם עכשיו' : 'פרסום עכשיו'}</button>}
          {locked && st && live.failed.length > 0 && !onlyBridge(live, st) && <button type="button" className="sv-btn sv-btn--pri" disabled={!!busy} onClick={retry}>{busy === 'retry' ? 'שולח…' : 'ניסיון נוסף'}</button>}
          <button type="button" className="sv-btn" onClick={close}>סגירה</button>
          <p className={`sv-msg${msg && !msg.ok ? ' is-bad' : ''}`} role="status">{msg ? msg.text : sure ? `הסרטון יעלה עכשיו ל: ${names((nets || []).filter((n) => on[n]))}` : ''}</p>
          {live && !locked && <button type="button" className="sv-link sv-link--del" disabled={!!busy} onClick={() => run('cancel', () => cancelQueued(live.rows.map((r) => r.item_id)), 'התזמון בוטל')}>{busy === 'cancel' ? 'מבטל…' : 'ביטול התזמון'}</button>}
        </footer>
      </div>
    </dialog>
    {picking && <SchedulePicker value={at} busy={busyBy} onClose={() => setPicking(false)} onPick={(x) => { setPicking(false); setMsg(null); setSure(false); setAt(x) }} />}
    </>
  )
}
