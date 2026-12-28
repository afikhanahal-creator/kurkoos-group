import Spot from './film/Spot.jsx'
import { Icon } from '../library/ui.jsx'
import './tile.css'
/** The picture of a thing, as a small scale model on the paper of its material (data-tone). `ok`: a green tick in its corner, so what it is stays visible when it is done. `now`: they are here. `n`: a number, while it is open */
export default function Tile({ k, ok, now, n, size = 60 }) { return <i className={`tl${ok ? ' is-done' : now ? ' is-here' : ''}`} style={{ '--t': `${size}px` }} aria-hidden="true"><span><Spot k={k} still /></span>{ok ? <b><Icon n="check" size={13} /></b> : n !== undefined ? <b>{n}</b> : null}</i> }
