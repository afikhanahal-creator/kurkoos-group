import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { adminPost } from '../../lib/adminApi.js'
import { listLeads } from '../../lib/cms.js'
import { plainError, toast } from '../../lib/toast.js'
import { blocked, CAPS, cleanTweak, dayOf, daysFor, EXTRAS, HELLOS, kindLabel, KINDS, LINK, parseText, phoneOf, phoneText, render, SIGNS, STYLES, TEMPLATES, templateFor, TEXT_GROUPS, textProblem, tweaked } from '../../lib/reviews/core.js'
import { readContacts } from '../../lib/reviews/readFile.js'
import { isReviewUrl } from '../../lib/offsite.js'
import { Field, Ic, Menu, Modal } from './offsiteUi.jsx'

/* ============================================================
   בקשות ביקורת בגוגל, בוואטסאפ. האנשים מימין, ההודעה והשליחה תמיד לידם; הוספה, ספריית הנוסחים וההגדרות נפתחות בחלון.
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

const CHAT = 'https://www.afikhanahal.co.il/admin-panel'
const NO_TWEAK = { hello: '', sign: '', extras: [], note: '' }
const WORKED = 'רק למי שבאמת עבד איתכם. גוגל מוחק ביקורות של מי שלא היה לו ניסיון, ושל עובדים בעסק. לכל השאר מתאימה "המלצה לאתר".'
const NOTES = { partner: WORKED, supplier: WORKED, shlomi: WORKED, friend: WORKED, investor: WORKED, site: 'בלי גוגל: התשובה מגיעה לוואטסאפ של המשרד, ומפרסמים באתר רק אחרי אישור.', reminder: 'מי שכבר קיבל בקשה מקבל תמיד תזכורת, אחרי שבוע לפחות ופעם אחת בלבד.' }
const MY = 'kc-review-test'
const mine = () => { try { return localStorage.getItem(MY) || '' } catch { return '' } }
const initials = (n) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('') || '?'

const Bubble = ({ text }) => <div className="rk-chat"><div className="rk-bubble">{text}</div></div>

/* שדה טקסט עם כפתורים שמכניסים את השדות שמתמלאים לבד, במקום שבו הסמן */
function TextBox({ value, onChange, rows = 8, label }) {
  const ref = useRef(null), bad = textProblem(value)
  const put = (x) => { const e = ref.current, a = e?.selectionStart ?? value.length, b = e?.selectionEnd ?? a; onChange(value.slice(0, a) + x + value.slice(b)); requestAnimationFrame(() => { e?.focus(); e?.setSelectionRange(a + x.length, a + x.length) }) }
  return <div className="rk-stack">
    <Field label={label}><textarea ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!bad} /></Field>
    <div className="rk-put"><span>להוסיף</span>{[['{שם}', 'שם'], ['{פרויקט}', 'פרויקט'], [LINK, 'קישור לביקורת']].map(([v, l]) => <button key={v} type="button" onClick={() => put(v)}>{l}</button>)}</div>
    {bad && <p className="rk-bad" role="alert">{bad}</p>}
  </div>
}

/* בחירת נוסח בתפריטים: למי, באיזה סגנון, ואיזה נוסח. value: מזהה הנוסח, 'auto' או '' כשהטקסט נערך */
function Picker({ value, onPick, own, kind, auto }) {
  const at = [...own, ...TEMPLATES].find((t) => t.id === value)
  const [who, setWho] = useState(at ? (own.includes(at) ? 'own' : at.kind) : kind)
  const [style, setStyle] = useState('')
  const seen = useRef(value)
  // נוסח שנבחר במקום אחר (הספרייה, "נוסח אחר"): התפריטים מראים אותו
  useEffect(() => { if (seen.current === value) return; seen.current = value; const t = [...own, ...TEMPLATES].find((x) => x.id === value); if (t) { setWho(own.includes(t) ? 'own' : t.kind); setStyle((s) => (s && t.style !== s ? '' : s)) } }, [value, own])
  // לכל סוג יש הנוסחים שלו, ואחריהם הכלליים שמתאימים לכולם
  const of = (w) => (w === 'own' ? own : [...TEMPLATES.filter((t) => t.kind === w), ...(['any', 'site', 'reminder'].includes(w) ? [] : TEMPLATES.filter((t) => t.kind === 'any'))])
  const inGroup = of(who), list = inGroup.filter((t) => !style || t.style === style), special = list.filter((t) => who === 'own' || t.kind === who), rest = list.filter((t) => !special.includes(t))
  const pick = (id) => { seen.current = id; onPick(id) }
  const first = (w, k) => { const l = of(w).filter((t) => !k || t.style === k); if (l.length) pick(l[0].id) }
  const other = () => { const l = list.filter((t) => t.id !== value); if (l.length) pick(l[Math.floor(Math.random() * l.length)].id) }
  const options = (l) => l.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)
  return <div className="rk-picker">
    <Field label="למי"><select value={who} onChange={(e) => { const w = e.target.value, s = style && of(w).some((t) => t.style === style) ? style : ''; setWho(w); setStyle(s); first(w, s) }}>{TEXT_GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}{own.length > 0 && <option value="own">הנוסחים שלי</option>}</select></Field>
    <Field label="סגנון"><select value={style} disabled={who === 'own'} onChange={(e) => { setStyle(e.target.value); first(who, e.target.value) }}><option value="">כל הסגנונות ({inGroup.length})</option>{STYLES.map(([k, l]) => { const n = inGroup.filter((t) => t.style === k).length; return n > 0 && <option key={k} value={k}>{l} ({n})</option> })}</select></Field>
    <Field label="נוסח"><select value={list.some((t) => t.id === value) ? value : auto && value === 'auto' ? 'auto' : ''} onChange={(e) => pick(e.target.value)}>{auto && <option value="auto">אוטומטי (מומלץ)</option>}<option value="" disabled>{value ? 'בוחרים נוסח' : 'הנוסח שערכתם'}</option>{rest.length ? <>{special.length > 0 && <optgroup label="מותאם להם">{options(special)}</optgroup>}<optgroup label="מתאים לכולם">{options(rest)}</optgroup></> : options(special)}</select></Field>
    <button type="button" className="rk-btn" onClick={other} disabled={list.length < 2}><Ic n="shuffle" size={16} /> תפתיעו אותי</button>
  </div>
}

/* שינויים בלחיצה מעל כל נוסח: פתיחה, חתימה, משפטים מוכנים ומשפט אישי */
function Tweaks({ tweak, onChange }) {
  const set = (x) => onChange({ ...tweak, ...x })
  return <>
    <div className="rk-chips" role="group" aria-label="משפטים להוספה">{EXTRAS.map(([k, l]) => { const yes = tweak.extras.includes(k); return <button key={k} type="button" className={yes ? 'is-on' : ''} aria-pressed={yes} onClick={() => set({ extras: yes ? tweak.extras.filter((x) => x !== k) : [...tweak.extras, k] })}>{l}</button> })}</div>
    <div className="rk-two">
      <Field label="פתיחה"><select value={tweak.hello} onChange={(e) => set({ hello: e.target.value })}>{HELLOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <Field label="חתימה"><select value={tweak.sign} onChange={(e) => set({ sign: e.target.value })}>{SIGNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
    </div>
    <Field label="משפט אישי בפתיחה"><input value={tweak.note} maxLength={240} onChange={(e) => set({ note: e.target.value })} placeholder="היה נעים לפגוש אתכם במסירה." /></Field>
    {cleanTweak(tweak) && <button type="button" className="rk-link" onClick={() => onChange(NO_TWEAK)}>ניקוי השינויים</button>}
  </>
}

function AddPeople({ have, onAdded, onClose, own, choice, draft, tweak, onPick, urlOf }) {
  const [way, setWay] = useState('one')
  const [f, setF] = useState({ name: '', phone: '', project: '' })
  const [kind, setKind] = useState('project')
  const [text, setText] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const file = useRef(null), first = useRef(null)
  const shown = way === 'many' ? found || (text.trim() ? parseText(text) : null) : null
  const fresh = shown ? shown.people.filter((p) => !have.has(p.phone)) : [], known = shown ? shown.people.length - fresh.length : 0
  const phone = phoneOf(f.phone), twice = phone && have.has(phone)
  const send = async (people, stay) => {
    setBusy(true)
    try {
      const r = await api('add', { people: people.map((p) => ({ kind, ...p })) })
      toast.success(r.added === 1 ? `${people[0].name || 'איש הקשר'} ברשימה` : `${r.added} אנשים נוספו לרשימה`); onAdded(people.map((p) => phoneOf(p.phone) || p.phone))
      if (stay) { setF({ name: '', phone: '', project: f.project }); first.current?.focus() } else onClose()
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const pick = async (x) => { if (!x) return; try { setFound(await readContacts(x)) } catch (e) { toast.error(e.message) } finally { if (file.current) file.current.value = '' } }
  const leads = async () => {
    setBusy(true)
    try { const won = (await listLeads() || []).filter((l) => l.status === 'won'); if (!won.length) toast.error('אין לידים בשלב "נסגר בהצלחה"'); else setFound(parseText(won.map((l) => `${String(l.name || '').replace(/[\t\n]/g, ' ')}\t${l.phone || ''}`).join('\n'))) }
    catch { toast.error('הלידים לא נטענו. מנסים שוב') } finally { setBusy(false) }
  }
  // ההודעה שהאדם הזה יקבל, לפני שמקלידים פרטים. "אוטומטי" בוחר לפי הסוג והמספר, אז התצוגה מתעדכנת גם עם הטלפון
  const p = way === 'one' ? { name: f.name.trim() || 'דנה', phone: phone || '972500000000', project: f.project, kind } : { ...(fresh[0] || { name: 'דנה', phone: '972500000000', project: '' }), kind }
  const message = tweaked(draft ?? templateFor(p, choice, own).text, tweak)
  const setWho = (k) => { setKind(k); const t = TEMPLATES.find((x) => x.id === choice); if (draft === null && t && t.kind !== 'any' && t.kind !== k) onPick('auto') }
  const group = TEXT_GROUPS.some(([k]) => k === kind) ? kind : 'any'
  const see = <div className="rk-see"><b>{draft !== null ? 'זו ההודעה שהם יקבלו, בנוסח שערכתם' : 'זו ההודעה שהם יקבלו'}</b><Bubble text={render(message, p, urlOf(p))} />
    <Picker key={kind} value={draft === null ? choice : ''} onPick={onPick} own={own} kind={group} auto />
    <small>{way === 'many' && choice === 'auto' && draft === null ? 'דוגמה לאדם אחד. כל אחד מקבל נוסח משלו לפי הסוג שבחרתם.' : 'שום דבר לא נשלח בהוספה. שולחים אחר כך, מהמסך הראשי.'}</small></div>
  const who = <div className="rk-field"><span id="rk-who">מי הם</span><div className="rk-chips" role="radiogroup" aria-labelledby="rk-who">{KINDS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'is-on' : ''} onClick={() => setWho(k)}>{l}</button>)}</div></div>
  return (
    <Modal wide title="הוספת אנשים" sub="אחרי ההוספה הם כבר מסומנים לשליחה" onClose={onClose} foot={way === 'one'
      ? <><button type="submit" form="rk-one" className="rk-btn is-main" disabled={busy || !phone || twice}>הוספה</button><button type="button" className="rk-btn" disabled={busy || !phone || twice} onClick={() => send([f], true)}>הוספה ועוד אחד</button></>
      : <><button type="button" className="rk-btn is-main" disabled={busy || !fresh.length} onClick={() => send(fresh)}>{fresh.length ? `הוספת ${fresh.length} אנשים` : 'הוספה'}</button>{found && <button type="button" className="rk-btn" onClick={() => setFound(null)}>רשימה אחרת</button>}</>}>
      <div className="rk-seg" role="group" aria-label="איך מוסיפים">{[['one', 'איש קשר אחד'], ['many', 'רשימה או קובץ']].map(([k, l]) => <button key={k} type="button" className={way === k ? 'is-on' : ''} aria-pressed={way === k} onClick={() => setWay(k)}>{l}</button>)}</div>
      <div className="rk-side2 rk-add"><div>{way === 'one' ? (
        <form id="rk-one" className="rk-stack" onSubmit={(e) => { e.preventDefault(); if (phone && !twice) send([f]) }}>
          {who}
          <div className="rk-two">
            <Field label="שם"><input ref={first} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="off" /></Field>
            <Field label="טלפון נייד" hint={twice ? 'המספר הזה כבר ברשימה' : f.phone.replace(/\D/g, '').length > 9 && !phone ? 'זה לא מספר נייד תקין' : ''}><input dir="ltr" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="off" placeholder="050-0000000" /></Field>
          </div>
          <Field label="פרויקט (לא חובה)"><input value={f.project} onChange={(e) => setF({ ...f, project: e.target.value })} placeholder="למשל: חנקין 41" /></Field>
        </form>
      ) : <div className="rk-stack">
        {who}
        {!found && <>
          <button type="button" className={`rk-drop${over ? ' is-over' : ''}`} onClick={() => file.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]) }}><Ic n="file" size={24} /><b>גוררים לכאן קובץ, או לוחצים לבחירה</b><span>Excel, ‏CSV או אנשי קשר מהטלפון (vcf)</span></button>
          <input ref={file} type="file" hidden accept=".xlsx,.xls,.csv,.txt,.tsv,.vcf" onChange={(e) => pick(e.target.files?.[0])} />
          <Field label="או מדביקים רשימה, שורה לכל אדם"><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={'דנה לוי, 050-1234567\nרון כהן, 052-7654321'} /></Field>
          <button type="button" className="rk-link" disabled={busy} onClick={leads}>להביא את הלידים שנסגרו בהצלחה</button>
        </>}
        {shown && <div className="rk-found" role="status">
          <b>{fresh.length ? `${fresh.length} אנשים חדשים` : 'אין אנשים חדשים ברשימה'}</b>
          <span>{[known && `${known} כבר ברשימה`, shown.twice && `${shown.twice} כפולים`, shown.bad.length && `${shown.bad.length} שורות בלי מספר נייד תקין`].filter(Boolean).join(' · ')}</span>
          {fresh.length > 0 && <ul>{fresh.slice(0, 5).map((p) => <li key={p.phone}>{p.name || 'בלי שם'} <bdi dir="ltr">{phoneText(p.phone)}</bdi></li>)}{fresh.length > 5 && <li>ועוד {fresh.length - 5}</li>}</ul>}
          {shown.bad.length > 0 && <details><summary>השורות שלא נקלטו</summary><ul>{shown.bad.slice(0, 20).map((b, i) => <li key={i}>{b}</li>)}</ul></details>}
        </div>}
      </div>}</div>{see}</div>
    </Modal>
  )
}

/* ספריית הנוסחים: הטקסט המלא של כל נוסח גלוי, ולחיצה אחת בוחרת וסוגרת */
function Library({ own, choice, sample, onPick, onClose, start }) {
  const [group, setGroup] = useState(start)
  const [find, setFind] = useState('')
  const [style, setStyle] = useState('')
  const word = find.trim(), groups = [...TEXT_GROUPS, ...(own.length ? [['own', 'הנוסחים שלי']] : [])], of = (k) => (k === 'own' ? own : TEMPLATES.filter((t) => t.kind === k))
  const list = (word ? [...own, ...TEMPLATES].filter((t) => `${t.label} ${t.text}`.includes(word)) : of(group)).filter((t) => !style || t.style === style)
  const show = (t) => t.replaceAll('{שם}', sample.name?.split(' ')[0] || 'דנה').replaceAll('{פרויקט}', sample.project || 'פרויקט שלנו').replace(`\n${LINK}`, '')
  return (
    <Modal wide title="בחירת נוסח" sub={`${TEMPLATES.length + own.length} נוסחים. אפשר לשנות כל אחד אחרי הבחירה`} onClose={onClose}>
      <div className="rk-lib">
        <div className="rk-lib__side">
          <label className="rk-search"><Ic n="search" /><input autoFocus value={find} onChange={(e) => setFind(e.target.value)} placeholder="חיפוש בכל הנוסחים" aria-label="חיפוש נוסח" /></label>
          <nav aria-label="למי הנוסח">{groups.map(([k, l]) => <button key={k} type="button" className={!word && group === k ? 'is-on' : ''} aria-current={!word && group === k ? 'true' : undefined} onClick={() => { setGroup(k); setFind('') }}><span>{l}</span><i>{of(k).length}</i></button>)}</nav>
        </div>
        <div className="rk-lib__main">
          <div className="rk-chips" role="group" aria-label="סגנון">{[['', 'הכול'], ...STYLES].map(([k, l]) => <button key={k} type="button" className={style === k ? 'is-on' : ''} aria-pressed={style === k} onClick={() => setStyle(k)}>{l}</button>)}</div>
          {!word && NOTES[group] && <p className="rk-note">{NOTES[group]}</p>}
          <div className="rk-lib__grid">
            {!word && !style && group !== 'own' && group !== 'site' && group !== 'reminder' && <button type="button" className={`rk-text is-auto${choice === 'auto' ? ' is-on' : ''}`} aria-pressed={choice === 'auto'} onClick={() => onPick('auto')}><b>אוטומטי, מומלץ</b><span>לכל אדם נוסח שמתאים לו, ולא אותה הודעה לכולם. ככה זה גם נראה טבעי יותר.</span></button>}
            {list.map((t) => <button key={t.id} type="button" className={`rk-text${choice === t.id ? ' is-on' : ''}`} aria-pressed={choice === t.id} onClick={() => onPick(t.id)}><b>{t.label}</b><span>{show(t.text)}</span></button>)}
          </div>
          {list.length === 0 && <div className="rk-blank"><b>{word ? `אין נוסח עם "${word}"` : 'אין כאן נוסח בסגנון הזה'}</b><p>מנסים סגנון אחר, או קבוצה אחרת מהצד.</p></div>}
        </div>
      </div>
    </Modal>
  )
}

/* הודעה לאדם אחד: בוחרים נוסח בתפריטים, משנים ושולחים, בלי לגעת בנוסח של השאר */
function OnePerson({ p, start, startTweak, own, url, busy, onSend, onSave, onClose }) {
  const [id, setId] = useState(start.id || '')
  const [text, setText] = useState(start.text)
  const [mineText, setMine] = useState('')      // מה שהוקלד לפני שנבחר נוסח אחר
  const [tweak, setTweak] = useState(startTweak)
  const [real, setReal] = useState(false)
  const final = tweaked(text, tweak), bad = textProblem(final)
  const pick = (x) => { const t = [...own, ...TEMPLATES].find((y) => y.id === x); if (!t) return; if (!id) setMine(text); setId(x); setText(t.text) }
  return <Modal wide title={`הודעה ל${p.name || phoneText(p.phone)}`} sub="השינוי נשלח רק לאדם הזה" onClose={onClose} foot={<><button type="button" className="rk-btn is-main" disabled={busy || !real || !!bad} onClick={() => onSend(final)}>שליחה</button><label className="rk-check"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> הכירו את העבודה שלנו מקרוב</label></>}>
    <Picker value={id} onPick={pick} own={own} kind={p.count ? 'reminder' : TEXT_GROUPS.some(([k]) => k === p.kind) ? p.kind : 'any'} />
    <div className="rk-side2">
      <div className="rk-stack">
        <TextBox value={text} onChange={(v) => { setText(v); setId('') }} rows={7} label="ההודעה, אפשר לערוך חופשי" />
        {(mineText && id || !id) && <div className="rk-acts">{mineText && id && <button type="button" className="rk-link" onClick={() => { setText(mineText); setId(''); setMine('') }}>להחזיר את מה שכתבתי</button>}{!id && <button type="button" className="rk-link" disabled={busy || !!textProblem(text)} onClick={() => onSave(text)}>שמירה לנוסחים שלי</button>}</div>}
      </div>
      <div className="rk-stack"><Bubble text={render(final, p, url)} /><Tweaks tweak={tweak} onChange={setTweak} /></div>
    </div>
  </Modal>
}

function LinkForm({ label, hint, url, onSave, canClear }) {
  const [v, setV] = useState(url || ''), bad = v.trim() && !isReviewUrl(v), same = v.trim() === (url || '')
  return <form className="rk-linkform" onSubmit={(e) => { e.preventDefault(); if (!bad && !same && (v.trim() || canClear)) onSave(v.trim()) }}>
    <Field label={label} hint={bad ? 'זה לא קישור ביקורות של גוגל. הוא מתחיל ב-g.page/r' : hint}><input dir="ltr" type="url" value={v} onChange={(e) => setV(e.target.value)} placeholder="https://g.page/r/…/review" aria-invalid={!!bad} /></Field>
    <button type="submit" className="rk-btn" disabled={!!bad || same || (!v.trim() && !canClear)}>שמירה</button>
    {url && <a className="rk-btn" href={url} target="_blank" rel="noopener noreferrer">בדיקה <Ic n="out" size={15} /></a>}
  </form>
}

export default function ReviewsPanel({ legacy = [], onLegacyMoved, onUrl }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [filter, setFilter] = useState('all')
  const [find, setFind] = useState('')
  const [choice, setChoice] = useState('auto')
  const [draft, setDraft] = useState(null)
  const [tweak, setTweak] = useState(NO_TWEAK)
  const [win, setWin] = useState('')          // add · library · settings · טלפון של הודעה אישית
  const [real, setReal] = useState(false)
  const paneRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [turn, setTurn] = useState(null)
  const [all, setAll] = useState(false)
  const load = useCallback(() => api('list').then((x) => { setD(x); setError('') }).catch((e) => setError(plainError(e))), [])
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

  // קודם מי שאפשר לשלוח לו עכשיו, אחר כך מי שדורש בדיקה, ובסוף מי שסיימנו איתו. בתוך כל קבוצה: מי שנוסף אחרון
  const people = useMemo(() => { const at = (p) => (!blocked(p) ? 0 : ['queued', 'sending', 'unclear', 'failed'].includes(p.status) && !p.wrote ? 1 : 2); return [...(d?.people || [])].sort((a, b) => at(a) - at(b) || String(b.added).localeCompare(String(a.added))) }, [d])
  const have = useMemo(() => new Set(people.map((p) => p.phone)), [people])
  if (error && !d) return <div className="rk-card rk-blank"><b>הרשימה לא נטענה</b><p>{error}</p><button type="button" className="rk-btn" onClick={load}>ניסיון נוסף</button></div>
  if (!d) return <div className="rk-work" role="status" aria-label="טוען את הרשימה"><div className="rk-card rk-ghost">{[1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div><div className="rk-card rk-ghost"><i /><i /></div></div>

  const q = d.queue, today = q.today?.d === dayOf(Date.now()) ? q.today.n : 0
  const test = FILTERS.find((f) => f[0] === filter)[2], word = find.trim(), digits = word.replace(/\D/g, '')
  const rows = people.filter((p) => test(p) && (!word || p.name.includes(word) || (p.project || '').includes(word) || (digits && phoneText(p.phone).replace(/-/g, '').includes(digits))))
  const can = rows.filter((p) => !blocked(p)), chosen = people.filter((p) => picked.has(p.phone) && !blocked(p)), on = can.filter((p) => picked.has(p.phone)).length
  const toggle = (ph) => setPicked((s) => { const x = new Set(s); if (x.has(ph)) x.delete(ph); else x.add(ph); return x })
  const act = async (f, ok) => { setBusy(true); try { const r = await f(); if (ok) toast.success(typeof ok === 'function' ? ok(r) : ok); await load(); return true } catch (e) { toast.error(e.message); return false } finally { setBusy(false) } }
  const patch = (p, x) => { setD((v) => ({ ...v, people: v.people.map((y) => (y.phone === p.phone ? { ...y, ...x } : y)) })); act(() => api('patch', { phone: p.phone, patch: x })) }
  const sample = chosen.find((p) => !p.asked) || chosen[0] || can.find((p) => !p.asked) || { demo: true, name: 'דנה', phone: '972500000001', kind: 'project', project: '' }
  const own = q.templates || [], urlOf = (p) => (p.kind === 'deal' && q.afikUrl ? q.afikUrl : d.url)
  const base = choice === 'auto' ? templateFor(sample, 'auto') : [...TEMPLATES, ...own].find((t) => t.id === choice) || TEMPLATES[0]
  const text = tweaked(draft ?? base.text, tweak), bad = textProblem(text), days = daysFor(waiting + chosen.length, q.cap, today)
  const pickText = (id) => { setChoice(id); setDraft(null) }
  const go = () => act(() => api('queue', { phones: chosen.map((p) => p.phone), template: choice, text: draft || '', tweak, real }), (r) => (r.queued === 1 ? 'הבקשה בתור' : `${r.queued} בקשות בתור`)).then((ok) => { if (ok) { setPicked(new Set()); setReal(false) } })
  const keep = async (words, then) => { const label = window.prompt('שם לנוסח', 'הנוסח שלי'); if (label) await act(async () => { const r = await api('settings', { saveTemplate: { label, text: words } }); then?.(r) }, 'הנוסח נשמר ב"נוסחים שלי"') }
  const saveOwn = () => keep(draft, (r) => { setChoice(r.queue.templates.at(-1).id); setDraft(null) })
  const one = people.find((p) => p.phone === win)
  const steps = [['ברשימה', people.length], ['קיבלו בקשה', people.filter((p) => p.asked).length], ['ענו', people.filter((p) => p.replied).length], ['כתבו ביקורת', people.filter((p) => p.wrote).length]]
  return (
    <div className="rk-reviews">
      <div className="rk-strip">
        <dl>{steps.map(([l, n]) => <div key={l}><dd>{n}</dd><dt>{l}</dt></div>)}</dl>
        <div className="rk-strip__end">
          {d.ready ? <a className="rk-live" href={CHAT} target="_blank" rel="noopener noreferrer" title="ההודעות והתשובות מופיעות בצ'אטים של אפיק הנחל"><i />{d.via === 'afik' ? 'מחובר לצ\'אט של אפיק הנחל' : 'קו הוואטסאפ מחובר'} <Ic n="out" size={14} /></a> : <span className="rk-live is-off" title="מוסיפים ב-Vercel את GREENAPI_ID_INSTANCE ואת GREENAPI_TOKEN, ואז Redeploy"><i />קו הוואטסאפ לא מחובר</span>}
          <button type="button" className="rk-btn" onClick={() => setWin('settings')}><Ic n="gear" /> הגדרות</button>
        </div>
      </div>

      {(waiting > 0 || q.problem) && <section className={`rk-queue${q.paused || q.problem ? ' is-held' : ''}`} aria-live="polite">
        <div><b>{q.paused ? `התור עצר, ${waiting} ממתינים` : `${waiting} בתור`}</b><span>{PROBLEM[q.problem] || (q.paused ? 'לוחצים המשך כדי לחזור לשלוח' : turn?.nextAt ? `ההודעה הבאה ${when(turn.nextAt)}` : 'שולח…')}</span></div>
        <div className="rk-meter" role="img" aria-label={`היום נשלחו ${today} מתוך ${q.cap}`}><span style={{ transform: `scaleX(${Math.min(1, today / q.cap)})` }} /><small>היום {today} מתוך {q.cap}</small></div>
        <div className="rk-acts"><button type="button" className="rk-btn" disabled={busy} onClick={() => act(() => api('settings', { paused: !q.paused }))}><Ic n={q.paused ? 'play' : 'pause'} size={16} />{q.paused ? 'המשך' : 'השהיה'}</button>{waiting > 0 && <button type="button" className="rk-link" disabled={busy} onClick={() => window.confirm(`להוציא את ${waiting} הבקשות מהתור?`) && act(() => api('cancel'), 'התור בוטל')}>ביטול התור</button>}</div>
      </section>}

      <div className="rk-work">
        <section className="rk-card rk-list" aria-label="האנשים">
          <header className="rk-list__top">
            <label className="rk-search"><Ic n="search" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="שם, טלפון או פרויקט" aria-label="חיפוש ברשימה" /></label>
            <button type="button" className={`rk-btn${people.length ? '' : ' is-main'}`} onClick={() => setWin('add')}><Ic n="plus" /> הוספת אנשים</button>
          </header>
          {people.length === 0 ? <div className="rk-blank is-first"><span className="rk-blank__ic"><Ic n="star" size={26} /></span><b>מתחילים מאדם אחד</b><p>מוסיפים לקוח או איש מקצוע שעבד איתכם. ההודעה כבר מוכנה מצד שמאל, ונשאר ללחוץ שליחה.</p><button type="button" className="rk-btn is-main" onClick={() => setWin('add')}>הוספת אנשים</button></div> : <>
            <div className="rk-tabs" role="group" aria-label="סינון">{FILTERS.map(([k, l, f]) => { const c = people.filter(f).length; return (k === 'all' || c > 0 || filter === k) && <button key={k} type="button" className={filter === k ? 'is-on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}<i>{c}</i></button> })}</div>
            <label className="rk-all"><input type="checkbox" ref={(e) => { if (e) e.indeterminate = on > 0 && on < can.length }} disabled={!can.length} checked={can.length > 0 && on === can.length} onChange={() => setPicked((s) => { const x = new Set(s); can.forEach((p) => (on === can.length ? x.delete(p.phone) : x.add(p.phone))); return x })} /><span>{chosen.length === 1 ? 'אדם אחד מסומן' : chosen.length ? `${chosen.length} מסומנים` : can.length ? `סימון כל מי שאפשר לשלוח לו (${can.length})` : 'אין כאן מי שאפשר לשלוח לו עכשיו'}</span></label>
            <ul>{(all ? rows : rows.slice(0, 60)).map((p) => {
              const no = blocked(p), [tone, label] = stateOf(p), lost = p.status === 'unclear' || p.status === 'sending', sel = picked.has(p.phone) && !no
              return (
                <li key={p.phone} className={sel ? 'is-on' : ''}>
                  <label title={no || undefined}><input type="checkbox" disabled={!!no} checked={sel} onChange={() => toggle(p.phone)} /><span className="rk-face" aria-hidden="true">{initials(p.name || '')}</span><span className="rk-who"><b>{p.name || 'בלי שם'}</b><small><bdi dir="ltr">{phoneText(p.phone)}</bdi> · {kindLabel(p.kind)}{p.project && ` · ${p.project}`}</small></span></label>
                  <span className={`rk-state is-${tone}`}>{label}</span>
                  <div className="rk-row">
                    {lost && <button type="button" className="rk-btn is-small" onClick={() => patch(p, { settle: true })}>בדקתי, הגיעה</button>}
                    {p.asked && !p.wrote && !p.optout && !lost && p.status !== 'queued' && <button type="button" className="rk-btn is-small rk-wrote" onClick={() => patch(p, { wrote: true })}>כתבו ביקורת</button>}
                    {!no && <button type="button" className="rk-icon" title="הודעה אישית" aria-label={`הודעה אישית ל${p.name || phoneText(p.phone)}`} onClick={() => setWin(p.phone)}><Ic n="pen" /></button>}
                    <Menu label={`עוד פעולות: ${p.name || phoneText(p.phone)}`} items={[
                      p.status === 'queued' && ['הוצאה מהתור', () => act(() => api('cancel', { phones: [p.phone] }), 'יצא מהתור')],
                      p.wrote ? ['לא כתבו ביקורת', () => patch(p, { wrote: false })] : !p.optout && ['כתבו ביקורת', () => patch(p, { wrote: true })],
                      p.status !== 'queued' && [p.optout ? 'לאפשר לשלוח שוב' : 'לא לשלוח לאדם הזה', () => act(() => api('patch', { phone: p.phone, patch: { optout: !p.optout } }))],
                      !p.optout && !p.asked && p.status !== 'queued' && ['הסרה מהרשימה', () => window.confirm(`להסיר את ${p.name || phoneText(p.phone)} מהרשימה?`) && act(() => api('remove', { phone: p.phone })), true],
                    ]} />
                  </div>
                </li>)
            })}</ul>
            {rows.length === 0 && <div className="rk-blank"><b>אין כאן אף אחד</b><p>{word ? 'מנסים שם או מספר אחר.' : 'בוחרים סינון אחר.'}</p></div>}
            {!all && rows.length > 60 && <button type="button" className="rk-link rk-more" onClick={() => setAll(true)}>להציג את כל {rows.length}</button>}
          </>}
          {chosen.length > 0 && <button type="button" className="rk-btn is-main rk-jump" onClick={() => paneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>המשך להודעה ({chosen.length})</button>}
        </section>

        <section className="rk-card rk-pane" aria-label="ההודעה" ref={paneRef}>
          <div className="rk-pane__scroll">
            <header><div><h4>{draft !== null ? 'נוסח בעריכה' : choice === 'auto' ? 'אוטומטי' : base.label}</h4><small>{sample.demo ? 'כך תיראה ההודעה' : choice === 'auto' ? `כך זה ייראה אצל ${sample.name || 'איש הקשר'}. לכל אחד נוסח משלו` : `כך זה ייראה אצל ${sample.name || 'איש הקשר'}`}</small></div>
              <button type="button" className="rk-btn" onClick={() => setWin('library')}><Ic n="book" /> כל הנוסחים</button></header>
            <Picker value={draft === null ? choice : ''} onPick={pickText} own={own} kind={TEXT_GROUPS.some(([k]) => k === sample.kind) ? sample.kind : 'any'} auto />
            {draft === null ? <><Bubble text={render(text, sample, urlOf(sample))} /><button type="button" className="rk-link" onClick={() => setDraft(base.text)}><Ic n="pen" size={15} /> עריכת הטקסט</button></>
              : <><TextBox value={draft} onChange={setDraft} label="הנוסח שלכם" /><div className="rk-acts"><button type="button" className="rk-btn is-small" disabled={!!textProblem(draft) || busy} onClick={saveOwn}>שמירה בספרייה</button><button type="button" className="rk-link" onClick={() => setDraft(null)}>ביטול העריכה</button></div><Bubble text={render(text, sample, urlOf(sample))} /></>}
            {draft === null && choice.startsWith('own-') && <button type="button" className="rk-link is-bad" onClick={() => window.confirm('למחוק את הנוסח?') && act(() => api('settings', { removeTemplate: choice }), 'הנוסח נמחק').then((ok) => ok && pickText('auto'))}>מחיקת הנוסח</button>}
            <Tweaks tweak={tweak} onChange={setTweak} />
            {bad && draft === null && <p className="rk-bad" role="alert">{bad}</p>}
            {chosen.length > 0 && <details className="rk-test"><summary>לשלוח קודם בדיקה אליי</summary><TestSend text={text} kind={sample.kind} bad={!!bad} /></details>}
          </div>
          <footer className="rk-send">
            {chosen.length === 0 ? <><b>לשלוח את ההודעה הזו אליי, לבדיקה</b><TestSend text={text} kind={sample.kind} bad={!!bad} /><small>{people.length ? 'לשליחה לאנשים: מסמנים אותם ברשימה.' : 'לשליחה לאנשים: קודם מוסיפים אותם לרשימה.'}</small></> : <>
              <label className="rk-check"><input type="checkbox" checked={real} onChange={(e) => setReal(e.target.checked)} /> {chosen.length === 1 ? 'הכירו את העבודה שלנו מקרוב' : 'כולם הכירו את העבודה שלנו מקרוב'}</label>
              <div className="rk-send__go"><button type="button" className="rk-btn is-main is-big" disabled={busy || !real || !!bad || !d.ready} onClick={go}>{chosen.length === 1 ? `שליחה ל${chosen[0].name || 'איש קשר אחד'}` : `שליחה ל-${chosen.length} אנשים`}</button>
                <label>עד <select value={q.cap} onChange={(e) => act(() => api('settings', { cap: +e.target.value }))} aria-label="כמה הודעות ביום">{CAPS.map((c) => <option key={c} value={c}>{c}</option>)}</select> ביום</label></div>
              <small>{days <= 1 ? 'יוצא היום, או ביום השליחה הקרוב' : `כ-${days} ימי שליחה`}. אפשר לסגור את המסך.</small>
            </>}
          </footer>
        </section>
      </div>

      {win === 'add' && <AddPeople have={have} own={own} choice={choice} draft={draft} tweak={tweak} onPick={pickText} urlOf={urlOf} onClose={() => setWin('')} onAdded={(phones) => { setFilter('all'); setFind(''); load().then(() => setPicked((s) => new Set([...s, ...phones]))) }} />}
      {win === 'library' && <Library own={own} choice={choice} sample={sample} start={choice === 'auto' ? (KINDS.some(([k]) => k === sample.kind) && sample.kind !== 'other' ? sample.kind : 'any') : choice.startsWith('own-') ? 'own' : base.kind} onClose={() => setWin('')} onPick={(id) => { pickText(id); setWin('') }} />}
      {win === 'settings' && <Modal title="הגדרות הביקורות" onClose={() => setWin('')}><div className="rk-stack">
        <LinkForm key={d.url} label="קישור הביקורות של קבוצת קורקוס" hint="בפרופיל העסק בגוגל: קריאת ביקורות, ואז קבלת ביקורות נוספות" url={d.url} onSave={(u) => act(() => onUrl(u), 'הקישור נשמר')} />
        <LinkForm key={`a${q.afikUrl || ''}`} label="קישור נפרד לאפיק הנחל (לא חובה)" hint="מי שקנה או מכר דרכו יקבל את הקישור הזה" url={q.afikUrl} canClear onSave={(u) => act(() => api('settings', { afikUrl: u }), u ? 'הקישור נשמר' : 'הקישור הוסר')} />
        <div className="rk-rules"><b>הכללים שהמערכת שומרת</b><ul><li>הודעה אחת בכל פעם. ראשון עד חמישי 9:30 עד 20:00, שישי עד 13:00.</li><li>לכל היותר בקשה ותזכורת אחת לאדם. מי שעונה "הסר" או "לא מעוניין" לא מקבל שוב.</li><li>גוגל אוסר לתת תמורה, לבקש כוכבים או לפנות רק ללקוחות מרוצים. ביקורות כאלה נמחקות.</li></ul></div>
      </div></Modal>}
      {one && !blocked(one) && <OnePerson key={one.phone} p={one} own={own} onSave={(t) => keep(t)} startTweak={tweak} start={draft !== null ? { text: draft } : templateFor(one, choice, own)} url={urlOf(one)} busy={busy} onClose={() => setWin('')} onSend={(t) => act(() => api('queue', { phones: [one.phone], text: t, real: true }), 'ההודעה בתור').then((ok) => ok && setWin(''))} />}
    </div>
  )
}

/* הודעת בדיקה אל עצמכם. המספר נשמר בדפדפן הזה בלבד, והתוצאה נשארת כתובה מתחת לשדה */
function TestSend({ text, kind, bad }) {
  const [to, setTo] = useState(mine)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState(null)
  const write = (v) => { setTo(v); setSaid(null); try { localStorage.setItem(MY, v) } catch { /* חלון פרטי */ } }
  const send = async (e) => {
    e.preventDefault(); setBusy(true); setSaid(null)
    try { await api('test', { to, text, kind }); setSaid([true, `נמסרה לוואטסאפ ב-${new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }).format(new Date())}, למספר ${phoneText(phoneOf(to))}`]) }
    catch (x) { setSaid([false, x.message]) } finally { setBusy(false) }
  }
  return <div className="rk-test"><form onSubmit={send}><input dir="ltr" inputMode="tel" value={to} onChange={(e) => write(e.target.value)} placeholder="050-0000000" aria-label="המספר שלי" /><button type="submit" className="rk-btn" disabled={busy || bad || !phoneOf(to)}>{busy ? 'שולח…' : 'שליחת בדיקה'}</button></form>
    <p role="status" className={said ? (said[0] ? 'is-good' : 'rk-bad') : ''}>{said?.[1]}</p></div>
}
