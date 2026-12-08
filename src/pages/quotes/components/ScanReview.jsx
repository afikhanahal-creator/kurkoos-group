import { ArrowDown, ArrowUp, Check, ChevronLeft, CircleAlert, CircleCheck, LoaderCircle, Plus, RotateCw, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, messageOf, RequestError } from '../lib/client.js'
import { fileUrl, useFiles } from '../lib/files.js'
import { locatorPage, readingStrips } from '../lib/images.js'
import { blankDoc, moveLine, newId } from '../lib/model.js'
import { formatMoney, lineTotal, parseNumber } from '../lib/money.js'
import { compareSum, explainGap, mergeField, reasons, settleTotals } from '../lib/reconcile.js'
import { PhotoPane } from './PhotoPane.jsx'
import { TopBar } from './TopBar.jsx'
import { Button, Field, GrowingTextarea, IconButton, Modal, NumberInput, toast } from './ui.jsx'

const blankRow = (kind = 'item') => ({
  id: newId(),
  kind,
  text: '',
  qty: kind === 'item' ? 1 : null,
  price: null,
  writtenTotal: null,
  position: null,
  flags: { text: [], qty: [], price: [], total: [], row: [] },
  confirmed: false,
})

const manualPage = () => ({
  rows: [blankRow()],
  clientName: [],
  date: [],
  subject: [],
  pageTotal: null,
  pageTotalFlags: [],
  documentTotal: null,
  beforeVat: false,
  engines: [],
})

const FIELDS = [
  ['clientName', 'שם הלקוח', 'text'],
  ['date', 'תאריך', 'date'],
  ['subject', 'נושא העבודה', 'text'],
]

export function ScanReview({ scan, settings, ocrReady }) {
  const [reviews, setReviews] = useState(scan.pages.map((p) => p.review ?? (ocrReady ? null : manualPage())))
  const [errors, setErrors] = useState({})
  const [checking, setChecking] = useState({})
  const started = useRef(new Set())
  const files = useFiles(scan.pages.map((p) => p.originalId))

  const read = useCallback(
    async (index) => {
      setErrors(({ [index]: _, ...rest }) => rest)
      try {
        const page = scan.pages[index]
        const path = `/scans/${scan.id}/pages/${page.pageNo}`
        // The cleaned page and the photo itself: what the cleaning may have wiped off is still seen by the other reading.
        const photo = await fileUrl(page.originalId)
        const whole = await locatorPage(photo)
        const clean = [whole, ...(await readingStrips(await fileUrl(page.enhancedId)))]
        const plain = [whole, ...(await readingStrips(photo))]
        // A call that did not finish in time gets another, quicker try.
        const ask = (action, body) =>
          api(`${path}/${action}`, 'POST', body).catch((error) => {
            if (error.status !== 504) throw error
            return api(`${path}/${action}`, 'POST', { ...body, quick: true })
          })
        const results = await Promise.allSettled([ask('read', { slot: 0, images: clean }), ask('read', { slot: 1, images: plain })])
        if (results.every((r) => r.status === 'rejected')) throw results[0].reason
        setChecking((all) => ({ ...all, [index]: true }))
        // Without the third look there are only more doubts to check by hand, so its failure does not stop the page.
        await ask('check', { images: plain }).catch(() => {})
        const review = await api(`${path}/review`, 'POST')
        setReviews((all) => all.map((r, i) => (i === index ? review : r)))
      } catch (error) {
        setErrors((all) => ({ ...all, [index]: messageOf(error) }))
      }
    },
    [scan],
  )

  useEffect(() => {
    if (!ocrReady) return
    const waiting = scan.pages.flatMap((p, i) => (p.review || started.current.has(i) ? [] : [i]))
    waiting.forEach((i) => started.current.add(i))
    const worker = async () => {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await read(next)
    }
    void Promise.all([worker(), worker(), worker()])
  }, [scan, ocrReady, read])

  if (reviews.every((r) => r !== null)) return <ReviewForm scan={scan} settings={settings} reviews={reviews} />

  return (
    <>
      <TopBar title="קורא את כתב היד" />
      <main className="mx-auto max-w-xl px-4 py-8">
        <p className="mb-5 text-lg">כל עמוד נקרא פעמיים, ואז נבדק שוב שורה אחרי שורה. זה לוקח בדרך כלל שתיים או שלוש דקות. אפשר לצאת ולחזור לכאן ממסך הסריקה.</p>
        <ul className="space-y-3">
          {scan.pages.map((page, i) => (
            <li key={page.pageNo} className="panel flex items-center gap-4 p-3">
              <img src={files[page.originalId]} alt="" className="h-24 w-[4.5rem] rounded border border-rule object-cover object-top" />
              <div className="flex-1" role="status">
                <p className="text-lg font-semibold">עמוד {page.pageNo}</p>
                {errors[i] ? (
                  <>
                    <p className="text-bad">{errors[i]}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => void read(i)}>
                        <RotateCw className="size-5" aria-hidden />
                        ניסיון נוסף
                      </Button>
                      <Button variant="quiet" onClick={() => setReviews((all) => all.map((r, k) => (k === i ? manualPage() : r)))}>
                        להקליד ידנית
                      </Button>
                    </div>
                  </>
                ) : reviews[i] ? (
                  <p className="flex items-center gap-1.5 text-good">
                    <CircleCheck className="size-5" aria-hidden />
                    נקרא
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5 text-soft">
                    <LoaderCircle className="spin size-5" aria-hidden />
                    {checking[i] ? 'בודק שוב כל שורה וכל מספר' : 'קורא'}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>
    </>
  )
}

const Reasons = ({ items }) =>
  items.length ? (
    <ul className="mt-1 text-[0.9375rem] font-semibold text-check">
      {items.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  ) : null

/* "price: another reading saw ₪6,500" is also an offer: one press takes that reading. The text is what the server wrote. */
const OTHER = /^(?:(תיאור|כמות|מחיר): )?(?:בקריאה אחרת|בקריאה השנייה|בעמוד אחר): (.+)$/s
const PART = { תיאור: 'text', כמות: 'qty', מחיר: 'price' }
const NOTHING = 'לא זוהה מספר'

/** Why something needs a look, and the other readings as buttons. */
function Doubts({ items, onTake }) {
  const offers = items.map((r) => OTHER.exec(r)).filter(Boolean)
  const plain = items.filter((r) => !OTHER.test(r))
  return (
    <div className="w-full min-w-0 sm:w-auto sm:flex-1">
      <Reasons items={plain} />
      {offers.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-[0.9375rem] font-semibold text-check">אולי כתוב:</span>
          {offers.map(([all, part, value]) => (
            <button
              key={all}
              type="button"
              title="להחליף לקריאה הזו"
              className="min-h-10 rounded-lg border border-check-rule bg-white px-3 py-1 text-start text-[0.9375rem] hover:border-check hover:bg-check-bg"
              onClick={(e) => {
                e.stopPropagation()
                const field = PART[part] ?? 'text'
                onTake(field, field === 'text' ? value : value === NOTHING ? null : parseNumber(value))
              }}
            >
              {part && part !== 'תיאור' && `${part} `}
              {value === NOTHING ? `בלי ${part}` : value}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const KINDS = { item: 'עבודה עם מחיר', heading: 'כותרת', note: 'טקסט בלי מחיר' }

/** source = the photographed page this belongs to. The order of the pages here is their order in the quote. */
const withSources = (d) => ({
  ...d,
  documentTotal: d.documentTotal !== undefined ? d.documentTotal : (d.pages.map((p) => p.documentTotal).find((t) => t !== null && t !== undefined) ?? null),
  pages: d.pages.map((p, i) => ({ ...p, source: p.source ?? i })),
})

const firstDraft = (reviews) =>
  withSources({
    pages: settleTotals(reviews),
    clientName: mergeField(reviews.map((r) => r.clientName)),
    subject: mergeField(reviews.map((r) => r.subject)),
    date: mergeField(reviews.map((r) => r.date)),
    acceptedSums: [],
  })

/** The sum of the rows beside the sum written by hand, always up to date. */
function SumCheck({ id, label, check, flags = [], accepted, onWritten, onAccept, children }) {
  const { sum, written, matches } = check
  const gap = written === null ? 0 : written - sum
  return (
    <div id={id} className={`mt-3 scroll-mt-[calc(36dvh+9rem)] rounded-xl border-2 p-3 lg:scroll-mt-36 ${matches ? 'border-good/40 bg-good/5' : matches === false && !accepted ? 'border-check-rule bg-check-bg' : 'border-rule bg-white'}`}>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_1.2fr]">
        <div>
          <span className="block text-sm text-soft">{label}: סכום השורות</span>
          <output className="num flex min-h-12 items-center text-xl font-bold">{formatMoney(sum)}</output>
        </div>
        <label>
          <span className="block text-sm text-soft">הסכום שרשום בצילום</span>
          <NumberInput value={written} placeholder="לא רשום" onChange={onWritten} />
        </label>
        <p role="status" className={`col-span-2 flex min-h-12 items-center gap-2 text-lg font-bold sm:col-span-1 ${matches ? 'text-good' : 'text-check'}`}>
          {matches && (
            <>
              <CircleCheck className="size-6 shrink-0" aria-hidden />
              זהה לכתב היד
            </>
          )}
          {matches === false && (
            <>
              <CircleAlert className="size-6 shrink-0" aria-hidden />
              <span>
                {gap > 0 ? 'חסר' : 'עודף של'} <span className="num">{formatMoney(Math.abs(gap))}</span>
              </span>
            </>
          )}
        </p>
      </div>
      {matches === false && (
        <>
          <Reasons items={flags.map((f) => `הסכום בצילום: ${f}`)} />
          {children}
          <label className="mt-1 flex min-h-11 items-center gap-3 text-check">
            <input type="checkbox" className="size-6 accent-navy" checked={accepted} onChange={(e) => onAccept(e.target.checked)} />
            בדקתי, סכום השורות הוא הנכון
          </label>
        </>
      )}
    </div>
  )
}

function ReviewForm({ scan, settings, reviews }) {
  const navigate = useNavigate()
  const storageKey = `kurkoos-quote-review-${scan.id}`
  // Corrections survive a closed tab or a phone call in the middle.
  const [draft, setDraft] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      if (saved?.pages?.length === scan.pages.length) return withSources(saved)
    } catch {}
    return firstDraft(reviews)
  })
  // One page at a time, beside its own photo. 'end' = the customer, the order of the pages and the grand total.
  const [tab, setTab] = useState(draft.pages[0].source)
  const [rowId, setRowId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [askReread, setAskReread] = useState(false)
  const focusId = useRef(null)
  const scrollId = useRef(null)

  const update = (change) =>
    setDraft((d) => {
      const next = change(d)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {}
      return next
    })
  useEffect(() => {
    if (!focusId.current) return
    document.querySelector(`#row-${focusId.current} textarea`)?.focus()
    focusId.current = null
  }, [draft.pages])
  useEffect(() => {
    if (scrollId.current) document.getElementById(scrollId.current)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    else window.scrollTo(0, 0)
    scrollId.current = null
  }, [tab])

  const setPage = (source, change) => update((d) => ({ ...d, pages: d.pages.map((p) => (p.source === source ? { ...p, ...change(p) } : p)) }))
  const setRows = (source, change) => setPage(source, (p) => ({ rows: change(p.rows) }))
  // What a person typed or chose is no longer in doubt. The other doubts of the row stay, and an earlier approval of it is taken back.
  const patch = (source, id, change) =>
    setRows(source, (rows) =>
      rows.map((r) => {
        if (r.id !== id) return r
        const settled = Object.fromEntries(Object.keys(change).filter((key) => r.flags[key]).map((key) => [key, []]))
        return { ...r, confirmed: false, ...change, flags: { ...r.flags, ...settled, ...('price' in change || 'qty' in change ? { total: [] } : {}) } }
      }),
    )
  const addRow = (source, kind, afterId) => {
    const row = blankRow(kind)
    focusId.current = row.id
    setRows(source, (rows) => {
      const at = afterId ? rows.findIndex((r) => r.id === afterId) + 1 : rows.length
      // beside the row above it, so the photo stays where the person is looking
      return [...rows.slice(0, at), { ...row, position: rows[at - 1]?.position ?? null }, ...rows.slice(at)]
    })
  }
  const removeRow = (source, row) => {
    const at = draft.pages.find((p) => p.source === source).rows.findIndex((r) => r.id === row.id)
    setRows(source, (rows) => rows.filter((r) => r.id !== row.id))
    toast('השורה נמחקה.', { action: { label: 'ביטול המחיקה', run: () => setRows(source, (rows) => [...rows.slice(0, at), row, ...rows.slice(at)]) } })
  }

  const sums = new Map(draft.pages.map((p) => [p.source, compareSum(p.rows, p.pageTotal)]))
  const proven = (source) => sums.get(source).matches === true
  const allRows = draft.pages.flatMap((p) => p.rows)
  const overall = compareSum(allRows, draft.documentTotal)
  const sumKey = (key, s) => `${key}:${s.sum}:${s.written}`
  const isAccepted = (key, s) => draft.acceptedSums.includes(sumKey(key, s))
  const accept = (key, s, on) => update((d) => ({ ...d, acceptedSums: on ? [...d.acceptedSums, sumKey(key, s)] : d.acceptedSums.filter((k) => k !== sumKey(key, s)) }))

  const openFields = FIELDS.filter(([key]) => draft[key].flags.length > 0)
  const waiting = draft.pages.flatMap((p) => p.rows.filter((r) => !r.confirmed && reasons(r, proven(p.source)).length).map((r) => ({ source: p.source, id: r.id })))
  const openSums = [
    ...draft.pages.map((p) => [`sum-${p.source}`, `p${p.source}`, sums.get(p.source)]),
    ['sum-all', 'all', overall],
  ].filter(([, key, s]) => s.matches === false && !isAccepted(key, s))
  const ready = waiting.length === 0 && openFields.length === 0 && openSums.length === 0
  const empty = !allRows.some((r) => r.text.trim())
  const left = waiting.length + openFields.length
  const readOnce = draft.pages.some((p) => p.engines.length === 1)
  const byHand = draft.pages.every((p) => p.engines.length === 0)
  const pageNo = (source) => scan.pages[source].pageNo

  const show = (where, id) => {
    if (where === tab) return document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    scrollId.current = id
    setTab(where)
  }
  const openTab = (where) => {
    setRowId(null)
    if (where === tab) window.scrollTo({ top: 0, behavior: 'smooth' })
    setTab(where)
  }
  const showRow = (source, id) => {
    setRowId(id)
    show(source, `row-${id}`)
  }
  // What is left on this page first, then the other pages in their order, then the customer's details.
  const next = (after) => {
    const rows = waiting.filter((w) => w.id !== after)
    const sum = (source) => openSums.find(([id]) => id === `sum-${source}`)
    const order = [tab, ...draft.pages.map((p) => p.source)].filter((x) => x !== 'end')
    for (const source of order) {
      const row = rows.find((w) => w.source === source)
      if (row) return showRow(source, row.id)
      if (sum(source)) return show(source, sum(source)[0])
    }
    if (openFields.length) show('end', `field-${openFields[0][0]}`)
    else show('end', 'sum-all')
  }
  // a click on the photo picks the row that is written there
  const pickRow = (position) => {
    const rows = page?.rows.filter((r) => r.position !== null) ?? []
    const near = rows.reduce((best, r) => (!best || Math.abs(r.position - position) < Math.abs(best.position - position) ? r : best), null)
    if (near && Math.abs(near.position - position) < 60) showRow(page.source, near.id)
  }
  const movePage = (index, by) =>
    update((d) => {
      const pages = [...d.pages]
      ;[pages[index], pages[index + by]] = [pages[index + by], pages[index]]
      return { ...d, pages }
    })
  // Enter goes on to the next box, so a whole page can be checked from the keyboard.
  const enter = (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return
    const boxes = [...e.currentTarget.querySelectorAll('input:not([type=checkbox]), textarea')]
    boxes[boxes.indexOf(e.target) + 1]?.focus()
  }

  const reread = async () => {
    setBusy(true)
    try {
      await api(`/scans/${scan.id}/reread`, 'POST')
      localStorage.removeItem(storageKey)
      window.location.reload()
    } catch (error) {
      toast(messageOf(error), { bad: true })
      setBusy(false)
    }
  }

  const approve = async () => {
    setBusy(true)
    try {
      const base = blankDoc(settings, 'quote')
      const pageTotals = draft.pages.map((p) => p.pageTotal)
      const doc = await api(`/scans/${scan.id}/approve`, 'POST', {
        type: 'quote',
        // the sum on the paper stays with the document, and the editor keeps comparing with it
        written: draft.documentTotal ?? (pageTotals.every((t) => t !== null) ? pageTotals.reduce((a, b) => a + b, 0) : null),
        data: {
          ...base,
          clientName: draft.clientName.value.trim(),
          subject: draft.subject.value.trim(),
          date: draft.date.value || base.date,
          vatMode: draft.pages.some((p) => p.beforeVat) ? 'before' : base.vatMode,
          lines: allRows
            .filter((r) => r.text.trim() || (r.kind === 'item' && r.price !== null))
            .map(({ id, kind, text, qty, price }) => ({ id, kind, text: text.trim(), qty: kind === 'item' ? qty : null, price: kind === 'item' ? price : null })),
        },
      })
      localStorage.removeItem(storageKey)
      navigate(`/documents/${doc.id}`, { replace: true })
    } catch (error) {
      if (error instanceof RequestError && typeof error.data.documentId === 'string') return navigate(`/documents/${error.data.documentId}`, { replace: true })
      toast(messageOf(error), { bad: true })
      setBusy(false)
    }
  }

  const pageIndex = draft.pages.findIndex((p) => p.source === tab)
  const page = draft.pages[pageIndex]
  const photo = scan.pages[page ? page.source : draft.pages[0].source]
  const { source, rows } = page ?? {}
  const check = sums.get(source)
  const name = page && `עמוד ${pageNo(source)}`
  const activeRow = page?.rows.find((r) => r.id === rowId)
  const old = !byHand && reviews.some((r) => r.engines.length > 0 && !r.pageTotals)
  const leftOn = (source) => waiting.filter((w) => w.source === source).length
  const after = page && draft.pages[pageIndex + 1]

  return (
    <>
      <TopBar title="בדיקה מול הצילום" wide />
      <nav aria-label="עמודים" className="sticky top-16 z-20 h-16 border-b border-rule bg-white">
        <div className="mx-auto flex h-full max-w-[104rem] gap-1 overflow-x-auto px-3 sm:px-6">
          {[...draft.pages.map((p) => p.source), 'end'].map((where) => {
            const s = where === 'end' ? overall : sums.get(where)
            const todo = where === 'end' ? openFields.length : leftOn(where)
            const off = s.matches === false && !isAccepted(where === 'end' ? 'all' : `p${where}`, s)
            return (
              <button
                key={where}
                type="button"
                aria-pressed={tab === where}
                onClick={() => openTab(where)}
                className={`flex min-w-28 flex-1 flex-col justify-center border-b-4 px-2 text-start leading-tight sm:px-4 ${tab === where ? 'border-navy' : 'border-transparent hover:bg-ground'}`}
              >
                <span className={`font-bold whitespace-nowrap ${tab === where ? 'text-navy' : 'text-soft'}`}>{where === 'end' ? 'לקוח וסיכום' : `עמוד ${pageNo(where)}`}</span>
                <span className={`text-sm whitespace-nowrap ${off || todo ? 'font-semibold text-check' : 'text-good'}`}>
                  {off ? (
                    <>
                      הפרש <span className="num">{formatMoney(Math.abs(s.written - s.sum))}</span>
                    </>
                  ) : todo ? (
                    `${todo} לבדיקה`
                  ) : (
                    'תקין'
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </nav>
      <div className="mx-auto max-w-[104rem] px-3 sm:px-6 lg:grid lg:grid-cols-2 lg:gap-6">
        <div className="sticky top-32 z-10 -mx-3 flex h-[36dvh] flex-col gap-2 bg-ground px-3 pt-2 pb-2 sm:mx-0 sm:px-0 lg:top-32 lg:h-[calc(100dvh-13.5rem)] lg:pt-4 lg:pb-0">
          <div className="min-h-0 flex-1">
            <PhotoPane pageNo={photo.pageNo} originalId={photo.originalId} enhancedId={photo.enhancedId} position={activeRow?.position ?? null} onPick={pickRow} />
          </div>
        </div>

        <main className="pt-2 pb-36 lg:pt-4" onKeyDown={enter}>
          {old && (
            <div className="mb-4 rounded-xl border-2 border-check-rule bg-check-bg p-4">
              <p className="mb-3 font-semibold text-check">הסריקה הזו נקראה לפני שהקריאה שופרה, ולכן יש בה טעויות והסימון בצילום לא מדויק. כדאי לקרוא אותה שוב.</p>
              <Button onClick={() => setAskReread(true)}>
                <RotateCw className="size-5" aria-hidden />
                לקרוא שוב את כתב היד
              </Button>
            </div>
          )}
          {readOnce && <p className="mb-4 rounded-lg border border-check-rule bg-check-bg px-4 py-3 text-check">אחת משתי הקריאות נכשלה, ולכן חלק מהעמודים לא הושוו. צריך לבדוק בהם כל מספר.</p>}

          {page && (
            <section key={source} aria-label={name}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold">
                  {name} <span className="text-base font-normal text-soft">{leftOn(source) ? `${leftOn(source)} שורות לבדיקה` : 'כל השורות נבדקו'}</span>
                </h2>
                <p className="text-[0.9375rem] text-soft">לחיצה על שורה מראה אותה בצילום, ולחיצה על הצילום פותחת את השורה.</p>
              </div>
              <div aria-hidden className="mb-1 hidden grid-cols-[4.5rem_7.5rem_7rem] gap-2 px-3 text-sm text-soft sm:grid">
                <span>כמות</span>
                <span>מחיר ליחידה</span>
                <span className="text-left">סה&quot;כ</span>
              </div>
              <div className="space-y-2">
                {rows.map((row, at) => {
                  const why = reasons(row, proven(source))
                  const open = why.length > 0 && !row.confirmed
                  const total = lineTotal(row)
                  const focus = () => setRowId(row.id)
                  const mark = (flags) => (open && flags.length ? 'border-check-rule bg-check-bg' : '')
                  const markNumber = (flags) => (proven(source) ? '' : mark(flags))
                  return (
                    <div
                      key={row.id}
                      id={`row-${row.id}`}
                      onFocus={focus}
                      onClick={focus}
                      className={`scroll-mt-[calc(36dvh+9rem)] rounded-xl border-2 bg-white p-2.5 lg:scroll-mt-36 ${rowId === row.id ? 'border-steel' : open ? 'border-check-rule' : 'border-rule'}`}
                    >
                      <GrowingTextarea
                        aria-label={{ item: 'תיאור העבודה', heading: 'כותרת קבוצה', note: 'טקסט חופשי' }[row.kind]}
                        placeholder={{ item: 'תיאור העבודה', heading: 'כותרת', note: 'טקסט חופשי' }[row.kind]}
                        maxLength={2000}
                        className={`${row.kind === 'heading' ? 'font-bold text-navy' : ''} ${mark(row.flags.text)}`}
                        value={row.text}
                        onChange={(e) => patch(source, row.id, { text: e.target.value })}
                      />
                      <div className="mt-1.5 flex flex-wrap items-center gap-y-1">
                      {row.kind === 'item' && (
                        <div className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 sm:w-auto sm:grid-cols-[4.5rem_7.5rem_7rem]">
                          <label>
                            <span className="text-sm text-soft sm:sr-only">כמות</span>
                            <NumberInput value={row.qty} decimals={3} className={markNumber(row.flags.qty)} onChange={(qty) => patch(source, row.id, { qty })} />
                          </label>
                          <label>
                            <span className="text-sm text-soft sm:sr-only">מחיר ליחידה</span>
                            <NumberInput value={row.price} allowNegative className={markNumber(row.flags.price)} onChange={(price) => patch(source, row.id, { price })} />
                          </label>
                          <div className="text-left">
                            <span className="text-sm text-soft sm:sr-only">סה&quot;כ</span>
                            <output className="num flex min-h-12 w-full items-center text-lg font-bold">{total === null ? '' : formatMoney(total)}</output>
                          </div>
                        </div>
                      )}
                        <label className="me-auto sm:ms-2">
                          <span className="sr-only">סוג השורה</span>
                          <select className="min-h-11 rounded-lg bg-transparent pe-2 text-[0.9375rem] text-soft hover:text-navy" value={row.kind} onChange={(e) => patch(source, row.id, { kind: e.target.value })}>
                            {Object.entries(KINDS).map(([kind, label]) => (
                              <option key={kind} value={kind}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {why.length > 0 && row.confirmed && (
                          <span className="me-2 flex items-center gap-1 text-[0.9375rem] text-good">
                            <CircleCheck className="size-5" aria-hidden />
                            נבדק
                          </span>
                        )}
                        <IconButton label={row.kind === 'heading' ? 'להעלות את הכותרת עם השורות שלה' : 'להעלות את השורה'} disabled={at === 0} onClick={() => setRows(source, (all) => moveLine(all, row.id, -1))}>
                          <ArrowUp className="size-5" aria-hidden />
                        </IconButton>
                        <IconButton label={row.kind === 'heading' ? 'להוריד את הכותרת עם השורות שלה' : 'להוריד את השורה'} disabled={moveLine(rows, row.id, 1) === rows} onClick={() => setRows(source, (all) => moveLine(all, row.id, 1))}>
                          <ArrowDown className="size-5" aria-hidden />
                        </IconButton>
                        <IconButton label="הוספת שורה מתחת" onClick={() => addRow(source, 'item', row.id)}>
                          <Plus className="size-5" aria-hidden />
                        </IconButton>
                        <IconButton
                          label="מחיקת השורה"
                          className="hover:text-bad"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeRow(source, row)
                          }}
                        >
                          <Trash2 className="size-5" aria-hidden />
                        </IconButton>
                      </div>
                      {open && (
                        <div className="mt-2 flex flex-wrap items-end justify-between gap-3 rounded-lg bg-check-bg/60 p-2">
                          <Doubts items={why} onTake={(field, value) => patch(source, row.id, { [field]: value })} />
                          <Button
                            variant="secondary"
                            className="ms-auto"
                            onClick={(e) => {
                              e.stopPropagation()
                              patch(source, row.id, { confirmed: true })
                              next(row.id)
                            }}
                          >
                            <Check className="size-5" aria-hidden />
                            בדקתי, השורה נכונה
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  ['item', 'הוספת עבודה'],
                  ['heading', 'כותרת'],
                  ['note', 'טקסט חופשי'],
                ].map(([kind, label]) => (
                  <Button key={kind} variant="quiet" onClick={() => addRow(source, kind)}>
                    <Plus className="size-5" aria-hidden />
                    {label}
                  </Button>
                ))}
              </div>
              <SumCheck
                id={`sum-${source}`}
                label={name}
                check={check}
                flags={page.pageTotalFlags}
                accepted={isAccepted(`p${source}`, check)}
                onWritten={(pageTotal) => setPage(source, () => ({ pageTotal, pageTotalFlags: [] }))}
                onAccept={(on) => accept(`p${source}`, check, on)}
              >
                {explainGap(rows, check.written).map((idea) => {
                  const row = rows.find((r) => r.id === idea.id)
                  return (
                    <div key={row.id} className="mt-2 rounded-lg bg-white p-3">
                      <p>
                        {idea.remove ? (
                          <>אולי השורה „{row.text}” נספרה פעמיים? בלעדיה הסכום זהה לכתב היד.</>
                        ) : (
                          <>
                            אולי בשורה „{row.text}” כתוב <b className="num">{formatMoney(idea.price)}</b> ולא <span className="num">{formatMoney(row.price)}</span>? אז הסכום זהה לכתב היד.
                          </>
                        )}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => showRow(source, row.id)}>
                          לראות בצילום
                        </Button>
                        <Button
                          onClick={() => {
                            if (idea.remove) return removeRow(source, row)
                            const fixed = { ...row, price: idea.price }
                            patch(source, row.id, { price: idea.price, writtenTotal: row.writtenTotal === null ? null : lineTotal(fixed) })
                          }}
                        >
                          {idea.remove ? 'כן, למחוק אותה' : <>כן, כתוב <span className="num">{formatMoney(idea.price)}</span></>}
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </SumCheck>
              <Button className="mt-5 w-full" variant={leftOn(source) || openSums.some(([id]) => id === `sum-${source}`) ? 'secondary' : undefined} onClick={() => openTab(after ? after.source : 'end')}>
                {after ? `להמשיך לעמוד ${pageNo(after.source)}` : 'להמשיך ללקוח ולסיכום'}
                <ChevronLeft className="size-5" aria-hidden />
              </Button>
            </section>
          )}

          {!page && (
            <>
              <h2 className="mb-2 text-xl font-bold">פרטי הלקוח והעבודה</h2>
          <section className="panel mb-7 grid gap-4 p-4 sm:grid-cols-2" aria-label="פרטי המסמך">
            {FIELDS.map(([key, label, type]) => (
              <div key={key} id={`field-${key}`} className={`scroll-mt-[calc(36dvh+9rem)] lg:scroll-mt-36 ${key === 'subject' ? 'sm:col-span-2' : ''}`}>
                <Field label={label}>
                  <input
                    type={type}
                    maxLength={type === 'text' ? 160 : undefined}
                    className={`input ${draft[key].flags.length ? 'border-check-rule bg-check-bg' : ''}`}
                    value={draft[key].value}
                    onChange={(e) => update((d) => ({ ...d, [key]: { value: e.target.value, flags: [] } }))}
                  />
                </Field>
                {draft[key].flags.length > 0 && (
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <Doubts items={draft[key].flags} onTake={(_, value) => update((d) => ({ ...d, [key]: { value, flags: [] } }))} />
                    <Button variant="secondary" className="mt-2 ms-auto" onClick={() => update((d) => ({ ...d, [key]: { ...d[key], flags: [] } }))}>
                      <Check className="size-5" aria-hidden />
                      בדקתי, נכון
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </section>
              {draft.pages.length > 1 && (
                <section className="mb-7" aria-label="סדר העמודים בהצעה">
                  <h2 className="text-xl font-bold">סדר העמודים בהצעה</h2>
                  <p className="mb-2 text-soft">כך הם יופיעו אצל הלקוח, מלמעלה למטה.</p>
                  <ol className="panel divide-y divide-rule">
                    {draft.pages.map((p, index) => (
                      <li key={p.source} className="flex items-center gap-2 p-2 ps-4">
                        <button type="button" className="min-h-11 min-w-0 flex-1 text-start" onClick={() => openTab(p.source)}>
                          <b>עמוד {pageNo(p.source)}</b> <span className="num">{formatMoney(sums.get(p.source).sum)}</span>
                          <span className="block truncate text-[0.9375rem] text-soft">{p.rows.map((r) => r.text).filter(Boolean).slice(0, 3).join(', ')}</span>
                        </button>
                        <IconButton label={`עמוד ${pageNo(p.source)}: להקדים`} disabled={index === 0} onClick={() => movePage(index, -1)}>
                          <ArrowUp className="size-6" aria-hidden />
                        </IconButton>
                        <IconButton label={`עמוד ${pageNo(p.source)}: לאחר`} disabled={index === draft.pages.length - 1} onClick={() => movePage(index, 1)}>
                          <ArrowDown className="size-6" aria-hidden />
                        </IconButton>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <h2 className="text-xl font-bold">כל ההצעה</h2>
              <SumCheck
                id="sum-all"
                label="כל העמודים"
                check={overall}
                accepted={isAccepted('all', overall)}
                onWritten={(documentTotal) => update((d) => ({ ...d, documentTotal }))}
                onAccept={(on) => accept('all', overall, on)}
              />
              {!byHand && (
                <Button variant="quiet" className="mt-5" onClick={() => setAskReread(true)}>
                  <RotateCw className="size-5" aria-hidden />
                  לקרוא שוב את כתב היד
                </Button>
              )}
            </>
          )}
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-[104rem] items-center justify-between gap-4">
          <div>
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span className="num text-xl font-bold text-navy">{formatMoney(overall.sum)}</span>
              {overall.written !== null && (
                <span className={`font-semibold ${overall.matches ? 'text-good' : 'text-check'}`}>
                  {overall.matches ? 'זהה לכתב היד' : <>בכתב היד <span className="num">{formatMoney(overall.written)}</span></>}
                </span>
              )}
            </span>
            <span role="status" className={`block text-[0.9375rem] font-semibold ${ready && !empty ? 'text-good' : 'text-check'}`}>
              {left ? (left === 1 ? 'נשאר דבר אחד לבדיקה' : `נשארו ${left} דברים לבדיקה`) : openSums.length ? 'יש הפרש בסכומים' : empty ? 'עוד לא הוקלדו עבודות' : 'אפשר ליצור את המסמך'}
            </span>
          </div>
          {ready ? (
            <Button busy={busy} disabled={empty} onClick={approve}>
              יצירת הצעת המחיר
            </Button>
          ) : (
            <Button variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => next()}>
              לבדיקה הבאה
            </Button>
          )}
        </div>
      </div>

      {askReread && (
        <Modal title="לקרוא שוב את כתב היד?" onClose={() => setAskReread(false)}>
          <p className="mb-5">כל העמודים ייקראו מחדש מהצילומים. התיקונים וסדר העמודים שנקבעו במסך הזה יימחקו.</p>
          <div className="grid grid-cols-2 gap-3">
            <Button busy={busy} onClick={reread}>
              לקרוא שוב
            </Button>
            <Button variant="secondary" onClick={() => setAskReread(false)}>
              ביטול
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
