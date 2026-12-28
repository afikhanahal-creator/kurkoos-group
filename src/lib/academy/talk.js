/* The negotiation: a conversation across a table. Its words and numbers are in the course file (`talk`), and here is only how it is counted.
   Three things move: how much she trusts, the price she asks, and what was found out. What was found out opens answers that were closed, so the way to a better price goes through questions */
const str = (v, n) => String(v ?? '').slice(0, n), arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n), key = (x) => (/^[a-z]{2,16}$/.test(String(x || '')) ? x : ''), num = (x, d = 0) => (Number.isFinite(+x) ? Math.max(-1000, Math.min(1000, +x)) : d)
export const ENDS = ['deal', 'sign', 'walk']
export function cleanTalk(t) {
  const steps = arr(t?.steps, 12).map((s) => ({ you: !!s?.you, title: str(s?.title, 80), say: str(s?.say, 400), opts: arr(s?.opts, 5).map((o) => ({ t: str(o?.t, 220), reply: str(o?.reply, 400), why: str(o?.why, 500), good: !!o?.good, trust: num(o?.trust), price: num(o?.price), limit: o?.limit === undefined || o.limit === null ? null : num(o.limit), flag: key(o?.flag), learn: key(o?.learn), need: key(o?.need), end: ENDS.includes(o?.end) ? o.end : '' })).filter((o) => o.t) })).filter((s) => s.say && s.opts.length > 1)
  if (steps.length < 3 || !steps.at(-1).opts.every((o) => o.end) || steps.slice(0, -1).some((s) => s.opts.every((o) => o.need))) return null
  return { title: str(t.title, 100), intro: str(t.intro, 700), note: str(t.note, 300), ch: Number.isInteger(t.ch) ? t.ch : 0, limit: num(t.limit, 100), low: num(t.low, 90), high: num(t.high, 110), sold: arr(t.sold, 2).map((x) => num(x)), start: { trust: num(t.start?.trust, 50), price: num(t.start?.price, 110) }, floor: key(t.floor?.flag) ? { flag: t.floor.flag, text: str(t.floor.text, 300) } : null, facts: arr(t.facts, 6).map((f) => [key(f?.[0]), str(f?.[1], 200), str(f?.[2], 200)]).filter((f) => f[0]), steps }
}
/** Where the conversation stands after these choices, one digit for a turn. A choice that was closed, or that is not there, stops the count: the page cannot invent a way */
export function talkOf(talk, picks) {
  const s = { ...talk.start, limit: talk.limit }, flags = new Set(), facts = [], log = []; let end = ''
  for (const [i, c] of [...String(picks || '')].entries()) {
    const step = talk.steps[i], o = step?.opts[+c]; if (!o || end || (o.need && !facts.includes(o.need))) break
    const was = { ...s }; s.trust = Math.max(0, Math.min(100, s.trust + o.trust)); if (o.limit !== null) s.limit = o.limit; if (o.flag) flags.add(o.flag); if (o.learn && !facts.includes(o.learn)) facts.push(o.learn)
    /* without trust she moves half the way, and never under a number that she was told */
    const cold = o.price < 0 && s.trust < 40, want = s.price + (cold ? Math.ceil(o.price / 2) : o.price), held = !!talk.floor && flags.has(talk.floor.flag) && want < talk.limit; s.price = held ? Math.max(talk.limit, Math.min(s.price, want)) : want; if (held && s.price < talk.limit) s.price = talk.limit
    if (o.end) end = o.end; else if (s.trust <= 15) end = 'left'
    log.push({ i, o, good: o.good || (o.end === 'walk' && s.price > talk.limit), was, now: { ...s }, cold: cold && o.price < 0, held: held && was.price !== want })
  }
  const over = !!end, good = log.filter((x) => x.good).length, high = s.price > talk.limit, kind = !over ? '' : end === 'left' ? 'left' : end === 'walk' ? (high ? 'walk' : 'missed') : high ? 'over' : end
  const last = { deal: s.price <= talk.limit - 4 ? 40 : 32, sign: 12, walk: 34, missed: 10, over: 0, left: 0 }[kind] || 0
  return { ...s, flags: [...flags], facts, log, over, kind, good, score: over ? Math.round((good / talk.steps.length) * 40 + s.trust * 0.2 + last) : null }
}
export const okTalk = (talk, picks, full) => { if (typeof picks !== 'string' || !/^\d{0,12}$/.test(picks)) return false; const r = talkOf(talk, picks); return r.log.length === picks.length && (!full || r.over) }
/** The numbers of this moment inside a line: {p} what she asks now, {l} the limit that was written */
export const fill = (text, s) => String(text).replaceAll('{p}', String(s.price)).replaceAll('{l}', String(s.limit))
/** Her face: hurt, waiting or warm */
export const moodOf = (trust) => (trust < 35 ? 'hurt' : trust >= 60 ? 'warm' : 'wait')
