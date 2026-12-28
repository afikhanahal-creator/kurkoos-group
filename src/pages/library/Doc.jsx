import { ART, coverOf, shelfInfo, shelfOf, shortTitle, sizeText, typeOf } from '../../lib/library/core.js'
import Cover from './Cover.jsx'
import './doc.css'
/* What a document looks like in a library, for the office and for the students alike. The picture is its own first page. The type is a small label and never the colour of the whole card */
export const Type = ({ i }) => <span className={`ty is-${i.ext === 'pptx' ? 'pptx' : i.kind}`}>{i.kind === 'course' ? 'קורס' : typeOf(`a.${i.ext}`)?.label || i.ext}</span>
/** The first page. Without one: an empty sheet that says so by its look, never an invented page */
export function Preview({ i, small }) {
  if (ART.includes(i.art)) return <span className="dv is-drawn">{small ? <Cover item={i} small /> : <Cover item={i} as="b" />}</span>
  const page = coverOf(i).art === 'page'
  return <span className={`dv${i.kind === 'xlsx' ? ' is-wide' : ''}${small ? ' is-small' : ''}`} aria-hidden="true"><span className={`dv-p${page ? '' : ` is-none is-${i.kind}`}`}>{page ? <img src={i.thumb} alt="" draggable="false" loading="lazy" decoding="async" /> : <b>{small ? '' : shortTitle(i)}</b>}</span></span>
}
/** pages and size: small, and last */
export const factsOf = (i) => [i.pages && (i.pages === 1 ? 'עמוד אחד' : `${i.pages} עמודים`), i.size && sizeText(i.size)].filter(Boolean).join(' · ')
export const layoutOf = (k) => shelfInfo(k)[3]
/** [[shelf, items]] in the order of the shelves, only the ones that hold something */
export const byShelf = (list) => { const g = new Map(); for (const i of list) { const k = shelfOf(i); g.set(k, [...(g.get(k) || []), i]) } return [...g].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])) }
const ORDER = ['study', 'guide', 'work', 'sheet', 'exam', 'teach', 'deck', 'doc']
export const ShelfHead = ({ k, n }) => <header className="sh-h"><h3>{shelfInfo(k)[1]}</h3><p>{shelfInfo(k)[2]}</p><span aria-label={`${n} מסמכים`}>{n}</span></header>
/** must it be read? Said only when the office decided */
export const Must = ({ i }) => (typeof i.must === 'boolean' ? <b className={i.must ? 'mu is-must' : 'mu'}>{i.must ? 'חובה' : 'רשות'}</b> : null)
