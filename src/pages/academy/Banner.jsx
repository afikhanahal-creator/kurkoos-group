import Spot from './film/Spot.jsx'
import Measure from './Measure.jsx'
import './pages.css'
/* The head of every page outside the lesson: its name, one scale model, what the page is for, and one number that is yours */
export default function Banner({ title, sub, spot, have, of, unit, children }) {
  return <header className="bn"><div className="bn-t"><h1>{title}</h1>{sub && <p>{sub}</p>}{of > 0 && <div className="bn-n"><b><bdi>{have}</bdi> מתוך {of}</b> <span>{unit}</span><Measure v={have / of} n={of <= 12 ? of : 10} name={unit} text={`${have} מתוך ${of}`} /></div>}{children}</div><div className="bn-p"><Spot k={spot} /></div></header>
}
