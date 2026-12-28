/* The three levels are three floors of one house: what stands is solid, what is still ahead is a dashed plan. The same mark goes with a level everywhere, so it is known without reading */
const Y = [128, 86, 44]
export default function Floors({ lv }) {
  return <svg className="fl" viewBox="0 0 200 184" aria-hidden="true">
    {Y.map((y, i) => (i < lv ? <g key={y}><rect className="fl-w" x="46" y={y} width="108" height="42" />{i === 0 ? <><rect className="fl-d" x="90" y={y + 12} width="20" height="30" /><rect className="fl-g" x="60" y={y + 13} width="18" height="14" /><rect className="fl-g" x="122" y={y + 13} width="18" height="14" /></> : [60, 91, 122].map((x) => <rect className="fl-g" key={x} x={x} y={y + 12} width="18" height="18" />)}</g> : <rect key={y} className="fl-n" x="46" y={y} width="108" height="42" />))}
    {lv === 3 ? <path className="fl-r" d="M38 44 100 10l62 34Z" /> : <path className="fl-n" d="M38 44 100 10l62 34" />}
    <path className="fl-l" d="M12 170h176" />
  </svg>
}
/** Small: three bars, as many full as the level */
export const LevelMark = ({ lv }) => <span className="fm" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= lv ? 'on' : ''} />)}</span>
