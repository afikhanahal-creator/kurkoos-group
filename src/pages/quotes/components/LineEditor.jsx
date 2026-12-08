import { ArrowDown, ArrowUp, Copy, Heading, MessageSquareText, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { GROUP_SUGGESTIONS, moveLine, newId, newLine } from '../lib/model.js'
import { formatMoney, lineTotal } from '../lib/money.js'
import { Button, GrowingTextarea, IconButton, NumberInput, toast } from './ui.jsx'

export function LineEditor({ lines, onChange }) {
  const list = useRef(null)
  const focusId = useRef(null)

  useEffect(() => {
    if (!focusId.current) return
    const el = list.current?.querySelector(`[data-line="${focusId.current}"] textarea`)
    focusId.current = null
    el?.focus()
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [lines])

  const add = (kind, afterId) => {
    const line = newLine(kind)
    focusId.current = line.id
    onChange((all) => {
      const at = afterId ? all.findIndex((l) => l.id === afterId) + 1 : all.length
      return [...all.slice(0, at), line, ...all.slice(at)]
    })
  }
  const patch = (id, change) => onChange((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)))
  const move = (id, by) => onChange((all) => moveLine(all, id, by))
  const duplicate = (line) => {
    const copy = { ...line, id: newId() }
    focusId.current = copy.id
    onChange((all) => all.flatMap((l) => (l.id === line.id ? [l, copy] : [l])))
  }
  const remove = (line, index) => {
    onChange((all) => all.filter((l) => l.id !== line.id))
    if (line.text.trim() || line.price !== null) {
      toast('השורה נמחקה.', {
        action: { label: 'ביטול המחיקה', run: () => onChange((all) => [...all.slice(0, index), line, ...all.slice(index)]) },
      })
    }
  }

  return (
    <div className="@container">
      {/* on a wide screen a row of work is one line, under these titles */}
      <div aria-hidden className="mb-1 hidden gap-2 px-2.5 text-sm text-soft @3xl:flex">
        <span className="flex-1 ps-3">תיאור העבודה</span>
        <span className="w-16">כמות</span>
        <span className="w-26">מחיר ליחידה</span>
        <span className="w-24">סה&quot;כ</span>
        <span className="w-40" />
      </div>
      <div ref={list} className="space-y-2 @3xl:space-y-1.5">
        {lines.map((line, index) => {
          const total = lineTotal(line)
          const name = `שורה ${index + 1}`
          const isItem = line.kind === 'item'
          const isHeading = line.kind === 'heading'
          return (
            <div
              key={line.id}
              data-line={line.id}
              role="group"
              aria-label={name}
              className={`rounded-xl border p-2.5 focus-within:border-steel @3xl:p-1.5 @3xl:ps-2.5 ${isItem ? 'border-rule bg-white @3xl:flex @3xl:items-start @3xl:gap-2' : 'sm:flex @3xl:items-center! sm:items-end sm:gap-2'} ${isHeading ? 'border-navy/30 bg-navy/12 not-first:mt-6' : ''} ${line.kind === 'note' ? 'border-steel/30 bg-steel/8' : ''}`}
            >
              <div className={`min-w-0 flex-1 ${isItem ? '' : '@3xl:flex @3xl:items-center @3xl:gap-2'}`}>
                  {!isItem && (
                    <span className={`mb-1 flex shrink-0 items-center gap-1.5 text-[0.9375rem] @3xl:mb-0 @3xl:w-19 font-bold ${isHeading ? 'text-navy' : 'text-steel-deep'}`} aria-hidden>
                      {isHeading ? <Heading className="size-4" /> : <MessageSquareText className="size-4" />}
                      {isHeading ? 'כותרת' : 'הערה'}
                    </span>
                  )}
                  <GrowingTextarea
                    aria-label={{ item: 'תיאור העבודה', heading: 'כותרת קבוצה', note: 'הערה' }[line.kind]}
                    placeholder={{ item: 'תיאור העבודה', heading: 'כותרת, למשל: קומה א', note: 'הערה, ללא מחיר' }[line.kind]}
                    className={isHeading ? 'text-lg font-bold text-navy' : ''}
                    maxLength={2000}
                    value={line.text}
                    onChange={(e) => patch(line.id, { text: e.target.value })}
                  />
              </div>
              <div className={isItem ? 'mt-1.5 flex flex-wrap items-end gap-y-1 @3xl:mt-0 @3xl:shrink-0 @3xl:flex-nowrap @3xl:items-center @3xl:gap-2' : 'contents'}>
                {isItem && (
                  <div className="grid w-full grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 sm:w-auto sm:grid-cols-[4.5rem_7.5rem_7rem] @3xl:grid-cols-[4rem_6.5rem_6rem]">
                    <label>
                      <span className="mb-0.5 block text-sm text-soft @3xl:sr-only">כמות</span>
                      <NumberInput value={line.qty} decimals={3} onChange={(qty) => patch(line.id, { qty })} />
                    </label>
                    <label>
                      <span className="mb-0.5 block text-sm text-soft @3xl:sr-only">מחיר ליחידה</span>
                      <NumberInput value={line.price} allowNegative placeholder="₪" onChange={(price) => patch(line.id, { price })} onEnter={() => add('item', line.id)} />
                    </label>
                    <div>
                      <span className="mb-0.5 block text-left text-sm text-soft @3xl:sr-only">סה&quot;כ</span>
                      <output className="num flex min-h-12 w-full items-center justify-start text-lg font-bold">{total === null ? '' : formatMoney(total)}</output>
                    </div>
                  </div>
                )}
                <div className="ms-auto flex shrink-0 justify-end @3xl:[&>button]:w-10">
                  <IconButton label={`${name}: להעלות${line.kind === 'heading' ? ' עם כל הקבוצה' : ''}`} disabled={index === 0} onClick={() => move(line.id, -1)}>
                    <ArrowUp className="size-5" aria-hidden />
                  </IconButton>
                  <IconButton label={`${name}: להוריד${line.kind === 'heading' ? ' עם כל הקבוצה' : ''}`} disabled={moveLine(lines, line.id, 1) === lines} onClick={() => move(line.id, 1)}>
                    <ArrowDown className="size-5" aria-hidden />
                  </IconButton>
                  <IconButton label={`${name}: שכפול`} onClick={() => duplicate(line)}>
                    <Copy className="size-5" aria-hidden />
                  </IconButton>
                  <IconButton label={`${name}: מחיקה`} className="hover:text-bad" onClick={() => remove(line, index)}>
                    <Trash2 className="size-5" aria-hidden />
                  </IconButton>
                </div>
              </div>
              {line.kind === 'heading' && !line.text && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {GROUP_SUGGESTIONS.map((s) => (
                    <button key={s} type="button" className="min-h-10 rounded-full border border-navy/30 bg-white px-4 text-[0.9375rem] hover:border-navy" onClick={() => patch(line.id, { text: s })}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Button className="col-span-2" onClick={() => add('item')}>
          <Plus className="size-5" aria-hidden />
          הוספת עבודה
        </Button>
        <Button variant="secondary" onClick={() => add('heading')}>
          <Heading className="size-5" aria-hidden />
          כותרת
        </Button>
        <Button variant="secondary" onClick={() => add('note')}>
          <MessageSquareText className="size-5" aria-hidden />
          הערה
        </Button>
      </div>
    </div>
  )
}
