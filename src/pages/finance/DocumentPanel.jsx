import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HtmlPreview } from './DocPreview.jsx'
import DateField from './DateField.jsx'
import { useFinance } from './FinanceApp.jsx'
import * as api from './api.js'
import { Slip } from './Thumbnail.jsx'
import { DOC_TYPE, FIELD_LABEL, SOURCE, date, dateTime, issuesOf, money, nameOf } from './format.js'
import { saveBlob } from './zip.js'
import { Confidence, Icon, Pill, StatusPill, useAsync, Skeleton, askConfirm } from './ui.jsx'
import Attachments from './Attachments.jsx'
import { VatNote } from './Vat.jsx'
import { ComplianceNote } from './Compliance.jsx'
import { PAY_LABEL, payState } from './ledger.js'
import Select from './Select.jsx'
import { supplierHistory } from './links.js'
import Viewer from './Viewer.jsx'
import { moments, toast } from './moments.js'
import { categoryConflict, moveImpact, nameIdeas, sayDocs, suggestCategory, supplierUsage } from './categorySuggest.js'

import { rateOn } from './vatRules.js'
import Understanding from './Understanding.jsx'
import { Q } from './queues.js'
import { factSummary, kindLabel, kindOf, understandingOf } from './understand.js'
const FIELDS = ['supplier_name', 'supplier_vat_id', 'doc_type', 'doc_number', 'issue_date', 'due_date', 'payment_date', 'currency', 'amount_before_vat', 'vat_amount', 'total_amount', 'category_id', 'business_id', 'project_id', 'description', 'payment_method', 'paid', 'notes']
const blank = (k) => (k === 'paid' ? false : '')
const SOURCE_LABEL = { rule: 'כלל אוטומציה', supplier: 'ברירת מחדל של הספק', history: 'היסטוריית אישורים', document: 'מופיע במסמך', mailbox: 'לפי תיבת המייל', ai: 'הצעת AI' }

/* a record with no paper behind it: say so plainly, and let the person add the paper right here */
function NoFile({ doc, onSaved, canEdit }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const pick = async (file) => {
    if (!file) return
    setBusy(true); setErr('')
    try { onSaved?.(await api.attachMainFile(doc, file)) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="fin-nofile">
      <div className="fin-nofile__slip"><Slip doc={doc} /></div>
      <h3>לרשומה הזו אין קובץ מקור</h3>
      <p>מה שמוצג למעלה הוא מה שרשום במערכת, לא המסמך עצמו. כשמצרפים את הקובץ הוא מחליף את התצוגה הזו.</p>
      {canEdit && <label className={`fin-btn fin-btn--primary ${busy ? 'is-busy' : ''}`}><Icon name="upload" size={17} /> {busy ? 'מצרף…' : 'צירוף הקובץ (PDF או תמונה)'}<input type="file" accept="application/pdf,image/*" hidden disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} /></label>}
      {canEdit && <small>הפרטים שכבר רשומים נשארים כמו שהם. אחרי הצירוף הקובץ עולה גם ל-Google Drive.</small>}
      {err && <p className="fin-error" role="alert">{err}</p>}
    </div>
  )
}

/* An email that is not the document itself. A thin strip above it says so and offers, in small buttons, everything a
   person would do in the mailbox: save the email, take a file attached to the original message (read again from the
   connected mailbox), follow the link in the email, open the message in Gmail, or give the paper by hand. Whatever
   comes in is read like any upload and waits for approval. */
function LinkedDoc({ doc, onSaved }) {
  const [info, setInfo] = useState(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(null)
  // on a phone the actions fold to one line, so the email itself gets the screen (owner, 2026-12-16)
  const [open, setOpen] = useState(() => !(typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches))
  useEffect(() => { let on = true; setInfo(null); setMsg(null); api.callServer('linked-links', { document_id: doc.id }).then((r) => { if (on) setInfo(r || {}) }).catch(() => { if (on) setInfo({}) }); return () => { on = false } }, [doc.id])
  const links = info?.links || []; const mail = info?.mail || null; const files = mail?.files || []
  const run = async (key, fn) => { setBusy(key); setMsg(null); try { await fn() } catch (e) { setMsg({ tone: 'bad', text: e.message }) } finally { setBusy('') } }
  const saveEmail = () => run('email', async () => saveBlob(await api.fileBlob(doc), doc.file_name || 'email.html'))
  const fetchLink = (url) => run(url, async () => {
    const r = await api.callServer('linked-fetch', { document_id: doc.id, url })
    if (r.fetched && r.document) onSaved?.(r.document); else setMsg({ tone: 'warn', text: r.reason || 'המסמך לא ירד מהקישור', open: r.open })
  })
  const takeFile = (f, adopt) => run(`f${f.i}${adopt ? 'a' : 'd'}`, async () => {
    const r = await api.callServer('mail-file', { document_id: doc.id, index: f.i, adopt })
    if (r.adopted && r.document) onSaved?.(r.document)
    else if (r.url) { const a = document.createElement('a'); a.href = r.url; a.download = r.name || f.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove() }
  })
  const give = (file) => file && run('upload', async () => onSaved?.(await api.replaceMainFile(doc, file)))
  return (
    <section className="fin-linked" aria-label="המסמך שמאחורי המייל">
      <p className="fin-linked__text">
        <button type="button" className="fin-linked__toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? 'הסתרת הפעולות' : 'הורדה וקליטה'} <Icon name="chev" size={14} style={open ? { transform: 'rotate(180deg)' } : undefined} /></button>
        <Icon name="mail" size={15} /> <strong>זה המייל, לא המסמך עצמו.</strong>{' '}
        {info === null ? 'בודק את המייל המקורי בתיבה…' : mail?.connected ? <>מחובר לתיבה <bdi>{mail.account}</bdi>{files.length ? `, ובמייל המקורי ${files.length === 1 ? 'קובץ מצורף אחד' : `${files.length} קבצים מצורפים`}` : ', ובמייל המקורי אין קובץ מצורף'}.</> : mail?.reason || 'המסמך נמצא מאחורי קישור או צריך להעלות אותו.'}
      </p>
      {open && <div className="fin-linked__acts">
        <span className="fin-linked__group" role="group" aria-label="הורדה">
          <b><Icon name="download" size={14} /> הורדה</b>
          {files.map((f) => <button key={`d${f.i}`} type="button" className="fin-btn fin-btn--sm fin-btn--primary" disabled={!!busy} onClick={() => takeFile(f, false)} title={`הורדת ${f.name} מהמייל המקורי`}>{busy === `f${f.i}d` ? 'מוריד…' : f.name.slice(0, 24)}</button>)}
          <button type="button" className={`fin-btn fin-btn--sm ${files.length ? '' : 'fin-btn--primary'}`} disabled={!!busy} onClick={saveEmail}>{busy === 'email' ? 'מוריד…' : 'המייל המקורי'}</button>
          {mail?.open && <a className="fin-btn fin-btn--sm" href={mail.open} target="_blank" rel="noreferrer noopener"><Icon name="external" size={14} /> פתיחה ב-Gmail</a>}
        </span>
        <span className="fin-linked__group" role="group" aria-label="קליטת המסמך עצמו">
          <b><Icon name="upload" size={14} /> המסמך עצמו</b>
          {files.filter((f) => f.readable).map((f) => <button key={`a${f.i}`} type="button" className="fin-btn fin-btn--sm" disabled={!!busy} onClick={() => takeFile(f, true)} title={`${f.name}: יהפוך לקובץ של המסמך וייקרא`}>{busy === `f${f.i}a` ? 'קורא…' : `קליטת ${f.name.slice(0, 20)}`}</button>)}
          {links.slice(0, 1).map((l) => <button key={l.url} type="button" className="fin-btn fin-btn--sm" disabled={!!busy} onClick={() => fetchLink(l.url)} title={`${l.text} · ${l.host}`}>{busy === l.url ? 'מוריד וקורא…' : 'מהקישור שבמייל'}</button>)}
          <label className={`fin-btn fin-btn--sm ${busy === 'upload' ? 'is-busy' : ''}`}>{busy === 'upload' ? 'מעלה וקורא…' : 'העלאה מהמכשיר'}<input type="file" accept="application/pdf,image/*" hidden disabled={!!busy} onChange={(e) => { give(e.target.files?.[0]); e.target.value = '' }} /></label>
        </span>
      </div>}
      {msg && <p className={`fin-linked__msg is-${msg.tone}`} role="alert">{msg.text}{msg.open && <> <a className="fin-link" href={msg.open} target="_blank" rel="noreferrer noopener">פתיחת הקישור בלשונית חדשה</a></>}</p>}
    </section>
  )
}

function Preview({ doc, onSaved, canEdit, onOpen }) {
  const [src, setSrc] = useState(null)
  const [html, setHtml] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let alive = true
    let url = null
    setSrc(null); setHtml(null); setErr('')
    if (!doc.file_path) return undefined
    ;(async () => {
      try {
        const b = await api.fileBlob(doc)
        if ((doc.file_mime || '').startsWith('text/')) { if (alive) setHtml(await b.text()) } else { url = URL.createObjectURL(b); if (alive) setSrc(url) }
      } catch (e) { if (alive) setErr(e.message) }
    })()
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [doc.file_path, doc.file_mime])
  if (!doc.file_path) return <NoFile doc={doc} onSaved={onSaved} canEdit={canEdit} />
  if (err) return <p className="fin-error fin-error--block" role="alert">הקובץ לא נטען: {err}</p>
  // on a phone the document itself is the button that opens it on the whole screen
  const tap = onOpen ? <button type="button" className="fin-preview__tap" onClick={onOpen} data-testid="doc-focus-open" aria-label="פתיחת המסמך על כל המסך"><span className="fin-preview__tapchip"><Icon name="expand" size={15} /> הגדלה</span></button> : null
  if (html !== null) return <div className="fin-linkedwrap">{canEdit && !['approved', 'sent'].includes(doc.status) && <LinkedDoc doc={doc} onSaved={onSaved} />}<div className="fin-preview__body"><HtmlPreview html={html} />{tap}</div></div>
  if (!src) return <div className="fin-viewer"><div className="fin-viewer__scroll"><div className="fin-viewer__page fin-viewer__page--skel" aria-busy="true" aria-label="טוען את המסמך" /></div></div>
  return <div className="fin-preview__body"><Viewer blobUrl={src} mime={doc.file_mime} name={doc.file_name} doc={doc} onSaved={onSaved} />{tap}</div>
}

export default function DocumentPanel({ doc, onClose, onSaved, onDeleted, onPrev, onNext, onApproved, waitingAfter = 0 }) {
  const { businesses, projects, categories, mailboxes, suppliers, allocations, can, go, reload, documents } = useFinance()
  const supplierRow = suppliers.find((x) => x.id === doc.supplier_id)
  const myAlloc = allocations.filter((a) => a.document_id === doc.id)
  const [split, setSplit] = useState(() => (myAlloc.length ? myAlloc.map((a) => ({ project_id: a.project_id, amount: String(a.amount) })) : null))
  const [splitMsg, setSplitMsg] = useState('')
  const editable = can('edit') || (can('upload') && ['processing', 'review', 'failed'].includes(doc.status))
  // A document with no category opens with the likely one already chosen, so approving it accepts it (saved with "שמירה" or
  // "אישור", never by opening the panel): a rule or the supplier's fixed category first, else what the office decided before
  // for this document or this supplier (categorySuggest.js)
  const [autoCat] = useState(() => {
    if (doc.category_id || !editable || ['approved', 'sent'].includes(doc.status)) return null
    const srv = doc.suggestions?.category
    const byRule = srv?.value && (['rule', 'supplier'].includes(srv.source) || (srv.source === 'document' && srv.confidence >= 0.85)) ? categories.find((c) => c.name === srv.value && c.active !== false) : null
    if (byRule) return { id: byRule.id, why: srv.source === 'document' ? srv.reason : 'לפי כלל או הקטגוריה הקבועה של הספק' }
    const s = suggestCategory(doc, documents, categories)
    return s ? { id: s.category_id, sug: s } : null
  })
  const [form, setForm] = useState(() => ({ ...Object.fromEntries(FIELDS.map((k) => [k, doc[k] ?? blank(k)])), ...(autoCat ? { category_id: autoCat.id } : {}) }))
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [tab, setTab] = useState('fields')
  const history = useAsync(() => api.loadAudit({ entity: 'document', entityId: doc.id, limit: 50 }), [doc.updated_at])
  const dirty = FIELDS.some((k) => String(form[k] ?? '') !== String(doc[k] ?? blank(k)))
  // The document changes underneath an open form: the reading ends a few seconds after an upload, a rule assigns a
  // company, a colleague edits. A field the person has not touched follows the document; a field they typed in keeps
  // what they typed. (Before, the form stayed as it was when it opened, and saving wrote its blanks over the reading.)
  const base = useRef(Object.fromEntries(FIELDS.map((k) => [k, doc[k] ?? blank(k)])))
  const formRef = useRef(form); formRef.current = form
  useEffect(() => {
    const f = formRef.current; const change = {}
    for (const k of FIELDS) {
      const was = base.current[k]; const now = doc[k] ?? blank(k)
      if (String(was ?? '') === String(now ?? '')) continue
      if (String(f[k] ?? '') === String(was ?? '')) change[k] = now
      base.current[k] = now
    }
    if (Object.keys(change).length) setForm((cur) => ({ ...cur, ...change }))
  }, [doc])
  // leaving with typed changes asks first: a stray tap outside the panel or on an arrow must not throw the work away
  // a category chosen ahead of time is not "typed": closing the panel does not ask about it
  const dirtyRef = useRef(false); dirtyRef.current = FIELDS.some((k) => !(k === 'category_id' && autoCat && !doc.category_id && form.category_id === autoCat.id) && String(form[k] ?? '') !== String(doc[k] ?? blank(k)))
  const leave = async (go) => { if (!go) return; if (dirtyRef.current && !(await askConfirm({ title: 'יש שינויים שלא נשמרו', text: 'מה שהוקלד במסמך הזה עוד לא נשמר. לצאת בלי לשמור?', ok: 'יציאה בלי שמירה', danger: true }))) return; go() }
  useEffect(() => {
    const warn = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  const fc = doc.field_confidence || {}
  // the raw reading is not in the list (it is heavy): fetched with the document when the panel opens
  const full = useAsync(() => (doc.extraction !== undefined ? Promise.resolve(doc) : api.loadDocumentFull(doc.id).catch(() => doc)), [doc.id, doc.updated_at])
  // the other documents as the understanding sees them: the list rows, plus what was printed on this supplier's papers
  const und = useAsync(() => (tab === 'understand' ? api.loadUnderstandingRefs(doc).catch(() => ({})) : Promise.resolve(null)), [doc.id, doc.updated_at, tab === 'understand'])
  const undDocs = useMemo(() => (und.data ? documents.map((d) => (und.data[d.id] && !d.extraction ? { ...d, extraction: { understanding: und.data[d.id] } } : d)) : documents), [documents, und.data])
  const issues = issuesOf(doc)
  const issueFor = (k) => issues.filter((i) => i.field === k)
  const sug = doc.suggestions || {}
  const mailbox = mailboxes.find((m) => m.id === doc.mailbox_id)
  const [fixedBusy, setFixedBusy] = useState(false)
  // a phone: the panel is the whole screen, and "אישור" waits in a bar at its bottom edge instead of under the form
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches)
  useEffect(() => { const m = window.matchMedia('(max-width: 700px)'); const on = () => setPhone(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  /* the document on the whole screen, with the fields that matter under it (owner, 2026-12-16: "a tap on the document opens it,
     zoom, remember the size, and edit the important details easily"). The phone's back gesture closes it. */
  const [focus, setFocus] = useState(false)
  const [sheet, setSheet] = useState('peek')
  // the first few times on a phone: how to zoom, for a few seconds
  const [focusHint, setFocusHint] = useState(false)
  useEffect(() => {
    if (!focus) return undefined
    let n = 0; try { n = Number(localStorage.getItem('fin.focus.hint')) || 0; localStorage.setItem('fin.focus.hint', String(n + 1)) } catch { /* private mode */ }
    if (n >= 3) return undefined
    setFocusHint(true); const t = setTimeout(() => setFocusHint(false), 3500); return () => clearTimeout(t)
  }, [focus])
  const focusPushed = useRef(false)
  const isMail = String(doc.file_mime || '').startsWith('text/')
  const [viewMode, setViewMode] = useState('')
  useEffect(() => { const on = (e) => setViewMode(e.detail?.mode || ''); window.addEventListener('fin-view-state', on); return () => window.removeEventListener('fin-view-state', on) }, [])
  // the phone's own viewer (Files / the browser's PDF reader): the window opens inside the tap, so no browser blocks it
  const openOutside = async () => {
    const w = window.open('', '_blank')
    try { const url = URL.createObjectURL(await api.fileBlob(doc)); if (w) w.location.href = url; else window.location.assign(url); setTimeout(() => URL.revokeObjectURL(url), 60000) } catch (e) { if (w) w.close(); setErr(e.message) }
  }
  const openFocus = () => { setSheet(phone ? 'peek' : 'open'); setFocus(true); try { window.history.pushState({ ...(window.history.state || {}), finFocus: 1 }, ''); focusPushed.current = true } catch { /* no history */ } }
  const closeFocus = () => { if (focusPushed.current) { focusPushed.current = false; window.history.back() } setFocus(false) }
  useEffect(() => {
    if (!focus) return undefined
    const pop = () => { focusPushed.current = false; setFocus(false) }
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); closeFocus() } }
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    window.addEventListener('popstate', pop); window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key, true); document.body.style.overflow = prev }
  }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (focusPushed.current) { focusPushed.current = false; try { window.history.back() } catch { /* gone */ } } }, [])
  useEffect(() => { if (focus) { setFocus(false); if (focusPushed.current) { focusPushed.current = false; window.history.back() } } }, [doc.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // the bar is far from the form's messages: whatever stops an approval is brought into view
  useEffect(() => { if (phone && err) requestAnimationFrame(() => document.querySelector('.fin-panel .fin-form > .fin-error--block')?.scrollIntoView({ block: 'center', behavior: 'smooth' })) }, [phone, err])

  /* The category, from what the office already decided (categorySuggest.js): where this supplier's documents sit, or an
     earlier copy of this very document. A rule or the supplier's fixed category (the server's suggestion) comes first. */
  const catName = (cid) => categories.find((c) => c.id === cid)?.name || ''
  const catWhy = (cs) => (cs.reason === 'same_document' ? 'כך שויך אותו מסמך כשהגיע בפעם הקודמת'
    : cs.reason === 'supplier' ? (cs.of === 1 ? `כך שויך המסמך הקודם של ${doc.supplier_name || 'הספק'}` : `כך שויכו ${cs.count} מתוך ${cs.of} המסמכים ${cs.decided ? 'המאושרים ' : ''}של ${doc.supplier_name || 'הספק'}`)
      : 'השם או מילת זיהוי של הקטגוריה מופיעים במסמך')
  const catSug = useMemo(() => suggestCategory(doc, documents, categories), [doc, documents, categories])
  const catUsage = useMemo(() => supplierUsage(doc, documents, categories), [doc, documents, categories])
  const srvCat = sug.category?.value ? categories.find((c) => c.name === sug.category.value && c.active !== false)?.id || null : null
  const srvStrong = !!srvCat && ['rule', 'supplier'].includes(sug.category?.source)
  const catOffer = srvStrong ? srvCat : catSug?.category_id || srvCat
  const catCount = useMemo(() => { const m = {}; for (const d of documents) if (d.category_id && !['rejected', 'duplicate', 'archived'].includes(d.status)) m[d.category_id] = (m[d.category_id] || 0) + 1; return m }, [documents])
  // beside each option: how many of THIS supplier's documents carry it (the useful number in this field), else how many in all
  const catMeta = useMemo(() => {
    const m = Object.fromEntries(Object.entries(catCount).map(([k, n]) => [k, sayDocs(n)]))
    for (const u of catUsage) m[u.category_id] = u.n === 1 ? 'מסמך אחד של הספק' : `${u.n} מסמכים של הספק`
    return m
  }, [catCount, catUsage])
  const catSections = useMemo(() => [
    catOffer ? { label: 'מוצע', values: [catOffer] } : null,
    catUsage.some((u) => u.category_id !== catOffer) ? { label: 'בשימוש אצל הספק הזה', values: catUsage.map((u) => u.category_id).filter((c) => c !== catOffer) } : null,
  ].filter(Boolean), [catOffer, catUsage])
  const canNewCat = can('edit')
  const catIdeas = useMemo(() => (canNewCat ? nameIdeas(doc, categories, full.data?.extraction) : []), [canNewCat, doc, categories, full.data])
  const [catWarn, setCatWarn] = useState(null)   // { to, prev, supplier, prior, others }: a change against what was already decided
  const [catBusy, setCatBusy] = useState('')
  const [catNote, setCatNote] = useState('')
  const pickCategory = (cid) => {
    const prev = formRef.current.category_id || ''
    setForm((f) => ({ ...f, category_id: cid })); setCatNote('')
    const c = cid && cid !== (doc.category_id || '') ? categoryConflict(doc, cid, documents, categories) : null
    setCatWarn(c ? { to: cid, prev, ...c } : null)
  }
  const createCategory = async (name) => {
    setCatBusy('create'); setErr(''); setCatNote('')
    try {
      const saved = await api.saveRow('fin_categories', { name, active: true, vat_deductible_pct: 100, keywords: [] })
      await reload(); pickCategory(saved.id)
      setCatNote(`הקטגוריה "${saved.name}" נוצרה ונבחרה. קיזוז המע״מ שלה 100%, ואפשר לשנות אותו במסך הקטגוריות.`)
    } catch (e) { setErr(/unique|duplicate/i.test(e.message) ? `כבר קיימת קטגוריה בשם "${name}"` : e.message) } finally { setCatBusy('') }
  }
  const catExtras = useMemo(() => catIdeas.map((n) => ({ label: `קטגוריה חדשה מהמסמך: ${n}`, run: () => createCategory(n) })), [catIdeas]) // eslint-disable-line react-hooks/exhaustive-deps
  const catImpact = catWarn ? moveImpact(catWarn.others, catWarn.to, categories) : null
  const moveSupplier = async () => {
    setCatBusy('move'); setErr('')
    try {
      await api.updateDocuments(catImpact.move.map((d) => d.id), { category_id: catWarn.to })
      setCatNote(`${sayDocs(catImpact.move.length)} של ${doc.supplier_name || 'הספק'} ${catImpact.move.length === 1 ? 'עבר' : 'עברו'} ל"${catName(catWarn.to)}". המסמך הזה יעבור עם השמירה.`)
      setCatWarn(null); await reload()
    } catch (e) { setErr(e.message) } finally { setCatBusy('') }
  }
  const original = doc.duplicate_of ? documents.find((d) => d.id === doc.duplicate_of) : null
  const decideDuplicate = async (decision) => {
    setBusy(`dup-${decision}`); setErr('')
    try { const r = await api.callServer('duplicate-decide', { document_id: doc.id, decision }); onSaved(r.document) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }

  // the keys are registered once for the life of the panel; the handlers are read at the moment of the key. (Registered
  // again on every render, a key pressed while the list refreshed was lost.)
  const keys = useRef({ onClose, onNext, onPrev, leave })
  keys.current = { onClose, onNext, onPrev, leave }
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, select, textarea')) return
      if (document.querySelector('.fin-modal, .fin-crop')) return   // a dialog or the crop editor on top of the panel owns the keys
      if (e.key === 'Escape') keys.current.leave(keys.current.onClose)
      if (e.key === 'ArrowLeft' && keys.current.onNext) keys.current.leave(keys.current.onNext)
      if (e.key === 'ArrowRight' && keys.current.onPrev) keys.current.leave(keys.current.onPrev)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // the panel covers the whole screen, so Tab stays inside it (a dialog opened on top of it keeps its own trap)
  const body = useRef(null)
  useEffect(() => {
    const onTab = (e) => {
      if (e.key !== 'Tab' || !body.current) return
      const a = document.activeElement
      if (a && !body.current.contains(a) && a.closest('[role="dialog"]') && !a.closest('.fin-panel')) return
      const f = [...body.current.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null || el.classList.contains('fin-sel__native'))
      if (!f.length) return
      const first = f[0]; const last = f[f.length - 1]
      if (!body.current.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus() }
      else if (e.shiftKey && a === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onTab)
    return () => window.removeEventListener('keydown', onTab)
  }, [])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const clean = () => {
    const out = {}
    for (const k of FIELDS) {
      // only what the person changed is sent: an untouched field is never written back over a newer value
      if (String(form[k] ?? '') === String(doc[k] ?? blank(k))) continue
      let v = form[k]
      if (['amount_before_vat', 'vat_amount', 'total_amount'].includes(k)) v = v === '' || v === null ? null : Number(v)
      else if (['issue_date', 'due_date', 'payment_date', 'business_id', 'project_id', 'category_id'].includes(k)) v = v || null
      out[k] = v
    }
    // a split document's projects live in its allocations: the single project field is not sent back
    if (myAlloc.length > 1 || (split && split.length > 1)) delete out.project_id
    return out
  }
  const save = async (extra = {}) => {
    setBusy(extra.status || 'save'); setErr('')
    try {
      let saved = await api.updateDocument(doc.id, { ...clean(), ...extra })
      // the rules run again on what the person typed (sums, VAT, duplicates); confidence of edited fields becomes 100%
      if (dirty) { const r = await api.callServer('revalidate', { document_id: doc.id }).catch(() => null); if (r?.document) saved = r.document }
      onSaved(saved)
      if (extra.status === 'approved' && saved.status !== 'approved' && saved.first_approved_by) setErr('נרשמה חתימה ראשונה. מסמך מעל סף האישור הכפול מחכה למאשר נוסף.')
      return saved
    } catch (e) { setErr(/SECOND_APPROVAL/.test(e.message) ? 'המסמך דורש מאשר שני, שונה ממי שאישר ראשון' : /PROJECT_COMPANY/.test(e.message) ? 'הפרויקט שייך לחברה אחרת. בחרו פרויקט של אותה חברה' : e.message) } finally { setBusy('') }
  }
  const approve = async () => {
    const errors = issues.filter((i) => i.level === 'error' && i.code !== 'ai_note')
    if (!form.business_id) { setErr('לפני אישור צריך לשייך את המסמך לחברה'); return }
    if (errors.length && !(await askConfirm({ title: 'לאשר למרות הבעיות?', text: `יש במסמך ${errors.length === 1 ? 'בעיה אחת' : `${errors.length} בעיות`}:`, lines: errors.map((i) => `${FIELD_LABEL[i.field] || ''} ${i.message}`.trim()), ok: 'אישור בכל זאת', danger: true }))) return
    const btn = document.activeElement
    // on a phone the panel is the whole screen: once the document is approved there is nothing left to do on it, so the
    // list it was opened from takes over (the next document that waits, or back to the list). The handler is taken now,
    // while the list still holds this document in its place.
    const after = onApproved && phone ? onApproved : null
    const s = await save({ status: 'approved' })
    if (s?.status !== 'approved') return
    if (after) after(s, btn); else moments.approve({ from: btn, title: 'המסמך אושר', sub: doc.supplier_name || '' })
  }
  // the conductor's doubt answered "no": the document leaves the list and joins the skipped files, never imported again
  const notRelevant = async () => {
    setBusy('not'); setErr('')
    try { await api.callServer('not-relevant', { document_id: doc.id }); onDeleted?.(doc); onClose() } catch (e) { setErr(e.message); setBusy('') }
  }
  // the system thought it was an invoice we issued and it is not: back to the expenses, to be checked like any other
  const incomeDoc = Q.income(doc)
  const notIncome = async () => {
    setBusy('income'); setErr('')
    try { onSaved(await api.updateDocument(doc.id, { status: 'review', archived_at: null, issues: (doc.issues || []).filter((i) => i.code !== 'issued_by_group') })); toast('המסמך חזר לבדיקה כהוצאה') } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  const reread = async () => {
    setBusy('extract'); setErr('')
    try {
      const { document } = await api.callServer('extract', { document_id: doc.id })
      if (document) { const fresh = Object.fromEntries(FIELDS.map((k) => [k, document[k] ?? blank(k)])); base.current = { ...fresh }; onSaved(document); setForm(fresh) }
    } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  const remove = async () => {
    if (!(await askConfirm({ title: 'מחיקת המסמך', text: 'מסמך לא רלוונטי (לא חשבונית, נשלח בטעות, כפול לגמרי) נמחק יחד עם הקובץ והנספחים שלו. אי אפשר לבטל, והמחיקה נרשמת ביומן. מסמך שאולי עוד יידרש עדיף לדחות.', ok: 'מחיקה', danger: true }))) return
    setBusy('delete')
    // the document leaves the lists at once, and this panel with it; a refusal brings it back and is said out loud
    try { await api.deleteDocument(doc); onDeleted() } catch (e) { setErr(e.message); setBusy(''); moments.fail({ title: 'המחיקה לא הושלמה', sub: e.message }) }
  }
  const calc = () => {
    const t = Number(form.total_amount); const b = Number(form.amount_before_vat); const v = Number(form.vat_amount)
    // the rate of the document's own date (it used to be 18% for every document, also for one from 2024)
    const VAT = rateOn(/^\d{4}-\d{2}-\d{2}/.test(String(form.issue_date || '')) ? String(form.issue_date).slice(0, 10) : new Date().toISOString().slice(0, 10))
    if (t && !b && !v) setForm((f) => ({ ...f, amount_before_vat: (t / (1 + VAT)).toFixed(2), vat_amount: (t - t / (1 + VAT)).toFixed(2) }))
    else if (b && !t && !v) setForm((f) => ({ ...f, vat_amount: (b * VAT).toFixed(2), total_amount: (b * (1 + VAT)).toFixed(2) }))
    else if (t && b && !v) setForm((f) => ({ ...f, vat_amount: (t - b).toFixed(2) }))
  }

  /* one input, marked by its confidence and its issues */
  const F = ({ k, label, type = 'text', wide, children, conf = k }) => {  // called as a function, not a component (keeps input focus)
    const c = fc[conf]
    const its = issueFor(k)
    const tone = its.some((i) => i.level === 'error') ? 'error' : its.length || (typeof c === 'number' && c < 0.7) ? 'warn' : (doc[k] === null || doc[k] === '' || doc[k] === undefined) && ['supplier_name', 'doc_number', 'issue_date', 'total_amount'].includes(k) ? 'error' : ''
    return (
      <label className={`fin-field ${wide ? 'fin-field--wide' : ''} ${tone ? `fin-field--${tone}` : ''}`}>
        <span className="fin-field__label">{label || FIELD_LABEL[k]}{typeof c === 'number' && c < 0.9 && <Confidence value={c} />}</span>
        {children || (type === 'date' ? <DateField value={form[k] || ''} onChange={(v) => set(k)({ target: { value: v } })} disabled={!editable} /> : null) || <input type={type} value={form[k] ?? ''} onChange={set(k)} disabled={!editable} step={type === 'number' ? '0.01' : undefined} inputMode={type === 'number' ? 'decimal' : undefined} onBlur={type === 'number' ? calc : undefined} dir={['doc_number', 'supplier_vat_id'].includes(k) ? 'ltr' : undefined} />}
        {its.map((i) => <span key={i.code} className={`fin-field__hint fin-field__hint--${i.level}`}>{i.message}</span>)}
      </label>
    )
  }
  const Suggest = ({ k, list }) => {  // called as a function
    const s = sug[k]
    if (!s || !s.value || (k === 'category' ? categories.find((c) => c.id === form.category_id)?.name === s.value : String(form[k] || '') === String(s.value))) return null
    const name = list ? nameOf(list, s.value) : s.value
    if (!name) return null
    return (
      <p className="fin-suggest">
        <Icon name="sparkle" size={15} /> הצעה: <strong>{name}</strong> <span className="fin-muted">({/^כתוב /.test(s.reason || '') ? s.reason : <>{SOURCE_LABEL[s.source] || s.source}{s.reason ? `: ${s.reason}` : ''}</>})</span>
        {editable && <button type="button" className="fin-link" onClick={() => setForm((f) => (k === 'category' ? { ...f, category_id: categories.find((c) => c.name === s.value)?.id || f.category_id } : { ...f, [k]: s.value }))}>החלה</button>}{typeof s.confidence === 'number' && <span className="fin-muted"> {Math.round(s.confidence * 100)}%</span>}
      </p>
    )
  }

  return (
    <div className="fin-panel" role="dialog" aria-modal="true" aria-label={`מסמך: ${doc.supplier_name || doc.file_name}`}>
      <button type="button" className="fin-panel__scrim" aria-label="סגירה" tabIndex={-1} onClick={() => leave(onClose)} />
      <div className="fin-panel__body" ref={body}>
        <header className="fin-panel__head">
          <div className="fin-panel__title">
            <h2>{doc.supplier_name ? <button type="button" className="fin-suplink" onClick={() => supplierHistory(go, doc, documents)} title={`כל ההיסטוריה עם ${doc.supplier_name}`}>{doc.supplier_name}</button> : (doc.file_name || 'מסמך')}</h2>
            {doc.supplier_name && can('operate') && !incomeDoc && (
              <button type="button" className={`fin-btn fin-btn--sm ${doc.recurring_id ? 'fin-btn--primary' : 'fin-btn--ghost'} fin-fixedbtn`} aria-pressed={!!doc.recurring_id} disabled={fixedBusy}
                onClick={async () => { setFixedBusy(true); try { await api.markRecurring(doc.id, !doc.recurring_id); await reload() } catch (e) { window.alert(e.message) } finally { setFixedBusy(false) } }}>
                <Icon name="calendar" size={15} /> {doc.recurring_id ? 'הוצאה קבועה' : 'סימון כהוצאה קבועה'}
              </button>
            )}
            <p className="fin-muted fin-panel__meta">{incomeDoc ? <Pill tone="ok"><Icon name="send" size={12} /> הכנסה · חשבונית שהוצאנו</Pill> : <StatusPill status={doc.status} />} {!incomeDoc && payState(doc) !== 'na' && <Pill tone={payState(doc) === 'proof' ? 'ok' : payState(doc) === 'manual' ? 'info' : 'warn'}><Icon name={payState(doc) === 'proof' ? 'check' : payState(doc) === 'manual' ? 'edit' : 'clock'} size={12} /> {payState(doc) === 'open' ? 'לא שולם' : PAY_LABEL[payState(doc)]}</Pill>} <span>{DOC_TYPE[doc.doc_type]}{doc.doc_number ? ` ${doc.doc_number}` : ''}</span> <span>{money(doc.total_amount, doc.currency)}</span> <span className="fin-nowrap">ודאות <Confidence value={doc.confidence} /></span></p>
          </div>
          <div className="fin-panel__nav">
            {doc.file_path && <button type="button" className="fin-icon-btn fin-panel__focusbtn" onClick={openFocus} aria-label="המסמך על כל המסך, עם הפרטים לעריכה" title="המסמך על כל המסך"><Icon name="expand" /></button>}
            {doc.file_path && <button type="button" className="fin-icon-btn" onClick={async () => saveBlob(await api.fileBlob(doc), doc.file_name || 'document')} aria-label="הורדת הקובץ המקורי" title="הורדת הקובץ המקורי"><Icon name="download" /></button>}
            {doc.file_path && <button type="button" className="fin-icon-btn fin-panel__print" onClick={() => document.querySelector('.fin-panel .fin-viewer__print')?.click()} aria-label="הדפסת המסמך" title="הדפסה"><Icon name="print" /></button>}
            {(can('manage') || (can('operate') && !['approved', 'sent'].includes(doc.status))) && <button type="button" className="fin-icon-btn fin-icon-btn--danger" onClick={remove} disabled={!!busy} aria-label="מחיקת המסמך (לא רלוונטי)" title="מחיקת המסמך"><Icon name="trash" /></button>}
            <button type="button" className="fin-icon-btn" onClick={() => leave(onPrev)} disabled={!onPrev} aria-label="המסמך הקודם" title="הקודם"><Icon name="back" /></button>
            <button type="button" className="fin-icon-btn" onClick={() => leave(onNext)} disabled={!onNext} aria-label="המסמך הבא" title="הבא"><Icon name="next" /></button>
            <button type="button" className="fin-icon-btn" onClick={() => leave(onClose)} aria-label="סגירה"><Icon name="close" /></button>
          </div>
        </header>

        {doc.status === 'processing' && <p className="fin-panel__banner is-info" role="status"><Icon name="sparkle" size={16} /> {({ ocr: 'הסוכנים קוראים את המסמך…', validating: 'בודקים את הסכומים…', matching: 'מזהים ספק, חברה ופרויקט…' })[doc.stage] || 'המסמך בעיבוד…'}</p>}
        {doc.status === 'failed' && <p className="fin-panel__banner is-attn" role="status"><Icon name="alert" size={16} /> <span>{doc.next_retry_at ? 'הקריאה נכשלה. הסוכנים ינסו שוב בסריקת הלילה, או שאפשר לנסות עכשיו.' : 'הקריאה נכשלה כמה פעמים. אפשר לנסות שוב או למלא את הפרטים ידנית.'}</span>{editable && <button type="button" className="fin-btn fin-btn--sm" onClick={reread} disabled={!!busy}>{busy === 'extract' ? 'קורא…' : 'קריאה מחדש עכשיו'}</button>}</p>}
        {(doc.issues || []).some((i) => i.code === 'needs_confirmation') && (
          <div className="fin-panel__banner is-warn fin-panel__confirm" role="status">
            <Icon name="info" size={16} />
            <span><strong>האם זו חשבונית או קבלה?</strong> המערכת לא הייתה בטוחה, ולכן עוד לא שילמה על קריאה מלאה של המסמך.</span>
            {can('edit') && <span className="fin-panel__banner-actions">
              <button type="button" className="fin-btn fin-btn--primary fin-btn--sm" onClick={reread} disabled={!!busy}>{busy === 'extract' ? 'קורא…' : 'כן, זו חשבונית — לקרוא'}</button>
              <button type="button" className="fin-btn fin-btn--sm" onClick={notRelevant} disabled={!!busy}>לא רלוונטי</button>
            </span>}
          </div>
        )}
        {doc.duplicate_state === 'suspected' && doc.status === 'review' && (
          <div className="fin-panel__banner is-warn" role="status">
            <Icon name="copy" size={16} />
            <span>ייתכן שזה כפול של {original ? <button type="button" className="fin-link" onClick={() => go(`/documents/${original.id}`)}>{original.supplier_name || original.file_name}{original.doc_number ? ` ${original.doc_number}` : ''} ({money(original.total_amount, original.currency)})</button> : 'מסמך אחר'}: אותו ספק, אותו סכום ותאריך קרוב.</span>
            {can('edit') && <span className="fin-panel__banner-actions"><button type="button" className="fin-btn fin-btn--sm" onClick={() => decideDuplicate('duplicate')} disabled={!!busy}>זה כפול</button><button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" onClick={() => decideDuplicate('not')} disabled={!!busy}>לא כפול</button></span>}
          </div>
        )}
        {Q.income(doc) && (
          <div className="fin-panel__banner fin-panel__banner--income" role="status" data-testid="income-banner">
            <Icon name="send" size={16} />
            <span><strong>חשבונית שהוצאתם, הכנסה ולא הוצאה.</strong> {issuesOf(doc).find((i) => i.code === 'issued_by_group')?.message.split(':')[0]}. היא שמורה בנפרד, לא נספרת בהוצאות ולא נשלחת לרו״ח כהוצאה.</span>
            {editable && <span className="fin-panel__banner-actions"><button type="button" className="fin-btn fin-btn--sm" disabled={!!busy} onClick={notIncome}>זו הוצאה שלנו, להחזיר לבדיקה</button></span>}
          </div>
        )}
        {doc.status === 'duplicate' && original && <p className="fin-panel__banner" role="status"><Icon name="copy" size={16} /> סומן ככפול של <button type="button" className="fin-link" onClick={() => go(`/documents/${original.id}`)}>{original.supplier_name || original.file_name}{original.doc_number ? ` ${original.doc_number}` : ''}</button></p>}

        <div className="fin-panel__split">
          <div className="fin-preview">{!focus && <Preview doc={doc} onSaved={onSaved} canEdit={can('edit') && !['approved', 'sent'].includes(doc.status)} onOpen={phone ? openFocus : undefined} />}</div>

          <div className="fin-panel__side">
            <div className="fin-tabs fin-tabs--small" role="tablist" aria-label="פרטי המסמך">
              {[['fields', 'פרטים'], ['understand', 'הבנת המסמך'], ['checks', `בקרה${issues.length ? ` (${issues.length})` : ''}`], ['source', 'מקור'], ['history', 'היסטוריה']].map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fin-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>

            {tab === 'fields' && (
              <form className="fin-form" onSubmit={(e) => { e.preventDefault(); save() }}>
                {doc.status === 'processing' && <p className="fin-note"><Icon name="sparkle" size={16} /> הסוכנים קוראים את המסמך…</p>}
                {doc.status === 'duplicate' && <p className="fin-note fin-note--warn"><Icon name="copy" size={16} /> זוהה ככפילות של מסמך קיים.</p>}
                {['approved', 'sent'].includes(doc.status) && editable && <p className="fin-note"><Icon name="shield" size={16} /> מסמך מאושר. שינוי בסכומים, בספק או בשיוך יחזיר אותו לאישור.</p>}
                {doc.status !== 'processing' && (() => {
                  const full2 = { ...doc, extraction: full.data?.extraction }
                  const u = understandingOf(full2)
                  const first = u?.purpose || (u?.summary ? String(u.summary).split(/\n+/)[0] : factSummary(full2)[1])
                  return (
                    <button type="button" className="fin-und-strip" onClick={() => setTab('understand')}>
                      <Icon name="sparkle" size={15} />
                      <span><strong>{kindLabel(kindOf(full2))}</strong>{first ? <> · {first}</> : null}</span>
                      <em>הבנת המסמך</em>
                    </button>
                  )
                })()}
                {/* the three numbers that matter, read at a glance before the fields: net, VAT with its rate, and the total */}
                {(() => {
                  const net = Number(form.amount_before_vat); const vat = Number(form.vat_amount); const tot = Number(form.total_amount)
                  if (![net, vat, tot].some((v) => Number.isFinite(v) && v !== 0)) return null
                  const rate = Number.isFinite(net) && net && Number.isFinite(vat) ? Math.round((vat / net) * 100) : null
                  const cur = form.currency || 'ILS'
                  return (
                    <dl className="fin-amounts" aria-label="סכומי המסמך">
                      <div><dt>סכום נטו</dt><dd>{Number.isFinite(net) && form.amount_before_vat !== '' && form.amount_before_vat != null ? money(net, cur) : '—'}</dd></div>
                      <div><dt>מע״מ{rate !== null ? ` (${rate}%)` : ''}</dt><dd>{Number.isFinite(vat) && form.vat_amount !== '' && form.vat_amount != null ? money(vat, cur) : '—'}</dd></div>
                      <div className="is-total"><dt>סכום כולל</dt><dd>{Number.isFinite(tot) && form.total_amount !== '' && form.total_amount != null ? money(tot, cur) : '—'}</dd></div>
                    </dl>
                  )
                })()}
                <VatNote doc={doc} />
                <ComplianceNote doc={doc} />
                <div className="fin-form__grid">
                  <h4 className="fin-form__sec fin-field--wide">ספק</h4>
                  {F({ k: 'supplier_name', wide: true })}
                  {supplierRow?.status === 'pending' && !incomeDoc ? (
                    <NewSupplierCallout name={supplierRow.name} canApprove={can('edit')} onOpen={() => go(`/suppliers/${supplierRow.id}`)}
                      onApprove={async () => { try { await api.saveRow('fin_suppliers', { id: supplierRow.id, status: 'active' }); await api.callServer('revalidate', { document_id: doc.id }).then((r) => r?.document && onSaved(r.document)).catch(() => {}); reload(); return true } catch (e) { setErr(e.message); return false } }} />
                  ) : (supplierRow || doc.suggestions?.supplier) && (
                    <div className="fin-field--wide fin-supplier-link">
                      {supplierRow ? <>
                        <span>רשומת ספק: <button type="button" className="fin-link" onClick={() => go(`/suppliers/${supplierRow.id}`)}>{supplierRow.name}</button></span>
                        <Pill tone="ok">{doc.suggestions?.supplier?.match === 'id' ? 'זוהה לפי ח.פ' : doc.suggestions?.supplier?.match === 'name' ? 'זוהה לפי שם' : doc.suggestions?.supplier?.match === 'new' ? 'נוצר מהחשבונית' : 'מקושר'}</Pill>
                      </> : <span className="fin-muted">לא נמצא ספק תואם</span>}
                    </div>
                  )}
                  {F({ k: 'supplier_vat_id', wide: true })}
                  <h4 className="fin-form__sec fin-field--wide">המסמך</h4>
                  {F({ k: 'doc_type', children: <><Select value={form.doc_type || ''} onChange={set('doc_type')} disabled={!editable}>{Object.entries(DOC_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></> })}
                  {F({ k: 'doc_number' })}
                  {F({ k: 'issue_date', type: 'date' })}
                  {F({ k: 'payment_date', type: 'date' })}
                  {F({ k: 'due_date', type: 'date' })}
                  {F({ k: 'currency', children: <><Select value={form.currency || 'ILS'} onChange={set('currency')} disabled={!editable}>{['ILS', 'USD', 'EUR', 'GBP'].map((c) => <option key={c} value={c}>{c}</option>)}</Select></> })}
                  <h4 className="fin-form__sec fin-field--wide">סכומים</h4>
                  {F({ k: 'amount_before_vat', type: 'number' })}
                  {F({ k: 'vat_amount', type: 'number' })}
                  {F({ k: 'total_amount', type: 'number', wide: true })}
                  <h4 className="fin-form__sec fin-field--wide">שיוך</h4>
                  {F({ k: 'category_id', conf: 'category', label: 'קטגוריה', children: <><Select value={form.category_id || ''} onChange={(e) => pickCategory(e.target.value)} disabled={!editable || !!catBusy} sections={catSections} allLabel="כל הקטגוריות" meta={catMeta} onCreate={canNewCat ? createCategory : undefined} createLabel={(t) => `יצירת קטגוריה "${t}"`} extras={catExtras}><option value="">בחרו…</option>{categories.filter((c) => c.active !== false || c.id === form.category_id).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.name}</option>)}</Select></> })}
                  <div className="fin-field--wide fin-catbox">
                    {autoCat && !doc.category_id && form.category_id === autoCat.id ? (
                      <p className="fin-catsug fin-autocat" data-reason={autoCat.sug?.reason || 'rule'}>
                        <Icon name="sparkle" size={16} />
                        <span className="fin-catsug__text"><span>נבחרה מראש: <strong>{catName(autoCat.id)}</strong></span><small>{autoCat.sug ? catWhy(autoCat.sug) : autoCat.why}. נשמרת בשמירה או באישור.</small></span>
                        {editable && <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" onClick={() => setForm((f) => ({ ...f, category_id: '' }))}>ביטול</button>}
                      </p>
                    ) : (() => {
                      // the office's own history speaks first; a rule or the supplier's fixed category keeps the line it always had
                      const low = !form.category_id || (form.category_id === (doc.category_id || '') && typeof fc.category === 'number' && fc.category < 0.85)
                      if (!editable || srvStrong || !catSug || !low || form.category_id === catSug.category_id) return Suggest({ k: 'category' })
                      const why = catWhy(catSug)
                      return (
                        <p className="fin-catsug" data-reason={catSug.reason}>
                          <Icon name="sparkle" size={16} />
                          <span className="fin-catsug__text"><span>הצעה: <strong>{catName(catSug.category_id)}</strong></span><small>{why}</small></span>
                          <button type="button" className="fin-btn fin-btn--sm fin-btn--primary" onClick={() => pickCategory(catSug.category_id)}>אישור ההצעה</button>
                        </p>
                      )
                    })()}
                    {catWarn && catImpact && (
                      <div className="fin-catwarn" role="alert">
                        <p className="fin-catwarn__head"><Icon name="alert" size={17} /> <strong>רגע לפני שמשנים קטגוריה</strong></p>
                        {catWarn.supplier && <p>המסמכים של {doc.supplier_name || 'הספק הזה'} משויכים ל"{catName(catWarn.supplier.category_id)}" ({catWarn.supplier.n} מתוך {catWarn.supplier.of}).</p>}
                        {catWarn.prior && <p>המסמך הזה כבר שויך ל"{catName(catWarn.prior)}" בידי אדם.</p>}
                        <p>{catImpact.move.length ? <>לשייך רק את המסמך הזה ל"{catName(catWarn.to)}", או להעביר גם את {catImpact.move.length === 1 ? 'המסמך האחר' : `${catImpact.move.length} המסמכים האחרים`} של הספק?</> : <>לשייך את המסמך הזה ל"{catName(catWarn.to)}"?</>}</p>
                        {catImpact.locked.length > 0 && <p className="fin-catwarn__lock">{catImpact.locked.length === 1 ? 'מסמך אחד של הספק כבר אושר או נשלח לרו״ח, והוא לא ישתנה.' : `${sayDocs(catImpact.locked.length)} של הספק כבר אושרו או נשלחו לרו״ח, והם לא ישתנו.`}</p>}
                        <div className="fin-catwarn__acts">
                          <button type="button" className="fin-btn fin-btn--sm fin-btn--primary" disabled={!!catBusy} onClick={() => setCatWarn(null)}>רק המסמך הזה</button>
                          {catImpact.move.length > 0 && can('edit') && <button type="button" className="fin-btn fin-btn--sm" disabled={!!catBusy} onClick={moveSupplier}>{catBusy === 'move' ? 'מעביר…' : `להעביר את כל ${catImpact.move.length + 1}`}</button>}
                          <button type="button" className="fin-btn fin-btn--sm fin-btn--ghost" disabled={!!catBusy} onClick={() => { setForm((f) => ({ ...f, category_id: catWarn.prev })); setCatWarn(null) }}>ביטול</button>
                        </div>
                      </div>
                    )}
                    {editable && canNewCat && !form.category_id && !catSug && !srvCat && catIdeas.length > 0 && (
                      <p className="fin-catideas"><span>אין קטגוריה מתאימה? קטגוריה חדשה מהמסמך:</span>{catIdeas.map((n) => <button key={n} type="button" className="fin-chipbtn" disabled={!!catBusy} onClick={() => createCategory(n)}><Icon name="plus" size={14} /> {n}</button>)}</p>
                    )}
                    {catNote && <p className="fin-note" role="status">{catNote}</p>}
                  </div>
                  {F({ k: 'business_id', children: <><Select value={form.business_id || ''} onChange={set('business_id')} disabled={!editable}><option value="">בחרו…</option>{businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></> })}
                  {F({ k: 'project_id', children: <><Select value={form.project_id || ''} onChange={set('project_id')} disabled={!editable || !!split}><option value="">{split ? 'מפוצל בין פרויקטים' : 'ללא פרויקט'}</option>{projects.filter((p) => !form.business_id || !p.business_id || p.business_id === form.business_id).map((p) => <option key={p.id} value={p.id}>{p.name}{p.code ? ` (${p.code})` : ''}</option>)}</Select></> })}
                  <div className="fin-field--wide">{Suggest({ k: 'business_id', list: businesses })}{Suggest({ k: 'project_id', list: projects })}</div>
                  {can('edit') && (
                    <div className="fin-field--wide fin-splitbox">
                      {!split ? <button type="button" className="fin-link" onClick={() => setSplit([{ project_id: form.project_id || '', amount: String(doc.total_amount ?? '') }, { project_id: '', amount: '' }])}>פיצול החשבונית בין כמה פרויקטים</button> : (() => {
                        const total = Number(doc.total_amount) || 0
                        const used = split.reduce((a, r) => a + (Number(r.amount) || 0), 0)
                        const left = Math.round((total - used) * 100) / 100
                        return (
                          <>
                            <strong>פיצול בין פרויקטים</strong>
                            {split.map((r, n) => (
                              <div key={n} className="fin-splitbox__row">
                                <Select value={r.project_id} onChange={(e) => setSplit(split.map((x, m) => (m === n ? { ...x, project_id: e.target.value } : x)))} aria-label={`פרויקט ${n + 1}`}><option value="">פרויקט…</option>{projects.filter((p) => !form.business_id || p.business_id === form.business_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
                                <input type="number" step="0.01" inputMode="decimal" value={r.amount} onChange={(e) => setSplit(split.map((x, m) => (m === n ? { ...x, amount: e.target.value } : x)))} aria-label={`סכום ${n + 1}`} />
                                <button type="button" className="fin-icon-btn" onClick={() => setSplit(split.filter((_, m) => m !== n))} aria-label="הסרת שורה"><Icon name="x" size={16} /></button>
                              </div>
                            ))}
                            <div className="fin-splitbox__foot">
                              <button type="button" className="fin-link" onClick={() => setSplit([...split, { project_id: '', amount: left > 0 ? String(left) : '' }])}>הוספת פרויקט</button>
                              <span className={Math.abs(left) > 0.01 ? 'fin-attn-text' : 'fin-ok-text'}>{Math.abs(left) > 0.01 ? `נותרו ${money(left)} לחלוקה` : 'מתאזן לסה״כ החשבונית'}</span>
                              <button type="button" className="fin-btn fin-btn--sm fin-btn--primary" disabled={Math.abs(left) > 0.01 || split.some((r) => !r.project_id)} onClick={async () => { setSplitMsg(''); try { await api.setAllocations(doc.id, split.map((r) => ({ project_id: r.project_id, amount: Number(r.amount) }))); setSplitMsg('הפיצול נשמר'); reload() } catch (e) { setSplitMsg(/SPLIT_TOTAL/.test(e.message) ? 'הסכומים לא מתאזנים לסה״כ החשבונית' : e.message) } }}>שמירת הפיצול</button>
                              {myAlloc.length > 0 && <button type="button" className="fin-link" onClick={async () => { await api.setAllocations(doc.id, []); setSplit(null); reload() }}>ביטול הפיצול</button>}
                            </div>
                            {splitMsg && <span className="fin-field__hint">{splitMsg}</span>}
                          </>
                        )
                      })()}
                    </div>
                  )}
                  {doc.requires_second_approval && <p className="fin-field--wide fin-callout fin-callout--warn">מסמך מעל סף האישור הכפול: צריך שני מאשרים שונים, או מאשר יחיד (המנכ״ל).{doc.first_approved_at ? ` חתימה ראשונה נרשמה (${dateTime(doc.first_approved_at)}).` : ''}</p>}
                  {F({ k: 'payment_method', children: <><input value={form.payment_method || ''} onChange={set('payment_method')} list="fin-pay" disabled={!editable} /></> })}
                  <label className="fin-field fin-field--check"><input type="checkbox" checked={!!form.paid} onChange={set('paid')} disabled={!editable} /> שולם</label>
                  {F({ k: 'description', wide: true })}
                  {F({ k: 'notes', wide: true, children: <><textarea rows={2} value={form.notes || ''} onChange={set('notes')} disabled={!editable} /></> })}
                </div>
                <datalist id="fin-pay">{['אשראי', 'העברה בנקאית', 'מזומן', 'צ׳ק', 'הוראת קבע'].map((p) => <option key={p} value={p} />)}</datalist>
                {err && <p className="fin-error fin-error--block" role="alert">{err}</p>}
                {editable && (
                  <div className="fin-form__actions">
                    {!phone && can('approve') && !incomeDoc && !['approved', 'sent'].includes(doc.status) && <button type="button" className="fin-btn fin-btn--primary" disabled={!!busy || doc.status === 'processing'} onClick={approve}><Icon name="check" size={18} /> {dirty ? 'שמירה ואישור' : 'אישור'}</button>}
                    <button type="submit" className={`fin-btn ${can('approve') && !incomeDoc && !['approved', 'sent'].includes(doc.status) ? '' : 'fin-btn--primary'}`} disabled={!!busy || !dirty}>שמירה</button>
                    {!['approved', 'sent'].includes(doc.status) && <button type="button" className="fin-btn" disabled={!!busy || !doc.file_path} onClick={reread}><Icon name="sparkle" size={18} /> {busy === 'extract' ? 'קורא…' : 'קריאה מחדש'}</button>}
                    {can('edit') && !['approved', 'sent', 'rejected'].includes(doc.status) && <button type="button" className="fin-btn" disabled={!!busy} onClick={() => save({ status: 'rejected' })}><Icon name="x" size={18} /> דחייה</button>}
                    {can('edit') && !['approved', 'sent', 'duplicate'].includes(doc.status) && <button type="button" className="fin-btn" disabled={!!busy} onClick={() => save({ status: 'duplicate' })}><Icon name="copy" size={18} /> כפול</button>}
                    {can('edit') && ['rejected', 'duplicate', 'approved'].includes(doc.status) && <button type="button" className="fin-btn" disabled={!!busy} onClick={() => save({ status: 'review' })}>החזרה לבדיקה</button>}
                    {(can('manage') || (can('operate') && !['approved', 'sent'].includes(doc.status))) && <button type="button" className="fin-btn fin-btn--danger" disabled={!!busy} onClick={remove} aria-label="מחיקה (מסמך לא רלוונטי)" title="מחיקה: מסמך לא רלוונטי"><Icon name="trash" size={18} /> מחיקה</button>}
                  </div>
                )}
                {/* attachments scroll with the details, under the actions, instead of a strip pinned to the bottom */}
                <Attachments doc={doc} />
              </form>
            )}

            {tab === 'understand' && (
              <Understanding doc={{ ...doc, extraction: full.data?.extraction }} documents={undDocs} businesses={businesses} projects={projects}
                onOpen={(id) => go(`/documents/${id}`)}
                onStep={(k) => { if (k === 'export') go('/send'); else setTab('fields') }} />
            )}

            {tab === 'checks' && (
              <div className="fin-checks">
                {issues.length === 0 ? <p className="fin-note"><Icon name="check" size={16} /> כל הבדיקות עברו: הסכומים מסתדרים, המע״מ תקין ואין כפילות.</p> : (
                  <ul className="fin-issues">
                    {issues.map((i, n) => <li key={n} className={`fin-issue fin-issue--${i.level}`}><Pill tone={i.level === 'error' ? 'bad' : i.level === 'warn' ? 'warn' : 'info'}>{i.level === 'error' ? 'שגיאה' : i.level === 'warn' ? 'אזהרה' : 'הערה'}</Pill><span>{i.field ? <strong>{FIELD_LABEL[i.field] || i.field}: </strong> : null}{i.message}</span></li>)}
                  </ul>
                )}
                <h4>ודאות לכל שדה</h4>
                <table className="fin-table fin-table--plain">
                  <tbody>{Object.entries(fc).map(([k, v]) => <tr key={k}><td>{FIELD_LABEL[k] || k}</td><td>{String(full.data?.extraction?.[k] ?? doc[k] ?? '—')}</td><td><Confidence value={v} /></td></tr>)}</tbody>
                </table>
                {!Object.keys(fc).length && <p className="fin-muted">אין עדיין קריאה של AI.</p>}
              </div>
            )}

            {tab === 'source' && (
              <dl className="fin-dl">
                <dt>מקור</dt><dd>{SOURCE[doc.source]}{mailbox ? <> · <span dir="ltr">{mailbox.email}</span></> : ''}</dd>
                {doc.email_from && <><dt>שולח</dt><dd dir="ltr">{doc.email_from}</dd></>}
                {doc.email_subject && <><dt>נושא המייל</dt><dd>{doc.email_subject}</dd></>}
                {doc.email_date && <><dt>תאריך המייל</dt><dd>{dateTime(doc.email_date)}</dd></>}
                <dt>נאסף</dt><dd>{dateTime(doc.created_at)}</dd>
                <dt>עובד ע״י AI</dt><dd>{doc.processed_at ? `${dateTime(doc.processed_at)} · ניסיון ${doc.attempts || 1}` : 'עוד לא'}</dd>
                <dt>אושר</dt><dd>{doc.approved_at ? dateTime(doc.approved_at) : '—'}</dd>
                <dt>יוצא</dt><dd>{doc.exported_at ? dateTime(doc.exported_at) : '—'}</dd>
                <dt>קובץ</dt><dd>{doc.file_name} · {doc.file_size ? `${Math.round(doc.file_size / 1024)}KB` : ''}</dd>
                <dt>תקופה חשבונאית</dt><dd>{doc.accounting_period || '—'}</dd>
                <dt>תאריך מסמך</dt><dd>{date(doc.issue_date)}</dd>
              </dl>
            )}

            {tab === 'history' && (
              <div className="fin-history">
                {history.loading ? <Skeleton /> : (history.data || []).length === 0 ? <p className="fin-muted">אין היסטוריה.</p> : (
                  <ol className="fin-audit">
                    {history.data.map((a) => (
                      <li key={a.id}>
                        <strong>{({ created: 'נוצר', updated: 'תיקון ידני', approved: 'אושר', rejected: 'נדחה', exported: 'יוצא לרו״ח', marked_duplicate: 'סומן ככפול', ai_processed: 'נקרא ע״י AI', deleted: 'נמחק' })[a.action] || a.action}</strong>
                        <span className="fin-muted"> · {a.user_email === 'agent' || !a.user_email ? 'סוכן AI' : a.user_email} · {dateTime(a.at)}</span>
                        {a.changes && a.action !== 'created' && (
                          <ul>{Object.entries(a.changes).filter(([k]) => FIELD_LABEL[k]).map(([k, v]) => <li key={k}>{FIELD_LABEL[k]}: <s>{fmt(v?.from, k, businesses, projects)}</s> ← {fmt(v?.to, k, businesses, projects)}</li>)}</ul>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        </div>
        {phone && editable && can('approve') && !incomeDoc && !['approved', 'sent'].includes(doc.status) && (() => {
          const errs = issues.filter((i) => i.level === 'error' && i.code !== 'ai_note').length
          return (
            <div className="fin-approvebar">
              <span className="fin-approvebar__sum">
                <strong>{money(form.total_amount === '' || form.total_amount == null ? doc.total_amount : form.total_amount, form.currency || doc.currency)}</strong>
                <small className={!form.business_id || errs ? 'is-warn' : ''}>{!form.business_id ? 'חסר שיוך לחברה' : errs ? (errs === 1 ? 'בעיה אחת לבדיקה' : `${errs} בעיות לבדיקה`) : onApproved && waitingAfter > 0 ? `אחרי האישור נפתח המסמך הבא · נשארו ${waitingAfter}` : onApproved ? 'המסמך האחרון לאישור ברשימה' : 'מוכן לאישור'}</small>
              </span>
              <button type="button" className="fin-btn fin-btn--primary" disabled={!!busy || doc.status === 'processing'} onClick={approve}><Icon name="check" size={18} /> {busy === 'approved' ? 'מאשר…' : dirty ? 'שמירה ואישור' : 'אישור'}</button>
            </div>
          )
        })()}
      </div>
      {focus && createPortal(
        <div className={`fin-focus is-${sheet}`} role="dialog" aria-modal="true" aria-label={`המסמך במסך מלא: ${doc.supplier_name || doc.file_name || ''}`} data-testid="doc-focus">
          <div className="fin-focus__top">
            <button type="button" className="fin-btn fin-btn--ghost fin-focus__close" onClick={closeFocus} data-testid="doc-focus-close"><Icon name="close" size={18} /> סגירה</button>
            <span className="fin-focus__title"><strong>{doc.supplier_name || doc.file_name || 'מסמך'}</strong><small>{DOC_TYPE[doc.doc_type] || ''}{doc.doc_number ? ` ${doc.doc_number}` : ''}</small></span>
            {/* the ways to open it (owner, 2026-12-17: "several ways to open documents") */}
            <div className="fin-focus__views" role="group" aria-label="איך לראות את המסמך">
              {[['width', 'רוחב המסך', 'expand', 'רוחב'], ...(isMail ? [] : [['page', 'כל העמוד', 'fitpage', 'עמוד']]), ['close', 'קריאה מקרוב', 'plus', 'מקרוב']]
                .map(([m, label, icon, short]) => (
                <button key={m} type="button" className={`fin-focus__view ${viewMode === m ? 'is-on' : ''}`} aria-pressed={viewMode === m} data-view={m} title={label} onClick={() => window.dispatchEvent(new CustomEvent('fin-view', { detail: { mode: m } }))}><Icon name={icon} size={15} /> {phone ? short : label}</button>
              ))}
              {!isMail && <button type="button" className="fin-focus__view" onClick={openOutside} data-view="outside" aria-label={phone ? 'פתיחה בתצוגה של הטלפון' : 'פתיחה בחלון חדש'} title={phone ? 'פתיחה בתצוגה של הטלפון' : 'פתיחה בחלון חדש'}><Icon name="external" size={15} /><span className="fin-focus__vlabel"> בחלון חדש</span></button>}
              <button type="button" className="fin-focus__view" onClick={async () => saveBlob(await api.fileBlob(doc), doc.file_name || 'document')} data-view="download" aria-label="הורדת הקובץ" title="הורדת הקובץ"><Icon name="download" size={15} /><span className="fin-focus__vlabel"> הורדה</span></button>
            </div>
          </div>
          <div className="fin-focus__doc"><Preview doc={doc} onSaved={onSaved} canEdit={false} />{phone && focusHint && <p className="fin-focus__hint" aria-hidden="true">צביטה בשתי אצבעות או הקשה כפולה להגדלה</p>}</div>
          <section className="fin-focus__sheet" aria-label="הפרטים החשובים">
            <button type="button" className="fin-focus__handle" onClick={() => phone && setSheet((v) => (v === 'open' ? 'peek' : 'open'))} aria-expanded={sheet === 'open'} data-testid="doc-focus-sheet">
              <span className="fin-focus__grip" aria-hidden="true" />
              <span className="fin-focus__sum">
                <strong>{money(form.total_amount === '' || form.total_amount == null ? doc.total_amount : form.total_amount, form.currency || doc.currency)}</strong>
                <small className={form.business_id ? '' : 'is-warn'}>{form.business_id ? nameOf(businesses, form.business_id) : 'חסר שיוך לחברה'}{form.category_id ? ` · ${categories.find((c) => c.id === form.category_id)?.name || ''}` : ''}</small>
              </span>
              <span className="fin-focus__more">{sheet === 'open' ? 'הסתרת הפרטים' : editable ? 'עריכת הפרטים' : 'הפרטים'} <span className="fin-focus__chev" aria-hidden="true" style={{ transform: `rotate(${sheet === 'open' ? 0 : 180}deg)` }}><Icon name="chev" size={14} /></span></span>
            </button>
            {sheet === 'open' && (
              <div className="fin-focus__body">
                <div className="fin-focus__grid">
                  {F({ k: 'supplier_name', wide: true })}
                  {F({ k: 'total_amount', type: 'number' })}
                  {F({ k: 'issue_date', type: 'date' })}
                  {F({ k: 'doc_number' })}
                  {F({ k: 'doc_type', children: <Select value={form.doc_type || ''} onChange={set('doc_type')} disabled={!editable}>{Object.entries(DOC_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select> })}
                  {F({ k: 'business_id', wide: true, children: <Select value={form.business_id || ''} onChange={set('business_id')} disabled={!editable}><option value="">בחרו…</option>{businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select> })}
                  {F({ k: 'category_id', wide: true, conf: 'category', label: 'קטגוריה', children: <Select value={form.category_id || ''} onChange={(e) => pickCategory(e.target.value)} disabled={!editable || !!catBusy}><option value="">בחרו…</option>{categories.filter((c) => c.active !== false || c.id === form.category_id).map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{c.name}</option>)}</Select> })}
                </div>
                {err && <p className="fin-error" role="alert">{err}</p>}
                {editable && (
                  <div className="fin-focus__acts">
                    <button type="button" className="fin-btn" disabled={!!busy || !dirty} onClick={() => save()}>{busy === 'save' ? 'שומר…' : dirty ? 'שמירה' : 'נשמר'}</button>
                    {can('approve') && !incomeDoc && !['approved', 'sent'].includes(doc.status) && <button type="button" className="fin-btn fin-btn--primary" disabled={!!busy || doc.status === 'processing'} onClick={approve}><Icon name="check" size={18} /> {busy === 'approved' ? 'מאשר…' : dirty ? 'שמירה ואישור' : 'אישור'}</button>}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>,
        document.querySelector('.fin') || document.body,
      )}
    </div>
  )
}

function fmt(v, k, businesses, projects) {
  if (v === null || v === undefined || v === '') return '—'
  if (k === 'business_id') return nameOf(businesses, v) || v
  if (k === 'project_id') return nameOf(projects, v) || v
  if (k === 'doc_type') return DOC_TYPE[v] || v
  if (k === 'status') return ({ review: 'לבדיקה', approved: 'מוכן לרו״ח', sent: 'נשלח לרו״ח', rejected: 'נדחה', duplicate: 'כפול', failed: 'שגיאה', processing: 'בעיבוד' })[v] || v
  return String(v)
}

// A supplier seen for the first time waits for a person: the document can't be approved before it. It has to be
// impossible to miss, so it is its own card with a short attention pulse (three beats, then still).
function NewSupplierCallout({ name, canApprove, onApprove, onOpen }) {
  const [busy, setBusy] = useState(false)
  const approve = async () => { setBusy(true); const ok = await onApprove(); if (!ok) setBusy(false) }
  return (
    <div className="fin-field--wide fin-newsup" role="status">
      <span className="fin-newsup__icon" aria-hidden="true"><Icon name="alert" size={20} /></span>
      <div className="fin-newsup__body">
        <strong className="fin-newsup__title">ספק חדש, צריך אישור</strong>
        <span className="fin-newsup__text">
          <button type="button" className="fin-link" onClick={onOpen}>{name}</button> עוד לא מופיע ברשימת הספקים. אחרי האישור המסמך ייבדק שוב ויוכל לעבור לאישור.
        </span>
      </div>
      {canApprove
        ? <button type="button" className="fin-btn fin-btn--newsup fin-newsup__btn" onClick={approve} disabled={busy}><Icon name="check" size={16} /> {busy ? 'מאשר…' : 'אישור הספק'}</button>
        : <span className="fin-muted fin-newsup__text">מנהל צריך לאשר את הספק</span>}
    </div>
  )
}
