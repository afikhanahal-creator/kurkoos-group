import { Eye, Pencil } from 'lucide-react'
import { useState } from 'react'

import { moveBefore, moveLine } from '../lib/model.js'
import { computeTotals, finalLabel, formatMoney } from '../lib/money.js'
import { DocForm } from './DocForm.jsx'
import { DocPreview } from './DocPreview.jsx'
import { toast } from './ui.jsx'

/** Form and live document side by side; on a phone, one at a time. */
export function EditorLayout({ view, onChange, action, notice }) {
  const [tab, setTab] = useState('edit')
  const reorder = (move) => {
    const before = view.data.lines
    const after = move(before)
    if (after === before) return false
    onChange((d) => ({ ...d, lines: move(d.lines) }))
    // back to the old order, keeping whatever was typed, added or removed since
    const place = new Map(before.map((l, i) => [l.id, i]))
    toast('הסדר השתנה.', { action: { label: 'ביטול', run: () => onChange((d) => ({ ...d, lines: d.lines.every((l) => place.has(l.id)) ? [...d.lines].sort((a, b) => place.get(a.id) - place.get(b.id)) : d.lines })) } })
    return true
  }
  const tabs = [
    { key: 'edit', label: 'עריכה', Icon: Pencil },
    { key: 'view', label: 'תצוגה', Icon: Eye },
  ]
  return (
    <>
      <main className="mx-auto max-w-page px-3 pt-4 pb-32 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_min(54rem,48%)] lg:gap-6 lg:pb-4 xl:gap-8">
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-[#e4e8ef] p-1 lg:hidden">
          {tabs.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg font-semibold ${tab === key ? 'bg-white text-navy shadow-sm' : 'text-soft'}`}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
        <div className={tab === 'edit' ? '' : 'hidden lg:block'}>
          {notice}
          <DocForm data={view.data} onChange={onChange} />
        </div>
        <section
          aria-label="תצוגת המסמך"
          className={`${tab === 'view' ? '' : 'hidden'} lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-6rem)] lg:flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[#cfd8de] lg:bg-[#e3e9ed]`}
        >
          <div className="max-lg:mb-2 lg:flex lg:min-h-16 lg:items-center lg:justify-between lg:gap-4 lg:border-b lg:border-[#cfd8de] lg:bg-white lg:px-5 lg:py-2">
            <div>
              <h2 className="hidden text-lg leading-tight font-bold text-navy lg:block">כך המסמך ייראה</h2>
              {view.data.lines.length > 1 && (
                <p className="text-[0.9375rem] text-soft">
                  <span className="pointer-coarse:hidden">אפשר לגרור כותרות ושורות. כותרת עוברת עם כל השורות שלה.</span>
                  <span className="hidden pointer-coarse:inline">גוררים כותרת מהנקודות שלידה, והיא עוברת עם כל השורות שלה.</span>
                </p>
              )}
            </div>
            <p className="hidden shrink-0 text-left lg:block">
              <span className="block text-sm leading-tight text-soft">{finalLabel(view.data.vatMode)}</span>
              <span className="num text-2xl leading-tight font-bold text-navy">{formatMoney(computeTotals(view.data).total)}</span>
            </p>
          </div>
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-4 lg:[scrollbar-color:#9fb0ba_transparent] lg:[scrollbar-width:thin]">
            <DocPreview view={view} onMove={(id, beforeId) => reorder((all) => moveBefore(all, id, beforeId))} onStep={(id, by) => reorder((all) => moveLine(all, id, by))} />
          </div>
        </section>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="block text-sm text-soft">סה&quot;כ</span>
            <span className="num text-xl font-bold text-navy">{formatMoney(computeTotals(view.data).total)}</span>
          </div>
          {action}
        </div>
      </div>
    </>
  )
}
