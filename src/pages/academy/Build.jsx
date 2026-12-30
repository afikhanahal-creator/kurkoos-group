import { useMemo } from 'react'
import { plural } from './say.js'

/* The language of the practice (owner, 2026-12-29): a round is a building site. A right answer is a floor that comes down from the crane, a mistake is a floor in scaffolding,
   and every five right answers of a level are one more building in the street of the student. Each level has a kind of building of its own */
export const KIND = [null, { name: 'בית פרטי', wall: '#fff', glass: '#8fb6c8' }, { name: 'בית דו משפחתי', wall: '#f1dba2', glass: '#6f9db3' }, { name: 'בניין מגורים', wall: '#efcdb9', glass: '#8fb6c8' }, { name: 'בניין משרדים', wall: '#1b6d90', glass: '#c4dfea' }, { name: 'מגדל', wall: '#0b3a50', glass: '#f2c25a' }]
export const PER = 5
const INK = '#07293a'
/* one floor of a building, from its top left corner */
function Storey({ x, y, w, h, k, ground, n = 4 }) {
  const p = KIND[k], gap = w / n, ww = gap * (k === 4 ? 0.78 : 0.5), wh = h * (k === 4 ? 0.6 : 0.52), door = ground && Math.floor(n / 2)
  return <><rect x={x} y={y} width={w} height={h} fill={p.wall} stroke={INK} strokeWidth="2.5" />{Array.from({ length: n }, (_, i) => (i === door ? <rect key={i} x={x + gap * i + (gap - ww) / 2} y={y + h * 0.3} width={ww} height={h * 0.7} fill={k > 3 ? '#fff' : '#105572'} /> : <rect key={i} className="bs-win" x={x + gap * i + (gap - ww) / 2} y={y + h * 0.22} width={ww} height={wh} fill={p.glass} />))}{k === 3 && !ground && <path d={`M${x + 4} ${y + h - 3}h${gap * 1.1}M${x + w - 4 - gap * 1.1} ${y + h - 3}h${gap * 1.1}`} stroke={INK} strokeWidth="3" />}</>
}
function Top({ x, y, w, k }) {
  const m = x + w / 2, r = Math.min(26, w * 0.24)
  if (k === 1) return <path d={`M${x - 8} ${y}L${m} ${y - r}l${w / 2 + 8} ${r}Z`} fill="#b0440f" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
  if (k === 2) return <path d={`M${x - 6} ${y}l${w / 4 + 3} ${-r * 0.8}L${m} ${y}l${w / 4 + 3} ${-r * 0.8}L${x + w + 6} ${y}Z`} fill="#b0440f" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
  if (k === 3) return <g stroke={INK} strokeWidth="2.5"><path d={`M${x + 12} ${y}v-6h22v6M${x + w - 40} ${y}l14 -14h16v14`} fill="#8fb6c8" /><path d={`M${x - 3} ${y}h${w + 6}`} /></g>
  if (k === 4) return <path d={`M${x + w * 0.2} ${y}v-9h${w * 0.6}v9`} fill="#c4dfea" stroke={INK} strokeWidth="2.5" />
  return <g stroke={INK} strokeWidth="2.5"><path d={`M${x + w * 0.24} ${y}v-9h${w * 0.52}v9`} fill="#0b3a50" /><path d={`M${m} ${y - 9}v${-r}`} /><path d={`M${m} ${y - 9 - r}h${w * 0.2}l-5 5 5 5h${-w * 0.2}Z`} fill="#c4242a" strokeWidth="1.5" /></g>
}
/** The site of one round. `got`: true, false or null (an answer the student checked alone) for each question that was answered */
export function Site({ n, got, lv = 3, wide = false }) {
  const W = wide ? 390 : 320, H = wide ? 112 : 430, base = wide ? 100 : 396, x = wide ? 128 : 60, w = wide ? 118 : 150, h = Math.min(wide ? 15 : 46, (wide ? 70 : 262) / n), top = (i) => base - (i + 1) * h, ok = got.filter((v) => v === true || v === null).length, all = got.length === n, mast = x + w + (wide ? 48 : 58), jib = wide ? 12 : 44, sun = [W * (0.09 + 0.1 * (got.length / n)), wide ? 40 - 14 * (got.length / n) : 150 - 70 * (got.length / n)]
  return <svg className={`bs${wide ? ' is-wide' : ''}${all ? ' is-done' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`בונים ${KIND[lv].name}: ${ok} ${ok === 1 ? 'קומה עומדת' : 'קומות עומדות'} מתוך ${n}`}>
    <rect className="bs-sky" width={W} height={H} /><circle className="bs-sun" cx={sun[0]} cy={sun[1]} r={wide ? 9 : 19} />
    <path className="bs-far" d={wide ? `M0 ${base}V74h26V58h22v24h20V66h26v${base - 66}ZM300 ${base}V70h24V52h26v26h40v${base - 78}Z` : `M0 ${base}V270h34v-44h30v70h26v${base - 296}ZM214 ${base}V286h30v-50h28v34h48v${base - 270}Z`} />
    <g className={`bs-crane${all ? ' is-away' : ''}`}><path d={`M${mast} ${base}V${jib}M${mast + 8} ${base}V${jib}M${x - 12} ${jib}H${mast + (wide ? 34 : 44)}M${x + w / 2 - 10} ${jib}L${mast + 4} ${jib - (wide ? 9 : 26)}L${mast + (wide ? 30 : 40)} ${jib}`} />{!wide && <path strokeWidth="1.6" d={Array.from({ length: 14 }, (_, i) => `M${mast} ${jib + 12 + i * 24}l8 12-8 12`).join('')} />}<rect x={mast + (wide ? 22 : 28)} y={jib} width={wide ? 12 : 16} height={wide ? 7 : 14} /><g key={got.length} className="bs-hook"><path d={`M${x + w / 2} ${jib}v${Math.max(6, top(got.length) - jib - (wide ? 12 : 26))}`} />{!all && <rect className="bs-slab" x={x + w / 2 - w * 0.34} y={Math.max(jib + 6, top(got.length) - (wide ? 12 : 26))} width={w * 0.68} height={wide ? 6 : 12} />}</g></g>
    {Array.from({ length: n }, (_, i) => { const v = got[i], y = top(i); if (i >= got.length) return <rect key={i} className="bs-plan" x={x} y={y} width={w} height={h} />; return <g key={i} className={i === got.length - 1 ? (v === false ? 'bs-held' : 'bs-drop') : ''} style={{ '--from': `${-(y - jib)}px` }}>{v === false ? <><rect className="bs-scaf" x={x} y={y} width={w} height={h} /><path className="bs-x" d={[0, 1, 2, 3].map((k) => `M${x + (k * w) / 4} ${y}l${w / 4} ${h}M${x + ((k + 1) * w) / 4} ${y}l${-w / 4} ${h}`).join('')} /></> : <Storey x={x} y={y} w={w} h={h} k={lv} ground={i === 0} />}</g> })}
    {all && <g className="bs-top"><Top x={x} y={top(n - 1)} w={w} k={lv} /></g>}
    <path className="bs-land" d={`M0 ${base}h${W}v${H - base}H0Z`} /><path className="bs-fence" d={wide ? `M8 ${base}v-9M24 ${base}v-9M40 ${base}v-9M56 ${base}v-9M4 ${base - 6}h56` : `M6 ${base}v-20M22 ${base}v-20M38 ${base}v-20M2 ${base - 14}h42`} />
  </svg>
}

/** What the right answers built until now, from the kept answers alone: nothing new is saved. `next`: how many are missing for the next building, at the level that is closest */
export function streetOf(levels) {
  const on = levels.filter((x) => x.total), rows = on.map((x) => ({ lv: x.lv, name: x.name, n: Math.floor(x.right / PER), more: x.right >= x.total ? 0 : Math.min(PER - (x.right % PER), x.total - x.right) })), near = rows.filter((x) => x.more && on.find((y) => y.lv === x.lv).right % PER).sort((a, b) => a.more - b.more)[0] || rows.find((x) => x.more) || null
  return { rows, all: rows.reduce((a, x) => a + x.n, 0), next: near }
}
const SIZE = [null, [44, 1, 17], [54, 1, 19], [40, 3, 14], [46, 4, 13], [36, 6, 13]]
export function Street({ levels }) {
  const s = useMemo(() => streetOf(levels), [levels]), list = useMemo(() => { const left = s.rows.map((r) => ({ ...r })), out = []; while (left.some((r) => r.n)) for (const r of left) if (r.n) { out.push(r.lv); r.n-- } return out }, [s]), show = list.slice(-14), base = 112, plots = Math.max(2, 11 - show.length)
  const placed = show.reduce((a, lv) => [...a, { lv, x: a.length ? a.at(-1).x + SIZE[a.at(-1).lv][0] + 20 : 24 }], []), end = placed.length ? placed.at(-1).x + SIZE[placed.at(-1).lv][0] + 20 : 24, W = Math.max(800, end + plots * 66 + 10), say = s.next && `עוד ${plural(s.next.more, 'תשובה נכונה אחת', 'תשובות נכונות')} ברמת ${s.next.name}, ונבנה ${KIND[s.next.lv].name}`
  return <section className="str" aria-labelledby="st-t"><div className="st-h"><h2 id="st-t">הרחוב שלכם</h2><p><b>{s.all === 0 ? 'המגרש הראשון מחכה.' : `${plural(s.all, 'בניין אחד עומד', 'בניינים עומדים')}.`}</b> {say ? `${say}.` : 'עניתם נכון על כל מה שפתוח.'}</p></div>
    <div className="st-v"><svg viewBox={`0 0 ${W} 130`} preserveAspectRatio="xMaxYMax slice" style={{ minWidth: W }} role="img" aria-label={`ברחוב שלכם ${plural(s.all, 'בניין אחד', 'בניינים')}`}><rect className="bs-sky" width={W} height="130" />
      <g transform={`translate(${W} 0) scale(-1 1)`}>{placed.map(({ lv, x }, i) => { const [w, f, h] = SIZE[lv], y = base - f * h; return <g key={i} className="st-b" style={{ '--i': i }}>{Array.from({ length: f }, (_, k) => <Storey key={k} x={x} y={base - (k + 1) * h} w={w} h={h} k={lv} ground={k === 0} n={3} />)}<Top x={x} y={y} w={w} k={lv} /></g> })}
        {Array.from({ length: plots }, (_, i) => <g key={`p${i}`} className={i ? 'st-p' : 'st-p is-next'}><path d={`M${end + i * 66} ${base}h46v${i ? -4 : -30}h-46Z`} />{i === 0 && <path className="st-post" d={`M${end + 23} ${base - 30}v-16`} />}</g>)}</g>
      <path className="bs-land" d={`M0 ${base}h${W}v18H0Z`} /><path className="st-road" d={`M0 ${base + 10}h${W}`} /></svg></div></section>
}
