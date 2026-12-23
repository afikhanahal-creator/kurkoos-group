// The pure parts of the daily Shlomi reel (docs/engine/shlomi-daily.md): article choice, script rules, timing, cost.
// No network here, so scripts/shlomi/test.mjs checks all of it without a key.
export const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean)

/* One article a day. Never one that already has an episode; the column that waited longest goes first, newest article in it. */
export function chooseArticle(articles, episodes) {
  const used = new Set(episodes.map((e) => e.slug))
  let open = articles.filter((a) => !used.has(a.slug))
  if (!open.length) { // every article has an episode: the one whose episode is the oldest comes back
    const at = Object.fromEntries(episodes.map((e) => [e.slug, e.date]))
    return [...articles].sort((a, b) => String(at[a.slug]).localeCompare(String(at[b.slug])))[0] || null
  }
  const last = {}
  for (const e of episodes) if (!last[e.column] || e.date > last[e.column]) last[e.column] = e.date
  return open.sort((a, b) => String(last[a.column] || '').localeCompare(String(last[b.column] || '')) || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))[0]
}

const BANNED = ['הכי טוב', 'מוביל', 'איכות ללא פשרות', 'בית החלומות', 'הזדמנות שלא תחזור', '!!']
export function scriptProblems(s, range) {
  const p = []
  if (!s || !Array.isArray(s.shots)) return ['אין shots']
  if (s.shots.length !== 7) p.push(`יש ${s.shots.length} שוטים, צריך 7`)
  const n = s.shots.reduce((a, x) => a + words(x.say).length, 0)
  if (n < range[0] || n > range[1]) p.push(`יש ${n} מילים, צריך ${range[0]} עד ${range[1]}`)
  const talk = s.shots.filter((x) => x.kind === 'talk').length
  if (talk < 3 || talk > 4) p.push(`יש ${talk} שוטים של talk, צריך 3 או 4`)
  if (s.shots[0]?.kind !== 'talk' || s.shots.at(-1)?.kind !== 'talk') p.push('השוט הראשון והאחרון חייבים להיות talk')
  if (s.shots.filter((x) => x.shlomi).length < 5) p.push('שלומי מופיע בפחות מחמישה שוטים')
  s.shots.forEach((x, i) => {
    const w = words(x.say).length
    if (!['talk', 'action'].includes(x.kind)) p.push(`שוט ${i + 1}: kind לא מוכר`)
    if (w < 6 || w > 19) p.push(`שוט ${i + 1}: ${w} מילים, צריך 8 עד 17`)
    if (/[A-Za-z0-9()[\]–—]|\s-\s/.test(x.say)) p.push(`שוט ${i + 1}: ספרות, אנגלית, סוגריים או מקף בקריינות`)
    if (!x.image || !x.motion) p.push(`שוט ${i + 1}: חסר image או motion`)
    if (x.kind === 'talk' && !x.shlomi) p.push(`שוט ${i + 1}: talk בלי שלומי`)
  })
  if (!Array.isArray(s.cover) || s.cover.length !== 2 || s.cover.some((c) => !c || words(c).length > 4)) p.push('cover: שתי שורות, עד 4 מילים כל אחת')
  if (!s.sub || words(s.sub).length > 8) p.push('sub: עד 7 מילים')
  if (!s.moral || words(s.moral).length > 10) p.push('moral: עד 9 מילים')
  if (!s.caption) p.push('חסר caption')
  const all = [s.title, ...(s.cover || []), s.sub, s.moral, s.caption, ...s.shots.map((x) => x.say)].join(' ')
  for (const b of BANNED) if (all.includes(b)) p.push(`ביטוי אסור: ${b}`)
  if (/[–—]/.test(all)) p.push('מקף ארוך בטקסט')
  return p
}

/* ElevenLabs answers with characters and their times, or with words, sometimes in several chunks: always a list of {text,start,end} */
export function wordTimes(ts) {
  const list = Array.isArray(ts) ? ts : ts ? [ts] : []
  const out = []
  for (const c of list) {
    const a = c?.alignment || c
    const ch = a?.characters, st = a?.character_start_times_seconds, en = a?.character_end_times_seconds
    if (Array.isArray(ch) && Array.isArray(st) && Array.isArray(en)) {
      let w = null
      ch.forEach((x, i) => {
        if (/\s/.test(x)) { if (w) out.push(w); w = null } else if (w) { w.text += x; w.end = en[i] } else w = { text: x, start: st[i], end: en[i] }
      })
      if (w) out.push(w)
    } else {
      const t = a?.word ?? a?.text, s = a?.start ?? a?.start_time ?? a?.timestamp?.[0], e = a?.end ?? a?.end_time ?? a?.timestamp?.[1]
      if (t != null && s != null && e != null && String(t).trim()) out.push({ text: String(t).trim(), start: +s, end: +e })
    }
  }
  return out
}

/* The times belong to the script's words, one to one. Anything else would put a caption on the wrong word. */
export function matchWords(shots, timed) {
  const bare = (t) => t.replace(/[^\u05D0-\u05EA]/g, '')
  const want = shots.flatMap((s, i) => words(s.say).map((text) => ({ text, shot: i })))
  const got = timed.filter((t) => bare(t.text))
  const w2 = want.filter((t) => bare(t.text))
  if (got.length !== w2.length) throw new Error(`הקול החזיר ${got.length} מילים, בתסריט ${w2.length}`)
  w2.forEach((w, i) => { if (bare(w.text) !== bare(got[i].text)) throw new Error(`מילה ${i + 1}: בתסריט "${w.text}", בקול "${got[i].text}"`) })
  return w2.map((w, i) => ({ ...w, start: got[i].start, end: got[i].end }))
}

/* how much to speed or slow the voice so that the whole reel is exactly 40 seconds */
export function tempoFor(raw, { min, max }) {
  const t = raw > max ? raw / max : raw < min ? raw / min : 1
  return t >= 0.92 && t <= 1.1 ? +t.toFixed(4) : null
}

/* cuts fall in the pause between two shots, on a frame */
export function shotTimes(ws, count, fps = 30) {
  const f = (t) => Math.round(t * fps) / fps
  const cut = [0]
  for (let i = 1; i < count; i++) {
    const a = ws.filter((w) => w.shot === i - 1).at(-1), b = ws.find((w) => w.shot === i)
    cut.push(f((a.end + b.start) / 2))
  }
  cut.push(f(ws.at(-1).end + 0.35))
  return cut.slice(0, -1).map((s, i) => ({ start: s, end: cut[i + 1] }))
}

export const actionSeconds = (d) => Math.min(15, Math.max(3, Math.ceil(d + 0.1)))
export function costOf(shots, times, price, chars, images = shots.length) {
  let c = images * price.image + (chars / 1000) * price.ttsPer1000Chars
  shots.forEach((s, i) => { const d = times[i].end - times[i].start; c += s.kind === 'talk' ? d * price.talkPerSecond : actionSeconds(d) * price.actionPerSecond })
  return +c.toFixed(2)
}
