import { useState, useSyncExternalStore } from 'react'
import { Badge, Button, CheckboxInput, EmptyState, ProgressBar, SegmentedControl, SegmentedControlItem, Selector, StatusDot, Table, TextInput } from '../../components/astryx/Office.jsx'
import { KINDS, LEVELS, problemOf, STATES } from '../../lib/academy/bank.js'
import { clockText } from '../../lib/academy/core.js'

/* The management of the academy, built from Astryx. Tables for lists, one filter that also counts, and words before numbers (docs/academy/ASTRYX.md) */
const DAY = 86400e3, mq = '(max-width: 760px)'
export const useNarrow = () => useSyncExternalStore((f) => { const m = window.matchMedia(mq); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => window.matchMedia(mq).matches)
export const STATUS = { invited: 'עוד לא בחר סיסמה', active: 'פעיל', frozen: 'מוקפא', blocked: 'חסום' }
const DOT = { invited: 'accent', active: 'success', frozen: 'neutral', blocked: 'error' }
export const idleOf = (s) => s.status === 'active' && (!s.last_login || Date.now() - Date.parse(s.last_login) > 14 * DAY)
const ago = (t) => { if (!t) return 'עוד לא נכנס'; const n = Math.floor((Date.now() - Date.parse(t)) / DAY); return n < 1 ? 'היום' : n === 1 ? 'אתמול' : n < 60 ? `לפני ${n} ימים` : `לפני ${Math.round(n / 30)} חודשים` }

/** learned, understood, applied: three measures of one person, each with its own word, never three bare numbers */
export const Three = ({ sum }) => (sum ? <div className="ap-three">{[['learned', 'למד'], ['understood', 'הבין'], ['applied', 'יישם']].map(([k, t]) => <ProgressBar key={k} label={t} value={sum[k] || 0} hasValueLabel variant={k === 'applied' ? 'success' : 'accent'} />)}</div> : <span className="ap-dim">אין קורס</span>)

const SHOW = [['all', 'כולם', () => true], ['wait', 'מחכים למשוב', (s) => s.waiting > 0], ['idle', 'לא נכנסו שבועיים', idleOf], ['invited', 'בלי סיסמה', (s) => s.status === 'invited'], ['off', 'מוקפאים וחסומים', (s) => ['frozen', 'blocked'].includes(s.status)]]
/** The students. The filter says how many are waiting before anybody presses it, and whoever waits for an answer stands first */
export function People({ list, find, setFind, only, setOnly, onOpen, onNew }) {
  const narrow = useNarrow(), first = (s) => (s.waiting > 0 ? 0 : idleOf(s) ? 1 : s.status === 'invited' ? 2 : 3)
  const rows = list.filter((s) => (!find.trim() || `${s.name} ${s.email} ${s.phone}`.includes(find.trim())) && SHOW.find(([k]) => k === only)[2](s)).sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name, 'he'))
  if (!list.length) return <EmptyState title="עוד אין סטודנטים" description="יוצרים סטודנט, בוחרים אילו פרקים פתוחים לו, ושולחים לו קישור אישי. את הסיסמה הוא בוחר בעצמו." actions={<Button label="סטודנט חדש" variant="primary" onClick={onNew} />} />
  const who = (s) => <button type="button" className="ap-who" onClick={() => onOpen(s.id)}><b>{s.name}</b><small dir="ltr">{s.email}</small></button>
  const state = (s) => <span className="ap-state"><StatusDot variant={idleOf(s) ? 'warning' : DOT[s.status]} label={STATUS[s.status]} /> {idleOf(s) && s.last_login ? 'לא נכנס שבועיים' : STATUS[s.status]}</span>
  const cols = [
    { key: 'name', header: 'סטודנט', renderCell: (s) => (narrow ? <div className="ap-card">{who(s)}{state(s)}<Three sum={s.sum} /><small>{s.waiting > 0 ? `${s.waiting} מחכים למשוב. ` : ''}{ago(s.last_login)}, {clockText(s.download_access_expires_at)}</small></div> : who(s)) },
    { key: 'status', header: 'מצב', renderCell: state },
    { key: 'sum', header: 'איפה הוא עומד', width: { type: 'proportional', value: 2 }, renderCell: (s) => <Three sum={s.sum} /> },
    { key: 'waiting', header: 'מחכה לכם', renderCell: (s) => (s.waiting > 0 ? <Badge variant="red" label={s.waiting === 1 ? 'משוב אחד' : `${s.waiting} משובים`} /> : <span className="ap-dim">שום דבר</span>) },
    { key: 'last_login', header: 'כניסה אחרונה', renderCell: (s) => ago(s.last_login) },
    { key: 'dl', header: 'הורדות', renderCell: (s) => <span>{clockText(s.download_access_expires_at)}<small className="ap-dim">{s.downloads === 0 ? 'עוד לא הוריד' : s.downloads === 1 ? 'קובץ אחד ירד' : `${s.downloads} קבצים ירדו`}</small></span> },
  ]
  return <div className="ap-stack"><div className="ap-bar"><TextInput label="חיפוש סטודנט" isLabelHidden type="search" startIcon="search" hasClear placeholder="שם, מייל או טלפון" value={find} onChange={setFind} width={narrow ? '100%' : 280} />
    <div className="ap-scroll"><SegmentedControl label="מי להציג" value={only} onChange={setOnly}>{SHOW.map(([k, t, f]) => { const n = list.filter(f).length; return (k === 'all' || n > 0 || only === k) && <SegmentedControlItem key={k} value={k} label={`${t} ${n}`} /> })}</SegmentedControl></div></div>
    <div className="ap-sheet"><Table data={rows} columns={narrow ? cols.slice(0, 1) : cols} idKey="id" hasHover density="spacious" emptyState={<EmptyState isCompact title="אין סטודנט כזה" description="מנסים שם אחר, או חוזרים לכולם." actions={<Button label="לכולם" onClick={() => { setFind(''); setOnly('all') }} />} />} /></div>
    <p className="ap-dim">למד: חלקים שהושלמו. הבין: תשובות נכונות במבחנים. יישם: כלים שמולאו ומשימות שהוגשו.</p></div>
}

/** One student, chapter by chapter. A weak mark is said in words and not only in colour */
export function Chapters({ sum, mastery, title }) {
  const narrow = useNarrow(), rows = sum.chapters.map((x) => ({ ...x, id: x.n, name: title(x.n), step: (mastery || []).find((y) => y.n === x.n)?.name }))
  const cols = [
    { key: 'name', header: 'פרק', width: { type: 'proportional', value: 2 }, renderCell: (x) => <span className="ap-name"><b>{x.name}</b>{x.step && <small className="ap-dim">{x.step}</small>}</span> },
    { key: 'done', header: 'חלקים', renderCell: (x) => <ProgressBar label={`חלקים שהושלמו: ${x.name}`} isLabelHidden hasValueLabel value={x.done} max={x.units} formatValueLabel={(a, b) => `${a} מתוך ${b}`} /> },
    { key: 'score', header: 'מבחן', renderCell: (x) => (x.score === null ? <span className="ap-dim">עוד לא</span> : x.score < 60 ? <Badge variant="red" label={`${x.score}%, צריך חיזוק`} /> : `${x.score}%`) },
    { key: 'tools', header: 'כלים', renderCell: (x) => `${x.tools} מתוך ${x.toolsAll}` },
    { key: 'sent', header: 'משימה', renderCell: (x) => (x.sent ? <Badge variant="green" label="הוגשה" /> : <span className="ap-dim">עוד לא</span>) },
  ]
  return <div className="ap-sheet"><Table data={rows} columns={narrow ? cols.slice(0, 2) : cols} idKey="id" hasHover /></div>
}

/** How the course works for everybody: where people stop, and which question they fall on */
export function Course({ rows }) {
  const narrow = useNarrow(), data = rows.map((r) => ({ ...r, id: r.n }))
  const cols = [
    { key: 'title', header: 'פרק', width: { type: 'proportional', value: 2 }, renderCell: (r) => <span className="ap-name"><b>{r.title}</b>{r.hard.map((h) => <small key={h.q} className="ap-dim">נופלים על: {h.q} ({h.wrong} מתוך {h.asked})</small>)}</span> },
    { key: 'finished', header: 'סיימו', width: { type: 'proportional', value: 1.4 }, renderCell: (r) => <div><ProgressBar label={`סיימו: ${r.title}`} isLabelHidden hasValueLabel variant="success" value={r.finished} max={Math.max(1, r.given)} formatValueLabel={() => `${r.finished} מתוך ${r.given}`} /><small className="ap-dim">{r.started === 0 ? 'אף אחד עוד לא התחיל' : r.stuck > 0 ? `${r.stuck === 1 ? 'אחד עצר' : `${r.stuck} עצרו`} באמצע${r.stop[0] ? `, ב${r.stop[0][0]}` : ''}` : 'אף אחד לא נתקע'}</small></div> },
    { key: 'score', header: 'מבחן', renderCell: (r) => (r.score === null ? <span className="ap-dim">אין עדיין</span> : r.score < 60 ? <Badge variant="red" label={`${r.score}%, נמוך`} /> : `${r.score}%`) },
    { key: 'minutes', header: 'זמן', renderCell: (r) => (r.minutes ? `${r.minutes} דקות` : <span className="ap-dim">אין עדיין</span>) },
    { key: 'work', header: 'עשו בעצמם', renderCell: (r) => <span>{r.tools} מילאו כלי<small className="ap-dim">{r.sent} הגישו משימה</small></span> },
  ]
  return <div className="ap-sheet"><Table data={data} columns={narrow ? cols.slice(0, 2) : cols} idKey="id" hasHover verticalAlign="top" /></div>
}

/** Which chapters a student gets, a floor of the course at a time */
export function Modules({ course, value, on }) {
  const all = course.lessons.map((l) => l.n)
  return <div className="ap-mods"><CheckboxInput label="כל הפרקים" value={value.length === all.length ? true : value.length ? 'indeterminate' : false} onChange={(v) => on(v ? all : [])} description={`${value.length} מתוך ${all.length} פתוחים`} />
    <div>{course.tracks.map((t) => <fieldset key={t.title}><legend>{t.title}</legend>{t.ch.map((n) => <CheckboxInput key={n} label={course.lessons.find((l) => l.n === n)?.title || ''} value={value.includes(n)} onChange={(v) => on(v ? [...value, n] : value.filter((x) => x !== n))} />)}</fieldset>)}</div></div>
}

/** The chapters. What is the same for all of them is said once, above the table, and a row says only what is its own */
export function Chapter({ course, onOpen, more }) {
  const narrow = useNarrow(), rows = course.tracks.flatMap((t) => t.ch.map((n) => { const x = course.lessons.find((l) => l.n === n); return { ...x, id: n, floor: t.title, qs: (course.bank || []).filter((q) => q.n === n && q.st !== 'old').length } })), closed = rows.filter((x) => !x.approved).length
  const cols = [
    { key: 'title', header: 'פרק', width: { type: 'proportional', value: 2.4 }, renderCell: (x) => <span className="ap-ch"><i>{x.n}</i><span className="ap-name"><b>{x.title}</b><small className="ap-dim">{x.floor}{narrow && <>, <button type="button" className="ap-link is-calm" onClick={() => onOpen(x)}>עריכה</button></>}</small></span></span> },
    { key: 'approved', header: 'הפתיחה של שלומי', renderCell: (x) => (x.approved ? <span className="ap-state"><StatusDot variant="success" label="מאושרת" /> מאושרת</span> : <span className="ap-state"><StatusDot variant="warning" label="מחכה" /> מחכה לו</span>) },
    { key: 'told', header: 'סיפורים אמיתיים', renderCell: (x) => (x.told.length ? x.told.length : <span className="ap-dim">עוד אין</span>) },
    { key: 'in', header: 'מה יש בפנים', renderCell: (x) => <span>{x.tools.length} כלים<small className="ap-dim">{x.qs} שאלות תרגול, {x.quiz.length} במבחן</small></span> },
    { key: 'act', header: 'פעולות', renderCell: (x) => <span className="ap-acts"><Button size="sm" label="עריכה" onClick={() => onOpen(x)} />{more(x)}</span> },
  ]
  return <>{closed > 0 && <p className="ap-say">{closed === rows.length ? 'הפתיחות של כל הפרקים מוסתרות' : closed === 1 ? 'פתיחה אחת מוסתרת' : `${closed} פתיחות מוסתרות`} מהסטודנטים עד ששלומי יאשר את הנוסח. פותחים את הפרק, קוראים איתו, ומסמנים שאישר.</p>}<div className="ap-sheet"><Table data={rows} columns={narrow ? cols.slice(0, 2) : cols} idKey="id" hasHover /></div></>
}

/** The right answer in one line, so a draft can be approved without opening it */
const rightOf = (x) => ({ one: () => x.o[x.ok], gap: () => x.o[x.ok], tf: () => (x.ok ? 'נכון' : 'לא נכון'), many: () => (x.ok || []).map((i) => x.o[i]).join('; '), order: () => x.o.join(' ← '), match: () => x.pairs.map((p) => p.join(': ')).join('; '), open: () => x.crit.join('; ') })[x.k]?.()

/** The question bank as a list to work through: what waits for approval is one press away, and it is approved from here */
export function Questions({ all, titles, hard, busy, onNew, onAll, onOpen, onCopy, onState, f, setF }) {
  const narrow = useNarrow(), rows = all.filter((x) => (f.n === 'all' || x.n === +f.n) && (f.lv === 'all' || x.lv === +f.lv) && (f.st === 'all' || x.st === f.st)), part = all.filter((x) => (f.n === 'all' || x.n === +f.n) && (f.lv === 'all' || x.lv === +f.lv)), chapter = (n) => titles.find((l) => l.n === n)?.title
  const wait = rows.filter((x) => x.st === 'draft' && !problemOf(x)), where = f.n === 'all' ? 'מכל הפרקים' : `מ${chapter(+f.n)}`
  /* asked inside the page: some browsers swallow window.confirm without a word, and then nothing is approved (2026-12-30) */
  const [sure, setSure] = useState(0), asking = sure > 0 && f.st === 'draft' && wait.length === sure
  const acts = (x) => <span className="ap-acts">{x.st === 'draft' && !problemOf(x) && <Button size="sm" variant="primary" label="אישור" isDisabled={busy} onClick={() => onState(x, 'on')} />}<Button size="sm" label="עריכה" onClick={() => onOpen(x)} />{!narrow && <Button size="sm" variant="ghost" label="שכפול" onClick={() => onCopy(x)} />}<Button size="sm" variant="ghost" isDisabled={busy} label={x.st === 'old' ? 'החזרה' : 'לארכיון'} onClick={() => onState(x, x.st === 'old' ? 'draft' : 'old')} /></span>
  const cols = [
    { key: 'q', header: 'השאלה', width: { type: 'proportional', value: 3 }, renderCell: (x) => { const h = hard.get(x.id); return <span className="ap-name"><b>{x.q}</b>{x.s && <small>{x.s}</small>}{x.st === 'draft' && rightOf(x) && <small><b>התשובה:</b> {rightOf(x)}</small>}<small className="ap-dim">{chapter(x.n)}{x.need?.length > 0 && `, יחד עם ${x.need.length === 1 ? 'פרק' : 'פרקים'} ${x.need.join(', ')}`}. {x.t}</small>{h && <small className="ap-bad">{h.wrong} מתוך {h.asked} טעו{h.top && `, ${h.top.n} מהם בחרו: ${h.top.t}`}</small>}{narrow && acts(x)}</span> } },
    { key: 'lv', header: 'רמה', width: { type: 'pixel', value: 120 }, renderCell: (x) => <span className={`bk-lv is-${x.lv}`}>{LEVELS[x.lv - 1].name}</span> },
    { key: 'k', header: 'סוג', width: { type: 'pixel', value: 130 }, renderCell: (x) => <span>{KINDS[x.k]}{x.st !== 'on' && <small className="ap-dim">{STATES[x.st]}</small>}</span> },
    { key: 'act', header: 'פעולות', width: { type: 'pixel', value: 300 }, renderCell: acts },
  ]
  return <><div className="ap-bar"><div className="ap-scroll"><SegmentedControl label="איזה שאלות" value={f.st} onChange={(st) => setF({ ...f, st })}>{[['all', 'הכול'], ['on', 'פעילות'], ['draft', 'מחכות לאישור'], ['old', 'בארכיון']].map(([k, t]) => <SegmentedControlItem key={k} value={k} label={`${t} ${k === 'all' ? part.length : part.filter((x) => x.st === k).length}`} />)}</SegmentedControl></div>
    <Selector label="פרק" isLabelHidden value={String(f.n)} onChange={(n) => setF({ ...f, n })} options={[{ value: 'all', label: 'כל הפרקים' }, ...titles.map((l) => ({ value: String(l.n), label: l.title }))]} /><Selector label="רמה" isLabelHidden value={String(f.lv)} onChange={(lv) => setF({ ...f, lv })} options={[{ value: 'all', label: 'כל הרמות' }, ...LEVELS.map((l) => ({ value: String(l.lv), label: l.name }))]} /><span className="ap-gap" />{f.st === 'draft' && wait.length > 1 && <Button label={`אישור כל ${wait.length} השאלות שברשימה`} variant="primary" isDisabled={busy} onClick={() => setSure(wait.length)} />}<Button label="שאלה חדשה" variant={f.st === 'draft' && wait.length > 1 ? 'secondary' : 'primary'} onClick={onNew} /></div>
    {asking && <div className="ap-sure" role="alertdialog" aria-label="אישור כל השאלות שברשימה"><p><b>לאשר {wait.length} שאלות {where}?</b> הסטודנטים יקבלו אותן מיד בתרגול. מאשרים רק אחרי שקראתם.</p><Button label={`כן, לאשר ${wait.length}`} variant="primary" isDisabled={busy} onClick={() => { setSure(0); onAll(wait.map((x) => x.id)) }} /><Button label="עוד לא" variant="ghost" onClick={() => setSure(0)} /></div>}
    <div className="ap-sheet"><Table data={rows} columns={narrow ? cols.slice(0, 1) : cols} idKey="id" hasHover verticalAlign="top" emptyState={<EmptyState isCompact title={all.length ? 'אין שאלות בסינון הזה' : 'המאגר ריק'} description={all.length ? 'בוחרים פרק או רמה אחרים.' : 'מעלים את ערכת הקורס החדשה במרכז הידע, או כותבים שאלה ראשונה.'} />} /></div></>
}
