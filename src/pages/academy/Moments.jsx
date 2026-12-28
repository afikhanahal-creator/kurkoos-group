import LogoLoad from './LogoLoad.jsx'
import './moments.css'

/* The small moments between a tap and an answer. All three speak of building, and none of them holds anybody back: nothing here waits, it only shows a wait that is really there */

/** A list that is on its way: the towers of the logo. It appears only after a quarter of a second, so a fast answer does not flash */
export const Wait = ({ label }) => <LogoLoad mark label={label} />
/** Inside a button, while the server checks: three floors light up one after the other */
export const Think = ({ label = 'בודקים' }) => <span className="thk" role="status"><span className="thk-f" aria-hidden="true"><i /><i /><i /></span>{label}</span>
/** The round as a building: a right answer is a floor, a mistake is a floor that still waits. The newest one comes down into its place */
export function Tower({ got, n, big }) {
  const H = 14, W = 64, h = n * H + 26, ok = got.filter((x) => x === true).length
  return <svg className={`tw${big ? ' is-big' : ''}`} viewBox={`0 0 92 ${h}`} role="img" aria-label={`${ok} קומות מתוך ${n}`}>
    <path className="tw-g" d={`M2 ${h - 4}h88`} />
    {Array.from({ length: n }, (_, i) => { const y = h - 4 - (i + 1) * H, v = got[i], last = i === got.length - 1; return <g key={i} className={`${v === true ? 'is-on' : v === false ? 'is-off' : 'is-plan'}${last && v === true ? ' is-new' : ''}`}><rect x="14" y={y} width={W} height={H} />{v === true && [22, 41, 60].map((x) => <rect className="tw-w" key={x} x={x} y={y + 4} width="10" height="6" />)}</g> })}
    {ok === n && <path className="tw-r" d={`M8 ${h - 4 - n * H}L46 ${h - 18 - n * H}l38 14Z`} />}
  </svg>
}
/** What the last answer did to the building, in words. A row of right answers is told only from three and up */
export function towerSay(got, n) {
  let row = 0; for (const x of got.toReversed()) { if (x !== true) break; row++ } const ok = got.filter((x) => x === true).length, last = got.at(-1)
  if (last === undefined || last === null) return ''
  if (last === false) return 'הקומה הזאת מחכה. הרעיון הזה יחזור מחר.'
  if (ok === n) return 'הבניין שלם. כל התשובות נכונות.'
  return `${row >= 3 ? `${row} תשובות נכונות ברצף. ` : ''}${ok === 1 ? 'הקומה הראשונה עומדת.' : `${ok} קומות עומדות.`}`
}
