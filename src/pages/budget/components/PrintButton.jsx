import { Printer } from 'lucide-react'
export const PrintButton = () => (
  <button className="btn noprint" onClick={() => window.print()}>
    <Printer size={18} aria-hidden />
    הדפסה או שמירה כ-PDF
  </button>
)
