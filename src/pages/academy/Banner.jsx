import Spot from './film/Spot.jsx'
import './pages.css'
/* The head of every page outside the lesson: one colour, one picture that moves, what the page is for, and one number that is yours */
export default function Banner({ title, sub, spot, hue = 'teal', have, of, unit, children }) {
  return <header className={`bn is-${hue}`}><div className="bn-t"><h1>{title}</h1>{sub && <p>{sub}</p>}{of > 0 && <div className="bn-n"><b><bdi>{have}</bdi> מתוך {of}</b> <span>{unit}</span><i aria-hidden="true"><b style={{ transform: `scaleX(${have / of})` }} /></i></div>}{children}</div><div className="bn-p"><Spot k={spot} /></div></header>
}
