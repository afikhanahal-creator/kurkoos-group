import { ArrowDown, ArrowUp, Copy, Heading, Plus, Trash2, Type } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { GROUP_SUGGESTIONS, newId, newLine } from '../lib/model.js'
import { formatMoney, lineTotal } from '../lib/money.js'
import { Button, GrowingTextarea, IconButton, NumberInput, toast } from './ui.jsx'

const COLUMNS = 'lg:grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_6.5rem]'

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
  const move = (id, by) =>
    onChange((all) => {
      const from = all.findIndex((l) => l.id === id)
      const to = from + by
      if (from < 0 || to < 0 || to >= all.length) return all
      const next = [...all]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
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
    <div>
      <div className={`hidden gap-2 px-4 pb-2 text-[0.9375rem] font-semibold text-soft lg:grid ${COLUMNS}`} aria-hidden>
        <span>תיאור העבודה</span>
        <span>כמות</span>
        <span>מחיר ליחידה</span>
        <span className="text-left">סה&quot;כ</span>
      </div>
      <div ref={list} className="space-y-3">
        {lines.map((line, index) => {
          const total = lineTotal(line)
          const name = `שורה ${index + 1}`
          const isItem = line.kind === 'item'
          return (
            <div
              key={line.id}
              data-line={line.id}
              role="group"
              aria-label={name}
              className={`rounded-xl border p-3 lg:px-4 ${line.kind === 'heading' ? 'border-navy/25 bg-navy/5' : 'border-rule bg-white'}`}
            >
              <div className={isItem ? `grid grid-cols-[5rem_minmax(0,1fr)_minmax(0,1fr)] gap-2 ${COLUMNS}` : ''}>
                <div className="col-span-3 lg:col-span-1">
                  <GrowingTextarea
                    aria-label={{ item: 'תיאור העבודה', heading: 'כותרת קבוצה', note: 'טקסט חופשי' }[line.kind]}
                    placeholder={{ item: 'תיאור העבודה', heading: 'כותרת, למשל: קומה א', note: 'טקסט חופשי, ללא מחיר' }[line.kind]}
                    className={line.kind === 'heading' ? 'font-bold text-navy' : ''}
                    maxLength={2000}
                    value={line.text}
                    onChange={(e) => patch(line.id, { text: e.target.value })}
                  />
                </div>
                {isItem && (
                  <>
                    <label>
                      <span className="mb-0.5 block text-sm text-soft lg:sr-only">כמות</span>
                      <NumberInput value={line.qty} decimals={3} onChange={(qty) => patch(line.id, { qty })} />
                    </label>
                    <label>
                      <span className="mb-0.5 block text-sm text-soft lg:sr-only">מחיר ליחידה</span>
                      <NumberInput
                        value={line.price}
                        allowNegative
                        placeholder="₪"
                        onChange={(price) => patch(line.id, { price })}
                        onEnter={() => add('item', line.id)}
                      />
                    </label>
                    <div>
                      <span className="mb-0.5 block text-left text-sm text-soft lg:sr-only">סה&quot;כ</span>
                      <output className="num flex min-h-12 w-full items-center justify-start text-lg font-bold">
                        {total === null ? '' : formatMoney(total)}
                      </output>
                    </div>
                  </>
                )}
              </div>
              {line.kind === 'heading' && !line.text && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {GROUP_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="min-h-10 rounded-full border border-navy/30 bg-white px-4 text-[0.9375rem] hover:border-navy"
                      onClick={() => patch(line.id, { text: s })}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-1 flex justify-end">
                <IconButton label={`${name}: להעלות`} disabled={index === 0} onClick={() => move(line.id, -1)}>
                  <ArrowUp className="size-5" aria-hidden />
                </IconButton>
                <IconButton label={`${name}: להוריד`} disabled={index === lines.length - 1} onClick={() => move(line.id, 1)}>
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
          <Type className="size-5" aria-hidden />
          טקסט חופשי
        </Button>
      </div>
    </div>
  )
}
