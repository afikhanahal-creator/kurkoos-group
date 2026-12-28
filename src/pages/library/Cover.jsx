import { coverOf, groupOf, shortTitle } from '../../lib/library/core.js'
import Plate from '../academy/Plate.jsx'
import './cover.css'

/* The cover of a document: a colour, a picture and the name, drawn here, so it costs no storage and follows a new name by itself.
   A person can choose another picture or colour, or the first page of the document */
const BAND = { student: 'לסטודנט', teacher: 'למנחה', company: 'מסמכי חברה', projects: 'פרויקטים', marketing: 'שיווק', other: 'קבוצת קורקוס', course: 'קורס' }
export const TYPE = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', image: 'תמונה', video: 'וידאו', text: 'טקסט', course: 'קורס', file: 'קובץ' }
export default function Cover({ item, small, as: H = 'span' }) {
  const { art, hue } = coverOf(item)
  if (small) return <span className={`cv is-small is-${hue}`} aria-hidden="true">{art === 'page' ? <img src={item.thumb} alt="" /> : <Plate k={art} idea bare className="ac-spot" />}</span>
  if (art === 'page') return <span className="cv is-page"><img src={item.thumb} alt="" draggable="false" loading="lazy" /><span className="cv-cap"><H className="cv-t">{shortTitle(item)}</H></span></span>
  return <span className={`cv is-${hue}`}><span className="cv-top"><b>{BAND[groupOf(item)]}</b><i>{TYPE[item.kind]}</i></span><span className="cv-pic" aria-hidden="true"><Plate k={art} idea bare className="ac-spot" /></span><H className="cv-t">{shortTitle(item)}</H><span className="cv-foot" aria-hidden="true"><i /><i /><i /><i /></span></span>
}
