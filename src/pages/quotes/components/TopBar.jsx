import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

/* the picture has empty margins at its sides; the negative margins of its users line it up with the text */
export const KurkoosLogo = ({ className = '' }) => <img src="/kurkoos-logo-h.svg" alt="קבוצת קורקוס" className={`w-auto ${className}`} />

/** The bar at the top of every inner screen: always the same way back home. wide = as wide as the screen under it. */
export function TopBar({ title, titleAction, wide = false, children }) {
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-white">
      <div className={`mx-auto flex min-h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6 ${wide ? 'max-w-[104rem]' : 'max-w-7xl'}`}>
        <Link to="/" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg pe-2 font-semibold text-navy hover:bg-navy/8">
          <ArrowRight className="size-5" aria-hidden />
          ראשי
        </Link>
        <span className="h-6 w-px shrink-0 bg-rule" aria-hidden />
        <h1 className="line-clamp-2 min-w-0 leading-tight font-bold sm:text-lg">{title}</h1>
        {titleAction}
        <span className="flex-1" />
        {children}
        <KurkoosLogo className="-me-6 hidden h-10 lg:block" />
      </div>
    </header>
  )
}
