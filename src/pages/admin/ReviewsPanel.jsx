import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { listLeads } from '../../lib/cms.js'
import { toast } from '../../lib/toast.js'
import { blocked, CAPS, cleanTweak, dayOf, daysFor, EXTRAS, HELLOS, kindLabel, KINDS, LINK, parseText, phoneOf, phoneText, render, TEMPLATES, templateFor, TEXT_GROUPS, textProblem, SIGNS, tweaked } from '../../lib/reviews/core.js'
import { isReviewUrl } from '../../lib/offsite.js'
import { readContacts } from '../../lib/reviews/readFile.js'
import './ReviewsPanel.css'

/* ============================================================
   בקשות ביקורת בגוגל, בוואטסאפ: מוסיפים אנשים (אחד, רשימה, קובץ או לידים שנסגרו), בוחרים נוסח, ושולחים.
   השליחה עצמה בשרת (server/reviews.js): הודעה אחת בכל פעם, גם כשהמסך סגור (.github/workflows/review-sender.yml).
   הכללים והנוסחים: src/lib/reviews/core.js
   ============================================================ */
const api = (type, more = {}) => adminPost('reviews', { type, ...more })
const when = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t))
const day = (t) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric' }).format(new Date(t))
const PROBLEM = { http_466: 'המכסה של Green API נגמרה. מנסים שוב בעוד שעה', http_429: 'יותר מדי פניות לקו. מנסים שוב בעוד שעה', network: 'הקו לא ענה. מנסים שוב בעוד שעה', http_401: 'הקו לא מחובר. סורקים מחדש ב-Green API ולוחצים המשך', http_403: 'הקו לא מחובר. סורקים מחדש ב-Green API ולוחצים המשך', missing_credentials: 'קו הוואטסאפ לא מחובר לאתר' }
function stateOf(p) {
  if (p.optout) return ['off', 'ביקשו לא לקבל']
  if (p.wrote) return ['good', 'כתבו ביקורת']
  if (p.status === 'queued') return ['wait', 'בתור']
  if (p.status === 'sending' || p.status === 'unclear') return ['warn', 'לא ברור אם יצאה']
  if (p.status === 'nowa') return ['off', 'אין וואטסאפ']
  if (p.status === 'failed') return ['warn', 'לא נשלחה']
  if (p.asked) return ['sent', `${p.count > 1 ? 'תזכורת נשלחה' : 'נשלחה'} ב-${day(p.asked)}${p.replied ? ', ענו' : ''}`]
  return ['new', 'עוד לא נשלחה']
}
const FILTERS = [['all', 'כולם', () => true], ['new', 'עוד לא קיבלו', (p) => !p.asked && !blocked(p)], ['again', 'אפשר להזכיר', (p) => p.asked && !blocked(p)], ['wait', 'בתור', (p) => p.status === 'queued'], ['wrote', 'כתבו', (p) => p.wrote], ['care', 'לבדוק', (p) => ['sending', 'unclear', 'failed', 'nowa'].includes(p.status) && !p.wrote]]

function AddPeople({ have, onAdded }) {
  const [way, setWay] = useState('one')
  const [f, setF] = useState({ name: '', phone: '', project: '' })
  const [kind, setKind] = useState('project')
  const [text, setText] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState(false)
  const file = useRef(null)
  const shown = way === 'many' ? found || (text.trim() ? parseText(text) : null) : null
  const fresh = shown ? shown.people.filter((p) => !have.has(p.phone)) : []
  const known = shown ? shown.people.length - fresh.length : 0
  const send = async (people) => {
    setBusy(true)
    try { const r = await api('add', { people: people.map((p) => ({ kind, ...p })) }); toast.success(r.added === 1 ? 'נוסף לרשימה' : `${r.added} נוספו לרשימה`); setF({ name: '', phone: '', project: '' }); setText(''); setFound(null); onAdded() }
    catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const pick = async (x) => { if (!x) return; try { setFound(await readContacts(x)) } catch (e) { toast.error(e.message) } finally { if (file.current) file.current.value = '' } }
  const leads = async () => {
    setBusy(true)
    try { const won = (await listLeads() || []).filter((l) => l.status === 'won'); const r = parseText(won.map((l) => `${String(l.name || '').replace(/[\t\n]/g, ' ')}\t${l.phone || ''}`).join('\n')); if (!won.length) toast.error('אין לידים בשלב "נסגר בהצלחה"'); else setFound(r) }
    catch { toast.error('הלידים לא נטענו. מנסים שוב') } finally { setBusy(false) }
  }
  const what = <label className="os-field"><span>מי הם</span><select value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
  return (
    <div className="rv-box">
      <div className="an-seg" role="group" aria-label="איך מוסיפים">{[['one', 'איש קשר אחד'], ['many', 'רשימה או קובץ']].map(([k, l]) => <button key={k} type="button" className={way === k ? 'is-on' : ''} aria-pressed={way === k} onClick={() => setWay(k)}>{l}</button>)}</div>
      {way === 'one' ? (
        <form className="os-form os-form--row" onSubmit={(e) => { e.preventDefault(); if (phoneOf(f.phone)) send([f]) }}>
          <label className="os-field"><span>שם</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="off" /></label>
          <label className="os-field"><span>טלפון נייד</span><input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="off" aria-invalid={f.phone.length > 8 && !phoneOf(f.phone)} /></label>
          {what}
          <label className="os-field"><span>פרויקט (לא חובה)</span><input value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })} /></label>
          <button type="submit" className="se-btn" disabled={busy || !phoneOf(f.phone)}>הוספה</button>
          {phoneOf(f.phone) && have.has(phoneOf(f.phone)) && <p className="an-sub">המספר הזה כבר ברשימה</p>}
        </form>
      ) : <>
        <div className="rv-ways">
          <button type="button" className="rv-soft" onClick={() => file.current?.click()}>העלאת קובץ</button>
          <button type="button" className="rv-soft" disabled={busy} onClick={leads}>לידים שנסגרו בהצלחה</button>
          <span className="an-sub">Excel, ‏CSV או אנשי קשר מהטלפון (vcf)</span>
          <input ref={file} type="file" hidden accept=".xlsx,.xls,.csv,.txt,.tsv,.vcf" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        {!found && <label className="os-field"><span>או מדביקים רשימה, שורה לכל אדם</span><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'דנה לוי, 050-1234567\nרון כהן, 052-7654321'} /></label>}
        {shown && <div className="rv-found" role="status">
          <b>{fresh.length ? `${fresh.length} אנשים חדשים` : 'אין אנשים חדשים ברשימה'}</b>
          <span className="an-sub">{[known && `${known} כבר ברשימה`, shown.twice && `${shown.twice} כפולים`, shown.bad.length && `${shown.bad.length} שורות בלי מספר נייד תקין`].filter(Boolean).join(' · ')}</span>
          {fresh.length > 0 && <p className="rv-names">{fresh.slice(0, 6).map((p) => `${p.name || 'בלי שם'} ${phoneText(p.phone)}`).join(' · ')}{fresh.length > 6 && ` ועוד ${fresh.length - 6}`}</p>}
          {shown.bad.length > 0 && <details><summary>השורות שלא נקלטו</summary><ul>{shown.bad.slice(0, 20).map((b, i) => <li key={i}>{b}</li>)}</ul></details>}
        </div>}
        {shown && <div className="os-form os-form--row">{what}<button type="button" className="se-btn" disabled={busy || !fresh.length} onClick={() => send(fresh)}>הוספת {fresh.length} לרשימה</button>{found && <button type="button" className="os-text" onClick={() => setFound(null)}>ביטול</button>}</div>}
      </>}
    </div>
  )
}

/* כלל של גוגל: ביקורת רק ממי שהיה לו קשר אמיתי לעבודה */
const WORKED = 'רק למי שבאמת עבד איתכם. גוגל מוחק ביקורות של מי שלא היה לו ניסיון, ושל עובדים בעסק. לכל השאר מתאימה "המלצה לאתר".'
const NOTES = { partner: WORKED, supplier: WORKED, shlomi: WORKED, friend: WORKED, investor: WORKED, site: 'בלי גוגל: התשובה מגיעה לוואטסאפ של המשרד, ומפרסמים באתר רק אחרי אישור.', reminder: 'מי שכבר קיבל בקשה מקבל תמיד תזכורת, אחרי שבוע לפחות ופעם אחת בלבד.' }

/* בחירת נוסח, עם תצוגה של ההודעה כמו שהלקוח יראה אותה */
const CHAT = 'https://www.afikhanahal.co.il/admin-panel'
const NO_TWEAK = { hello: '', sign: '', extras: [], note: '' }
/* שדה טקסט עם כפתורים שמכניסים את השדות שמתמלאים לבד, במקום שבו הסמן */
function TextBox({ value, onChange, rows = 7, label }) {
  const ref = useRef(null), bad = textProblem(value)
  const put = (x) => { const e = ref.current, a = e?.selectionStart ?? value.length, b = e?.selectionEnd ?? a; onChange(value.slice(0, a) + x + value.slice(b)); requestAnimationFrame(() => { e?.focus(); e?.setSelectionRange(a + x.length, a + x.length) }) }
  return <div className="rv-edit">
    <label className="os-field"><span>{label}</span><textarea ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!bad} /></label>
    <div className="rv-put"><span>להוסיף:</span>{[['{שם}', 'שם'], ['{פרויקט}', 'פרויקט'], [LINK, 'קישור לביקורת']].map(([v, l]) => <button key={v} type="button" onClick={() => put(v)}>{l}</button>)}</div>
    {bad && <p className="an-error" role="alert">{bad}</p>}
  </div>
}

function Texts({ own, choice, setChoice, draft, setDraft, tweak, setTweak, sample, url, onOwn }) {
  const [group, setGroup] = useState('any')
  const [find, setFind] = useState('')
  const [test, setTest] = useState('')
  const [busy, setBusy] = useState(false)
  const auto = choice === 'auto', chosen = auto ? templateFor(sample.demo && KINDS.some(([k]) => k === group) ? { ...sample, kind: group } : sample, 'auto') : [...TEMPLATES, ...own].find((t) => t.id === choice) || TEMPLATES[0]
  const text = tweaked(draft ?? chosen.text, tweak), bad = textProblem(text)
  const groups = [...TEXT_GROUPS, ...(own.length ? [['own', 'שלי']] : [])], word = find.trim()
  const list = word ? [...own, ...TEMPLATES].filter((t) => `${t.label} ${t.text}`.includes(word)) : group === 'own' ? own : TEMPLATES.filter((t) => t.kind === group)
  const run = async (f, ok) => { setBusy(true); try { await f(); toast.success(ok) } catch (e) { toast.error(e.message) } finally { setBusy(false) } }
  const set = (x) => setTweak((t) => ({ ...t, ...x })), pick = (id) => { setChoice(id); setDraft(null) }
  const other = () => { const l = list.filter((t) => t.id !== choice); if (l.length) pick(l[Math.floor(Math.random() * l.length)].id) }
  return (
    <div className="rv-texts">
      <div>
        <button type="button" className={`rv-tpl${auto ? ' is-on' : ''}`} aria-pressed={auto} onClick={() => pick('auto')}><b>אוטומטי, מומלץ</b><small>נוסח לפי מי שמקבל, ולא אותה הודעה לכולם</small></button>
        <div className="rv-find"><input className="an-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder={`חיפוש ב-${TEMPLATES.length + own.length} נוסחים`} aria-label="חיפוש נוסח" /><button type="button" className="rv-soft" onClick={other} disabled={list.length < 2}>נוסח אחר</button></div>
        {!word && <div className="rv-groups" role="group" aria-label="סוג הנוסח">{groups.map(([k, l]) => <button key={k} type="button" className={group === k ? 'is-on' : ''} aria-pressed={group === k} onClick={() => setGroup(k)}>{l} <i>{k === 'own' ? own.length : TEMPLATES.filter((t) => t.kind === k).length}</i></button>)}</div>}
        {!word && NOTES[group] && <p className="an-footnote rv-note">{NOTES[group]}</p>}
        <div className="rv-list">{list.map((t) => <button key={t.id} type="button" className={`rv-tpl${choice === t.id ? ' is-on' : ''}`} aria-pressed={choice === t.id} onClick={() => pick(t.id)}><b>{t.label}</b><small>{t.text.split('\n').find((l) => l.length > 14 && !l.includes(LINK))?.replace('{שם}', sample.name || 'דנה').replace('{פרויקט}', sample.project || 'פרויקט שלנו') || t.text.slice(0, 70)}</small></button>)}{list.length === 0 && <p className="an-empty">אין נוסח כזה. מנסים מילה אחרת</p>}</div>
      </div>
      <div className="rv-side">
        <div className="rv-phone" aria-label="ההודעה שהאדם יקבל"><div className="rv-bubble">{render(text, sample, url)}</div></div>
        <fieldset className="rv-quick"><legend>שינויים בלחיצה</legend>
          <div className="rv-two">
            <label className="os-field"><span>פתיחה</span><select value={tweak.hello} onChange={(e) => set({ hello: e.target.value })}>{HELLOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="os-field"><span>חתימה</span><select value={tweak.sign} onChange={(e) => set({ sign: e.target.value })}>{SIGNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          </div>
          <div className="rv-groups" role="group" aria-label="משפטים להוספה">{EXTRAS.map(([k, l]) => { const on = tweak.extras.includes(k); return <button key={k} type="button" className={on ? 'is-on' : ''} aria-pressed={on} onClick={() => set({ extras: on ? tweak.extras.filter((x) => x !== k) : [...tweak.extras, k] })}>{on ? '✓' : '+'} {l}</button> })}</div>
          <label className="os-field"><span>משפט אישי בפתיחה (לא חובה)</span><input value={tweak.note} maxLength={240} onChange={(e) => set({ note: e.target.value })} placeholder="למשל: היה נעים לפגוש אתכם במסירה." /></label>
          {cleanTweak(tweak) && <button type="button" className="os-text" onClick={() => setTweak(NO_TWEAK)}>ניקוי השינויים</button>}
        </fieldset>
        {draft === null ? <button type="button" className="rv-soft" onClick={() => setDraft(chosen.text)}>עריכה חופשית של הנוסח</button> : <>
          <TextBox value={draft} onChange={setDraft} label="הנוסח שלכם" />
          <div className="os-acts"><button type="button" className="rv-soft" disabled={!!textProblem(draft) || busy} onClick={() => { const label = window.prompt('שם לנוסח', 'הנוסח שלי'); if (label) run(async () => { const r = await api('settings', { saveTemplate: { label, text: draft } }); onOwn(r.queue); setChoice(r.queue.templates.at(-1).id); setDraft(null); setGroup('own'); setFind('') }, 'הנוסח נשמר') }}>שמירה לנוסחים שלי</button><button type="button" className="os-text" onClick={() => setDraft(null)}>ביטול העריכה</button></div>
        </>}
        {draft === null && choice.startsWith('own-') && <button type="button" className="os-text" onClick={() => window.confirm('למחוק את הנוסח?') && run(async () => { const r = await api('settings', { removeTemplate: choice }); onOwn(r.queue); setChoice('auto'); setGroup('any') }, 'הנוסח נמחק')}>מחיקת הנוסח</button>}
        {bad && draft === null && <p className="an-error" role="alert">{bad}</p>}
        <form className="rv-test" onSubmit={(e) => { e.preventDefault(); run(() => api('test', { to: test, text, kind: sample.kind }), 'הודעת הבדיקה נשלחה') }}><label className="os-field"><span>בדיקה: לשלוח אליי</span><input dir="ltr" inputMode="tel" value={test} onChange={(e) => setTest(e.target.value)} placeholder="050-0000000" /></label><button type="submit" className="rv-soft" disabled={busy || !phoneOf(test) || !!bad}>שליחת בדיקה</button></form>
      </div>
    </div>
  )
}

/* הודעה לאדם אחד: פותחים, משנים ושולחים, בלי לגעת בנוסח של השאר */
function OnePerson({ p, start, url, busy, onSend, onClose }) {
  const [text, setText] = useState(start)
  const [real, setReal] = useState(false)
  return <div className="rv-one">
    <TextBox value={text} onChange={setText} rows={6} label={`ההודעה ל${p.name || phoneText(p.phone)}`} />
    <div className="rv-phone"><div className="rv-bubble">{render(text, p, url)}</div></div>
    <div className="os-acts"><label className="an-check"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> הכירו את העבודה שלנו מקרוב</label><button type="button" className="se-btn" disabled={busy || !real || !!textProblem(text)} onClick={() => onSend(text)}>שליחה</button><button type="button" className="os-text" onClick={onClose}>סגירה</button></div>
  </div>
}

/* קישור ביקורות נפרד לעסק אפיק הנחל, למי שקנה או מכר דרכו */
function AfikLink({ url, onSave }) {
  const [v, setV] = useState(url || ''), bad = v.trim() && !isReviewUrl(v)
  return <details className="rv-afik"><summary>{url ? 'אפיק הנחל: יש קישור ביקורות משלו ✓' : 'לאפיק הנחל יש דף עסק נפרד בגוגל?'}</summary>
    <form className="rv-test" onSubmit={(e) => { e.preventDefault(); if (!bad) onSave(v.trim()) }}><label className="os-field"><span>קישור הביקורות של אפיק הנחל. מי שקנה או מכר דרכו יקבל אותו</span><input dir="ltr" type="url" value={v} onChange={(e) => setV(e.target.value)} placeholder="https://g.page/r/…/review" aria-invalid={!!bad} /></label><button type="submit" className="rv-soft" disabled={!!bad || v.trim() === (url || '')}>שמירה</button></form>
    {bad && <p className="an-error" role="alert">זה לא נראה כמו קישור ביקורות של גוגל</p>}
  </details>
}

export default function ReviewsPanel({ legacy = [], onLegacyMoved }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [filter, setFilter] = useState('all')
  const [find, setFind] = useState('')
  const [choice, setChoice] = useState('auto')
  const [draft, setDraft] = useState(null)
  const [tweak, setTweak] = useState(NO_TWEAK)
  const [editing, setEditing] = useState('')
  const [real, setReal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [turn, setTurn] = useState(null)
  const [all, setAll] = useState(false)
  const load = useCallback(() => api('list').then((x) => { setD(x); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])

  // הרשימה הקודמת של המסך (עד 27.12.2026) עוברת לכאן פעם אחת
  const moved = useRef(false)
  useEffect(() => {
    if (!d || moved.current || !legacy.length) return
    moved.current = true
    const ok = legacy.filter(([, r]) => phoneOf(r.phone))
    if (ok.length) api('add', { people: ok.map(([, r]) => ({ ...r, asked: r.asked ? `${r.asked}T09:00:00.000Z` : undefined })) }).then(() => { onLegacyMoved?.(ok.map(([id]) => id)); load() }).catch(() => {})
  }, [d, legacy, load, onLegacyMoved])

  /* כשיש תור והמסך פתוח, המסך מבקש את ההודעה הבאה בזמן שלה. אין תור או המסך מוסתר: שום פנייה */
  const waiting = d ? d.people.filter((p) => p.status === 'queued').length : 0
  const running = waiting > 0 && !d?.queue.paused
  useEffect(() => {
    if (!running) { setTurn(null); return undefined }
    let on = true, timer = 0
    const step = async () => {
      if (!on || document.hidden) return
      let r
      try { r = await api('tick') } catch { timer = setTimeout(step, 60e3); return }
      if (!on) return
      setTurn(r)
      if (r.state !== 'wait' && r.state !== 'busy') await load()
      if (on && r.left > 0 && r.state !== 'paused' && r.nextAt) timer = setTimeout(step, Math.min(Math.max(r.nextAt - Date.now(), 3000) + 500, 20 * 60e3))
    }
    const wake = () => { if (!document.hidden) { clearTimeout(timer); step() } }
    step(); document.addEventListener('visibilitychange', wake)
    return () => { on = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake) }
  }, [running, load])

  const people = useMemo(() => [...(d?.people || [])].sort((a, b) => String(b.added).localeCompare(String(a.added))), [d])
  const have = useMemo(() => new Set(people.map((p) => p.phone)), [people])
  if (error && !d) return <p className="an-error" role="alert">{error} <button type="button" className="os-text" onClick={load}>ניסיון נוסף</button></p>
  if (!d) return <p className="an-sub" role="status">טוען את הרשימה…</p>

  const q = d.queue, today = q.today?.d === dayOf(Date.now()) ? q.today.n : 0
  const test = FILTERS.find((f) => f[0] === filter)[2], word = find.trim(), rows = people.filter((p) => test(p) && (!word || p.name.includes(word) || phoneText(p.phone).replace(/-/g, '').includes(word.replace(/\D/g, '') || '~')))
  const can = rows.filter((p) => !blocked(p)), chosen = people.filter((p) => picked.has(p.phone) && !blocked(p))
  const allOn = can.length > 0 && can.every((p) => picked.has(p.phone))
  const toggle = (ph) => setPicked((s) => { const x = new Set(s); if (x.has(ph)) x.delete(ph); else x.add(ph); return x })
  const act = async (f, ok) => { setBusy(true); try { const r = await f(); if (ok) toast.success(typeof ok === 'function' ? ok(r) : ok); await load(); return true } catch (e) { toast.error(e.message); return false } finally { setBusy(false) } }
  const go = () => act(() => api('queue', { phones: chosen.map((p) => p.phone), template: choice, text: draft || '', tweak, real }), (r) => `${r.queued} בקשות נכנסו לתור`).then((ok) => { if (ok) { setPicked(new Set()); setReal(false) } })
  const sample = chosen.find((p) => !p.asked) || chosen[0] || can.find((p) => !p.asked) || { demo: true, name: 'דנה', phone: '972500000001', kind: 'project', project: '' }
  const urlOf = (p) => (p.kind === 'deal' && q.afikUrl ? q.afikUrl : d.url), bad = textProblem(tweaked(draft ?? '{שם} נשמח אם תכתבו לנו ביקורת {קישור}', tweak)), days = daysFor(waiting + chosen.length, q.cap, today)
  const numbers = [['ברשימה', people.length], ['קיבלו בקשה', people.filter((p) => p.asked).length], ['ענו', people.filter((p) => p.replied).length], ['כתבו ביקורת', people.filter((p) => p.wrote).length]]
  return (
    <div className="rv">
      <div className="se-ai">{numbers.map(([l, n]) => <span key={l}><i>{l}</i><b>{n}</b></span>)}</div>
      {d.via === 'afik' && <p className="rv-via"><b>מחובר לקו של אפיק הנחל ✓</b> ההודעות והתשובות מופיעות <a href={CHAT} target="_blank" rel="noopener noreferrer">בצ'אטים של המערכת שם ↗</a></p>}
      {!d.ready && <p className="an-error" role="alert">קו הוואטסאפ לא מחובר לאתר. מוסיפים ב-Vercel את GREENAPI_ID_INSTANCE ואת GREENAPI_TOKEN, ואז Redeploy.</p>}

      {(waiting > 0 || q.problem) && <section className="rv-queue" aria-live="polite">
        <div><b>{q.paused ? `התור עצר, ${waiting} ממתינים` : `${waiting} בתור`}</b>
          <span className="an-sub">{PROBLEM[q.problem] || (q.paused ? 'לוחצים המשך כדי לחזור לשלוח' : `${turn?.nextAt ? `ההודעה הבאה ${when(turn.nextAt)}` : 'שולח…'} · היום נשלחו ${today} מתוך ${q.cap}`)}</span></div>
        <div className="os-acts"><button type="button" className="rv-soft" disabled={busy} onClick={() => act(() => api('settings', { paused: !q.paused }))}>{q.paused ? 'המשך' : 'השהיה'}</button>{waiting > 0 && <button type="button" className="os-text" disabled={busy} onClick={() => window.confirm(`להוציא את ${waiting} הבקשות מהתור?`) && act(() => api('cancel'), 'התור בוטל')}>ביטול התור</button>}</div>
      </section>}

      <h5 className="rv-h"><i>1</i> מוסיפים אנשים</h5>
      <AddPeople have={have} onAdded={load} />

      <h5 className="rv-h"><i>2</i> בוחרים נוסח</h5>
      <Texts own={q.templates || []} choice={choice} setChoice={setChoice} draft={draft} setDraft={setDraft} tweak={tweak} setTweak={setTweak} sample={sample} url={urlOf(sample)} onOwn={(x) => setD((v) => ({ ...v, queue: x }))} />
      <AfikLink key={q.afikUrl || ''} url={q.afikUrl} onSave={(u) => act(() => api('settings', { afikUrl: u }), u ? 'הקישור נשמר' : 'הקישור הוסר')} />

      <h5 className="rv-h"><i>3</i> מסמנים ושולחים</h5>
      {people.length === 0 ? <p className="an-empty">הרשימה ריקה. מוסיפים למעלה איש קשר אחד או רשימה.</p> : <>
        <div className="rv-tools">
          <div className="rv-groups" role="group" aria-label="סינון">{FILTERS.map(([k, l, f]) => { const c = people.filter(f).length; return (k === 'all' || c > 0) && <button key={k} type="button" className={filter === k ? 'is-on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l} {c}</button> })}</div>
          <input className="an-search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="שם או טלפון" aria-label="חיפוש ברשימה" />
        </div>
        {can.length > 0 && <label className="an-check rv-all"><input type="checkbox" checked={allOn} onChange={() => setPicked((s) => { const x = new Set(s); can.forEach((p) => (allOn ? x.delete(p.phone) : x.add(p.phone))); return x })} /> סימון כל מי שאפשר לשלוח לו ({can.length})</label>}
        <ul className="rv-people">{(all ? rows : rows.slice(0, 40)).map((p) => {
          const no = blocked(p), [tone, label] = stateOf(p)
          return (
            <li key={p.phone} className={picked.has(p.phone) && !no ? 'is-on' : ''}>
              <label className="rv-who"><input type="checkbox" disabled={!!no} checked={picked.has(p.phone) && !no} onChange={() => toggle(p.phone)} title={no || undefined} /><span><b>{p.name || 'בלי שם'}</b><small><bdi dir="ltr">{phoneText(p.phone)}</bdi> · {kindLabel(p.kind)}{p.project && ` · ${p.project}`}</small></span></label>
              <span className={`rv-state is-${tone}`} title={no || undefined}>{label}</span>
              <div className="os-acts">
                {!no && <button type="button" className="os-text" aria-expanded={editing === p.phone} onClick={() => setEditing(editing === p.phone ? '' : p.phone)}>הודעה אישית</button>}
                {p.status === 'queued' ? <button type="button" className="os-text" onClick={() => act(() => api('cancel', { phones: [p.phone] }), 'יצא מהתור')}>הוצאה מהתור</button>
                  : (p.status === 'unclear' || p.status === 'sending') ? <button type="button" className="os-text" onClick={() => act(() => api('patch', { phone: p.phone, patch: { settle: true } }), 'סומן כנשלח')}>בדקתי, היא הגיעה</button>
                    : !p.optout && <label className="an-check"><input type="checkbox" checked={!!p.wrote} onChange={(e) => act(() => api('patch', { phone: p.phone, patch: { wrote: e.target.checked } }))} /> כתבו</label>}
                {p.status !== 'queued' && <button type="button" className="os-text" onClick={() => act(() => api('patch', { phone: p.phone, patch: { optout: !p.optout } }))}>{p.optout ? 'לאפשר שוב' : 'לא לשלוח'}</button>}
                {!p.optout && !p.asked && p.status !== 'queued' && <button type="button" className="os-text" aria-label={`הסרת ${p.name || phoneText(p.phone)}`} onClick={() => window.confirm(`להסיר את ${p.name || phoneText(p.phone)} מהרשימה?`) && act(() => api('remove', { phone: p.phone }))}>הסרה</button>}
              </div>
              {editing === p.phone && !no && <OnePerson p={p} start={tweaked(draft ?? templateFor(p, choice, q.templates).text, tweak)} url={urlOf(p)} busy={busy} onClose={() => setEditing('')} onSend={(text) => act(() => api('queue', { phones: [p.phone], text, real: true }), 'ההודעה נכנסה לתור').then((ok) => ok && setEditing(''))} />}
            </li>)
        })}</ul>
        {rows.length === 0 && <p className="an-empty">אין כאן אף אחד</p>}
        {!all && rows.length > 40 && <button type="button" className="rv-soft" onClick={() => setAll(true)}>להציג את כל {rows.length}</button>}
      </>}

      {chosen.length > 0 && <div className="rv-send">
        <label className="an-check"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> כל אלה הכירו את העבודה שלנו מקרוב, כולל מי שהיו לו הערות</label>
        <label className="rv-cap">עד <select value={q.cap} onChange={(e) => act(() => api('settings', { cap: +e.target.value }))} aria-label="כמה הודעות ביום">{CAPS.map((c) => <option key={c} value={c}>{c}</option>)}</select> ביום</label>
        <button type="button" className="se-btn" disabled={busy || !real || !!bad || !d.ready} onClick={go}>שליחה ל-{chosen.length} {chosen.length === 1 ? 'איש קשר' : 'אנשים'}</button>
        <span className="an-sub">{days <= 1 ? 'יישלח היום, או ביום השליחה הקרוב' : `כ-${days} ימי שליחה`}. ראשון עד חמישי 9:30 עד 20:00, שישי עד 13:00. הודעה אחת בכל פעם, גם כשהמסך סגור.</span>
      </div>}
    </div>
  )
}
