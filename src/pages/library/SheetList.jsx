import { useMemo } from 'react'
import { listOf } from '../../lib/library/sheet-list.js'
import './sheetlist.css'
const V = ({ x }) => (x.num ? <bdi>{x.v}</bdi> : x.v), paint = (k) => (k?.bg ? { background: k.bg, color: k.ink || undefined } : undefined)
const Vals = ({ list }) => <dl>{list.map((x, i) => <div key={i} className={`${x.long ? 'is-long' : ''}${x.l ? '' : ' is-bare'}`}>{x.l && <dt>{x.l}</dt>}<dd className={x.bold ? 'is-bold' : ''}><V x={x} /></dd></div>)}</dl>
/** A worksheet on a phone */
export default function SheetList({ rows }) {
  const list = useMemo(() => listOf(rows), [rows])
  return <div className="sl">{list.map((r, i) => {
    if (r.t === 'line') return <p key={i} className={`sl-line${r.look?.size > 16 ? ' is-h1' : r.look?.bold ? ' is-h2' : ''}${r.look?.bg ? ' is-bar' : ''}`} style={paint(r.look)}><V x={r} /></p>
    if (r.t === 'tiles') return <dl key={i} className="sl-tiles">{r.items.map((x) => <div key={x.l} style={paint(x.look)}><dt>{x.l}</dt><dd><bdi>{x.v}</bdi></dd></div>)}</dl>
    if (r.t === 'grid') return <table key={i} className="sl-grid"><tbody>{r.rows.map((a, k) => <tr key={k}>{a.map((c, j) => <td key={j} style={paint(c.look)}>{c.num ? <bdi>{c.v}</bdi> : c.v}</td>)}</tr>)}</tbody></table>
    const head = <>{r.no !== '' && <i>{r.no}</i>}<b>{r.title}</b></>
    if (r.fold) { const last = r.rest.at(-1); return <details key={i} className="sl-row"><summary>{head}<span>{last.l} <bdi>{last.v}</bdi></span></summary><Vals list={r.rest} /></details> }
    return <div key={i} className={`sl-row${r.strong ? ' is-strong' : ''}${r.rest.length === 1 && !r.rest[0].long && !r.rest[0].l ? ' is-one' : ''}`} style={r.strong ? paint(r.look) : undefined}><p>{head}</p><Vals list={r.rest} /></div>
  })}</div>
}
