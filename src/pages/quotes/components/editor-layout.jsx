import { Eye, Pencil } from 'lucide-react'
import { useState } from 'react'
import { computeTotals, formatMoney } from '../lib/money.js'
import { DocForm } from './doc-form.jsx'
import { DocPreview } from './doc-preview.jsx'

/** Form and live document side by side; on a phone, one at a time. */
export function EditorLayout({ view, onChange, action, notice }) {
  const [tab, setTab] = useState('edit')
  const tabs = [
    { key: 'edit', label: 'עריכה', Icon: Pencil },
    { key: 'view', label: 'תצוגה', Icon: Eye },
  ]
  return (
    <>
      <main className="mx-auto max-w-7xl px-3 pt-4 pb-32 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8 lg:pb-12">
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
        <div
          className={`${tab === 'view' ? '' : 'hidden lg:block'} lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pb-8`}
        >
          <DocPreview view={view} />
        </div>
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
