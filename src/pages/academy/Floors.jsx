/* The five levels are five floors of one house: what stands is solid, what is still ahead is a dashed plan. The same mark goes with a level everywhere, so it is known without reading */
const H = 27, y0 = 170, top = (n) => y0 - H * n
export default function Floors({ lv }) {
  return <svg className="fl" viewBox="0 0 200 184" aria-hidden="true">
    {[1, 2, 3, 4, 5].map((i) => { const y = top(i); return i <= lv ? <g key={i}><rect className="fl-w" x="56" y={y} width="88" height={H} />{i === 1 ? <><rect className="fl-d" x="92" y={y + 8} width="16" height={H - 8} /><rect className="fl-g" x="67" y={y + 8} width="14" height="10" /><rect className="fl-g" x="119" y={y + 8} width="14" height="10" /></> : [67, 93, 119].map((x) => <rect className="fl-g" key={x} x={x} y={y + 7} width="14" height="13" />)}</g> : <rect key={i} className="fl-n" x="56" y={y} width="88" height={H} /> })}
    {lv === 5 ? <path className="fl-r" d={`M48 ${top(5)} 100 10l52 ${top(5) - 10}Z`} /> : <path className="fl-n" d={`M48 ${top(5)} 100 10l52 ${top(5) - 10}`} />}
    <path className="fl-l" d="M12 170h176" />
  </svg>
}
/** Small: five bars, as many full as the level */
export const LevelMark = ({ lv }) => <span className="fm" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= lv ? 'on' : ''} />)}</span>
