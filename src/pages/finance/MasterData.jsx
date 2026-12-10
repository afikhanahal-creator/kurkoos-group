import { useMemo, useState } from 'react'
import { openIds } from './links.js'
import DateField from './DateField.jsx'
import { useFinance } from './FinanceApp.jsx'
import { useResizableColumns } from './columns.js'
import * as api from './api.js'
import { ENTITIES, SUPPLIER_STATUS, toRow, validate } from './entities.js'
import { PROJECT_STATUS, date, money, nameOf, seriesColor, toCsv } from './format.js'
import { entityStats } from './stats.js'
import { saveBlob } from './zip.js'
import { Empty, Icon, Modal, PageHead, Pill, Toggle } from './ui.jsx'
import Select from './Select.jsx'
import CategoryTidy from './CategoryTidy.jsx'
import SupplierTidy from './SupplierTidy.jsx'
import { HEB_LETTERS, LATIN, SORTS, letterOf, sortSuppliers } from './supplierTidy.js'
import { TipRows, categoryColor, useTip } from './execKit.jsx'

/* One input for a master-data field. Exported for the overview page's edit form. */
export function FieldInput({ f, value, onChange, refs, selfId, error }) {
  const id = `fin-f-${f.key}`
  const common = { id, 'aria-invalid': !!error, 'aria-describedby': error || f.hint ? `${id}-h` : undefined }
  let input
  if (f.type === 'textarea') input = <textarea {...common} rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
  else if (f.type === 'select') input = (
    <Select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">—</option>
      {f.options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </Select>
  )
  else if (f.type === 'ref') {
    const list = (refs[f.ref] || []).filter((r) => !f.self || r.id !== selfId)
    input = (
      <Select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {list.map((r) => <option key={r.id} value={f.by === 'name' ? r.name : r.id}>{r.name}{r.code ? ` (${r.code})` : ''}</option>)}
      </Select>
    )
  } else if (f.type === 'multi') {
    const v = value || []
    input = (
      <div className="fin-chips" role="group" aria-label={f.label}>
        {(refs[f.ref] || []).map((r) => (
          <label key={r.id} className={`fin-chip ${v.includes(r.id) ? 'is-on' : ''}`}><input type="checkbox" checked={v.includes(r.id)} onChange={(e) => onChange(e.target.checked ? [...v, r.id] : v.filter((x) => x !== r.id))} />{r.name}</label>
        ))}
      </div>
    )
  } else if (f.type === 'toggle') input = <Toggle checked={!!value} onChange={onChange} label={f.label} />
  else if (f.type === 'date') input = <DateField id={common.id} value={value || ''} onChange={onChange} invalid={!!error} />
  else if (f.type === 'tags') input = <input {...common} value={Array.isArray(value) ? value.join(', ') : value ?? ''} onChange={(e) => onChange(e.target.value)} />
  else input = <input {...common} type={f.type === 'id' ? 'text' : f.type === 'url' ? 'text' : f.type} inputMode={f.type === 'id' ? 'numeric' : f.type === 'number' ? 'decimal' : undefined} dir={f.ltr || ['id', 'email', 'url', 'tel'].includes(f.type) ? 'ltr' : undefined} value={value ?? ''} onChange={(e) => onChange(e.target.value)} min={f.min} max={f.max} step={f.type === 'number' ? 'any' : undefined} />
  return (
    <div className={`fin-field ${f.wide || f.type === 'multi' ? 'fin-field--wide' : ''} ${error ? 'fin-field--error' : ''} ${f.type === 'toggle' ? 'fin-field--row' : ''}`}>
      <label className="fin-field__label" htmlFor={f.type === 'multi' || f.type === 'toggle' ? undefined : id}>{f.label}{f.required && <span className="fin-req" aria-label="שדה חובה">*</span>}</label>
      {input}
      {(error || f.hint) && <span id={`${id}-h`} className={`fin-field__hint ${error ? 'fin-field__hint--error' : ''}`}>{error || f.hint}</span>}
    </div>
  )
}

/* create / edit, with validation and the duplicate check before saving */
export function EntityForm({ kind, initial, onClose, onSaved }) {
  const def = ENTITIES[kind]
  const ctx = useFinance()
  const refs = { businesses: ctx.businesses, projects: ctx.projects, categories: ctx.categories, suppliers: ctx.suppliers }
  const all = ctx[kind === 'businesses' ? 'businesses' : kind]
  const [form, setForm] = useState(() => ({ ...def.blank, ...initial }))
  const [errs, setErrs] = useState({})
  const [dups, setDups] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (v) => { setForm((x) => ({ ...x, [k]: v })); setErrs((e) => ({ ...e, [k]: undefined })); setDups(null) }

  const save = async (e, force = false) => {
    e?.preventDefault()
    const row = toRow(def, form)
    const v = validate(def, row)
    setErrs(v)
    if (Object.keys(v).length) { setErr('יש שדות לתיקון'); return }
    const d = def.duplicates(row, all || [])
    const hard = d.filter((x) => x.why.some((w) => /ח\.פ|מספר עוסק|קוד/.test(w)))
    if (hard.length) { setDups(hard); setErr('כבר קיים רישום עם אותו מספר מזהה. אי אפשר ליצור כפילות.'); return }
    if (d.length && !force) { setDups(d); setErr(''); return }
    setBusy(true); setErr('')
    try {
      const saved = await api.saveRow(def.table, row)
      onSaved?.(saved)
    } catch (e2) {
      setErr(/unique|duplicate/i.test(e2.message) ? 'כבר קיים רישום כזה (שם או מספר מזהה)' : /PROJECT_COMPANY/.test(e2.message) ? 'הפרויקט שייך לחברה אחרת' : e2.message)
    } finally { setBusy(false) }
  }

  return (
    <Modal title={form.id ? `עריכת ${form.name || def.one}` : def.add} onClose={onClose} wide footer={<>
      <button type="submit" form="fin-entity-form" className="fin-btn fin-btn--primary" disabled={busy}>{busy ? 'שומר…' : form.id ? 'שמירת שינויים' : def.add}</button>
      {dups && !dups.some((x) => x.why.some((w) => /ח\.פ|מספר עוסק|קוד/.test(w))) && <button type="button" className="fin-btn" onClick={(e) => save(e, true)} disabled={busy}>זה {def.one} אחר, לשמור</button>}
      <button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>ביטול</button>
    </>}>
      <form id="fin-entity-form" className="fin-form__grid" onSubmit={save} noValidate>
        {def.fields.map((f) => <FieldInput key={f.key} f={f} value={form[f.key]} onChange={set(f.key)} refs={refs} selfId={form.id} error={errs[f.key]} />)}
      </form>
      {dups && (
        <div className="fin-callout fin-callout--warn" role="alert">
          <strong>נמצאו רישומים דומים</strong>
          <ul>{dups.map(({ row, why }) => <li key={row.id}>{row.name} <span className="fin-muted">({why.join(', ')})</span></li>)}</ul>
        </div>
      )}
      {err && <p className="fin-error" role="alert">{err}</p>}
    </Modal>
  )
}

/* CSV import: headers in Hebrew (the field labels) or English (the keys). Every row is validated and checked for duplicates. */
function ImportDialog({ kind, onClose, onDone }) {
  const def = ENTITIES[kind]
  const ctx = useFinance()
  const all = ctx[kind === 'businesses' ? 'businesses' : kind] || []
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const parse = async (file) => {
    const text = (await file.text()).replace(/^﻿/, '')
    const lines = []; let cur = ['']; let q = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (q) { if (ch === '"' && text[i + 1] === '"') { cur[cur.length - 1] += '"'; i++ } else if (ch === '"') q = false; else cur[cur.length - 1] += ch }
      else if (ch === '"') q = true
      else if (ch === ',') cur.push('')
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; lines.push(cur); cur = [''] }
      else cur[cur.length - 1] += ch
    }
    if (cur.some(Boolean)) lines.push(cur)
    const [head, ...body] = lines.filter((l) => l.some((c) => c.trim()))
    const map = head.map((h) => def.fields.find((f) => f.label === h.trim() || f.key === h.trim())?.key || null)
    const seen = []
    setRows(body.map((cells) => {
      const form = { ...def.blank }
      map.forEach((k, i) => { if (k) form[k] = cells[i]?.trim() })
      const row = toRow(def, form)
      const errs = validate(def, row)
      const dup = def.duplicates(row, [...all, ...seen])
      seen.push({ ...row, id: `new-${seen.length}` })
      return { row, errs, dup }
    }))
  }
  const ok = (rows || []).filter((r) => !Object.keys(r.errs).length && !r.dup.length)
  const run = async () => {
    setBusy(true)
    let n = 0
    for (const r of ok) { try { await api.saveRow(def.table, r.row); n++ } catch { /* reported below */ } }
    setBusy(false); setMsg(`נוספו ${n} מתוך ${ok.length}`); onDone()
  }
  return (
    <Modal title={`ייבוא ${def.title}`} onClose={onClose} wide footer={<><button type="button" className="fin-btn fin-btn--primary" disabled={!ok.length || busy} onClick={run}>{busy ? 'מייבא…' : `ייבוא ${ok.length} שורות`}</button><button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>סגירה</button></>}>
      <p className="fin-muted">קובץ CSV. שורת הכותרת בעברית (כמו בטופס) או באנגלית. שורות עם שגיאה או כפילות מסומנות ולא ייובאו.</p>
      <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files[0] && parse(e.target.files[0])} aria-label="קובץ CSV" />
      {rows && (
        <div className="fin-table-wrap fin-table-wrap--flat fin-import">
          <table className="fin-table fin-table--plain">
            <thead><tr><th>שם</th><th>מצב</th></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{r.row.name || '—'}</td><td>{Object.keys(r.errs).length ? <Pill tone="bad">{Object.entries(r.errs).map(([k, v]) => `${def.fields.find((f) => f.key === k)?.label}: ${v}`).join(', ')}</Pill> : r.dup.length ? <Pill tone="warn">כפילות של {r.dup[0].row.name}</Pill> : <Pill tone="ok">מוכן</Pill>}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {msg && <p className="fin-note" role="status">{msg}</p>}
    </Modal>
  )
}

export default function MasterData({ kind }) {
  const def = ENTITIES[kind]
  const ctx = useFinance()
  const { can, go, reload, documents, allocations, businesses, categories, projects } = ctx
  const list = ctx[kind === 'businesses' ? 'businesses' : kind] || []
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState({})
  const [showArchived, setShowArchived] = useState(false)
  const [edit, setEdit] = useState(null)
  const [importing, setImporting] = useState(false)
  const [sort, setSortRaw] = useState({ key: 'total', dir: -1 })
  // suppliers: the order is one of SORTS (kept on this device), and a letter of the alphabet narrows the list
  const isSup = kind === 'suppliers'
  const [supSort, setSupSortRaw] = useState(() => { try { const v = localStorage.getItem('fin-sup-sort'); return SORTS[v] ? v : 'total-desc' } catch { return 'total-desc' } })
  const setSupSort = (v) => { setSupSortRaw(v); try { localStorage.setItem('fin-sup-sort', v) } catch { /* a preference only */ } }
  const [letter, setLetter] = useState('')
  const setSort = (fn) => { if (!isSup) return setSortRaw(fn); const cur = { key: supSort.split('-')[0], dir: supSort.endsWith('asc') ? 1 : -1 }; const next = typeof fn === 'function' ? fn(cur) : fn; setSupSort(`${next.key}-${next.dir === 1 ? 'asc' : 'desc'}`) }
  const sortNow = isSup ? { key: supSort.split('-')[0], dir: supSort.endsWith('asc') ? 1 : -1 } : sort
  const colsRef = useResizableColumns(`entities-${kind}`)
  const [toast, setToast] = useState('')
  const canWrite = can(def.write)

  const stats = useMemo(() => entityStats(kind, list, documents, allocations, categories), [kind, list, documents, allocations, categories])
  const base = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return list.filter((r) => (showArchived || !def.archived(r))
      && Object.entries(filters).every(([k, v]) => !v || (k === '_missing' ? (v === 'id' ? !r.vat_id : !r.email && !r.phone) : String(r[k]) === v))
      && (!needle || [r.name, r.trading_name, r.commercial_name, r.name_en, r.vat_id, r.reg_number, r.code, r.location, r.email, r.accounting_code, r.contact_person].some((x) => String(x || '').toLowerCase().includes(needle))))
      .map((r) => ({ ...r, ...stats[r.id], ...(kind === 'businesses' ? { projects: projects.filter((p) => p.business_id === r.id).length } : {}) }))
  }, [list, filters, q, showArchived, stats, def, kind, projects])
  const rows = useMemo(() => {
    if (isSup) return sortSuppliers(letter ? base.filter((r) => letterOf(r.name) === letter) : base, supSort)
    return [...base].sort((a, b) => { const x = a[sort.key] ?? ''; const y = b[sort.key] ?? ''; return (x > y ? 1 : x < y ? -1 : 0) * sort.dir })
  }, [base, isSup, letter, supSort, sort])
  // suppliers: how many in each letter (of the list before the letter filter), the figures above the list, the ids per supplier
  const letters = useMemo(() => { if (!isSup) return {}; const m = {}; for (const r of base) { const l = letterOf(r.name); m[l] = (m[l] || 0) + 1 } return m }, [base, isSup])
  const supStats = useMemo(() => {
    if (!isSup) return {}
    const ids = {}
    for (const d of documents) if (d.supplier_id && d.status !== 'archived') (ids[d.supplier_id] ||= []).push(d.id)
    return Object.fromEntries(list.map((s) => [s.id, { ...stats[s.id], ids: ids[s.id] || [] }]))
  }, [isSup, documents, list, stats])
  const supSum = useMemo(() => {
    if (!isSup) return null
    const live = list.filter((s) => s.status !== 'archived')
    const spend = live.map((s) => ({ s, t: Math.max(0, stats[s.id]?.total || 0) })).sort((a, b) => b.t - a.t)
    const all = spend.reduce((a, x) => a + x.t, 0)
    const top5 = spend.slice(0, 5).reduce((a, x) => a + x.t, 0)
    return { live: live.length, active: live.filter((s) => s.status === 'active').length, pending: live.filter((s) => s.status === 'pending').length, noId: live.filter((s) => !s.vat_id).length, all, top5, top: spend.filter((x) => x.t > 0).slice(0, 8), withDocs: live.filter((s) => (stats[s.id]?.docs || 0) > 0).length }
  }, [isSup, list, stats])
  const supMax = isSup ? Math.max(1, ...rows.map((r) => Math.abs(r.total || 0))) : 1
  const pending = kind === 'suppliers' ? list.filter((s) => s.status === 'pending').length : 0
  // categories: the figures above the list (the share of each category is main's "עמודות" view)
  const catSum = useMemo(() => {
    if (kind !== 'categories') return null
    const live = documents.filter((d) => !['rejected', 'duplicate', 'archived'].includes(d.status))
    const none = live.filter((d) => !d.category_id && !categories.some((c) => c.name === d.category))
    const tops = list.filter((c) => !c.parent_id)
    const spend = tops.reduce((a, c) => a + Math.max(0, stats[c.id]?.total || 0), 0)
    const sumOf = (ds) => ds.reduce((a, d) => a + (d.currency && d.currency !== 'ILS' ? 0 : (d.doc_type === 'credit' ? -1 : 1) * Math.abs(Number(d.total_amount) || 0)), 0)
    return { active: list.filter((c) => c.active !== false).length, all: list.length, placed: live.length - none.length, docs: live.length, none, noneSum: sumOf(none), spend, allSpend: spend + Math.max(0, sumOf(none)) }
  }, [kind, documents, categories, list, stats])
  const openDocs = (ids, title) => openIds(go, ids, title)
  // categories can be read as a list, as bars ranked by spending, or as tiles; the choice is kept on this device
  const [catView, setCatView] = useState(() => { try { return ['bars', 'tiles'].includes(localStorage.getItem('fin-cat-view')) ? localStorage.getItem('fin-cat-view') : 'list' } catch { return 'list' } })
  const setCat = (v) => { setCatView(v); try { localStorage.setItem('fin-cat-view', v) } catch { /* a preference only */ } }
  const tip = useTip()
  const [act, setAct] = useState('')
  // how much of the spending a category carries: a neutral reading of volume, never a warning by itself
  const levelOf = (r, sumAll) => (!(r.docs > 0) ? 'none' : sumAll > 0 && Math.abs(r.total || 0) / sumAll >= 0.15 ? 'high' : sumAll > 0 && Math.abs(r.total || 0) / sumAll >= 0.03 ? 'mid' : 'low')
  const LEVELS = { high: 'פעילות גבוהה', mid: 'פעילות בינונית', low: 'פעילות נמוכה', none: 'בלי מסמכים', pending: 'ממתינים לבדיקה' }
  const ranked = useMemo(() => (kind === 'categories' ? [...rows].sort((a, b) => (b.total || 0) - (a.total || 0)) : []), [rows, kind])
  const rankTotal = ranked.reduce((a, r) => a + Math.abs(r.total || 0), 0) || 1
  const rankMax = Math.max(...ranked.map((r) => Math.abs(r.total || 0)), 1)
  const viewRows = kind === 'categories' && act ? rows.filter((r) => (act === 'pending' ? r.pendingDocs > 0 : levelOf(r, rankTotal) === act)) : rows

  const exportCsv = () => {
    const head = [...def.fields.map((f) => f.label), 'מסמכים', 'סה״כ הוצאות']
    const body = rows.map((r) => [...def.fields.map((f) => {
      const v = r[f.key]
      if (f.type === 'ref' && f.by !== 'name') return nameOf({ businesses, projects, categories }[f.ref] || [], v)
      if (f.type === 'multi') return (v || []).map((x) => nameOf(businesses, x)).join('; ')
      if (Array.isArray(v)) return v.join(', ')
      return v ?? ''
    }), r.docs || 0, r.total || 0])
    saveBlob(new Blob([toCsv(head, body)], { type: 'text/csv;charset=utf-8' }), `${def.title}.csv`)
  }
  const Th = ({ k, children, num }) => (
    <th className={num ? 'fin-num' : ''} aria-sort={sortNow.key === k ? (sortNow.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="fin-th-sort" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? -s.dir : k === 'name' ? 1 : -1 }))}>{children}{sortNow.key === k && <span aria-hidden="true">{sortNow.dir === 1 ? '▲' : '▼'}</span>}</button>
    </th>
  )
  const status = (r) => {
    if (kind === 'suppliers') return <Pill tone={r.status === 'pending' ? 'warn' : r.status === 'archived' ? 'muted' : 'ok'}>{SUPPLIER_STATUS[r.status]}</Pill>
    if (kind === 'projects') return <Pill tone={r.archived_at ? 'muted' : r.status === 'active' ? 'ok' : r.status === 'on_hold' ? 'warn' : 'info'}>{r.archived_at ? 'בארכיון' : PROJECT_STATUS[r.status]}</Pill>
    return def.archived(r) ? <Pill>בארכיון</Pill> : <Pill tone="ok">פעיל</Pill>
  }

  return (
    <div className="fin-stack">
      <PageHead title={def.title} sub={def.sub}>
        <button type="button" className="fin-btn fin-btn--ghost" onClick={exportCsv} disabled={!rows.length}><Icon name="download" size={17} /> ייצוא</button>
        {canWrite && <button type="button" className="fin-btn fin-btn--ghost" onClick={() => setImporting(true)}><Icon name="upload" size={17} /> ייבוא</button>}
        {canWrite && <button type="button" className="fin-btn fin-btn--primary" onClick={() => setEdit({})}><Icon name="plus" size={17} /> {def.add}</button>}
      </PageHead>

      {pending > 0 && !isSup && (
        <button type="button" className="fin-attention" onClick={() => setFilters({ status: 'pending' })}>
          <span className="fin-attention__dot" aria-hidden="true" /> <strong>{pending} ספקים חדשים</strong> זוהו מחשבוניות וממתינים לאישור
        </button>
      )}

      {supSum && (
        <section className="fin-supsum" aria-label="תמונת הספקים">
          <dl className="fin-catsum">
            <div><dt>ספקים</dt><dd>{supSum.live.toLocaleString('he-IL')}</dd><small>{supSum.active} מאושרים · {supSum.withDocs} עם מסמכים</small></div>
            <div><dt>סך ההוצאות אצלם</dt><dd>{money(supSum.all)}</dd><small>כל התקופות, בשקלים</small></div>
            <div {...tip.on(() => <TipRows title="5 הספקים הגדולים" rows={supSum.top.slice(0, 5).map((x) => [x.s.name, money(x.t)])} note="חלקם מכלל ההוצאות אצל ספקים" />)}><dt>5 הגדולים</dt><dd>{supSum.all ? `${Math.round((supSum.top5 / supSum.all) * 100)}%` : '—'}</dd><small>מההוצאות · {money(supSum.top5)}</small></div>
            <div className={supSum.pending ? 'is-warn' : ''}><dt>ממתינים לאישור</dt><dd>{supSum.pending ? <button type="button" className="fin-catsum__link" onClick={() => setFilters({ status: 'pending' })}>{supSum.pending}</button> : '0'}</dd><small>{supSum.noId ? `${supSum.noId} בלי ח.פ` : 'לכולם יש ח.פ'}</small></div>
          </dl>
          {supSum.top.length > 1 && (
            <div className="fin-suptop">
              <div className="fin-split__bar" role="img" aria-label="החלוקה בין הספקים הגדולים">{supSum.top.map((x, i) => <span key={x.s.id} style={{ flexGrow: Math.max(x.t, supSum.all * 0.015), background: seriesColor(i) }} title={`${x.s.name}: ${money(x.t)}`} />)}{supSum.all > supSum.top.reduce((a, x) => a + x.t, 0) && <span style={{ flexGrow: supSum.all - supSum.top.reduce((a, x) => a + x.t, 0), background: 'var(--line-2)' }} title="כל השאר" />}</div>
              <ol className="fin-suptop__legend">{supSum.top.slice(0, 5).map((x, i) => <li key={x.s.id}><button type="button" className="fin-link" onClick={() => go(`${def.path}/${x.s.id}`)}><i style={{ background: seriesColor(i) }} aria-hidden="true" />{x.s.name}</button> <b>{Math.round((x.t / (supSum.all || 1)) * 100)}%</b></li>)}</ol>
            </div>
          )}
        </section>
      )}
      {isSup && <SupplierTidy stats={supStats} onDone={(text) => setToast(text)} />}

      {catSum && (() => {
        const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—')
        return (
          <dl className="fin-catsum">
            <div {...tip.on(() => <TipRows title="קטגוריות פעילות" rows={[['פעילות', catSum.active], ['בארכיון', catSum.all - catSum.active], ['סה״כ', catSum.all]]} note="קטגוריה בארכיון לא מוצעת בשיוך, והמסמכים שלה נשארים" />)}><dt>קטגוריות פעילות</dt><dd>{catSum.active.toLocaleString('he-IL')}</dd><small>{pct(catSum.active, catSum.all)} מ-{catSum.all} הקטגוריות</small></div>
            <div {...tip.on(() => <TipRows title="מסמכים משויכים" rows={[['עם קטגוריה', catSum.placed], ['בלי קטגוריה', catSum.none.length], ['סה״כ מסמכים', catSum.docs]]} note="לא נספרים מסמכים שנדחו, כפולים או בארכיון" />)}><dt>מסמכים משויכים</dt><dd>{catSum.placed.toLocaleString('he-IL')}</dd><small>{pct(catSum.placed, catSum.docs)} מ-{catSum.docs.toLocaleString('he-IL')} המסמכים</small></div>
            <div className={catSum.none.length ? 'is-warn' : ''}><dt>בלי קטגוריה</dt><dd>{catSum.none.length ? <button type="button" className="fin-catsum__link" onClick={() => openDocs(catSum.none.map((d) => d.id), 'מסמכים בלי קטגוריה')}>{catSum.none.length.toLocaleString('he-IL')}</button> : '0'}</dd><small>{catSum.none.length ? `${money(catSum.noneSum)} · לחיצה פותחת אותם לשיוך` : 'כל המסמכים משויכים'}</small></div>
            <div {...tip.on(() => <TipRows title="הוצאות משויכות" rows={[['משויכות לקטגוריה', money(catSum.spend)], ['בלי קטגוריה', money(catSum.noneSum)], ['חלק משויך', pct(catSum.spend, catSum.allSpend)]]} note="בשקלים, מכל המסמכים שנספרים" />)}><dt>סה״כ הוצאות משויכות</dt><dd>{money(catSum.spend)}</dd><small>{pct(catSum.spend, catSum.allSpend)} מכלל ההוצאות</small></div>
          </dl>
        )
      })()}
      {kind === 'categories' && <CategoryTidy onDone={(text) => setToast(text)} />}

      <div className="fin-filters">
        <label className="fin-search"><Icon name="search" size={17} /><input type="search" placeholder={`חיפוש ${def.title}…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label={`חיפוש ${def.title}`} /></label>
        {def.filters.map((fl) => (
          <Select key={fl.key} className="fin-select" value={filters[fl.key] || ''} onChange={(e) => setFilters((x) => ({ ...x, [fl.key]: e.target.value }))} aria-label={fl.label}>
            <option value="">{fl.label}: הכול</option>
            {fl.ref ? (ctx[fl.ref] || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>) : Object.entries(fl.options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        ))}
        <label className="fin-check"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> כולל ארכיון</label>
        {isSup && <Select className="fin-select fin-sup-sortsel" value={supSort} onChange={(e) => setSupSort(e.target.value)} aria-label="מיון הספקים">{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>מיון: {v.label}</option>)}</Select>}
        {kind === 'categories' && <Select className="fin-select" value={act} onChange={(e) => setAct(e.target.value)} aria-label="היקף הפעילות"><option value="">פעילות: הכול</option>{Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}
        {kind === 'categories' && (
          <div className="fin-seg fin-catview" role="group" aria-label="תצוגת הקטגוריות">
            {[['list', 'רשימה', 'list'], ['bars', 'עמודות', 'reports'], ['tiles', 'אריחים', 'grid']].map(([k, label, icon]) => <button key={k} type="button" className={catView === k ? 'is-on' : ''} aria-pressed={catView === k} onClick={() => setCat(k)}><Icon name={icon} size={16} /> {label}</button>)}
          </div>
        )}
      </div>
      {isSup && base.length > 6 && (
        <nav className="fin-abc" aria-label="סינון לפי אות">
          <button type="button" className={!letter ? 'is-on' : ''} aria-pressed={!letter} onClick={() => setLetter('')}>הכול</button>
          {[...HEB_LETTERS, LATIN, '#'].filter((l) => l !== '#' || letters['#']).map((l) => (
            <button key={l} type="button" className={letter === l ? 'is-on' : ''} aria-pressed={letter === l} disabled={!letters[l]} title={letters[l] ? `${letters[l]} ספקים` : 'אין ספקים באות הזו'} aria-label={l === LATIN ? `ספקים באנגלית${letters[l] ? `, ${letters[l]}` : ''}` : `האות ${l}${letters[l] ? `, ${letters[l]} ספקים` : ''}`} onClick={() => setLetter(letter === l ? '' : l)}>{l}</button>
          ))}
        </nav>
      )}
      {isSup && base.length > 6 && (
        <Select className="fin-select fin-abc-sel" value={letter} onChange={(e) => setLetter(e.target.value)} aria-label="סינון לפי אות">
          <option value="">אות: כל האותיות</option>
          {[...HEB_LETTERS, LATIN, '#'].filter((l) => letters[l]).map((l) => <option key={l} value={l}>{l === LATIN ? 'באנגלית' : `אות ${l}`} ({letters[l]})</option>)}
        </Select>
      )}
      {isSup && (letter || base.length !== list.length) && rows.length > 0 && <p className="fin-muted fin-sup-count" role="status">{rows.length === 1 ? 'ספק אחד' : `${rows.length} ספקים`}{letter ? ` ${letter === LATIN ? 'בשם באנגלית' : `באות ${letter}`}` : ''} · {money(rows.reduce((a, r) => a + (r.total || 0), 0))}{letter && <> · <button type="button" className="fin-link" onClick={() => setLetter('')}>כל האותיות</button></>}</p>}
      {toast && <p className="fin-note" role="status">{toast}</p>}
      {tip.el}

      {!viewRows.length ? (
        <Empty title={list.length ? 'אין תוצאות' : `עוד אין ${def.title}`} icon={def.icon} action={!list.length && canWrite && <button type="button" className="fin-btn fin-btn--primary" onClick={() => setEdit({})}>{def.add}</button>}>
          {list.length ? 'נסו חיפוש אחר או הסירו סינון.' : `${def.add} כדי להתחיל לשייך אליו מסמכים.`}
        </Empty>
      ) : kind === 'categories' && catView !== 'list' ? (
        <section className={`fin-cats is-${catView}`} aria-label={catView === 'bars' ? 'הקטגוריות לפי הוצאות' : 'הקטגוריות באריחים'}>
          <div className="fin-split__bar" role="img" aria-label="החלוקה בין הקטגוריות">{ranked.filter((r) => r.total).map((r, i) => <span key={r.id} style={{ flexGrow: Math.max(Math.abs(r.total), rankTotal * 0.012), background: seriesColor(i) }} title={`${r.name}: ${money(r.total)}`} />)}</div>
          <ul className="fin-cats__list">
            {ranked.map((r, i) => {
              const share = Math.round((Math.abs(r.total || 0) / rankTotal) * 100)
              return (
                <li key={r.id}>
                  <button type="button" className="fin-cats__item" style={{ '--c': seriesColor(i) }} onClick={() => go(`${def.path}/${r.id}`)} title={`${r.name}: ${money(r.total || 0)}, ${r.docs || 0} מסמכים, ${share}% מהסך`}>
                    <span className="fin-cats__dot" aria-hidden="true" />
                    <strong className="fin-cats__name">{r.name}</strong>
                    <span className="fin-cats__val">{money(r.total || 0)}</span>
                    <span className="fin-cats__track" aria-hidden="true"><span style={{ width: `${Math.max(r.total ? 2 : 0, (Math.abs(r.total || 0) / rankMax) * 100)}%` }} /></span>
                    <span className="fin-cats__meta">{r.docs === 1 ? 'מסמך אחד' : `${r.docs || 0} מסמכים`} · {share}% מהסך{r.pendingDocs ? ` · ${r.pendingDocs} ממתינים` : ''}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : (
        <div className="fin-table-wrap">
          <table ref={colsRef} className="fin-table fin-table--ent">
            <thead><tr>
              <Th k="name">{def.one}</Th>
              {kind === 'suppliers' && <><th className="fin-col-md">ח.פ</th><th className="fin-col-lg">סוג</th><th className="fin-col-lg">קטגוריה קבועה</th></>}
              {kind === 'categories' && <><th className="fin-col-md">אב</th><th className="fin-col-md">קוד</th><Th k="vat_deductible_pct" num>קיזוז</Th></>}
              {kind === 'projects' && <><th className="fin-col-md">קוד</th><th className="fin-col-md">חברה</th><th className="fin-col-lg">סוג</th></>}
              {kind === 'businesses' && <><th className="fin-col-md">מספר עוסק</th><th className="fin-col-lg">רו״ח</th><Th k="projects" num>פרויקטים</Th></>}
              <Th k="docs" num>מסמכים</Th>
              <Th k="total" num>הוצאות</Th>
              {kind === 'projects' && <th className="fin-col-md">תקציב</th>}
              <Th k="last" >אחרון</Th>
              <th>סטטוס</th>
            </tr></thead>
            <tbody>
              {viewRows.map((r) => (
                <tr key={r.id} onClick={() => go(`${def.path}/${r.id}`)}>
                  <td className="fin-td-main">
                    <button type="button" className="fin-cell-btn fin-cell-main" onClick={(e) => { e.stopPropagation(); go(`${def.path}/${r.id}`) }}>{kind === 'categories' && <i className="fin-catdot" style={{ background: categoryColor(r.name) }} aria-hidden="true" />}{isSup && <i className="fin-supav" style={{ '--c': categoryColor(r.name) }} aria-hidden="true">{letterOf(r.name) === LATIN ? String(r.name).trim()[0].toUpperCase() : letterOf(r.name)}</i>}{r.name}</button>
                    <small className="fin-cell-sub">{kind === 'categories' ? [r.name_en, LEVELS[levelOf(r, rankTotal)]].filter(Boolean).join(' · ') : r.trading_name || r.commercial_name || r.name_en || r.location || r.description || ''}</small>
                  </td>
                  {kind === 'suppliers' && <><td className="fin-col-md fin-ltr" data-label="ח.פ">{r.vat_id || <span className="fin-attn-text">חסר</span>}</td><td className="fin-col-lg" data-label="סוג">{r.supplier_type || '—'}</td><td className="fin-col-lg" data-label="קטגוריה">{r.default_category || '—'}</td></>}
                  {kind === 'categories' && <><td className="fin-col-md" data-label="אב">{nameOf(categories, r.parent_id) || '—'}</td><td className="fin-col-md fin-ltr" data-label="קוד">{r.accounting_code || '—'}</td><td className="fin-num fin-ent-stat" data-label="קיזוז">{Number(r.vat_deductible_pct)}%</td></>}
                  {kind === 'projects' && <><td className="fin-col-md fin-ltr" data-label="קוד">{r.code || '—'}</td><td className="fin-col-md" data-label="חברה">{nameOf(businesses, r.business_id) || <span className="fin-attn-text">לא משויך</span>}</td><td className="fin-col-lg" data-label="סוג">{r.project_type || '—'}</td></>}
                  {kind === 'businesses' && <><td className="fin-col-md fin-ltr" data-label="עוסק">{r.vat_id || '—'}</td><td className="fin-col-lg" data-label="רו״ח">{r.accountant_name || r.accountant_email || '—'}</td><td className="fin-num fin-ent-stat" data-label="פרויקטים">{r.projects || 0}</td></>}
                  <td className={`fin-num fin-ent-stat ${kind === 'suppliers' || kind === 'projects' ? 'fin-ent-stat--wide' : ''}`} data-label="מסמכים"><span className="fin-ent-stat__n">{r.docs || 0}</span>{r.pendingDocs ? <small className="fin-warn-text fin-ent-stat__wait"> ({r.pendingDocs} ממתינים)</small> : null}</td>
                  <td className="fin-num fin-td-total" data-label="הוצאות" {...(kind === 'categories' ? tip.on(() => <TipRows title={r.name} rows={[['סך ההוצאות', money(r.total || 0)], ['מסמכים', r.docs || 0], ['ממוצע למסמך', r.docs ? money((r.total || 0) / r.docs) : '—'], ['חלק מההוצאות ברשימה', `${((Math.abs(r.total || 0) / rankTotal) * 100).toFixed(1)}%`], r.pendingDocs ? ['ממתינים לבדיקה', r.pendingDocs] : null, ['מסמך אחרון', date(r.last) || '—']]} note="כל התקופות, מהמסמכים שנספרים" />) : {})}><strong>{money(r.total || 0)}</strong>{isSup && r.total > 0 && <span className="fin-catbar fin-supbar" aria-hidden="true"><i style={{ width: `${Math.max(3, (Math.abs(r.total) / supMax) * 100)}%` }} /></span>}{kind === 'categories' && <span className="fin-catbar" aria-hidden="true"><i style={{ width: `${r.total ? Math.max(3, (Math.abs(r.total) / rankMax) * 100) : 0}%`, background: categoryColor(r.name) }} /></span>}</td>
                  {kind === 'projects' && <td className="fin-col-md" data-label="תקציב">{r.budget ? <span className="fin-budget"><span style={{ width: `${Math.min(100, ((r.total || 0) / r.budget) * 100)}%` }} className={(r.total || 0) > r.budget ? 'is-over' : ''} />{Math.round(((r.total || 0) / r.budget) * 100)}%</span> : '—'}</td>}
                  <td className="fin-ent-last fin-td-date" data-label="אחרון">{date(r.last) || '—'}</td>
                  <td className="fin-td-status">{status(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <EntityForm kind={kind} initial={edit} onClose={() => setEdit(null)} onSaved={(s) => { setEdit(null); setToast(`${def.one} "${s.name}" נשמר`); reload(); if (!edit.id) go(`${def.path}/${s.id}`) }} />}
      {importing && <ImportDialog kind={kind} onClose={() => setImporting(false)} onDone={reload} />}
    </div>
  )
}
