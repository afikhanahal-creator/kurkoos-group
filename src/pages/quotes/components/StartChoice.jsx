import { ArrowLeft, Check, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'

/** A small drawing of the document that builds itself, piece by piece: the person sees what each choice gives the customer. */
function Miniature({ internal }) {
  let n = 0
  const at = () => ({ '--d': `${(n++) * 0.28}s` })
  const bar = (w, extra = '') => <span className={`block h-1.5 rounded-full bg-[#c9d3da] ${extra}`} style={{ width: w }} />
  return (
    <div aria-hidden className="q-mini relative mx-auto w-full max-w-56 rounded-lg border border-[#d5dde2] bg-white p-3.5 shadow-[0_10px_30px_-12px_rgb(7_41_58/0.35)]">
      {!internal && (
        <div className="q-build mb-3 flex items-center justify-between gap-2 border-b-2 border-navy pb-2" style={at()}>
          <span className="grid size-7 place-items-center rounded-md bg-navy text-[0.55rem] font-bold text-white">לוגו</span>
          <span className="grid flex-1 gap-1 justify-items-end">{bar('70%', 'bg-navy/70')}{bar('45%')}</span>
        </div>
      )}
      <div className="q-build mb-2.5 grid gap-1" style={at()}>
        <span className="block h-2 w-1/2 rounded-full bg-steel" />
        {!internal && bar('35%')}
      </div>
      {!internal && (
        <div className="q-build mb-2.5 grid gap-1 rounded-md bg-ground p-1.5" style={at()}>
          {bar('55%')}
          {bar('40%')}
        </div>
      )}
      <div className="grid gap-1.5">
        {[0, 1, 2, internal ? 3 : -1, internal ? 4 : -1].filter((i) => i >= 0).map((i) => (
          <div key={i} className="q-build flex items-center gap-2" style={at()}>
            <span className="h-1.5 flex-1 rounded-full bg-[#dbe2e6]" />
            <span className="h-1.5 w-6 rounded-full bg-[#b6c3cc]" />
          </div>
        ))}
      </div>
      <div className="q-build mt-2.5 flex items-center justify-between rounded-md bg-navy px-2 py-1" style={at()}>
        <span className="h-1.5 w-8 rounded-full bg-white/60" />
        <span className="text-[0.6rem] font-bold text-white">₪</span>
      </div>
      {!internal && (
        <div className="q-build mt-3 flex justify-between gap-3" style={at()}>
          <span className="q-sign h-3 flex-1 border-b border-[#8b99a3]" />
          <span className="h-3 flex-1 border-b border-[#8b99a3]" />
        </div>
      )}
    </div>
  )
}

const CHOICES = [
  {
    internal: false,
    label: 'חיצוני',
    lead: 'שולחים ללקוח',
    gets: ['לוגו ופרטי העסק', 'שם הלקוח והפרויקט', 'תנאי תשלום וחתימות'],
  },
  {
    internal: true,
    label: 'פנימי',
    lead: 'לשימוש שלנו',
    gets: ['רק העבודות והסכומים', 'הערות לצוות', 'בלי לוגו, נמען וחתימות'],
  },
]

const STEPS = ['בוחרים סוג', 'ממלאים עבודות ומחירים', 'שולחים PDF, Word או קישור']

/** The first screen of a new document: which kind of document are we building? */
export function StartChoice({ typeLabel, onPick, switchLink }) {
  return (
    <main className="q-start mx-auto max-w-5xl px-4 pt-6 pb-24 sm:px-6 sm:pt-10">
      <ol className="q-fade mb-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[0.9375rem] text-soft" aria-label="השלבים">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`grid size-7 place-items-center rounded-full text-sm font-bold ${i === 0 ? 'bg-navy text-white' : 'border border-rule bg-white'}`}>{i + 1}</span>
            <span className={i === 0 ? 'font-semibold text-navy' : ''}>{s}</span>
            {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-rule max-sm:hidden" />}
          </li>
        ))}
      </ol>

      <h1 className="q-fade mb-2 text-center text-3xl font-bold text-navy sm:text-4xl">איזו {typeLabel} בונים?</h1>
      <p className="q-fade mb-8 text-center text-lg text-soft">
        בוחרים קודם את סוג המסמך. אפשר לשנות אותו בכל רגע, והפרטים לא הולכים לאיבוד.
      </p>

      <div className="grid gap-5 sm:grid-cols-2" role="group" aria-label="סוג המסמך">
        {CHOICES.map((c, i) => (
          <button
            key={c.label}
            type="button"
            data-choice={c.internal ? 'internal' : 'external'}
            onClick={() => onPick(c.internal)}
            className="q-ring q-card group relative flex flex-col items-stretch gap-4 rounded-2xl p-5 text-start sm:p-6"
            style={{ '--i': i }}
          >
            {!c.internal && <span className="absolute -top-3 start-5 rounded-full bg-steel px-3 py-0.5 text-sm font-semibold text-white">הכי נפוץ</span>}
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-2xl font-bold text-navy">{c.label}</span>
              <span className="text-[0.9375rem] font-semibold text-steel">{c.lead}</span>
            </span>
            <span className="rounded-xl bg-ground p-4">
              <Miniature internal={c.internal} />
            </span>
            <span className="grid gap-1.5">
              {c.gets.map((g) => (
                <span key={g} className="flex items-center gap-2 text-[0.9375rem]">
                  <Check className="size-4 shrink-0 text-good" strokeWidth={2.5} aria-hidden />
                  {g}
                </span>
              ))}
            </span>
            <span className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-xl bg-navy text-lg font-semibold text-white transition-colors group-hover:bg-steel">
              בונים {c.label === 'חיצוני' ? 'מסמך חיצוני' : 'מסמך פנימי'}
              <ArrowLeft className="q-nudge size-5" aria-hidden />
            </span>
          </button>
        ))}
      </div>

      <div className="q-fade mt-8 flex flex-col items-center gap-2 text-[0.9375rem] sm:flex-row sm:justify-center sm:gap-6">
        <Link to="/scan" className="inline-flex min-h-11 items-center gap-2 font-semibold text-steel hover:underline">
          <ScanLine className="size-5" aria-hidden />
          יש לי הצעה בכתב יד: לסרוק אותה
        </Link>
        {switchLink}
      </div>
    </main>
  )
}
