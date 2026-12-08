import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Q } from '../lib/paths.js'

/** The bar at the top of every inner screen: always the same way back home. */
export function TopBar({ title, children }) {
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-white">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link
          to={Q()}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 font-semibold text-navy hover:bg-navy/8"
        >
          <ArrowRight className="size-5" aria-hidden />
          ראשי
        </Link>
        <span className="h-6 w-px shrink-0 bg-rule" aria-hidden />
        <h1 className="line-clamp-2 min-w-0 flex-1 leading-tight font-bold sm:text-lg">{title}</h1>
        {children}
      </div>
    </header>
  )
}
