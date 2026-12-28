import Measure from './Measure.jsx'
import Shot, { Hero } from './Shot.jsx'
import './pages.css'
/* The head of a page outside the lesson: its name, what it is for, one number that is yours, and a scene of its own. `wide`: from edge to edge. Without it: words on paper, and the scene in a window with a roof */
export default function Banner({ title, sub, scene, wide, have, of, unit, children }) {
  const say = <><h1>{title}</h1>{sub && <p>{sub}</p>}{of > 0 && <div className="bn-n"><b><bdi>{have}</bdi> מתוך {of}</b> <span>{unit}</span><Measure v={have / of} n={of <= 12 ? of : 10} name={unit} text={`${have} מתוך ${of}`} /></div>}{children}</>
  return wide ? <Hero k={scene}>{say}</Hero> : <header className="bn is-gable"><div className="bn-t">{say}</div><span className="bn-w"><Shot k={scene} first /></span></header>
}
