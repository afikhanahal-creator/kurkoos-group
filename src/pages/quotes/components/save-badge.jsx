import { CircleAlert, CloudCheck, LoaderCircle } from 'lucide-react'

export function SaveBadge({ state }) {
  if (state === 'idle') return null
  const bad = state === 'error' || state === 'conflict'
  return (
    <span
      role="status"
      className={`inline-flex shrink-0 items-center gap-1.5 text-[0.9375rem] ${bad ? 'font-semibold text-bad' : state === 'saved' ? 'text-good' : 'text-soft'}`}
    >
      {state === 'saved' ? (
        <CloudCheck className="size-5" aria-hidden />
      ) : bad ? (
        <CircleAlert className="size-5" aria-hidden />
      ) : (
        <LoaderCircle className="spin size-5" aria-hidden />
      )}
      {{ saved: 'נשמר', saving: 'שומר', error: 'לא נשמר', conflict: 'לא נשמר' }[state]}
    </span>
  )
}
