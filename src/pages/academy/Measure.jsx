import './measure.css'
/** Progress as the measuring line of a drawing: a mark for every step, the names of the stages above, and a point that walks along it. From right to left.
   v is 0 to 1, n is how many steps, labels are [step where the stage begins, its name]. `small` is for a bar at the top of a screen */
export default function Measure({ v, n = 10, labels, small, name, text }) {
  const at = Math.max(0, Math.min(1, v || 0)), sub = small ? 1 : n <= 5 ? 5 : n <= 12 ? 4 : 1, all = n * sub, end = (i) => (labels[i + 1]?.[0] ?? n) / n
  return <div className={`ms${small ? ' is-s' : ''}${labels ? ' has-l' : ''}`} style={{ '--v': at }} role="progressbar" aria-label={name} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(at * 100)} aria-valuetext={text}>
    {labels && <ol aria-hidden="true">{labels.map(([s, t], i) => <li key={t} className={at >= end(i) ? 'is-ok' : at >= s / n ? 'is-now' : ''} style={{ insetInlineStart: `${(s / n) * 100}%` }}>{t}</li>)}</ol>}
    <div aria-hidden="true">{Array.from({ length: all + 1 }, (_, i) => <s key={i} className={`${i % sub ? '' : 'is-big'}${i / all <= at + 1e-6 && at > 0 ? ' on' : ''}`} style={{ insetInlineStart: `${(i / all) * 100}%`, '--d': i / all }} />)}<i /><b /></div></div>
}
/** The stages of the programme, each at the chapter where it begins */
export const stagesOf = (course, order) => { let k = 0; return course.tracks.map((t) => { const s = k; k += t.ch.filter((n) => order.includes(n)).length; return k > s ? [s, t.title] : null }).filter(Boolean) }
