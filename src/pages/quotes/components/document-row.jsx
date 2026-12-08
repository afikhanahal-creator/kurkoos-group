import { Link } from 'react-router-dom'
import { Q } from '../lib/paths.js'
import { DOC_TYPES } from '../lib/model.js'
import { formatDate, formatMoney } from '../lib/money.js'

export function DocumentRow({ doc }) {
  return (
    <Link to={Q(`/documents/${doc.id}`)} className="flex min-h-20 items-center gap-4 px-4 py-3 transition-colors hover:bg-ground sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold">{doc.clientName || 'ללא שם לקוח'}</span>
        <span className="block truncate text-[0.9375rem] text-soft">
          {DOC_TYPES[doc.type].label} <span className="num">{doc.number}</span>
          {doc.subject && `, ${doc.subject}`}
        </span>
      </span>
      <span className="shrink-0 text-left">
        <span className="num block text-lg font-bold">{formatMoney(doc.total)}</span>
        <span className="block text-[0.9375rem] text-soft">
          <span className={doc.status === 'sent' ? 'font-semibold text-good' : ''}>{doc.status === 'sent' ? 'נשלח' : 'טיוטה'}</span>
          {'  '}
          <span className="num">{formatDate(doc.date)}</span>
        </span>
      </span>
    </Link>
  )
}
