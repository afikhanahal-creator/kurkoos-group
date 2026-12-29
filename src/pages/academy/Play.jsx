import { useEffect, useMemo, useState } from 'react'
import { GAMES, gameItems, mixed } from '../../lib/academy/core.js'
import { Icon } from '../library/ui.jsx'
import Lot, { warmLot } from './Lot.jsx'
import { feel as buzz } from './sound.js'

/* Short games made from the chapter itself, so a chapter that is edited in the admin gets its games with it and nothing is written here.
   ideas: which idea is it · words: a word and its meaning · steps: put them in order · traps: a mistake or a right step.
   A wrong tap is never the end: it says so, and they try again. What is kept is how many were right the first time */
const Dots = ({ at, of }) => <div className="pl-dots" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < at ? 'is-done' : i === at ? 'is-on' : ''} />)}</div>
const Status = ({ children, ok }) => <p role="status" className={`pl-say${ok ? ' is-ok' : ''}`}>{children}</p>

function Ideas({ l, items, end }) {
  const order = useMemo(() => mixed(items.length, l.n + 1), [items, l.n]), [at, setAt] = useState(0), [miss, setMiss] = useState([]), [bad, setBad] = useState(0), i = order[at]
  const opts = useMemo(() => mixed(3, l.n + at).map((k) => (i + k * Math.max(1, Math.floor(items.length / 3))) % items.length), [i, at, items, l.n])
  /* the right one is stamped for a moment before the next card, so the eye sees what was solved */
  const [hit, setHit] = useState(null), pick = (k) => { if (hit !== null) return; if (k !== i) { buzz(false); setMiss([...miss, k]); return } buzz(true, at); setHit(k); setTimeout(() => { setHit(null); const b = bad + (miss.length ? 1 : 0); if (at + 1 === order.length) { end(items.length - b); return } setBad(b); setMiss([]); setAt(at + 1) }, 720) }
  return <><Dots at={at} of={items.length} /><div className="pl-duo"><blockquote className={`pl-quote is-sign${hit !== null ? ' is-hit' : ''}`} key={at}>{items[i][1]}{hit !== null && <Lot name="stamp" size={110} speed={1.3} className="is-on" />}</blockquote><div className="pl-opts">{opts.map((k) => <button type="button" key={k} disabled={miss.includes(k)} className={miss.includes(k) ? 'is-bad' : hit === k ? 'is-ok' : ''} onClick={() => pick(k)}>{items[k][0]}</button>)}</div></div><Status>{miss.length ? 'לא זה. קוראים שוב, ומנסים אחרת.' : 'איזה רעיון מהפרק מסתתר כאן?'}</Status></>
}
const ROUND = 4
function Words({ l, items, end }) {
  const rounds = useMemo(() => { const o = mixed(items.length, l.n + 2), n = Math.ceil(o.length / ROUND), out = Array.from({ length: n }, () => []); o.forEach((x, i) => out[i % n].push(x)); return out }, [items, l.n])
  const [r, setR] = useState(0), [on, setOn] = useState(null), [ok, setOk] = useState([]), [no, setNo] = useState(null), [bad, setBad] = useState([]), here = rounds[r], right = useMemo(() => mixed(here.length, r + 3).map((k) => here[k]), [here, r]), full = here.every((k) => ok.includes(k))
  const match = (k) => { if (on === null) return; if (k !== on) { buzz(false); setNo(k); setBad((b) => (b.includes(on) ? b : [...b, on])); return } buzz(true); const n = [...ok, k]; setOk(n); setOn(null); setNo(null); if (n.length === items.length) end(items.length - bad.length) }
  return <>{rounds.length > 1 && <Dots at={r} of={rounds.length} />}<div className="pl-match"><div role="group" aria-label="מילים">{here.map((k) => <button type="button" key={k} disabled={ok.includes(k)} aria-pressed={on === k} className={ok.includes(k) ? 'is-ok' : on === k ? 'is-on' : ''} onClick={() => { setOn(k); setNo(null) }}><b>{items[k][0]}</b></button>)}</div><div role="group" aria-label="פירושים">{right.map((k) => <button type="button" key={k} disabled={ok.includes(k) || on === null} className={ok.includes(k) ? 'is-ok' : no === k ? 'is-bad' : ''} onClick={() => match(k)}>{items[k][1]}</button>)}</div></div>
    {full && r + 1 < rounds.length ? <button type="button" className="ac-btn is-main" onClick={() => { setR(r + 1); setNo(null) }}>לסיבוב הבא</button> : <Status>{no !== null ? 'לא מתאים. בוחרים פירוש אחר.' : on === null ? 'בוחרים מילה.' : <>מה הפירוש של <b>{items[on][0]}</b>?</>}</Status>}</>
}
function Steps({ l, items, end }) {
  const mix = useMemo(() => mixed(items.length, l.n + 4), [items, l.n]), [done, setDone] = useState(0), [bad, setBad] = useState([]), [no, setNo] = useState(null)
  const pick = (i) => { if (i < done) return; if (i !== done) { buzz(false); setNo(i); setBad((b) => (b.includes(done) ? b : [...b, done])); return } buzz(true); setNo(null); setDone(done + 1); if (done + 1 === items.length) end(items.length - bad.length) }
  return <><Status>{no !== null ? 'עוד לא. מה חייב לקרות לפני זה?' : done ? `יפה. מה הצעד ה-${done + 1}?` : 'מה עושים ראשון? לוחצים לפי הסדר.'}</Status><div className="lv-order">{mix.map((i) => <button type="button" key={i} disabled={i < done} className={i < done ? 'is-ok' : no === i ? 'is-bad' : ''} aria-label={`${items[i][0]}${i < done ? `, צעד ${i + 1}` : ''}`} onClick={() => pick(i)}><i>{i < done ? i + 1 : '?'}</i><b>{items[i][0]}</b></button>)}</div></>
}
function Traps({ l, items, end }) {
  /* half of the cards are the mistake, half are what to do instead */
  const cards = useMemo(() => mixed(items.length, l.n + 5).map((k, i) => ({ k, trap: (i + l.n) % 2 === 0 })), [items, l.n]), [at, setAt] = useState(0), [said, setSaid] = useState(null), [good, setGood] = useState(0), c = cards[at], x = items[c.k], ok = said === c.trap
  const say = (v) => { setSaid(v); buzz(v === c.trap); if (v === c.trap) setGood(good + 1) }
  return <><Dots at={at} of={cards.length} /><blockquote className={`pl-quote is-sign${said === null ? '' : ok ? ' is-hit' : ' is-miss'}`} key={at}>{c.trap ? x[0] : x[2]}{ok && <Lot name="stamp" size={110} speed={1.3} className="is-on" />}</blockquote>{said === null ? <><div className="pl-two"><button type="button" className="is-no" onClick={() => say(true)}>טעות</button><button type="button" className="is-yes" onClick={() => say(false)}>צעד נכון</button></div><Status>טעות נפוצה, או צעד נכון?</Status></> : <><Status ok={ok}><b>{ok ? 'בדיוק.' : c.trap ? 'זו דווקא טעות.' : 'זה דווקא צעד נכון.'}</b> {c.trap ? <>{x[1]} <b>במקום:</b> {x[2]}</> : <>הטעות שהוא מונע: {x[0]}. {x[1]}</>}</Status><button type="button" className="ac-btn is-main" onClick={() => { if (at + 1 === cards.length) end(good); else { setAt(at + 1); setSaid(null) } }}>{at + 1 === cards.length ? 'לתוצאה' : 'הבא'}</button></>}</>
}
const K = { ideas: ['איזה רעיון זה?', Ideas], words: ['מתאימים מילה לפירוש', Words], steps: ['מסדרים את הדרך', Steps], traps: ['טעות או צעד נכון?', Traps] }
export const gameTitle = (k) => K[k]?.[0] || ''
/** `saved` is the last result, {r, of}. onDone(r, of) is called once for a round */
export default function Play({ kind, l, saved, onDone }) {
  const items = useMemo(() => gameItems(l, kind), [l, kind]), [res, setRes] = useState(saved && saved.of === items.length ? saved.r : null), [turn, setTurn] = useState(0), F = K[kind]?.[1]
  useEffect(() => { warmLot() }, [])
  if (!F || !GAMES.includes(kind) || !items.length) return null
  if (res !== null) return <div className="ac-play is-end"><Lot name={res === items.length ? 'key' : 'row'} size={132} /><b className="pl-score"><bdi>{res}</bdi> מתוך {items.length}</b><p>{res === items.length ? 'הכול נכון בפעם הראשונה.' : res * 2 >= items.length ? 'רוב הדרך כבר אצלכם. עוד סיבוב סוגר את השאר.' : 'זה הזמן לעבור שוב על הפרק, ולנסות עוד פעם.'}</p><button type="button" className="ac-btn" onClick={() => { setRes(null); setTurn(turn + 1) }}><Icon n="reset" size={18} /> עוד סיבוב</button></div>
  return <div className="ac-play"><F key={turn} l={l} items={items} end={(r) => { setRes(Math.max(0, r)); onDone?.(Math.max(0, r), items.length) }} /></div>
}
/** First the game, then what it was about. Nobody is held: the list opens with one tap */
export function PlayFirst({ kind, l, saved, onDone, open, more, children }) {
  const [show, setShow] = useState(open || !!saved), can = gameItems(l, kind).length > 0
  if (!can) return children
  return <><Play kind={kind} l={l} saved={saved} onDone={(r, of) => { onDone?.(r, of); setShow(true) }} />{show ? <div className="pl-after rise">{children}</div> : <button type="button" className="ac-text" onClick={() => setShow(true)}>{more}</button>}</>
}
