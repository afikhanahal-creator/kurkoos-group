import Spot from './film/Spot.jsx'
import Shot from './Shot.jsx'
import { Icon } from '../library/ui.jsx'
import './tile.css'
/** The picture of a thing, as a small scale model on the paper of its material (data-tone). `ok`: a green tick in its corner, so what it is stays visible when it is done. `now`: they are here. `n`: a number, while it is open */
/** With `scene`, a frame of a film instead of a model: in colour when it is done or when they are here, a blue drawing before */
export default function Tile({ k, scene, full, ok, now, n, size = 60 }) { return <i className={`tl${scene ? ' is-sc' : ''}${ok ? ' is-done' : now ? ' is-here' : ''}`} style={{ '--t': `${size}px` }} aria-hidden="true"><span>{scene ? <Shot k={scene} small plan={!ok && !now && !full} /> : <Spot k={k} still />}</span>{ok ? <b><Icon n="check" size={13} /></b> : n !== undefined ? <b>{n}</b> : null}</i> }
