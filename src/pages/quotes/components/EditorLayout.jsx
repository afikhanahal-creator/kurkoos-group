import { Copy, Eye, Heading, Image as ImageIcon, MessageSquareText, Pencil, Percent, Plus, Redo2, SlidersHorizontal, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { hasVatColumn, moveBefore, moveLine, newId, newLine, toggleVatColumn } from '../lib/model.js'
import { computeTotals, finalLabel, formatMoney } from '../lib/money.js'
import { useHistory } from '../lib/useHistory.js'
import { DocForm } from './DocForm.jsx'
import { DocPreview } from './DocPreview.jsx'
import { HandwritingCheck } from './HandwritingCheck.jsx'
import { PhotoPane } from './PhotoPane.jsx'
import { IconButton, toast } from './ui.jsx'

const WIDE = window.matchMedia('(min-width: 64rem)')
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      WIDE.addEventListener('change', changed)
      return () => WIDE.removeEventListener('change', changed)
    },
    () => WIDE.matches,
  )

/**
 * The document on the left, where it is edited in place. On the right, the photo it came from (pages of the scan, null while
 * they load), or the form with every field. On a phone the document is too small for typing on it, so it is edited in the
 * form, with the photo above it.
 */
export function EditorLayout({ view, onChange, action, notice, formTop, hasScan = false, scan = null, onBrand, owner = false }) {
  const { change, undo, redo, canUndo, canRedo } = useHistory(onChange)
  const wide = useWide()
  const { data } = view
  const pages = scan?.pages ?? []
  const withPhoto = hasScan && (!scan || pages.length > 0)
  const [side, setSide] = useState(wide ? 'photo' : 'form')
  const photo = withPhoto && side === 'photo'
  const [viewing, setViewing] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [chosenPage, setPageAt] = useState(null)
  const preview = useRef(null)
  const form = useRef(null)
  const goTo = useRef(null)

  // a row of the document keeps the id it had when it was checked against the photo
  const places = useMemo(() => new Map((scan?.pages ?? []).flatMap((p, page) => (p.review?.rows ?? []).map((r) => [r.id, { page, position: r.position }]))), [scan])
  // it opens on the page the document starts with, which may not be the first one photographed
  const pageAt = chosenPage ?? data.lines.map((l) => places.get(l.id)).find(Boolean)?.page ?? 0
  const activate = (id) => {
    setActiveId(id)
    const place = places.get(id)
    if (place) setPageAt(place.page)
  }
  const place = places.get(activeId)

  const showInForm = (id) => {
    const row = id && form.current?.querySelector(`[data-line="${id}"]`)
    if (!row) return
    row.style.scrollMarginTop = photo ? 'calc(36dvh + 5.5rem)' : '9rem'
    row.scrollIntoView({ block: 'start', behavior: 'smooth' })
    row.animate([{ boxShadow: '0 0 0 4px #e0a100' }, { boxShadow: '0 0 0 4px #e0a10000' }], 2200)
  }
  useEffect(() => {
    if (!goTo.current || viewing) return
    showInForm(goTo.current)
    goTo.current = null
  })

  const pickOnPhoto = (position) => {
    const now = new Set(data.lines.map((l) => l.id))
    let near = null
    for (const [id, p] of places) {
      if (p.page === pageAt && p.position !== null && now.has(id) && (!near || Math.abs(p.position - position) < near.far)) near = { id, far: Math.abs(p.position - position) }
    }
    if (!near || near.far >= 60) return
    activate(near.id)
    if (wide) preview.current?.open(near.id, 'text', null, true)
    else showInForm(near.id)
  }

  const setLines = (update, key) => change((d) => ({ ...d, lines: update(d.lines) }), key)
  const reorder = (move) => {
    const before = data.lines
    const after = move(before)
    if (after === before) return false
    setLines(move)
    // back to the old order, keeping whatever was typed, added or removed since
    const order = new Map(before.map((l, i) => [l.id, i]))
    toast('הסדר השתנה.', { action: { label: 'ביטול', run: () => setLines((all) => (all.every((l) => order.has(l.id)) ? [...all].sort((a, b) => order.get(a.id) - order.get(b.id)) : all)) } })
    return true
  }
  const add = (kind, afterId) => insert(newLine(kind), afterId)
  const insert = (line, afterId) => {
    setLines((all) => {
      const at = all.findIndex((l) => l.id === afterId)
      return at < 0 ? [...all, line] : [...all.slice(0, at + 1), line, ...all.slice(at + 1)]
    })
    preview.current?.open(line.id, 'text')
  }
  const activeAt = data.lines.findIndex((l) => l.id === activeId)
  const remove = () => {
    const line = data.lines[activeAt]
    setLines((all) => all.filter((l) => l.id !== line.id))
    activate(data.lines[activeAt + 1]?.id ?? data.lines[activeAt - 1]?.id ?? null)
    if (line.text.trim() || line.price !== null) {
      toast('השורה נמחקה.', { action: { label: 'ביטול המחיקה', run: () => setLines((all) => [...all.slice(0, activeAt), line, ...all.slice(activeAt)]) } })
    }
  }

  const edit = {
    get: (id, field) => (id === null ? data[field] ?? '' : data.lines.find((l) => l.id === id)?.[field] ?? null),
    set: (id, field, value) => {
      const key = `${id} ${field}`
      if (id === null) change((d) => ({ ...d, [field]: value }), key)
      else setLines((all) => all.map((l) => (l.id === id ? { ...l, [field]: value } : l)), key)
    },
    active: activate,
    addAfter: (id) => add('item', id),
    brand: onBrand,
    owner,
    tap: (id) => {
      goTo.current = id
      setViewing(false)
      if (id) activate(id)
    },
    move: (id, beforeId) => reorder((all) => moveBefore(all, id, beforeId)),
    step: (id, by) => reorder((all) => moveLine(all, id, by)),
  }

  const open = (key) => {
    setViewing(key === 'view')
    if (key !== 'view') setSide(key)
  }
  const tabs = [
    ...(wide && withPhoto ? [{ key: 'photo', label: 'הצילום המקורי', Icon: ImageIcon }] : []),
    { key: 'form', label: wide ? 'פרטים והגדרות' : 'עריכה', Icon: wide ? SlidersHorizontal : Pencil },
    ...(!wide && withPhoto ? [{ key: 'photo', label: 'מול הצילום', Icon: ImageIcon }] : []),
    ...(wide ? [] : [{ key: 'view', label: 'תצוגה', Icon: Eye }]),
  ]
  const openTab = viewing && !wide ? 'view' : photo ? 'photo' : 'form'
  const tabBar = tabs.length > 1 && (
    <div className="mb-3 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-[#e4e8ef] p-1">
      {tabs.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={openTab === key}
          onClick={() => open(key)}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap max-sm:gap-1.5 max-sm:text-[0.9375rem] ${openTab === key ? 'bg-white text-navy shadow-sm' : 'text-soft hover:text-navy'}`}
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  )
  const page = pages[Math.min(pageAt, pages.length - 1)]
  const tool = 'flex min-h-11 items-center gap-1.5 rounded-lg border border-rule bg-white px-3 lg:max-xl:px-2 font-semibold text-navy hover:border-navy disabled:opacity-40 disabled:hover:border-rule'
  const keepTyping = (e) => e.preventDefault() // the cell being typed in stays open

  return (
    <>
      <main className={`mx-auto max-w-page px-3 pt-4 pb-32 sm:px-6 lg:grid lg:gap-6 lg:pb-4 ${withPhoto ? 'lg:grid-cols-[minmax(0,1fr)_min(66rem,54%)]' : 'lg:grid-cols-[minmax(0,1fr)_min(54rem,48%)] xl:gap-8'}`}>
        {!wide && tabBar}
        {(wide || !viewing) && (
          <div className={wide && photo ? 'sticky top-20 flex h-[calc(100dvh-6rem)] flex-col' : 'min-w-0'}>
            {wide && tabBar}
            {scan && pages.length > 0 && <HandwritingCheck scan={scan} lines={data.lines} sticky={!photo} onPhotos={photo ? null : () => open('photo')} />}
            {notice}
            {photo && (
              <div className={wide ? 'flex min-h-0 flex-1 flex-col' : 'sticky top-16 z-10 -mx-3 mb-3 flex h-[36dvh] flex-col bg-ground px-3 py-2 sm:mx-0 sm:px-0'}>
                {pages.length > 1 && (
                  <div className="mb-2 flex shrink-0 gap-2" role="group" aria-label="עמודים">
                    {pages.map((p, i) => (
                      <button
                        key={p.pageNo}
                        type="button"
                        aria-pressed={p === page}
                        onClick={() => {
                          setPageAt(i)
                          if (place?.page !== i) setActiveId(null)
                        }}
                        className={`min-h-11 flex-1 rounded-lg border font-semibold ${p === page ? 'border-navy bg-navy text-white' : 'border-rule bg-white hover:border-navy'}`}
                      >
                        עמוד {p.pageNo}
                      </button>
                    ))}
                  </div>
                )}
                <div className="min-h-0 flex-1">
                  {page ? (
                    <PhotoPane pageNo={page.pageNo} originalId={page.originalId} enhancedId={page.enhancedId} position={place && pages[place.page] === page ? place.position : null} onPick={pickOnPhoto} />
                  ) : (
                    <p className="grid h-full place-items-center rounded-xl border border-rule bg-[#e4e8ef] text-soft">הצילום נטען…</p>
                  )}
                </div>
              </div>
            )}
            {!(wide && photo) && (
              <div
                ref={form}
                onFocus={(e) => {
                  const id = e.target.closest('[data-line]')?.dataset.line
                  if (id) activate(id)
                }}
              >
                {formTop}
                <DocForm data={data} number={owner ? view.number : undefined} onChange={(update) => change(update, 'form')} />
              </div>
            )}
          </div>
        )}
        {(wide || viewing) && (
          <section aria-label="המסמך" className="lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-6rem)] lg:flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[#cfd8de] lg:bg-[#e3e9ed]">
            <div className="max-lg:mb-3 lg:border-b lg:border-[#cfd8de] lg:bg-white lg:px-4 lg:py-2.5">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[0.9375rem] leading-snug text-soft">
                  <span className="max-sm:hidden">
                    <b className="block text-lg leading-tight text-navy">עורכים ישר על המסמך</b>
                    לוחצים על מילה או מספר ומתקנים. גוררים שורה כדי להזיז אותה.
                  </span>
                  <span className="sm:hidden">לחיצה על שורה פותחת אותה לעריכה. כותרת גוררים מהנקודות שלידה, עם כל השורות שלה.</span>
                </p>
                <p className="hidden shrink-0 text-left lg:block">
                  <span className="block text-sm leading-tight text-soft">{finalLabel(data.vatMode)}</span>
                  <span className="num text-2xl leading-tight font-bold text-navy">{formatMoney(computeTotals(data).total)}</span>
                </p>
              </div>
              <div role="toolbar" aria-label="שורות" className="mt-2 flex flex-wrap items-center gap-2 max-sm:hidden lg:max-xl:gap-1" onMouseDown={keepTyping}>
                <button type="button" className={tool} title="מתחת לשורה המסומנת, או בסוף" onClick={() => add('item', activeId)}>
                  <Plus className="size-5" aria-hidden />
                  עבודה
                </button>
                <button type="button" className={tool} title="מתחת לשורה המסומנת, או בסוף" onClick={() => add('heading', activeId)}>
                  <Heading className="size-5" aria-hidden />
                  כותרת
                </button>
                <button type="button" className={tool} title="מתחת לשורה המסומנת, או בסוף" onClick={() => add('note', activeId)}>
                  <MessageSquareText className="size-5" aria-hidden />
                  הערה
                </button>
                <button type="button" className={`${tool} ${hasVatColumn(data) ? 'border-navy bg-navy/10!' : ''}`} aria-pressed={hasVatColumn(data)} title="עמודה נוספת עם המחיר של כל שורה כולל מע״מ" onClick={() => change(toggleVatColumn)}>
                  <Percent className="size-5" aria-hidden />
                  <span className="lg:max-[1400px]:sr-only">עמודת מע״מ</span>
                </button>
                <span className="ms-auto flex">
                  <IconButton label="ביטול הפעולה האחרונה (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
                    <Undo2 className="size-5" aria-hidden />
                  </IconButton>
                  <IconButton label="ביצוע מחדש (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
                    <Redo2 className="size-5" aria-hidden />
                  </IconButton>
                  <IconButton label="שכפול השורה המסומנת" disabled={activeAt < 0} onClick={() => insert({ ...data.lines[activeAt], id: newId() }, activeId)}>
                    <Copy className="size-5" aria-hidden />
                  </IconButton>
                </span>
                <button type="button" className={`${tool} enabled:hover:border-bad enabled:hover:text-bad`} title="מחיקת השורה המסומנת" disabled={activeAt < 0} onClick={remove}>
                  <Trash2 className="size-5" aria-hidden />
                  <span className="lg:max-2xl:sr-only">מחיקת השורה</span>
                </button>
              </div>
            </div>
            <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-4 lg:[scrollbar-color:#9fb0ba_transparent] lg:[scrollbar-width:thin]">
              <DocPreview view={view} edit={edit} activeId={activeId} control={preview} />
            </div>
          </section>
        )}
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="block text-sm text-soft">סה&quot;כ</span>
            <span className="num text-xl font-bold text-navy">{formatMoney(computeTotals(data).total)}</span>
          </div>
          {action}
        </div>
      </div>
    </>
  )
}
