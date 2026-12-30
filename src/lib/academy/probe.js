/* Checking a plot: a few days, more checks than fit into them, and one decision. The words are in the course file (`probe`), and here is only how it is counted.
   What is checked is the student's choice, and so is when to stop. A decision that leans on a check is closed until that check was done */
const str = (v, n) => String(v ?? '').slice(0, n), arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n), key = (x) => (/^[a-z]{1,12}$/.test(String(x || '')) ? x : ''), int = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+x) || 0))
/** What makes a place a deal: four things, all of them together (chapter 1) */
export const FOUR = [['buyers', 'יש קונים'], ['allowed', 'מותר לבנות'], ['profit', 'נשאר רווח'], ['own', 'אפשר לקנות']], STATE = { yes: 'כן', no: 'לא', open: 'צריך לסדר' }
export function cleanProbe(p) {
  const checks = arr(p?.checks, 9).map((c) => ({ k: key(c?.k), t: str(c?.t, 60), who: str(c?.who, 60), days: int(c?.days, 0, 9), need: arr(c?.need, 3).map(key).filter(Boolean), why: str(c?.why, 160) })).filter((c) => c.k && c.t), has = (k) => checks.some((c) => c.k === k)
  const cases = arr(p?.cases, 6).map((x) => ({ id: key(x?.id), t: str(x?.t, 60), say: str(x?.say, 300), who: str(x?.who, 40), days: int(x?.days, 1, 30), pic: ['field', 'house', 'tree'].includes(x?.pic) ? x.pic : 'field', ask: int(x?.ask, 0, 9999), max: Number.isFinite(x?.max) ? int(x.max, 0, 9999) : null, units: int(x?.units, 0, 4), sold: arr(x?.sold, 3).map((v) => int(v, 0, 9999)), core: arr(x?.core, 9).map(key).filter(has), found: Object.fromEntries(checks.map((c) => { const f = x?.found?.[c.k] || {}; return [c.k, { t: str(f.t, 400), set: Object.fromEntries(Object.entries(f.set || {}).filter(([k, v]) => FOUR.some((q) => q[0] === k) && STATE[v])), on: ['bad', 'open'].includes(f.on) ? f.on : 'ok' }] })),
    ends: arr(x?.ends, 5).map((e) => ({ t: str(e?.t, 160), need: arr(e?.need, 4).map(key).filter(has), lock: str(e?.lock, 80), kind: ['right', 'near'].includes(e?.kind) ? e.kind : 'wrong', why: str(e?.why, 500) })).filter((e) => e.t) })).filter((x) => x.id && x.ends.length > 1)
  const fine = cases.length && checks.length > 2 && cases.every((x) => x.ends.filter((e) => e.kind === 'right').length === 1 && x.core.length && checks.every((c) => x.found[c.k].t) && x.ends.some((e) => !e.need.length))
  return fine && checks.every((c) => c.need.every(has)) ? { title: str(p.title, 80), intro: str(p.intro, 600), note: str(p.note, 300), ch: int(p.ch, 0, 999), checks, cases } : null
}
/** Where a check stands after these picks: digits for the checks in their order, and `d` with a digit for the decision. A pick that was closed, repeated or too long for the days that are left stops the count */
export function probeOf(p, id, picks) {
  const x = p.cases.find((c) => c.id === id), done = [], state = {}, log = []; let left = x?.days || 0, end = null
  const [a, d] = String(picks || '').split('d')
  if (x) for (const c of a) { const q = p.checks[+c]; if (!q || done.includes(q.k) || q.days > left || q.need.some((k) => !done.includes(k))) break; done.push(q.k); left -= q.days; Object.assign(state, x.found[q.k].set); log.push({ i: +c, q, f: x.found[q.k] }) }
  if (x && d !== undefined && log.length === a.length) { const e = x.ends[+d]; if (e && /^\d$/.test(d) && !e.need.some((k) => !done.includes(k))) end = { ...e, i: +d } }
  const core = x ? x.core.filter((k) => done.includes(k)) : [], extra = log.filter((l) => l.q.days > 0 && !x.core.includes(l.q.k)), known = x ? core.length === x.core.length : false
  /* the decision is half, what it leans on is a third, and days that were not wasted are the rest: a right word without a base is a guess */
  const score = end ? Math.round((end.kind === 'right' ? 50 : end.kind === 'near' ? 22 : 0) + (35 * core.length) / x.core.length + (end.kind === 'wrong' ? 0 : Math.max(0, 15 - 5 * extra.length))) : null
  return { x, done, state, log, left, end, over: !!end, known, core, extra, score, kind: !end ? '' : end.kind === 'right' ? (known ? 'right' : 'guess') : end.kind, can: (i) => { const q = p.checks[i]; return !q || !x || end ? '' : done.includes(q.k) ? 'done' : q.need.some((k) => !done.includes(k)) ? 'need' : q.days > left ? 'late' : 'free' } }
}
export const okProbe = (p, id, picks, full) => { if (typeof picks !== 'string' || !/^\d{0,9}(d\d)?$/.test(picks)) return false; const r = probeOf(p, id, picks); return !!r.x && r.log.length === picks.split('d')[0].length && (picks.includes('d') ? r.over : !full) }
