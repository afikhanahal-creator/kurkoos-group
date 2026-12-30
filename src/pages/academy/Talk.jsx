import { useEffect, useRef, useState } from 'react'
import { fill, moodOf, talkOf } from '../../lib/academy/talk.js'
import { Icon } from '../library/ui.jsx'
import Measure from './Measure.jsx'
import { Verdict } from './Game.jsx'
import Shot from './Shot.jsx'
import Lot from './Lot.jsx'
import { feel, play } from './sound.js'
import './talk.css'

/* A negotiation, across the table. The student sits in Noam's chair: every sentence moves her trust and her price, and what was found out opens answers that were closed.
   The words are in the course file, the counting in src/lib/academy/talk.js */
const FACE = { warm: 'talkwarm', wait: 'talkwait', hurt: 'talkhurt' }, FEEL = { warm: 'סומכת עליכם', wait: 'עוד בודקת אתכם', hurt: 'נפגעה' }
const Table = ({ mood }) => <div className="tl-pic">{Object.entries(FACE).map(([k, s]) => <Shot key={k} k={s} first={k === 'wait'} className={k === mood ? 'is-on' : ''} />)}</div>
/* one line of prices: what was really sold, the limit that was written, and where she is now */
function Line({ t, s, was }) {
  const at = (x) => ((Math.max(t.low, Math.min(t.high, x)) - t.low) / (t.high - t.low)) * 100, high = s.price > s.limit
  return <div className="tl-line" dir="ltr" role="img" aria-label={`המחיר שלה ${s.price}, הגבול שכתבתם ${s.limit}, בתים דומים נמכרו ב-${t.sold.join(' עד ')}`}><i className="tl-ax" />{t.sold.length === 2 && <span className="tl-sold" style={{ left: `${at(t.sold[0])}%`, width: `${at(t.sold[1]) - at(t.sold[0])}%` }}><small>נמכרו באמת</small></span>}<span className="tl-lim" style={{ left: `${at(s.limit)}%` }}><small>הגבול {s.limit}</small></span>{was !== undefined && was !== s.price && <span className="tl-was" style={{ left: `${at(was)}%` }} />}<b className={high ? 'is-high' : ''} style={{ left: `${Math.min(86, Math.max(14, at(s.price)))}%` }}>היא מבקשת {s.price}</b></div>
}
const Trust = ({ v }) => <div className="tl-tr"><p><span>האמון שלה</span><b>{FEEL[moodOf(v)]}</b></p><Measure small v={v / 100} n={10} name="האמון שלה" text={`${v} מתוך 100, ${FEEL[moodOf(v)]}`} /></div>

export default function Talk({ cx }) {
  const t = cx.data.course.talk, kept = cx.data.progress.talk || {}, N = t.steps.length, [picks, setPicks] = useState(() => (kept.now && !talkOf(t, kept.now).over ? kept.now : '')), [on, setOn] = useState(!!picks), [say, setSay] = useState(null), top = useRef(null)
  const s = talkOf(t, picks), last = s.log.at(-1), step = t.steps[picks.length], best = kept.best ? talkOf(t, kept.best) : null, over = s.over && !say, seen = say ? last : null
  useEffect(() => { (top.current?.closest('dialog') || window).scrollTo(0, 0); top.current?.focus({ preventScroll: true }) }, [picks, on, over])
  const choose = (i) => { const p = picks + i, r = talkOf(t, p), x = r.log.at(-1); setPicks(p); cx.save({ talk: { now: r.over ? '' : p, ...(r.over && (!best || r.score > best.score) ? { best: p } : {}) } }); feel(x.good); const more = [x.cold && 'כשאין אמון, היא זזה רק חצי מהדרך.', x.held && t.floor && fill(t.floor.text, { price: x.now.price, limit: t.limit })].filter(Boolean).join(' '); setSay({ ok: x.good, title: x.good ? 'משפט טוב' : 'יש לזה מחיר', text: `${x.o.why}${more ? ` ${more}` : ''}`, label: r.over ? 'לסיכום הפגישה' : 'ממשיכים' }) }
  const again = () => { setPicks(''); setSay(null); setOn(true); cx.save({ talk: { now: '' } }) }
  const head = <header className="ac-top"><Measure small v={picks.length / N} n={N} name="הפגישה" text={`${picks.length} מתוך ${N}`} /><b className="ac-cnt"><bdi>{Math.min(N, picks.length + (say || s.over ? 0 : 1))}</bdi> מתוך {N}</b><a href="#/train" className="ac-ic" aria-label="יציאה. הפגישה נשמרת"><Icon n="close" /></a></header>
  if (!on) return <article className="tlk is-door" ref={top} tabIndex={-1}><Table mood="warm" /><div className="tl-in"><p className="ac-kick">משא ומתן</p><h1>{t.title}</h1><p>{t.intro}</p>{best && <p><b>התוצאה הטובה שלכם: {best.score}</b> מתוך 100</p>}<button type="button" className="ac-btn is-go is-big" onClick={() => { play('tap'); setOn(true) }}><Icon n="play" /> {best ? 'נפגשים שוב' : 'נכנסים לפגישה'}</button><a className="ac-text" href="#/train">חזרה לתרגול</a><small>{t.note}</small></div></article>
  if (over) return <article className="tlk" ref={top} tabIndex={-1}>{head}<End t={t} s={s} best={best} cx={cx} again={again} /></article>
  const line = seen ? seen.o.reply && fill(seen.o.reply, seen.now) : step && !step.you && fill(step.say, s)
  return <article className={`tlk${say ? ' has-v' : ''}`} ref={top} tabIndex={-1}>{head}<div className="tl-g">
    <section className="tl-left"><div className="tl-stage"><Table mood={moodOf(s.trust)} />{line && <p className="tl-say" key={`${picks}${!!say}`} role="status"><span className="ac-sr">רחל אומרת: </span>{line}</p>}</div><Trust v={s.trust} /><Line t={t} s={s} was={seen?.was.price} />
      <div className="tl-f"><b>מה גיליתם</b>{s.facts.length ? <ul>{t.facts.filter(([k]) => s.facts.includes(k)).map(([k, x]) => <li key={k}><Icon n="check" size={16} /> {x}</li>)}</ul> : <p>עוד כלום. שאלה טובה מגלה יותר ממספר.</p>}</div></section>
    <section className="tl-right">{say ? <><p className="ac-kick">אמרתם</p><h2>{fill(last.o.t, last.was)}</h2></> : <><p className="ac-kick">{step.title}</p><h2>{step.you ? fill(step.say, s) : 'מה אתם אומרים?'}</h2><div className="tl-o">{step.opts.map((o, i) => (o.need && !s.facts.includes(o.need) ? <p key={o.t} className="tl-shut"><Icon n="lock" size={18} /> יש כאן עוד תשובה. היא נפתחת למי ששאל בזמן את השאלה הנכונה.</p> : <button type="button" key={o.t} onClick={() => choose(i)}>{fill(o.t, s)}</button>))}</div></>}</section></div>
    {say && <Verdict key={picks} v={say} onNext={() => { setSay(null); if (s.over) play(s.kind === 'deal' ? 'sign' : s.kind === 'walk' ? 'win' : 'tap') }} />}{!say && <p className="ac-dim tl-note">{t.note}</p>}
  </article>
}
const HEAD = { deal: ['סגרתם נכון', 'מחיר בתוך הגבול, ואף אחד לא חתם לבד.'], sign: ['סגרתם, וחתמתם מהר מדי', 'המחיר בתוך הגבול, אבל הדף על השולחן כבר מחייב.'], over: ['סגרתם מעל הגבול', 'זה מרגיש כמו הצלחה, אבל ההפרש יורד ישר מהרווח.'], walk: ['קמתם בזמן', 'המחיר היה מעל מה שהעסקה נושאת. לקום זו החלטה טובה.'], missed: ['השארתם עסקה על השולחן', 'המחיר כבר היה בתוך הגבול שלכם.'], left: ['רחל סיימה את הפגישה', 'בלי אמון, אין עם מי לדבר על מחיר.'] }
function End({ t, s, best, cx, again }) {
  const [h, p] = HEAD[s.kind], miss = t.facts.filter(([k]) => !s.facts.includes(k)), l = cx.data.course.lessons.find((x) => x.n === t.ch), rec = !best || s.score >= best.score
  return <section className="tl-end"><Table mood={s.kind === 'left' || s.kind === 'over' ? 'hurt' : moodOf(s.trust)} /><div className="tl-res">{['deal', 'walk'].includes(s.kind) && <Lot name={s.kind === 'deal' ? 'sign' : 'level'} size={120} />}<h1>{h}</h1><p>{p}</p><ul>{[['התוצאה', s.score, 'מתוך 100'], ['המחיר', s.price, `הגבול הנכון ${t.limit}`], ['האמון', s.trust, 'מתוך 100']].map(([a, b, c]) => <li key={a}><small>{a}</small><b>{b}</b><small>{c}</small></li>)}</ul>{rec && best && s.score > 0 && <p className="ac-good">זו התוצאה הטובה שלכם עד עכשיו.</p>}<div className="ac-row"><button type="button" className="ac-btn is-main is-big" onClick={again}>נפגשים שוב, אחרת</button><a className="ac-btn is-big" href="#/">סיום</a></div></div>
    {miss.length > 0 && <div className="tl-miss"><h2>מה לא גיליתם הפעם</h2><ul>{miss.map(([k, , x]) => <li key={k}><Icon n="lock" size={18} /> {x}</li>)}</ul></div>}
    <div className="tl-log"><h2>הפגישה, משפט אחרי משפט</h2><ol>{s.log.map((x) => <li key={x.i} className={x.good ? 'is-ok' : 'is-no'}><i>{x.good && <Icon n="check" size={16} />}</i><div><small>{t.steps[x.i].title}</small><b>{fill(x.o.t, x.was)}</b><p>{x.o.why}</p></div><em>{x.now.price === x.was.price ? '' : `מ-${x.was.price} ל-${x.now.price}`}</em></li>)}</ol>{l && <a href={`#/c/${l.n}/0`}>ללמוד את זה שוב: {l.title}</a>}<p className="ac-dim">{t.note}</p></div></section>
}
/** The way in, from the toolbox and from the chapter */
export function TalkCard({ cx }) { const t = cx.data.course.talk; if (!t) return null; const k = cx.data.progress.talk || {}, best = k.best && talkOf(t, k.best), mid = k.now && !talkOf(t, k.now).over; return <a className="tl-card" href="#/talk"><span><Shot k="talkwarm" /></span><span><small>משא ומתן</small><b>{t.title}</b><em>{mid ? `באמצע הפגישה, משפט ${k.now.length + 1} מתוך ${t.steps.length}` : best ? `התוצאה שלכם: ${best.score} מתוך 100` : `${t.steps.length} משפטים. כל אחד משנה משהו`}</em></span><Icon n="next" size={24} /></a> }
