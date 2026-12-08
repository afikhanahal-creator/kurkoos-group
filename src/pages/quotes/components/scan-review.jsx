import { Check, CircleAlert, CircleCheck, LoaderCircle, Plus, RotateCw, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fileUrl, messageOf, post, RequestError, toBase64 } from '../lib/client.js'
import { zones } from '../lib/images.js'
import { Q } from '../lib/paths.js'
import { StoredImage } from './stored-image.jsx'
import { blankDoc, newId } from '../lib/model.js'
import { formatMoney, lineTotal, sumLines } from '../lib/money.js'
import { compareSum, needsCheck, similarity, totalMismatch } from '../lib/reconcile.js'
import { PhotoPane } from './photo-pane.jsx'
import { TopBar } from './top-bar.jsx'
import { Button, Field, GrowingTextarea, IconButton, NumberInput, toast } from './ui.jsx'

const blankRow = (kind = 'item') => ({
  id: newId(),
  kind,
  text: '',
  qty: kind === 'item' ? 1 : null,
  price: null,
  writtenTotal: null,
  position: null,
  flags: { text: [], qty: [], price: [], row: [] },
  confirmed: false,
})

const manualPage = () => ({
  rows: [blankRow()],
  clientName: { value: '', flags: [] },
  date: { value: '', flags: [] },
  subject: { value: '', flags: [] },
  pageTotal: null,
  pageTotalFlags: [],
  documentTotal: null,
  beforeVat: false,
  engines: [],
})

/** The same detail appears on every page: take the first, and say so when another page reads differently. */
function mergeField(fields) {
  const first = fields.find((f) => f.value) ?? { value: '', flags: [] }
  const others = fields.filter((f) => f !== first && f.value && similarity(f.value, first.value) < 0.8).map((f) => `בעמוד אחר: ${f.value}`)
  return { value: first.value, flags: [...new Set([...first.flags, ...others])] }
}

const FIELDS = [
  ['clientName', 'שם הלקוח', 'text'],
  ['date', 'תאריך', 'date'],
  ['subject', 'נושא העבודה', 'text'],
]

export function ScanReview({ scan, settings, ocrReady }) {
  const [reviews, setReviews] = useState(scan.pages.map((p) => p.review ?? (ocrReady ? null : manualPage())))
  const [errors, setErrors] = useState({})
  const started = useRef(new Set())

  const read = useCallback(
    async (index) => {
      setErrors(({ [index]: _, ...rest }) => rest)
      try {
        const page = scan.pages[index]
        // Enlarged strips of the cleaned page, cut here: the server has no image library.
        const enhanced = await (await fetch(await fileUrl(page.enhancedId))).blob()
        const strips = await Promise.all((await zones(enhanced)).map(toBase64))
        // Two independent readings side by side, each in its own request; then they are compared.
        const results = await Promise.allSettled(
          [0, 1].map((slot) => post('scan-read', { id: scan.id, page: page.pageNo, slot, zones: strips })),
        )
        let review
        try {
          review = await post('scan-finish', { id: scan.id, page: page.pageNo })
        } catch (error) {
          const failed = results.find((r) => r.status === 'rejected')
          throw failed ? failed.reason : error
        }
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
        <p className="mb-5 text-lg">
          כל עמוד נקרא פעמיים, והתוצאות מושוות. זה לוקח בדרך כלל דקה או שתיים. אפשר לצאת ולחזור לכאן ממסך הסריקה.
        </p>
        <ul className="space-y-3">
          {scan.pages.map((page, i) => (
            <li key={page.pageNo} className="panel flex items-center gap-4 p-3">
              <StoredImage id={page.originalId} className="h-24 w-[4.5rem] rounded border border-rule object-cover object-top" />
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
                    קורא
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

function ReviewForm({ scan, settings, reviews }) {
  const navigate = useNavigate()
  const storageKey = `kurkoos-quote-review-${scan.id}`
  const [draft, setDraft] = useState(() => ({
    pages: reviews,
    clientName: mergeField(reviews.map((r) => r.clientName)),
    subject: mergeField(reviews.map((r) => r.subject)),
    date: mergeField(reviews.map((r) => r.date)),
    acceptedSums: [],
  }))
  const [active, setActive] = useState({ page: 0, row: null })
  const [busy, setBusy] = useState(false)
  const restored = useRef(false)

  // Corrections survive a closed tab or a phone call in the middle.
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) setDraft(JSON.parse(saved))
    } catch {}
  }, [storageKey])
  const update = (change) =>
    setDraft((d) => {
      const next = change(d)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {}
      return next
    })

  const setRows = (page, change) =>
    update((d) => ({ ...d, pages: d.pages.map((p, i) => (i === page ? { ...p, rows: change(p.rows) } : p)) }))
  // Any edit to a doubtful row asks for a fresh look, so an approval always refers to what is on screen.
  const patch = (page, id, change) => setRows(page, (rows) => rows.map((r) => (r.id === id ? { ...r, confirmed: false, ...change } : r)))

  const openFields = FIELDS.filter(([key]) => draft[key].flags.length > 0)
  const waiting = useMemo(
    () => draft.pages.flatMap((p, page) => p.rows.filter((r) => needsCheck(r) && !r.confirmed).map((r) => ({ page, id: r.id }))),
    [draft.pages],
  )

  const allRows = draft.pages.flatMap((p) => p.rows)
  const written = draft.pages.map((p) => p.documentTotal).find((t) => t !== null) ?? null
  const overall = compareSum(allRows, written)
  const sums = [
    ...draft.pages.map((p, i) => ({
      key: `p${i}`,
      label: `עמוד ${scan.pages[i].pageNo}`,
      flags: p.pageTotalFlags,
      ...compareSum(p.rows, p.pageTotal),
    })),
    { key: 'all', label: 'כל המסמך', flags: [], ...overall },
  ].filter((s) => s.written !== null)
  const sumKey = (s) => `${s.key}:${s.sum}:${s.written}`
  const openSums = sums.filter((s) => s.matches === false && !draft.acceptedSums.includes(sumKey(s)))
  const ready = waiting.length === 0 && openFields.length === 0 && openSums.length === 0
  const empty = !allRows.some((r) => r.text.trim())
  const left = waiting.length + openFields.length
  const readOnce = draft.pages.some((p) => p.engines.length === 1)

  const goTo = (next) => {
    const target = next ? document.getElementById(`row-${next.id}`) : document.getElementById('sums')
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    if (next) setActive({ page: next.page, row: next.id })
  }
  const jump = () => {
    if (openFields.length) document.getElementById(`field-${openFields[0][0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    else goTo(waiting[0])
  }
  const confirmRow = (page, id) => {
    patch(page, id, { confirmed: true })
    goTo(waiting.find((w) => w.id !== id))
  }

  const approve = async () => {
    setBusy(true)
    try {
      const base = blankDoc(settings, 'quote')
      const doc = await post('scan-approve', {
        id: scan.id,
        type: 'quote',
        data: {
          ...base,
          clientName: draft.clientName.value.trim(),
          subject: draft.subject.value.trim(),
          date: draft.date.value || base.date,
          vatMode: draft.pages.some((p) => p.beforeVat) ? 'before' : base.vatMode,
          lines: allRows
            .filter((r) => r.text.trim() || r.price !== null)
            .map(({ id, kind, text, qty, price }) => ({ id, kind, text: text.trim(), qty, price })),
        },
      })
      localStorage.removeItem(storageKey)
      navigate(Q(`/documents/${doc.id}`), { replace: true })
    } catch (error) {
      if (error instanceof RequestError && typeof error.data.documentId === 'string')
        return navigate(Q(`/documents/${error.data.documentId}`), { replace: true })
      toast(messageOf(error), { bad: true })
      setBusy(false)
    }
  }

  const photo = scan.pages[active.page]
  const activeRow = draft.pages[active.page].rows.find((r) => r.id === active.row)

  return (
    <>
      <TopBar title="בדיקה מול הצילום" />
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:grid lg:grid-cols-2 lg:gap-6">
        <div className="sticky top-16 z-10 -mx-3 h-[34dvh] bg-ground px-3 pt-3 pb-2 sm:mx-0 sm:px-0 lg:top-16 lg:h-[calc(100dvh-4rem)] lg:py-5">
          <PhotoPane
            key={photo.pageNo}
            pageNo={photo.pageNo}
            originalId={photo.originalId}
            enhancedId={photo.enhancedId}
            position={activeRow?.position ?? null}
          />
        </div>

        <main className="pt-2 pb-36 lg:pt-5">
          <p className="mb-4 text-lg">
            {draft.pages.every((p) => p.engines.length === 0)
              ? 'מקלידים את הפרטים מתוך הצילום.'
              : 'זיהוי כתב יד יכול לטעות. כדאי לעבור על כל שורה מול הצילום, ובמיוחד על מה שמסומן בכתום.'}
          </p>
          {readOnce && (
            <p className="mb-4 rounded-lg border border-check-rule bg-check-bg px-4 py-3 text-check">
              אחת משתי הקריאות נכשלה, ולכן חלק מהעמודים לא הושוו. צריך לבדוק בהם כל מספר.
            </p>
          )}

          <section className="panel grid gap-4 p-4 sm:grid-cols-2" aria-label="פרטי המסמך">
            {FIELDS.map(([key, label, type]) => (
              <div key={key} id={`field-${key}`} className={key === 'subject' ? 'sm:col-span-2' : ''}>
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
                    <Reasons items={draft[key].flags} />
                    <Button
                      variant="secondary"
                      className="mt-2 ms-auto"
                      onClick={() => update((d) => ({ ...d, [key]: { ...d[key], flags: [] } }))}
                    >
                      <Check className="size-5" aria-hidden />
                      בדקתי, נכון
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </section>

          {draft.pages.map((page, pageIndex) => (
            <section key={scan.pages[pageIndex].pageNo} className="mt-7" aria-labelledby={`page-${pageIndex}`}>
              <h2 id={`page-${pageIndex}`} className="mb-2 text-xl font-bold">
                עמוד {scan.pages[pageIndex].pageNo}
              </h2>
              <div className="space-y-2">
                {page.rows.map((row) => {
                  const doubtful = needsCheck(row)
                  const mismatch = totalMismatch(row)
                  const total = lineTotal(row)
                  const focus = () => setActive({ page: pageIndex, row: row.id })
                  const mark = (flags) => (flags.length && !row.confirmed ? 'border-check-rule bg-check-bg' : '')
                  return (
                    <div
                      key={row.id}
                      id={`row-${row.id}`}
                      onFocus={focus}
                      onClick={focus}
                      className={`scroll-mt-[40dvh] rounded-xl border bg-white p-3 lg:scroll-mt-24 ${doubtful && !row.confirmed ? 'border-2 border-check-rule' : active.row === row.id ? 'border-steel' : 'border-rule'}`}
                    >
                      <div className="flex items-start gap-1">
                        <div className="min-w-0 flex-1">
                          <GrowingTextarea
                            aria-label={{ item: 'תיאור העבודה', heading: 'כותרת קבוצה', note: 'טקסט חופשי' }[row.kind]}
                            placeholder={{ item: 'תיאור העבודה', heading: 'כותרת', note: 'טקסט חופשי' }[row.kind]}
                            maxLength={2000}
                            className={`${row.kind === 'heading' ? 'font-bold text-navy' : ''} ${mark(row.flags.text)}`}
                            value={row.text}
                            onChange={(e) => patch(pageIndex, row.id, { text: e.target.value })}
                          />
                        </div>
                        <IconButton
                          label="מחיקת השורה"
                          className="hover:text-bad"
                          onClick={(e) => {
                            e.stopPropagation()
                            const at = page.rows.indexOf(row)
                            setRows(pageIndex, (rows) => rows.filter((r) => r.id !== row.id))
                            toast('השורה נמחקה.', {
                              action: {
                                label: 'ביטול המחיקה',
                                run: () => setRows(pageIndex, (rows) => [...rows.slice(0, at), row, ...rows.slice(at)]),
                              },
                            })
                          }}
                        >
                          <Trash2 className="size-5" aria-hidden />
                        </IconButton>
                      </div>
                      {row.kind === 'item' && (
                        <div className="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] gap-2">
                          <label>
                            <span className="text-sm text-soft">כמות</span>
                            <NumberInput
                              value={row.qty}
                              decimals={3}
                              className={mark(row.flags.qty)}
                              onChange={(qty) => patch(pageIndex, row.id, { qty })}
                            />
                          </label>
                          <label>
                            <span className="text-sm text-soft">מחיר ליחידה</span>
                            <NumberInput
                              value={row.price}
                              allowNegative
                              className={mark(row.flags.price)}
                              onChange={(price) => patch(pageIndex, row.id, { price })}
                            />
                          </label>
                          <div className="text-left">
                            <span className="text-sm text-soft">סה&quot;כ</span>
                            <output className="num flex min-h-12 w-full items-center text-lg font-bold">
                              {total === null ? '' : formatMoney(total)}
                            </output>
                          </div>
                        </div>
                      )}
                      {doubtful && !row.confirmed && (
                        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                          <Reasons
                            items={[
                              ...row.flags.text.map((f) => `תיאור: ${f}`),
                              ...row.flags.qty.map((f) => `כמות: ${f}`),
                              ...row.flags.price.map((f) => `מחיר: ${f}`),
                              ...row.flags.row,
                              ...(mismatch ? [mismatch] : []),
                            ]}
                          />
                          <Button
                            variant="secondary"
                            className="ms-auto"
                            onClick={(e) => {
                              e.stopPropagation()
                              confirmRow(pageIndex, row.id)
                            }}
                          >
                            <Check className="size-5" aria-hidden />
                            בדקתי, השורה נכונה
                          </Button>
                        </div>
                      )}
                      {doubtful && row.confirmed && (
                        <p className="mt-1 flex items-center gap-1.5 text-[0.9375rem] text-good">
                          <CircleCheck className="size-5" aria-hidden />
                          נבדק
                        </p>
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
                  <Button key={kind} variant="quiet" onClick={() => setRows(pageIndex, (rows) => [...rows, blankRow(kind)])}>
                    <Plus className="size-5" aria-hidden />
                    {label}
                  </Button>
                ))}
              </div>
            </section>
          ))}

          {sums.length > 0 && (
            <section id="sums" className="panel mt-7 scroll-mt-[40dvh] p-4" aria-labelledby="sums-title">
              <h2 id="sums-title" className="text-xl font-bold">
                השוואת סכומים
              </h2>
              <table className="mt-2 w-full">
                <thead>
                  <tr className="text-[0.9375rem] text-soft">
                    <th className="py-2 text-start font-normal"></th>
                    <th className="py-2 text-left font-normal">לפי החישוב</th>
                    <th className="py-2 text-left font-normal">בכתב היד</th>
                    <th className="w-9"></th>
                  </tr>
                </thead>
                <tbody>
                  {sums.map((s) => (
                    <tr key={s.key} className="border-t border-rule">
                      <td className="py-2 font-semibold">{s.label}</td>
                      <td className="py-2 text-left">
                        <span className="num">{formatMoney(s.sum)}</span>
                      </td>
                      <td className="py-2 text-left">
                        <span className="num">{formatMoney(s.written)}</span>
                      </td>
                      <td className="py-2 ps-2">
                        {s.matches ? (
                          <CircleCheck className="size-6 text-good" aria-label="תואם" />
                        ) : (
                          <CircleAlert className="size-6 text-check" aria-label="לא תואם" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sums
                .filter((s) => s.matches === false)
                .map((s) => (
                  <div key={s.key} className="mt-3 rounded-lg border border-check-rule bg-check-bg p-3 text-check">
                    <p className="font-semibold">
                      {s.label}: יש הפרש של <span className="num">{formatMoney(Math.abs(s.sum - s.written))}</span> מול הסכום שבכתב היד.
                    </p>
                    <label className="mt-1 flex min-h-11 items-center gap-3">
                      <input
                        type="checkbox"
                        className="size-6 accent-navy"
                        checked={draft.acceptedSums.includes(sumKey(s))}
                        onChange={(e) =>
                          update((d) => ({
                            ...d,
                            acceptedSums: e.target.checked ? [...d.acceptedSums, sumKey(s)] : d.acceptedSums.filter((k) => k !== sumKey(s)),
                          }))
                        }
                      />
                      בדקתי, הסכום שבחישוב הוא הנכון
                    </label>
                  </div>
                ))}
            </section>
          )}
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div>
            <span className="num text-xl font-bold text-navy">{formatMoney(sumLines(allRows))}</span>
            <span role="status" className={`block text-[0.9375rem] font-semibold ${ready && !empty ? 'text-good' : 'text-check'}`}>
              {left
                ? left === 1
                  ? 'נשאר דבר אחד לבדיקה'
                  : `נשארו ${left} דברים לבדיקה`
                : openSums.length
                  ? 'יש הפרש בסכומים'
                  : empty
                    ? 'עוד לא הוקלדו עבודות'
                    : 'אפשר ליצור את המסמך'}
            </span>
          </div>
          {ready ? (
            <Button busy={busy} disabled={empty} onClick={approve}>
              יצירת הצעת המחיר
            </Button>
          ) : (
            <Button variant="secondary" onClick={jump}>
              לבדיקה הבאה
            </Button>
          )}
        </div>
      </div>
    </>
  )
}
