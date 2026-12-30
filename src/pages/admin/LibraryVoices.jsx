import { useEffect, useRef, useState } from 'react'
import { toast } from '../../lib/toast.js'
import { cuesOf, partOf, SPOKEN } from '../../lib/academy/voice.js'
import { dateText } from '../../lib/library/core.js'
import { Icon } from '../library/ui.jsx'
import { Copy, Menu, Modal } from './offsiteUi.jsx'
import { Button, ProgressBar, Switch } from '../../components/astryx/Office.jsx'

/* The recordings of the lessons, behind a lock: one line for a chapter, one place for each part that is read aloud. What is missing is seen at once.
   They are not documents. A student hears them inside the lesson and has no list, no download and no link */
const secs = (i) => Math.round(Math.max(0, ...Object.values(cuesOf(i.desc)).map(([, b]) => b))), clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export default function Voices({ items, names, word, api, patch, trash }) {
  const el = useRef(null), [on, setOn] = useState(null), [at, setAt] = useState(0), [auto, setAuto] = useState(null), [code, setCode] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { api('voice-state').then(setAuto).catch(() => {}); return () => el.current?.pause() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const find = (n, u) => items.find((i) => { const p = partOf(i.name); return p?.n === n && p.u === u })
  const stop = () => { el.current?.pause(); setOn(null); setAt(0) }
  const play = async (i) => {
    if (on === i.id) { stop(); return }
    stop(); setOn(i.id); const x = el.current = new Audio()
    x.ontimeupdate = () => el.current === x && x.duration && setAt(x.currentTime / x.duration); x.onended = () => el.current === x && stop()
    try { x.src = (await api('url', { id: i.id })).url; if (el.current === x) await x.play() } catch { if (el.current === x) { stop(); toast.error('ההקלטה לא נטענה. מנסים שוב') } }
  }
  const key = async (type) => { setBusy(true); try { const r = await api(type); setAuto(r); if (r.code) setCode(r.code) } catch (e) { toast.error(e.message) } finally { setBusy(false) } }
  const list = names.filter((l) => `פרק ${l.n} ${l.title}`.includes(word))
  const all = names.length * SPOKEN.length, have = names.reduce((a, l) => a + SPOKEN.filter(([u]) => find(l.n, u)).length, 0)
  return <section className="ly-zone is-voice"><header><h2><Icon n="lock" size={22} />קריינות</h2><p>סגור. סטודנט שומע את ההקלטה בתוך השיעור, ולא רואה את הקבצים.</p></header>
    <div className="nr-sum"><p><b>{have}</b> מתוך {all} חלקים מוקלטים</p>{all > 0 && <ProgressBar label="כמה מהקורס מוקלט" isLabelHidden value={have} max={all} />}</div>
    <div className="rk-card nr"><div className="nr-h" aria-hidden="true"><span>פרק</span>{SPOKEN.map(([u, l]) => <span key={u}>{l}</span>)}<span>פתוח לסטודנטים</span></div>
      <ul>{list.map((l) => { const mine = SPOKEN.map(([u, t]) => [find(l.n, u), t]).filter(([i]) => i), open = mine.length > 0 && mine.every(([i]) => !i.internal)
        return <li key={l.n} className={mine.length ? '' : 'is-empty'}><h3><span>פרק {l.n}</span>{l.title}</h3>
          {SPOKEN.map(([u, t]) => { const i = find(l.n, u), now = i && on === i.id; return <div key={u} className="nr-c"><small>{t}</small>{i ? <button type="button" className={now ? 'is-on' : ''} aria-label={`${now ? 'עצירה' : 'האזנה'}: פרק ${l.n}, ${t}`} onClick={() => play(i)}><Icon n={now ? 'pause' : 'play'} size={18} /><span>{clock(secs(i))}</span>{now && <i aria-hidden="true"><b style={{ transform: `scaleX(${at})` }} /></i>}</button> : <span className="nr-no">חסר</span>}</div> })}
          <div className="nr-a">{mine.length > 0 && <><Switch label={`פרק ${l.n} פתוח לסטודנטים`} isLabelHidden value={open} onChange={async (v) => { for (const [i] of mine) if (!!i.internal === v && !(await patch(i, { internal: !v }))) return; toast.success(v ? 'הסטודנטים של הפרק שומעים את ההקלטות' : 'ההקלטות של הפרק סגורות לסטודנטים') }} /><Menu label={`עוד פעולות: פרק ${l.n}`} items={mine.map(([i, t]) => [`מחיקת ההקלטה "${t}"`, () => { stop(); trash(i) }, true])} /></>}</div></li> })}</ul>{!list.length && <p className="nr-none">אין פרק בשם הזה. מנסים מילה אחרת.</p>}</div>
    {auto && <div className="nr-auto"><div><h3>העלאה אוטומטית</h3><p>{auto.on ? `פעילה מ-${dateText(auto.at)}. ${auto.last ? `הקלטה אחרונה הגיעה ב-${dateText(auto.last)}` : 'עוד לא הגיעה הקלטה'}` : 'כבויה. קוד אחד מאפשר להוסיף לכאן הקלטות בלבד, ולא פותח שום מסמך.'}</p></div>{auto.on ? <button type="button" className="rk-link is-bad" disabled={busy} onClick={() => window.confirm('לכבות את ההעלאה האוטומטית? הקוד הקיים יפסיק לעבוד.') && key('voice-off')}>כיבוי</button> : <Button variant="primary" label="יצירת קוד" isDisabled={busy} onClick={() => key('voice-key')} />}</div>}
    {code && <Modal title="הקוד להעלאה אוטומטית" sub="מוצג פעם אחת. מדביקים אותו רק בטופס המאובטח, ולא בצ'אט" onClose={() => setCode('')}><div className="ly-link"><input dir="ltr" readOnly value={code} aria-label="הקוד" onFocus={(e) => e.target.select()} /><Copy text={code} className="rk-btn is-main">העתקה</Copy></div></Modal>}
  </section>
}
