import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { listLeads, updateLead, deleteLead, createLead, reorderRows, restoreLead, useSettings } from '../../lib/cms.js'
import { reviewWaLink } from '../../lib/reviewRequest.js'
import site from '../../data/site.js'
import { channelLabel, channelColor } from '../../lib/attribution.js'
import UtmLinks from './UtmLinks.jsx'

/* ── SVG Icon components ── */
const IcPhone    = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>
const IcMail     = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 7L2 7"/></svg>
const IcWA       = (p) => <svg viewBox="0 0 24 24" fill="currentColor" {...p}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
const IcEdit     = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M17 3a2.828 2.828 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
const IcTrash    = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>
const IcDownload = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
const IcPlus     = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" {...p}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
const IcPin      = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
const IcBuilding = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22V12h6v10M8 7h.01M12 7h.01M16 7h.01M8 11h.01M16 11h.01"/></svg>
const IcGrip     = (p) => <svg viewBox="0 0 8 12" fill="currentColor" {...p}><circle cx="2" cy="2" r="1.3"/><circle cx="6" cy="2" r="1.3"/><circle cx="2" cy="6" r="1.3"/><circle cx="6" cy="6" r="1.3"/><circle cx="2" cy="10" r="1.3"/><circle cx="6" cy="10" r="1.3"/></svg>
const IcChevron  = (p) => <svg viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M1 1l4 4 4-4"/></svg>
const IcCheck    = (p) => <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M2 6l3 3 5-5"/></svg>
const IcUndo     = (p) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M3 7v6h6"/><path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"/></svg>

const STAGES = [
  { id: 'new',         label: 'ליד חדש',       color: '#3a7bd5' },
  { id: 'contacted',   label: 'נוצר קשר',       color: '#e0a106' },
  { id: 'meeting',     label: 'פגישה',           color: '#16688c' },
  { id: 'negotiation', label: 'משא ומתן',        color: '#8c6d1f' },
  { id: 'won',         label: 'נסגר בהצלחה',    color: '#2e9e6b' },
  { id: 'lost',        label: 'לא רלוונטי',     color: '#d64545' },
]
const stageOf    = (id) => STAGES.find((s) => s.id === id) || STAGES[0]
/* השלב שאליו הליד משויך בתצוגה. סטטוס ריק, או כזה שאינו אחד מששת השלבים
   (למשל אחרי עריכה ידנית במסד או אוטומציה חיצונית), נחשב "ליד חדש" במקום
   ליפול בין העמודות ולא להופיע בלוח בכלל. */
const stageIdOf  = (lead) => {
  const id = lead?.status || 'new'
  return STAGES.some((s) => s.id === id) ? id : 'new'
}
/* לוח לידים לא מציג את אותה פנייה פעמיים. מגן גם מפני מרוץ בין הוספה
   אופטימית לרענון שרץ ברקע, וגם מפני שורות כפולות שהגיעו מהמסד. */
const dedupeById = (rows) => {
  const seen = new Set()
  return (rows || []).filter((r) => {
    const k = String(r?.id ?? '')
    if (!k || seen.has(k)) return !k
    seen.add(k)
    return true
  })
}
// פנייה שהתקבלה ביממה האחרונה
const isFresh = (l) => { try { return l?.created_at && Date.now() - new Date(l.created_at).getTime() < 86400000 } catch { return false } }
const FUNNEL     = ['new', 'contacted', 'meeting', 'negotiation', 'won']
const SOURCE_LABEL = { project: 'עמוד פרויקט', home: 'דף הבית', contact: 'צור קשר', manual: 'ידני', whatsapp: 'וואטסאפ' }
const SOURCE_COLOR = { project: '#105572', home: '#2e9e6b', contact: '#8c6d1f', manual: '#666', whatsapp: '#1f9d55' }
const SITE       = 'https://www.kurkoos-group.co.il'

const parseProject = (p) => {
  if (!p) return null
  if (typeof p === 'object') return p
  if (typeof p === 'string') {
    if (p === '[object Object]') return null
    try { const o = JSON.parse(p); if (o && typeof o === 'object') return o } catch { /* plain string */ }
    return { he: p }
  }
  return null
}
const extractProject = (p) => { const o = parseProject(p); return o ? (o.he || o.en || '') : '' }
const projectUrl = (p) => { const o = parseProject(p); return o?.slug ? `${SITE}/projects/${o.slug}` : '' }

const VIEW_ICONS = {
  board: (props) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...props}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>,
  list:  (props) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>,
  table: (props) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" {...props}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14.5h18M9 9v11M15 9v11"/></svg>,
}
const VIEWS = [{ id: 'board', label: 'קוביות' }, { id: 'list', label: 'רשימה' }, { id: 'table', label: 'טבלה' }]

function fmtDate(iso) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'Asia/Jerusalem' }) }
  catch { return '' }
}
function fmtTime(iso) {
  if (!iso) return ''
  try { return new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' }) }
  catch { return '' }
}
const daysAgo  = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(0,0,0,0); return d }
const isAfter  = (iso, date) => { try { return new Date(iso) >= date } catch { return false } }

const waLink = (phone) => {
  const d = String(phone || '').replace(/\D/g, '')
  if (!d) return ''
  const intl = d.startsWith('972') ? d : '972' + d.replace(/^0/, '')
  return `https://wa.me/${intl}`
}

const initials = (name) => {
  const w = (name || '?').trim().split(/\s+/)
  return (w.length >= 2 ? w[0][0] + w[w.length - 1][0] : (w[0][0] || '?')).toUpperCase()
}

function exportCsv(leads) {
  const cols = [
    ['name','שם'],['phone','טלפון'],['email','אימייל'],['project','פרויקט'],
    ['source','מקור'],['status','שלב'],['contacted','נוצר קשר'],['message','הודעה'],
    ['notes','הערות'],['created_at','תאריך'],
    ['channel','ערוץ שיווקי'],['utm_campaign','קמפיין'],['utm_source','utm_source'],['utm_medium','utm_medium'],
    ['utm_content','גרסת מודעה'],['first_channel','ערוץ ראשון'],['landing_page','עמוד נחיתה'],['lead_page','עמוד הטופס'],['device','מכשיר'],
  ]
  const esc = (v) => `"${String(v??'').replace(/"/g,'""')}"`
  const head = cols.map((c) => esc(c[1])).join(',')
  const rows = leads.map((l) => cols.map(([k]) => {
    if (k === 'status')     return esc(stageOf(l.status).label)
    if (k === 'contacted')  return esc(l.contacted ? 'כן' : 'לא')
    if (k === 'source')     return esc(SOURCE_LABEL[l.source] || l.source || '')
    if (k === 'created_at') return esc(fmtDate(l.created_at))
    if (k === 'project')    return esc(extractProject(l.project))
    if ((k === 'channel' || k === 'first_channel') && l[k]) return esc(channelLabel(l[k]))
    return esc(l[k])
  }).join(','))
  const csv = '﻿' + [head,...rows].join('\r\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
  a.download = `leads-${fmtDate(new Date().toISOString())}.csv`; a.click(); URL.revokeObjectURL(a.href)
}

/* ליד שדורש טיפול: עדיין בשלב "חדש" ועברו מעל 3 ימים מאז שנכנס */
const ATTN_DAYS = 3
const needsAttention = (l) => stageIdOf(l) === 'new' && l.created_at && (Date.now() - new Date(l.created_at).getTime()) > ATTN_DAYS * 86400000
const waitingDays = (l) => Math.floor((Date.now() - new Date(l.created_at).getTime()) / 86400000)

const blankLead = () => ({ name:'', phone:'', email:'', project:'', message:'', notes:'', status:'new', source:'manual', contacted:false })

/* ============================================================
   StageMenu — popup מאנדיי-סגנון לבחירת שלב
   ============================================================ */
function StageMenu({ stageId, onChange }) {
  const [open, setOpen] = useState(false)
  const [pos,  setPos]  = useState({})
  const btnRef = useRef()
  const popRef = useRef()
  const st = stageOf(stageId)

  const openMenu = () => {
    if (!btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const goUp = r.bottom + 240 > window.innerHeight - 12
    setPos({
      position: 'fixed',
      right: Math.max(4, Math.round(window.innerWidth - r.right)) + 'px',
      top:    goUp ? 'auto' : Math.round(r.bottom + 4) + 'px',
      bottom: goUp ? Math.round(window.innerHeight - r.top + 4) + 'px' : 'auto',
      minWidth: Math.max(r.width, 152) + 'px',
      zIndex: 400,
      // the menu lives on <body>, outside the admin's theme: carry its colours over (dark mode)
      ...Object.fromEntries(['--adm-surface', '--adm-border', '--adm-ink', '--adm-bg'].map((v) => [v, getComputedStyle(btnRef.current).getPropertyValue(v)]).filter(([, x]) => x && x.trim())),
    })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!popRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false)
    }
    const shut = () => setOpen(false)
    document.addEventListener('mousedown', close)
    window.addEventListener('scroll', shut, true)
    window.addEventListener('resize', shut)
    return () => { document.removeEventListener('mousedown', close); window.removeEventListener('scroll', shut, true); window.removeEventListener('resize', shut) }
  }, [open])

  return (
    <>
      <button ref={btnRef} type="button" draggable="false"
        className={`adm-stage-btn${open ? ' is-open' : ''}`}
        style={{ '--stage-c': st.color }}
        onClick={() => open ? setOpen(false) : openMenu()}>
        <span className="adm-stage-btn__dot"/>
        <span className="adm-stage-btn__lbl">{st.label}</span>
        <IcChevron width={8} height={5} className="adm-stage-btn__chevron"/>
      </button>
      {/* The menu is rendered on <body>, not inside the card: the card is draggable and lifts on hover (a transform),
          which made a position:fixed menu inside it clip and sit under the board, so a click on a stage hit the board
          and nothing was saved (29.11.2026). */}
      {open && createPortal(
        <div ref={popRef} className="adm-stage-popup" style={pos} dir="rtl">
          {STAGES.map((s) => (
            <button key={s.id} type="button" draggable="false"
              className={`adm-stage-popup__item${s.id === stageId ? ' is-active' : ''}`}
              style={{ '--c': s.color }}
              onClick={() => { onChange(s.id); setOpen(false) }}>
              <span className="adm-stage-popup__dot"/>
              <span>{s.label}</span>
              {s.id === stageId && <IcCheck width={11} height={11} style={{ marginInlineStart: 'auto', flexShrink: 0 }}/>}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}

/* ============================================================
   EditableCell — לחיצה לעריכה מוטבעת בטבלה
   ============================================================ */
function EditableCell({ value, onSave, dir, placeholder = '—' }) {
  const [editing, setEditing] = useState(false)
  const [draft,   setDraft]   = useState('')
  const ref = useRef()

  const start  = () => { setDraft(value || ''); setEditing(true) }
  const commit = () => { setEditing(false); if (draft !== (value || '')) onSave(draft) }

  useEffect(() => { if (editing) ref.current?.focus() }, [editing])

  if (editing) return (
    <input ref={ref} className="adm-cell-input" dir={dir}
      value={draft} onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false) }}
    />
  )
  return (
    <span className={`adm-cell${!value ? ' adm-cell--empty' : ''}`} onClick={start} title="לחץ לעריכה">
      {value || placeholder}
    </span>
  )
}

/* ============================================================
   Toast
   ============================================================ */
function Toast({ toast, onClose }) {
  if (!toast) return null
  const icon = toast.type === 'saved' ? '✓' : toast.type === 'undo' ? '↩' : '⚠'
  return (
    <div className={`adm-toast adm-toast--${toast.type}`} onClick={onClose} role="status" aria-live="polite">
      <span className="adm-toast__ic">{icon}</span>
      <span className="adm-toast__msg">{toast.msg}</span>
    </div>
  )
}

/* ============================================================
   LeadsTab — ראשי
   ============================================================ */
export default function LeadsTab() {
  const siteSettings = useSettings()
  const reviewUrl = siteSettings?.google_review_url || site.googleReviewUrl
  const [leads,       setLeads]       = useState([])
  const [loading,     setLoading]     = useState(true)
  const [err,         setErr]         = useState('')
  const [query,       setQuery]       = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [sourceFilter,setSourceFilter]= useState('all')
  const [view,        setView]        = useState('board')
  const [editing,     setEditing]     = useState(null)
  const [dragId,      setDragId]      = useState(null)
  const [dragOver,    setDragOver]    = useState(null)
  const [undoStack,   setUndoStack]   = useState([])
  const [toast,       setToast]       = useState(null)

  /* ── toast ── */
  const showToast = useCallback((msg, type = 'saved') => {
    const id = Date.now()
    setToast({ msg, type, id })
    setTimeout(() => setToast((t) => t?.id === id ? null : t), type === 'error' ? 4000 : 2400)
  }, [])

  /* ── undo stack ── */
  const pushUndo = useCallback((label, revert) => {
    setUndoStack((s) => [...s.slice(-14), { label, revert }])
  }, [])

  const undo = useCallback(async () => {
    if (!undoStack.length) return
    const { label, revert } = undoStack[undoStack.length - 1]
    setUndoStack((s) => s.slice(0, -1))
    try { await revert(); showToast(`↩ בוטל: ${label}`, 'undo') }
    catch { showToast('שגיאה בביטול', 'error') }
  }, [undoStack, showToast])

  /* Ctrl+Z global handler — ref so it always sees latest undo */
  const undoRef = useRef(undo)
  useEffect(() => { undoRef.current = undo })
  useEffect(() => {
    const handler = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'z' || e.shiftKey) return
      const active = document.activeElement
      if (active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA') return
      e.preventDefault()
      undoRef.current()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  /* ── data loading ── */
  const load = useCallback((clearErr = false) => {
    setLoading(true)
    if (clearErr) setErr('')
    listLeads()
      .then((d) => setLeads(dedupeById(d)))
      .catch((e) => {
        const m = e.message || 'שגיאה בטעינת לידים'
        setErr(/schema cache|find the table|does not exist|relation .* does not/i.test(m) ? 'TABLE_MISSING' : m)
      })
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => load(), [load])

  /* רענון שקט של הלוח. הלוח נטען פעם אחת בלבד בכניסה, ולכן משרד שמשאיר את
     מסך הניהול פתוח לא היה רואה ליד שנכנס אחרי הפתיחה, עד רענון ידני. כאן
     מושכים מחדש כל דקה וגם בכל חזרה ללשונית, בלי ספינר ובלי לדרוס עריכה
     או גרירה שמתבצעת ברגע זה. */
  const busyEditing = editing !== null || dragId !== null
  const busyRef = useRef(busyEditing)
  useEffect(() => { busyRef.current = busyEditing })
  useEffect(() => {
    const refresh = () => {
      if (busyRef.current || document.hidden) return
      listLeads().then((d) => setLeads(dedupeById(d))).catch(() => { /* רענון שקט — שגיאה לא מפריעה לעבודה */ })
    }
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])

  const filtered = useMemo(() => {
    let list = leads
    if (stageFilter !== 'all')   list = list.filter((l) => stageIdOf(l) === stageFilter)
    if (sourceFilter !== 'all')  list = list.filter((l) => (l.source || '') === sourceFilter)
    const q = query.trim().toLowerCase()
    if (q) list = list.filter((l) => [l.name, l.phone, l.email, extractProject(l.project), l.message, l.notes]
      .some((v) => String(v||'').toLowerCase().includes(q)))
    return list
  }, [leads, query, stageFilter, sourceFilter])

  /* כמה לידים מוסתרים כרגע בגלל סינון או חיפוש. פילטר ששכחו עליו הוא הסיבה
     הנפוצה ל"ליד נכנס ואני לא רואה אותו", ולכן הוא מוצג במפורש עם כפתור ניקוי. */
  const hiddenCount = leads.length - filtered.length
  const clearFilters = () => { setStageFilter('all'); setSourceFilter('all'); setQuery('') }

  // הפנייה האחרונה שנשמרה — מוצגת בכותרת, בלי קשר לסינון הפעיל
  const newestAt = useMemo(() => leads.reduce(
    (max, l) => (l.created_at && (!max || new Date(l.created_at) > new Date(max)) ? l.created_at : max), ''), [leads])

  /* עמודות הלוח — החדש ביותר תמיד ראשון, בלי תלות ב-sort_order שנקבע
     בגרירה קודמת. פנייה חדשה לא יכולה להיקבר באמצע העמודה. */
  const byStage = (sid) => filtered
    .filter((l) => stageIdOf(l) === sid)
    .slice()
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
  const patchLocal = (id, patch) => setLeads((ls) => ls.map((l) => (String(l.id) === String(id) ? {...l,...patch} : l)))

  /* ── actions ── */
  const moveTo = async (id, status) => {
    const lead = leads.find((l) => String(l.id) === String(id))
    if (!lead || lead.status === status) return
    const prevStatus = lead.status
    const label = `שינוי שלב "${lead.name || 'ליד'}"`
    patchLocal(id, { status })
    try {
      await updateLead(id, { status })
      pushUndo(label, async () => { patchLocal(id, { status: prevStatus }); await updateLead(id, { status: prevStatus }) })
      showToast('שלב עודכן', 'saved')
    } catch (e) {
      console.error('moveTo failed:', e)
      setErr(`שגיאת שמירה: ${e.message}`)
      load()
    }
  }

  const toggleContacted = async (lead) => {
    const v = !lead.contacted
    patchLocal(lead.id, { contacted: v })
    try {
      await updateLead(lead.id, { contacted: v })
      const label = `${lead.name || 'ליד'} — ${v ? 'נוצר קשר' : 'בוטל קשר'}`
      pushUndo(label, async () => { patchLocal(lead.id, { contacted: !v }); await updateLead(lead.id, { contacted: !v }) })
    } catch (e) { setErr(e.message); load() }
  }

  const remove = async (lead) => {
    if (!confirm(`למחוק את הליד "${lead.name || 'ללא שם'}"?`)) return
    const snapshot = { ...lead }
    setLeads((ls) => ls.filter((l) => l.id !== lead.id))
    try {
      await deleteLead(lead.id)
      pushUndo(`מחיקת "${lead.name || 'ליד'}"`, async () => {
        const restored = await restoreLead(snapshot)
        setLeads((ls) => [restored, ...ls])
        showToast('הליד שוחזר', 'undo')
      })
      showToast('ליד נמחק', 'saved')
    } catch (e) { setErr(e.message); load() }
  }

  const autoSave = async (data) => {
    if (!data.id) return
    const { name, phone, email, project, source, status, contacted, notes, message } = data
    const patch = { name, phone, email, project, source, status, contacted, notes, message }
    patchLocal(data.id, patch)
    try { await updateLead(data.id, patch) } catch (e) { console.error('autoSave failed:', e); setErr(e.message) }
  }

  const quickEdit = async (id, patch) => {
    const lead = leads.find((l) => String(l.id) === String(id))
    if (!lead) return
    const prev = Object.fromEntries(Object.keys(patch).map((k) => [k, lead[k]]))
    patchLocal(id, patch)
    try {
      await updateLead(id, patch)
      const FIELD = { name: 'שם', phone: 'טלפון', email: 'אימייל', notes: 'הערות', message: 'הודעה' }
      const fieldLabel = Object.keys(patch).map((k) => FIELD[k] || k).join(', ')
      pushUndo(`עריכת ${fieldLabel}`, async () => { patchLocal(id, prev); await updateLead(id, prev) })
      showToast('נשמר', 'saved')
    } catch (e) { setErr(e.message); load() }
  }

  const createNow = async (data) => {
    const c = await createLead({...data, source: data.source || 'manual'})
    /* הוספה אופטימית לרשימה, אבל רק אם רענון שרץ ברקע לא הקדים והביא את
       השורה כבר. בלי הבדיקה הזו אותו ליד מופיע פעמיים בלוח. */
    setLeads((ls) => (ls.some((l) => String(l.id) === String(c.id)) ? ls : [c, ...ls]))
    return c
  }

  const reorder = async (sourceId, targetId) => {
    if (sourceId === targetId) return
    const ids = leads.map((l) => l.id)
    const from = ids.indexOf(sourceId), to = ids.indexOf(targetId)
    if (from < 0 || to < 0) return
    const next = [...leads]; const [moved] = next.splice(from, 1); next.splice(to, 0, moved)
    setLeads(next.map((l, i) => ({...l, sort_order: i})))
    try { await reorderRows('leads', next.map((l) => l.id)) } catch (e) { setErr(e.message); load() }
  }

  if (loading) return <div className="adm-leads__msg"><span className="adm-spin"/> טוען לידים…</div>

  const tableMissing  = err === 'TABLE_MISSING'
  const sourcesInData = [...new Set(leads.map((l) => l.source).filter(Boolean))]

  return (
    <div className="adm-leads" dir="rtl">

      {/* ===== כותרת: סרגל כלים + פילטרים בכרטיס אחד ===== */}
      <div className="adm-leads__head">
        <div className="adm-leads__bar-row">
          <div className="adm-leads__bar-group">
            <span className="adm-leads__count"><b>{filtered.length}</b> לידים</span>
            {/* מועד הפנייה האחרונה שיש במערכת — עונה מיד על "נכנסה פנייה, האם היא כאן?" */}
            {newestAt && <span className="adm-leads__newest" title="מועד הפנייה האחרונה שנשמרה במערכת">אחרונה: {fmtDate(newestAt)} {fmtTime(newestAt)}</span>}
            <div className="adm-leads__views" role="tablist">
              {VIEWS.map((v) => { const I = VIEW_ICONS[v.id]; return (
                <button key={v.id} type="button" role="tab" aria-selected={view===v.id}
                  className={`adm-leads__view ${view===v.id?'is-active':''}`} onClick={() => setView(v.id)}>
                  <I width={15} height={15}/><span>{v.label}</span>
                </button>
              )})}
            </div>
          </div>
          <div className="adm-leads__bar-group">
            {undoStack.length > 0 && (
              <button type="button" className="adm-leads__undo-btn" onClick={undo} title="ביטול פעולה אחרונה (Ctrl+Z)">
                <IcUndo width={13} height={13}/> ביטול
              </button>
            )}
            <input className="adm-leads__search" placeholder="חיפוש לפי שם, טלפון, פרויקט…" value={query} onChange={(e) => setQuery(e.target.value)}/>
            <button type="button" className="adm-leads__btn" onClick={() => exportCsv(filtered)}><IcDownload width={14} height={14}/> ייצוא</button>
            <button type="button" className="adm-leads__btn adm-leads__btn--primary" onClick={() => setEditing(blankLead())}><IcPlus width={14} height={14}/> ליד חדש</button>
          </div>
        </div>

        <div className="adm-leads__filters">
          <div className="adm-leads__filter-row">
            <span className="adm-leads__filter-lbl">שלב</span>
            <button type="button" className={`adm-filter-pill ${stageFilter==='all'?'is-active':''}`} onClick={() => setStageFilter('all')}>הכל ({leads.length})</button>
            {STAGES.map((s) => {
              const n = leads.filter((l) => stageIdOf(l) === s.id).length
              return (
                <button key={s.id} type="button"
                  className={`adm-filter-pill ${stageFilter===s.id?'is-active':''}`}
                  style={stageFilter===s.id ? {background: s.color, color:'#fff', borderColor: s.color} : {}}
                  onClick={() => setStageFilter((cur) => cur===s.id?'all':s.id)}>
                  <span className="adm-filter-dot" style={{ background: stageFilter===s.id ? 'rgba(255,255,255,0.7)' : s.color }}/>
                  {s.label} ({n})
                </button>
              )
            })}
          </div>
          {sourcesInData.length > 1 && (
            <div className="adm-leads__filter-row">
              <span className="adm-leads__filter-lbl">מקור</span>
              <button type="button" className={`adm-filter-pill ${sourceFilter==='all'?'is-active':''}`} onClick={() => setSourceFilter('all')}>הכל</button>
              {sourcesInData.map((src) => (
                <button key={src} type="button"
                  className={`adm-filter-pill ${sourceFilter===src?'is-active':''}`}
                  style={sourceFilter===src ? {background: SOURCE_COLOR[src]||'#555', color:'#fff', borderColor:'transparent'} : {}}
                  onClick={() => setSourceFilter((c) => c===src?'all':src)}>
                  {SOURCE_LABEL[src]||src}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* בטלפון: לשוניות התצוגה מחוץ לכרטיס הכותרת, צמודות למעלה בזמן גלילה */}
      <div className="adm-leads__views adm-leads__views--pin" role="tablist" aria-label="תצוגת הלידים">
        {VIEWS.map((v) => { const I = VIEW_ICONS[v.id]; return (
          <button key={v.id} type="button" role="tab" aria-selected={view===v.id}
            className={`adm-leads__view ${view===v.id?'is-active':''}`} onClick={() => setView(v.id)}>
            <I width={15} height={15}/><span>{v.label}</span>
          </button>
        )})}
      </div>

      {/* ===== דשבורד ===== */}
      {!tableMissing && <LeadsOverview leads={leads} stageFilter={stageFilter} setStageFilter={setStageFilter}/>}

      {tableMissing && (
        <div className="adm-leads__setup">
          <strong>טבלת הלידים עדיין לא נוצרה ב-Supabase.</strong>
          <span>היכנסו ל-Supabase → SQL Editor → הריצו את סקריפט ה-SQL שסופק, ואז רעננו.</span>
        </div>
      )}
      {err && !tableMissing && (
        <div className="adm-leads__err">
          <span>{err}</span>
          <button type="button" onClick={() => { setErr(''); load(true) }} className="adm-leads__err-reload">נסה שוב ✕</button>
        </div>
      )}
      {!leads.length && !err && (
        <div className="adm-leads__empty">אין עדיין לידים. פניות מטפסי האתר יופיעו כאן אוטומטית, או הוסיפו ליד ידנית.</div>
      )}

      {/* סינון פעיל שמסתיר לידים — הסיבה הנפוצה ל"נכנסה פנייה ואני לא רואה אותה" */}
      {hiddenCount > 0 && (
        <div className="adm-leads__hidden-note" role="status">
          <span>
            מוצגים <b>{filtered.length}</b> מתוך <b>{leads.length}</b> לידים.
            <b> {hiddenCount}</b> {hiddenCount === 1 ? 'ליד מוסתר' : 'לידים מוסתרים'} כרגע בגלל סינון או חיפוש.
          </span>
          <button type="button" className="adm-leads__hidden-clear" onClick={clearFilters}>הצגת כל הלידים</button>
        </div>
      )}

      {/* ===== תצוגות ===== */}
      {!tableMissing && leads.length > 0 && (
        <>
          {view==='board' && <BoardView byStage={byStage} moveTo={moveTo} toggleContacted={toggleContacted} remove={remove} setEditing={setEditing} reviewUrl={reviewUrl}/>}
          {view==='list'  && <ListView  {...{leads:filtered, dragId, setDragId, dragOver, setDragOver, reorder, moveTo, toggleContacted, remove, setEditing}}/>}
          {view==='table' && <TableView {...{leads:filtered, moveTo, toggleContacted, remove, setEditing, quickEdit}}/>}
        </>
      )}

      {editing && <LeadEditor lead={editing} onClose={() => setEditing(null)} onAutoSave={autoSave} onCreate={createNow}/>}

      <Toast toast={toast} onClose={() => setToast(null)}/>
    </div>
  )
}

/* ============================ סקירת CRM ============================ */
/* the sources table can group by the form, the marketing channel or the campaign */
const SRC_DIMS = [
  { id: 'channel', label: 'ערוץ שיווקי', key: (l) => (l.source === 'manual' ? 'נוסף ידנית' : l.channel ? channelLabel(l.channel) : 'לפני המעקב') },
  { id: 'campaign', label: 'קמפיין', key: (l) => l.utm_campaign || (l.channel ? 'ללא קמפיין' : 'לפני המעקב') },
  { id: 'form', label: 'טופס', key: (l) => SOURCE_LABEL[l.source] || l.source || 'לא ידוע' },
]

function LeadsOverview({ leads, stageFilter, setStageFilter }) {
  const [showSources, setShowSources] = useState(false)
  const [dim, setDim] = useState('channel')
  const [showUtm, setShowUtm] = useState(false)
  const s = useMemo(() => {
    const now30 = daysAgo(30), prev60 = daysAgo(60)
    const in30 = leads.filter((l) => isAfter(l.created_at, now30)).length
    const inPrev = leads.filter((l) => isAfter(l.created_at, prev60) && !isAfter(l.created_at, now30)).length
    const total = leads.length
    const byStage = Object.fromEntries(STAGES.map((st) => [st.id, leads.filter((l) => stageIdOf(l) === st.id).length]))
    const inWork = byStage.contacted + byStage.meeting + byStage.negotiation
    const attention = leads.filter(needsAttention).length
    const won = byStage.won
    const conv = total ? won / total : 0
    // לידים חדשים ליום — 30 הימים האחרונים (אמיתי, מתוך created_at)
    const days = []
    for (let i = 29; i >= 0; i--) {
      const d0 = daysAgo(i), d1 = daysAgo(i - 1)
      days.push(leads.filter((l) => isAfter(l.created_at, d0) && !isAfter(l.created_at, d1)).length)
    }
    // איכות לפי מקור: כמות מול שיעור סגירה
    const srcMap = new Map()
    const keyOf = (SRC_DIMS.find((d) => d.id === dim) || SRC_DIMS[0]).key
    for (const l of leads) {
      const k = keyOf(l)
      const e = srcMap.get(k) || { n: 0, won: 0 }
      e.n++; if (l.status === 'won') e.won++
      srcMap.set(k, e)
    }
    const sources = [...srcMap.entries()].map(([k, v]) => ({ k, ...v, conv: v.n ? v.won / v.n : 0 })).sort((a, b) => b.n - a.n)
    return { total, in30, inPrev, byStage, inWork, attention, won, conv, days, sources }
  }, [leads, dim])

  const delta = s.inPrev ? ((s.in30 - s.inPrev) / s.inPrev) * 100 : null
  const maxDay = Math.max(1, ...s.days)

  return (
    <div className="ldov">
      {/* שורת מדדים — עם הסבר בריחוף על כל מדד */}
      <div className="ldov__kpis">
        <div className="ldov__kpi" data-tip='כל הפניות שנכנסו אי פעם מהאתר או נוספו ידנית. "פתוחים" = לידים שעדיין לא נסגרו לכאן או לכאן.' tabIndex={0}><i>סה"כ לידים</i><b>{s.total}</b><span className="ldov__hint">{s.byStage.new + s.inWork} פתוחים</span></div>
        <div className="ldov__kpi" data-tip="כמה לידים נכנסו בחודש האחרון, בהשוואה לחודש שלפניו. זה הדופק של שיווק האתר." tabIndex={0}><i>30 יום אחרונים</i><b>{s.in30}</b>
          {delta != null
            ? <span className="ldov__delta-row">
                <i className={`ldov__delta-pill ${delta >= 0 ? 'is-up' : 'is-down'}`}>{delta >= 0 ? '↑' : '↓'}{Math.abs(delta).toFixed(0)}%</i>
                <span className="ldov__hint">מול תקופה קודמת</span>
              </span>
            : <span className="ldov__hint">אין עדיין השוואה</span>}
        </div>
        <div className="ldov__kpi" data-tip='לידים שעדיין בשלב "ליד חדש", אף אחד עוד לא יצר איתם קשר.' tabIndex={0}><i>חדשים — טרם טופלו</i><b>{s.byStage.new}</b><span className="ldov__hint">בשלב "ליד חדש"</span></div>
        <div className="ldov__kpi" data-tip="לידים באמצע התהליך: נוצר קשר, נקבעה פגישה או מתנהל משא ומתן." tabIndex={0}><i>בטיפול</i><b>{s.inWork}</b><span className="ldov__hint">קשר · פגישה · מו"מ</span></div>
        <div className={`ldov__kpi${s.attention ? ' ldov__kpi--warn' : ''}`} data-tip="לידים חדשים שמחכים מעל 3 ימים בלי מענה. ליד שחוזרים אליו מהר נסגר בסיכוי גבוה יותר." tabIndex={0}><i>דורשים טיפול</i><b>{s.attention}</b><span className="ldov__hint">מעל {ATTN_DAYS} ימים ללא מענה</span></div>
        <div className="ldov__kpi" data-tip="כמה לידים הפכו לעסקה, ואיזה אחוז מכלל הלידים זה מהווה (שיעור הסגירה)." tabIndex={0}><i>נסגרו בהצלחה</i><b>{s.won}</b><span className="ldov__hint">{(s.conv * 100).toFixed(0)}% שיעור סגירה</span></div>
      </div>

      {/* פס התפלגות — תמונת מצב של תמהיל השלבים במבט אחד */}
      {s.total > 0 && (
        <div className="ldov__dist" aria-hidden="true">
          {STAGES.map((st) => {
            const n = s.byStage[st.id]
            if (!n) return null
            return <span key={st.id} className="ldov__dist-seg" style={{ width: `${(n / s.total) * 100}%`, background: st.color }} title={`${st.label}: ${n}`}/>
          })}
        </div>
      )}

      {/* Pipeline אינטראקטיבי — לחיצה מסננת את הרשימה */}
      <div className="ldov__pipe" role="tablist" aria-label="Pipeline — סינון לפי שלב">
        {STAGES.map((st) => {
          const n = s.byStage[st.id]
          const pct = s.total ? Math.round((n / s.total) * 100) : 0
          return (
            <button key={st.id} type="button" role="tab" aria-selected={stageFilter === st.id}
              className={`ldov__stage${stageFilter === st.id ? ' is-on' : ''}`}
              style={{ '--c': st.color }}
              onClick={() => setStageFilter((c) => (c === st.id ? 'all' : st.id))}
              title={`${st.label}: ${n} לידים (${pct}%)`}>
              <span className="ldov__stage-num">{n}</span>
              <span className="ldov__stage-lbl">{st.label}</span>
              <span className="ldov__stage-pct">{pct}%</span>
              <span className="ldov__stage-bar"><i style={{ width: `${s.total ? (n / Math.max(1, ...STAGES.map((x) => s.byStage[x.id]))) * 100 : 0}%` }} /></span>
            </button>
          )
        })}
      </div>

      {/* מגמת 30 יום + ניתוח מקורות */}
      <div className="ldov__foot">
        <div className="ldov__trend" title="לידים חדשים ליום — 30 הימים האחרונים">
          <span className="ldov__trend-lbl">{s.in30 === 1 ? 'ליד אחד' : `${s.in30} לידים`} · 30 יום</span>
          <div className="ldov__trend-bars">
            {s.days.map((n, i) => <span key={i} style={{ height: `${Math.max(6, (n / maxDay) * 100)}%` }} className={n ? '' : 'is-zero'} title={`${n} לידים`} />)}
          </div>
        </div>
        <button type="button" className="ldov__src-toggle" onClick={() => setShowSources((v) => !v)}>
          ניתוח מקורות {showSources ? '▴' : '▾'}
        </button>
        <button type="button" className="ldov__src-toggle" onClick={() => setShowUtm((v) => !v)}>
          קישורי מעקב (UTM) {showUtm ? '▴' : '▾'}
        </button>
      </div>
      {showUtm && <UtmLinks/>}
      {showSources && (
        <div className="ldov__dims" role="tablist" aria-label="קיבוץ המקורות">
          {SRC_DIMS.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={dim === d.id}
              className={`adm-filter-pill ${dim === d.id ? 'is-active' : ''}`} onClick={() => setDim(d.id)}>לפי {d.label}</button>
          ))}
        </div>
      )}
      {showSources && (
        <table className="ldov__src">
          <thead><tr><th>מקור</th><th>לידים</th><th>נתח</th><th>נסגרו</th><th>שיעור סגירה</th></tr></thead>
          <tbody>
            {s.sources.map((r) => {
              const quality = r.won > 0 && r.conv > s.conv * 1.3
              return (
                <tr key={r.k}>
                  <td className="ldov__src-name">{r.k}</td>
                  <td>{r.n}</td>
                  <td>{s.total ? Math.round((r.n / s.total) * 100) : 0}%</td>
                  <td>{r.won}</td>
                  <td className={quality ? 'is-quality' : ''}>{(r.conv * 100).toFixed(0)}%{quality ? ' ★' : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

/* ============================ קארד ליד (board) ============================ */
function LeadCard({ lead, onStage, onContacted, onRemove, onEdit, cardDrag, reviewUrl }) {
  const st     = stageOf(stageIdOf(lead))
  const proj   = extractProject(lead.project)
  const digits = String(lead.phone||'').replace(/\D/g,'')
  const wa     = waLink(lead.phone)

  // מציגים תמיד גם את נושא הפנייה (מנטורינג/יזמות/תיווך...) כשנשמר —
  // כדי שכל פרטי הליד ייראו כבר בכרטיס, בלי לפתוח עריכה
  const sourceTxt = lead.source === 'project' && proj ? proj
    : lead.source === 'home'    ? (proj ? `דף הבית · ${proj}` : 'דף הבית')
    : lead.source === 'contact' ? (proj ? `טופס קשר · ${proj}` : 'טופס קשר')
    : proj || null

  return (
    <article
      className={`adm-lead${cardDrag ? ' adm-lead--drag' : ''}`}
      draggable={!!cardDrag}
      onDragStart={cardDrag?.start}
      onDragEnd={cardDrag?.end}
      style={{ '--stage-c': st.color }}>
      <div className="adm-lead__body">
        <div className="adm-lead__top">
          <div className="adm-lead__avatar">{initials(lead.name)}</div>
          <div className="adm-lead__meta">
            <button draggable="false" type="button" className="adm-lead__name" onClick={() => onEdit(lead)}>
              {lead.name || 'ללא שם'}
              {/* פנייה מהיממה האחרונה — כדי שלא תתערבב בין הישנות */}
              {isFresh(lead) && <span className="adm-lead__fresh">חדש</span>}
            </button>
            {sourceTxt && (
              <span className="adm-lead__sub">
                {lead.source === 'project' ? <IcPin width={9} height={9}/> : null}
                {sourceTxt}
              </span>
            )}
            {lead.channel && (
              <span className="adm-lead__chan" style={{ '--c': channelColor(lead.channel) }}
                title={['הגיע מ: ' + channelLabel(lead.channel), lead.utm_campaign && 'קמפיין: ' + lead.utm_campaign, lead.device].filter(Boolean).join(' · ')}>
                {channelLabel(lead.channel)}{lead.utm_campaign ? ` · ${lead.utm_campaign}` : ''}
              </span>
            )}
          </div>
          <div className="adm-lead__top-end">
            <span className="adm-lead__date" title={fmtTime(lead.created_at)}>{fmtDate(lead.created_at)}</span>
          </div>
        </div>

        {needsAttention(lead) && <span className="adm-lead__attn">ממתין {waitingDays(lead)} ימים ללא מענה</span>}

        {lead.message && <p className="adm-lead__msg">{lead.message}</p>}

        {/* עסקה שנסגרה היא הרגע לבקש ביקורת, ולכן הכפתור מופיע בדיוק כאן
            ורק בשלב הזה. ההודעה כבר מנוסחת לפי סוג הפנייה, עם הקישור. */}
        {stageIdOf(lead) === 'won' && reviewUrl && reviewWaLink(lead, reviewUrl) && (
          <a
            href={reviewWaLink(lead, reviewUrl)}
            target="_blank"
            rel="noopener noreferrer"
            draggable="false"
            className="adm-lead__review"
            title="שליחת בקשת ביקורת בוואטסאפ"
          >
            <IcWA width={13} height={13}/> בקשת ביקורת
          </a>
        )}

        <div className="adm-lead__foot">
          <div className="adm-lead__foot-contacts">
            {lead.phone && <a href={`tel:${digits}`} draggable="false" className="adm-ic-btn" title={lead.phone}><IcPhone width={12} height={12}/></a>}
            {wa && <a href={wa} draggable="false" target="_blank" rel="noopener noreferrer" className="adm-ic-btn adm-ic-btn--wa" title="וואטסאפ"><IcWA width={13} height={13}/></a>}
            {lead.email && <a href={`mailto:${lead.email}`} draggable="false" className="adm-ic-btn" title={lead.email}><IcMail width={12} height={12}/></a>}
          </div>
          <div className="adm-lead__foot-actions">
            <label draggable="false" className="adm-lead__contacted" title="נוצר קשר">
              <input draggable="false" type="checkbox" checked={!!lead.contacted} onChange={() => onContacted(lead)}/>
              <span>קשר</span>
            </label>
            <StageMenu stageId={lead.status || 'new'} onChange={(sid) => onStage(lead.id, sid)}/>
            <button draggable="false" type="button" className="adm-ic-btn" onClick={() => onEdit(lead)} title="עריכה"><IcEdit width={12} height={12}/></button>
            <button draggable="false" type="button" className="adm-ic-btn adm-ic-btn--del" onClick={() => onRemove(lead)} title="מחיקה"><IcTrash width={12} height={12}/></button>
          </div>
        </div>
      </div>
    </article>
  )
}

/* ============================ תצוגת קוביות ============================ */
function BoardView({ byStage, moveTo, toggleContacted, remove, setEditing, reviewUrl }) {
  const [dragId,        setDragId]        = useState(null)
  const [dragOverStage, setDragOverStage] = useState(null)

  function handleDragStart(e, lead) {
    e.dataTransfer.setData('text/plain', String(lead.id))
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setDragImage(e.currentTarget, e.currentTarget.offsetWidth / 2, 24)
    setDragId(lead.id)
  }
  function handleDragEnd() { setDragId(null); setDragOverStage(null) }
  function handleDrop(e, stageId) {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain')
    if (id) moveTo(id, stageId)
    setDragId(null); setDragOverStage(null)
  }
  function handleDragOver(e, stageId)  { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverStage(stageId) }
  function handleDragLeave(e)          { if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return; setDragOverStage(null) }

  /* "לא רלוונטי" מקופלת כברירת מחדל: פס צר עם המונה, שעדיין מקבל גרירה.
     לידים שנסגרו בלי עסקה לא צריכים עמודה מלאה כל יום, אבל חייבים מקום
     לגרור אליו ודרך לחזור אליהם. לחיצה פותחת, והבחירה נזכרת בדפדפן. */
  const [lostOpen, setLostOpen] = useState(() => { try { return localStorage.getItem('kc_leads_lost_open') === '1' } catch { return false } })
  const toggleLost = () => setLostOpen((v) => { const n = !v; try { localStorage.setItem('kc_leads_lost_open', n ? '1' : '0') } catch { /* noop */ } return n })

  return (
    <div className="adm-leads__board">
      {STAGES.map((stage) => {
        const items = byStage(stage.id)
        const collapsed = stage.id === 'lost' && !lostOpen
        if (collapsed) {
          return (
            <section key={stage.id} className={`adm-stage adm-stage--collapsed${dragOverStage===stage.id?' adm-stage--over':''}`}
              onDragOver={(e) => handleDragOver(e, stage.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, stage.id)}>
              <button type="button" className="adm-stage__rail" style={{ '--stage': stage.color }} onClick={toggleLost}
                aria-expanded="false" title={`פתיחת "${stage.label}" (${items.length})`}>
                <span className="adm-stage__dot"/>
                <span className="adm-stage__count">{items.length}</span>
                <span className="adm-stage__rail-lbl">{stage.label}</span>
              </button>
            </section>
          )
        }
        return (
          <section key={stage.id} className={`adm-stage${dragOverStage===stage.id?' adm-stage--over':''}`}
            onDragOver={(e) => handleDragOver(e, stage.id)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, stage.id)}>
            <header className="adm-stage__head" style={{ '--stage': stage.color }}>
              <span className="adm-stage__dot"/>
              <h3>{stage.label}</h3>
              <span className="adm-stage__count">{items.length}</span>
              {stage.id === 'lost' && (
                <button type="button" className="adm-stage__fold" onClick={toggleLost} aria-expanded="true" title="קיפול העמודה">⟩</button>
              )}
            </header>
            <div className={`adm-stage__list${dragOverStage===stage.id?' adm-stage__list--over':''}`}>
              {items.map((lead) => (
                <div key={lead.id} className={dragId===lead.id?'adm-card-ghost':''}>
                  <LeadCard lead={lead} reviewUrl={reviewUrl}
                    onStage={moveTo} onContacted={toggleContacted} onRemove={remove} onEdit={setEditing}
                    cardDrag={{ start: (e) => handleDragStart(e, lead), end: handleDragEnd }}
                  />
                </div>
              ))}
              {!items.length && <div className="adm-stage__empty">גרור לכאן ליד</div>}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/* ============================ תצוגת רשימה ============================ */
function ListView({ leads, dragId, setDragId, dragOver, setDragOver, reorder, moveTo, toggleContacted, remove, setEditing }) {
  return (
    <div className="adm-list">
      {leads.map((lead) => {
        const st = stageOf(stageIdOf(lead))
        const proj = extractProject(lead.project)
        const wa   = waLink(lead.phone)
        return (
          <div key={lead.id}
            className={`adm-list__row ${dragId===lead.id?'is-dragging':''} ${dragOver===lead.id?'is-over':''}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(lead.id) }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(null) }}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) reorder(id, lead.id); setDragId(null); setDragOver(null) }}>

            <span className="adm-list__grip" title="גרור לשינוי סדר" draggable="true"
              onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(lead.id)); e.dataTransfer.effectAllowed = 'move'; setDragId(lead.id) }}
              onDragEnd={() => { setDragId(null); setDragOver(null) }}><IcGrip width={10} height={12} style={{ pointerEvents: 'none' }}/></span>

            <span className="adm-list__stage-pill" style={{ background: st.color }} title={st.label}/>

            <div className="adm-list__name-cell">
              {/* בתצוגת רשימה אין מקום לגוף ההודעה, ולכן הוא זמין בריחוף על השם */}
              <button type="button" className="adm-list__name" onClick={() => setEditing(lead)} title={lead.message || undefined}>{lead.name||'ללא שם'}</button>
              {needsAttention(lead) && <span className="adm-lead__attn">ממתין {waitingDays(lead)} ימים</span>}
            </div>

            <div className="adm-list__contacts">
              {lead.phone && (
                <span className="adm-list__phone-line">
                  <a href={`tel:${lead.phone}`} dir="ltr" title="התקשר"><IcPhone width={13} height={13}/> {lead.phone}</a>
                  {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="adm-list__wa" title="וואטסאפ"><IcWA width={13} height={13}/></a>}
                </span>
              )}
              {lead.email && <a href={`mailto:${lead.email}`} dir="ltr" className="adm-list__email" title={lead.email}><IcMail width={13} height={13}/> {lead.email}</a>}
            </div>

            <span className="adm-list__project">{proj||'—'}</span>

            <label className="adm-list__contacted" title="נוצר קשר">
              <input type="checkbox" checked={!!lead.contacted} onChange={() => toggleContacted(lead)}/>
            </label>

            <StageMenu stageId={lead.status || 'new'} onChange={(sid) => moveTo(lead.id, sid)}/>

            <span className="adm-lead__source-badge" style={{ background: SOURCE_COLOR[lead.source]||'#888' }}>
              {SOURCE_LABEL[lead.source]||lead.source||'—'}
            </span>

            <span className="adm-list__date">{fmtDate(lead.created_at)}</span>

            <div className="adm-list__acts">
              <button type="button" className="adm-lead__act" onClick={() => setEditing(lead)} title="עריכה"><IcEdit width={13} height={13}/></button>
              <button type="button" className="adm-lead__act adm-lead__act--del" onClick={() => remove(lead)} title="מחיקה"><IcTrash width={13} height={13}/></button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ============================ תצוגת טבלה ============================ */
function TableView({ leads, moveTo, toggleContacted, remove, setEditing, quickEdit }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>שם</th><th>טלפון</th><th>אימייל</th><th>פרויקט</th>
            <th>שלב</th><th>קשר</th><th>מקור</th><th>תאריך</th><th></th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const st   = stageOf(stageIdOf(lead))
            const proj = extractProject(lead.project)
            const wa   = waLink(lead.phone)
            return (
              <tr key={lead.id}>
                {/* גוף ההודעה זמין בריחוף — אין לו עמודה בטבלה */}
                <td title={lead.message || undefined}>
                  <EditableCell value={lead.name} placeholder="ללא שם"
                    onSave={(v) => quickEdit(lead.id, { name: v })}/>
                </td>
                <td dir="ltr">
                  {lead.phone
                    ? <span className="adm-table__contact-cell">
                        <a href={`tel:${lead.phone}`}>{lead.phone}</a>
                        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" title="וואטסאפ" className="adm-table__wa"><IcWA width={15} height={15}/></a>}
                      </span>
                    : <EditableCell value={lead.phone} placeholder="—" dir="ltr" onSave={(v) => quickEdit(lead.id, { phone: v })}/>}
                </td>
                <td dir="ltr">
                  {lead.email
                    ? <a href={`mailto:${lead.email}`}>{lead.email}</a>
                    : <EditableCell value={lead.email} placeholder="—" dir="ltr" onSave={(v) => quickEdit(lead.id, { email: v })}/>}
                </td>
                <td>
                  <EditableCell value={proj} placeholder="—" onSave={(v) => quickEdit(lead.id, { project: v })}/>
                </td>
                <td>
                  <StageMenu stageId={lead.status || 'new'} onChange={(sid) => moveTo(lead.id, sid)}/>
                </td>
                <td style={{ textAlign:'center' }}>
                  <label className="adm-lead__contacted adm-lead__contacted--table" title="נוצר קשר">
                    <input type="checkbox" checked={!!lead.contacted} onChange={() => toggleContacted(lead)}/>
                    <span>{lead.contacted ? 'כן' : 'לא'}</span>
                  </label>
                </td>
                <td>
                  <span className="adm-lead__source-badge" style={{ background: SOURCE_COLOR[lead.source]||'#888' }}>
                    {SOURCE_LABEL[lead.source]||lead.source||'—'}
                  </span>
                </td>
                <td>{fmtDate(lead.created_at)}</td>
                <td>
                  <div className="adm-list__acts">
                    <button type="button" className="adm-lead__act" onClick={() => setEditing(lead)} title="עריכה"><IcEdit width={13} height={13}/></button>
                    <button type="button" className="adm-lead__act adm-lead__act--del" onClick={() => remove(lead)} title="מחיקה"><IcTrash width={13} height={13}/></button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ============================ פאנל עריכה ============================ */
function LeadEditor({ lead, onClose, onAutoSave, onCreate }) {
  const [f,      setF]      = useState(lead)
  const [status, setStatus] = useState('saved')
  const timer = useRef()
  const fRef  = useRef(f)
  fRef.current = f

  const persist = useCallback(async () => {
    const data = fRef.current
    const hasContent = (data.name||'').trim()||(data.phone||'').trim()||(data.email||'').trim()
    setStatus('saving')
    try {
      if (!data.id) {
        if (!hasContent) { setStatus('saved'); return }
        const created = await onCreate(data)
        setF((p) => ({...p, id:created.id, created_at:created.created_at}))
      } else { await onAutoSave(data) }
      setStatus('saved')
    } catch (e) { console.error(e); setStatus('error') }
  }, [onAutoSave, onCreate])

  const schedule = useCallback(() => { setStatus('dirty'); clearTimeout(timer.current); timer.current = setTimeout(persist, 700) }, [persist])
  const set = (k) => (e) => { const val = e.target.type==='checkbox'?e.target.checked:e.target.value; setF((p) => ({...p,[k]:val})); schedule() }
  const close = async () => { clearTimeout(timer.current); if (status!=='saved'&&status!=='saving') await persist(); onClose() }
  useEffect(() => () => clearTimeout(timer.current), [])

  const st     = stageOf(f.status)
  const proj   = extractProject(f.project)
  const pUrl   = projectUrl(f.project)
  /* מסלול הגלישה שנשמר אוטומטית בהערות (מ-visitTrail) — מוצג כציר דרך קריא */
  const journey = useMemo(() => {
    const m = /מסע באתר:\s*([^\n]+)/.exec(f.notes || '')
    return m ? m[1].split('←').map((x) => x.trim()).filter(Boolean) : null
  }, [f.notes])
  const digits = String(f.phone||'').replace(/\D/g,'')
  const wa     = waLink(f.phone)
  const STATUS_TXT = { saved: 'נשמר', dirty: 'לא שמור', saving: 'שומר…', error: 'שגיאת שמירה' }

  return (
    <div className="adm-leads__modal" onClick={close}>
      <div className="adm-leads__panel" dir="rtl" onClick={(e) => e.stopPropagation()}>

        <header className="adm-leads__panel-head" style={{ '--stage': st.color }}>
          <span className="adm-leads__panel-dot"/>
          <div className="adm-leads__panel-titles">
            <input className="adm-leads__panel-name" placeholder="שם הליד" value={f.name||''} onChange={set('name')}/>
            <span className={`adm-leads__panel-status adm-leads__panel-status--${status}`}>{STATUS_TXT[status]}</span>
          </div>
          <button type="button" className="adm-leads__panel-close" onClick={close} aria-label="סגירה">✕</button>
        </header>

        <div className="adm-pipeline">
          {STAGES.map((s) => (
            <button key={s.id} type="button"
              className={`adm-pipeline__step ${f.status===s.id?'is-active':''}`}
              style={{ '--c': s.color }}
              onClick={() => { setF((p) => ({...p, status:s.id})); schedule() }}
              title={s.label}>
              <span className="adm-pipeline__dot"/>
              <span className="adm-pipeline__lbl">{s.label}</span>
            </button>
          ))}
        </div>

        <div className="adm-leads__panel-body">
          {(f.phone||f.email) && (
            <div className="adm-panel__quick">
              {f.phone && <a href={`tel:${digits}`} className="adm-quick-btn adm-quick-btn--call"><IcPhone width={14} height={14}/> {f.phone}</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="adm-quick-btn adm-quick-btn--wa"><IcWA width={15} height={15}/> וואטסאפ</a>}
              {f.email && <a href={`mailto:${f.email}`} className="adm-quick-btn adm-quick-btn--mail" title={f.email}><IcMail width={14} height={14}/> <span className="adm-quick-btn__t" dir="ltr">{f.email}</span></a>}
              {pUrl && <a href={pUrl} target="_blank" rel="noopener noreferrer" className="adm-quick-btn adm-quick-btn--proj"><IcBuilding width={14} height={14}/> עמוד הפרויקט</a>}
            </div>
          )}

          <div className="adm-panel__sec-title">פרטי קשר</div>
          <div className="adm-leads__grid">
            <label>טלפון<input dir="ltr" value={f.phone||''} onChange={set('phone')}/></label>
            <label>אימייל<input dir="ltr" value={f.email||''} onChange={set('email')}/></label>
            <label>פרויקט<input value={proj} onChange={(e) => { setF((p) => ({...p, project:e.target.value})); schedule() }}/></label>
            <label>מקור
              <select value={f.source||'manual'} onChange={set('source')}>
                {Object.entries(SOURCE_LABEL).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="adm-leads__chk"><input type="checkbox" checked={!!f.contacted} onChange={set('contacted')}/> נוצר קשר</label>
            {f.created_at && <label>תאריך פנייה<span className="adm-leads__static">{fmtDate(f.created_at)} {fmtTime(f.created_at)}</span></label>}
          </div>

          <div className="adm-panel__sec-title">הפנייה והערות</div>
          <label className="adm-leads__field-wide">הודעת הפונה<textarea rows={3} value={f.message||''} onChange={set('message')}/></label>

          {journey && journey.length > 0 && (
            <div className="adm-journey">
              <span className="adm-journey__lbl">מסלול הגלישה באתר לפני הפנייה</span>
              <div className="adm-journey__path">
                {journey.map((p, i) => (
                  <span key={i} className="adm-journey__step">
                    {p}
                    {i < journey.length - 1 && <span className="adm-journey__sep" aria-hidden="true">◄</span>}
                  </span>
                ))}
              </div>
            </div>
          )}

          {f.channel && (
            <div className="adm-attr">
              <span className="adm-attr__lbl">מאיפה הגיע</span>
              <dl className="adm-attr__grid">
                <dt>ערוץ</dt><dd><i style={{ background: channelColor(f.channel) }}/>{channelLabel(f.channel)}</dd>
                {f.utm_campaign && <><dt>קמפיין</dt><dd dir="ltr">{f.utm_campaign}</dd></>}
                {f.utm_content && <><dt>גרסת מודעה</dt><dd dir="ltr">{f.utm_content}</dd></>}
                {(f.utm_source || f.utm_medium) && <><dt>UTM</dt><dd dir="ltr">{[f.utm_source, f.utm_medium].filter(Boolean).join(' / ')}</dd></>}
                {f.utm_term && <><dt>מילת חיפוש</dt><dd>{f.utm_term}</dd></>}
                {f.referrer && <><dt>אתר מפנה</dt><dd dir="ltr">{f.referrer}</dd></>}
                {f.landing_page && <><dt>עמוד נחיתה</dt><dd dir="ltr">{f.landing_page}</dd></>}
                {f.lead_page && <><dt>נשלח מעמוד</dt><dd dir="ltr">{f.lead_page}</dd></>}
                {f.first_channel && f.first_channel !== f.channel && <><dt>ביקור ראשון</dt><dd>{channelLabel(f.first_channel)}</dd></>}
                {f.device && <><dt>מכשיר</dt><dd>{f.device}</dd></>}
              </dl>
            </div>
          )}

          <label className="adm-leads__field-wide">הערות פנימיות<textarea rows={3} value={f.notes||''} onChange={set('notes')}/></label>
        </div>

        <footer className="adm-leads__panel-foot">
          <span className="adm-leads__panel-hint">השינויים נשמרים אוטומטית</span>
          <button type="button" className="adm-leads__btn adm-leads__btn--primary" onClick={close}>סיום</button>
        </footer>
      </div>
    </div>
  )
}
