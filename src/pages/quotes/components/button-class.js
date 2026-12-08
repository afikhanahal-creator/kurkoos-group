// Apart from ui.tsx, so that server-rendered pages can use it too.
const VARIANTS = {
  primary: 'bg-navy text-white hover:bg-navy-deep border border-navy',
  secondary: 'bg-white text-navy border border-[#bcc4d1] hover:border-navy hover:bg-ground',
  quiet: 'text-navy hover:bg-navy/8 border border-transparent',
  danger: 'bg-white text-bad border border-bad/40 hover:bg-bad/5',
}

export function buttonClass(variant = 'primary', extra = '') {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 py-2 font-semibold transition-colors disabled:opacity-55 ${VARIANTS[variant]} ${extra}`
}
