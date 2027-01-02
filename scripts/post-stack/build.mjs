// Builds public/engine/studio/stack/more.json (120 posts), lead.json (150 posts: polls, opinions, charts, puzzles) and originals.json (the first 36).
//   node scripts/post-stack/build.mjs
// afik.json: the posts of Afik HaNahal (afik/*.mjs), about brokerage, buying, selling, plots and the Sharon. It has its own pages, so its own dates.
// posts.json (154 posts): written by hand in base.json. Here they only get light and thickness (relight in kit.mjs); words, dates and numbers are copied as they are.
import fs from 'node:fs'
import a from './a.mjs'
import b from './b.mjs'
import c from './c.mjs'
import d from './d.mjs'
import e from './e.mjs'
import f from './f.mjs'
import first from './originals.mjs'
import sharon from './afik/sharon.mjs'
import buyers from './afik/buyers.mjs'
import sellers from './afik/sellers.mjs'
import land from './afik/land.mjs'
import glow from './afik/glow.mjs'
import isrA from './afik/israel.mjs'
import isrB from './afik/israel-b.mjs'
import isrC from './afik/israel-c.mjs'
import isrD from './afik/israel-d.mjs'
import isrE from './afik/israel-e.mjs'
import sh from './shlomi.mjs'
import shLead from './shlomi-lead.mjs'
import shDays from './shlomi-days.mjs'
import shMore from './shlomi-more.mjs'
import { relight } from './kit.mjs'
import { cast } from './cast.mjs'
import { POST_IMAGES } from './originals-images.mjs'

const OUT = new URL('../../public/engine/studio/stack/', import.meta.url)
// posts that belong to a season but not to one exact day
const PIN = { 'אדים': '2027-01-12', 'מילון: גשר קור': '2027-01-19', 'שמש חורף': '2027-01-26', 'כניסה ויציאה': '2027-06-15', 'מקום לזוז': '2027-07-22', 'הגשם שלנו': '2027-11-04', 'הגג הישר': '2027-11-09' }
// no posts: Pesach, Holocaust day, Memorial day, Tisha B'Av, Rosh Hashana
const OFF = new Set(['2027-04-22', '2027-05-04', '2027-05-11', '2027-08-12', '2027-10-03'])

const more = [...a, ...b, ...c].map((p, i) => ({ ...p, id: 301 + i, set: 'new', date: p.date || PIN[p.name] }))
const org = first.map((p) => ({
  id: 200 + p.id, set: 'org', cat: p.category, name: p.headline, idea: '', head: p.headline,
  cap: `${p.caption}\n\n${p.cta}`, cta: p.cta, tags: p.hashtags, bg: '#07293a',
  html: `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;background:url(${POST_IMAGES[p.file.split('/').pop()]}) 50% 50%/cover;"></div>`,
  ...([8, 17].includes(p.id) ? { chk: 'לבדוק לפני פרסום: התמונה היא של השקמים 24, והטקסט על הנרייטה סאלד 22־24.' + (p.id === 8 ? ' לוודא גם שעדיין נשארו שתיים.' : '') } : {}),
}))

// Sunday, Tuesday and Thursday: the days the 154 posts leave free
const fixed = new Set(more.map((p) => p.date).filter(Boolean)), slots = []
for (let d = Date.UTC(2026, 11, 24); slots.length + fixed.size < more.length + org.length; d += 864e5) {
  const x = new Date(d), s = x.toISOString().slice(0, 10)
  if ([0, 2, 4].includes(x.getUTCDay()) && !OFF.has(s) && !fixed.has(s)) slots.push(s)
}
// deal the categories evenly over the year, and avoid the same background twice in a row
const free = more.filter((p) => !p.date), by = {}
for (const p of free) (by[p.cat] ||= []).push(p)
const deal = Object.values(by).flatMap((l) => l.map((p, i) => ({ p, k: (i + 0.5) / l.length }))).sort((x, y) => x.k - y.k).map((x) => x.p)
for (let i = 1; i < deal.length; i++) if (deal[i].bg === deal[i - 1].bg) { const j = deal.findIndex((p, k) => k > i && p.bg !== deal[i - 1].bg); if (j > 0) deal.splice(i, 0, deal.splice(j, 1)[0]) }
const lead = slots.length - org.length * 3 - 1, o = [...org]
slots.forEach((s, i) => { const p = o.length && i >= lead && (i - lead) % 3 === 0 ? o.shift() : deal.shift() || o.shift(); p.date = s })

// the opinion series: a second post on Sunday to Thursday, from 27.12.2026. Kinds are dealt evenly, so two of a kind do not follow each other
const FMT = { 'סקר': 'סקרים', 'נכון או לא': 'נכון או לא', 'דעה': 'דעות', 'רשימה': 'רשימות לשמירה', 'גרף': 'גרפים עם חיוך', 'צ׳אט': 'צ׳אטים', 'מילון': 'אומרים ומתכוונים', 'חידה': 'חידות', 'מספר': 'מספרים' }
const lead150 = [...d, ...e, ...f].map((p, i) => ({ ...p, id: 1001 + i, set: 'lead', fmt: FMT[p.name.split(':')[0]] || 'איורים וסיפורים' }))
{
  const kinds = {}, pins = new Set(lead150.map((p) => p.date).filter(Boolean)), days = []
  for (const p of lead150) if (!p.date) (kinds[p.fmt] ||= []).push(p)
  const row = Object.values(kinds).flatMap((l, n) => l.map((p, i) => ({ p, k: (i + 0.5 + n * 0.01) / l.length }))).sort((x, y) => x.k - y.k).map((x) => x.p)
  for (let i = 1; i < row.length; i++) { const near = (p) => p.fmt === row[i - 1].fmt || p.bg === row[i - 1].bg; if (near(row[i])) { const j = row.findIndex((p, k) => k > i && !near(p)); if (j > 0) row.splice(i, 0, row.splice(j, 1)[0]) } }
  for (let t = Date.UTC(2026, 11, 27); days.length < row.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10); if (x.getUTCDay() < 5 && !OFF.has(s) && !pins.has(s)) days.push(s) }
  row.forEach((p, i) => { p.date = days[i] })
}

// Shlomi, the developer, the contractor and the supervisor (shlomi.mjs): ids from 1201, one on Sunday, Tuesday and Thursday from 3.1.2027, after the other posts of the day.
// The three jobs take turns, and two of the same arrangement do not follow each other
const SHL = { 'שוק': 'היזם', 'תהליך': 'הקבלן', 'סמכות': 'המפקח' }, shl = [...sh, ...shLead, ...shDays, ...shMore].map((p, i) => ({ ...p, id: 1201 + i, set: 'shl', fmt: 'שלומי ' + SHL[p.cat] }))
// the third part (shlomi-days.mjs): the Friday posts on Fridays from 15.1.2027, a calendar page on its own date, and the rest Sunday to Thursday from 31.8.2027
const n2 = sh.length + shLead.length, n3 = n2 + shDays.length, days3 = shl.slice(n2, n3), pin3 = days3.map((p) => p.date).filter(Boolean)
// the second part (shlomi-lead.mjs) fills Monday and Wednesday next to the first, and from 14.6.2027 it goes out Sunday to Thursday. The dates of the first part never move
for (const [list, from, on] of [[shl.slice(0, sh.length), Date.UTC(2027, 0, 3), () => [0, 2, 4]], [shl.slice(sh.length, n2), Date.UTC(2027, 0, 4), (s) => s < '2027-06-14' ? [1, 3] : [0, 1, 2, 3, 4]],
  [days3.filter((p) => p.friday), Date.UTC(2027, 0, 15), () => [5]], [days3.filter((p) => !p.friday && !p.date), Date.UTC(2027, 7, 31), () => [0, 1, 2, 3, 4]], [shl.slice(n3), Date.UTC(2027, 0, 5), () => [0, 2, 4]]]) { // the last: the fourth part (shlomi-more.mjs), a second post of his on Sunday, Tuesday and Thursday
  const HOL = new Set([...OFF, '2027-04-21', '2027-04-28', '2027-06-10', '2027-10-10', '2027-04-23', '2027-06-11', '2027-10-01', '2027-10-04', '2027-10-11', ...pin3]), left = [...list], row = []
  while (left.length) { const last = row.slice(-2), j = left.findIndex((p) => !last.some((q) => q.cat === p.cat) && row.at(-1)?.bg !== p.bg), k = j < 0 ? left.findIndex((p) => row.at(-1)?.cat !== p.cat) : j; row.push(...left.splice(k < 0 ? 0 : k, 1)) }
  for (let t = from; row.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10); if (on(s).includes(x.getUTCDay()) && !HOL.has(s)) row.shift().date = s }
}

// Afik HaNahal, the first 231 (glow.mjs comes after them): one post a day, Sunday to Thursday, from 27.12.2026. Subjects are dealt evenly, and two of a kind or of a colour do not follow each other
const AFIK_PIN = { 'שלט למרפסת בחודש ינואר': '2027-01-19', 'איזה בית אתם בחודש אוגוסט?': '2027-07-27', 'קבענו לדבר ״אחרי החגים״': '2027-09-26' }
// posts that explain a rule in general words. A lawyer should read them once before they go out
const LAW = [[buyers, [5, 6, 33, 36, 51]], [sellers, [9, 13, 29, 32, 35, 41, 44, 49, 54]], [land, [2, 5, 13, 44, 50, 52, 56]]].flatMap(([l, n]) => n.map((i) => l[i - 1]))
const SRC = [...sharon, ...buyers, ...sellers, ...land], LAWYER = 'מידע משפטי כללי: כדאי שעו״ד יעבור על הטקסט לפני הפרסום.'
const afik = SRC.map((p, i) => ({ ...p, id: 2001 + i, set: 'afik', date: p.date || AFIK_PIN[p.head], ...(LAW.includes(p) ? { chk: LAWYER } : {}) }))
{
  const by = {}, pins = new Set(afik.map((p) => p.date).filter(Boolean)), days = []
  for (const p of afik) if (!p.date) (by[p.cat] ||= []).push(p)
  const row = Object.values(by).flatMap((l, n) => l.map((p, i) => ({ p, k: (i + 0.5 + n * 0.01) / l.length }))).sort((x, y) => x.k - y.k).map((x) => x.p)
  for (let i = 1; i < row.length; i++) { const near = (p) => p.fmt === row[i - 1].fmt || p.bg === row[i - 1].bg || p.cat === row[i - 1].cat; if (near(row[i])) { const j = row.findIndex((p, k) => k > i && !near(p)); if (j > 0) row.splice(i, 0, row.splice(j, 1)[0]) } }
  for (let t = Date.UTC(2026, 11, 27); days.length < row.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10); if (x.getUTCDay() < 5 && !OFF.has(s) && !pins.has(s)) days.push(s) }
  row.forEach((p, i) => { p.date = days[i] })
}

// The green posts of Afik: a second post on Sunday, Tuesday and Thursday. New ones go to the end of glow.mjs: ids follow the order, and dates of the first 231 never move
{
  const by = {}, days = []
  glow.forEach((p, i) => (by[p.fmt] ||= []).push({ ...p, id: 2232 + i, set: 'afik', ...(p.chk ? { chk: LAWYER } : {}) }))
  const row = Object.values(by).flatMap((l, n) => l.map((p, i) => ({ p, k: (i + 0.5 + n * 0.01) / l.length }))).sort((x, y) => x.k - y.k).map((x) => x.p)
  for (let i = 1; i < row.length; i++) { const near = (p) => p.fmt === row[i - 1].fmt || p.bg === row[i - 1].bg; if (near(row[i])) { const j = row.findIndex((p, k) => k > i && !near(p)); if (j > 0) row.splice(i, 0, row.splice(j, 1)[0]) } }
  for (let t = Date.UTC(2026, 11, 27); days.length < row.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10); if ([0, 2, 4].includes(x.getUTCDay()) && !OFF.has(s)) days.push(s) }
  row.forEach((p, i) => { p.date = days[i] })
  // and one green mark a week in the first 231: on Monday, and also on Thursday once the green series is over
  const end = days.at(-1)
  for (const p of afik) { const d = new Date(p.date).getUTCDay(); if (d === 1 || (d === 4 && p.date > end)) { const g = SRC[p.id - 2001].green(); if (g.html.includes('#82f67f')) Object.assign(p, { html: g.html, glow: 1 }) } }
  afik.push(...row)
}

// Israel Ben Yehuda on land (israel*.mjs): a second post on Monday, Wednesday and Friday, and on the other days too once the green series is over.
// Every file has a hundred ids of its own, so a post added at the end of one never moves another
const ISR = [isrA, isrB, isrC, isrD].flatMap((l, k) => l.map((p, i) => ({ ...p, id: 3001 + k * 100 + i, set: 'afik', isr: 1, ...(p.chk ? { chk: LAWYER } : {}) })))
{
  // eves and days of holidays that fall on these weekdays
  const HOL = new Set([...OFF, '2027-04-21', '2027-04-28', '2027-06-11', '2027-10-01', '2027-10-11'])
  const WET = /גשם|שלולית|בוץ|חורף/, end = afik.filter((p) => p.id > 2231).map((p) => p.date).sort().at(-1), by = {}, days = []
  for (let t = Date.UTC(2026, 11, 28); days.length < ISR.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10), d = x.getUTCDay(); if (!HOL.has(s) && ([1, 3, 5].includes(d) || (s > end && d < 5))) days.push(s) }
  const first = ISR.shift(); ISR.forEach((p) => (by[p.fmt] ||= []).push(p))
  const row = [first, ...Object.values(by).flatMap((l, n) => l.map((p, i) => ({ p, k: (i * 0.618 % 1 + n * 0.001 + (i + 0.5) / l.length * 9) }))).sort((x, y) => x.k - y.k).map((x) => x.p)]
  const near = (p, q) => p.bg === q.bg || (p.fmt === q.fmt && p.fmt !== 'האייפון של ישראל')
  for (let i = 1; i < row.length; i++) if (near(row[i], row[i - 1])) { const j = row.findIndex((p, k) => k > i && !near(p, row[i - 1])); if (j > 0) row.splice(i, 0, row.splice(j, 1)[0]) }
  // posts about rain go out in the rainy months
  const wetDay = (s) => /-(11|12|01|02|03)-/.test(s)
  row.forEach((p, i) => { if (i && WET.test(p.head) && !wetDay(days[i])) { const j = row.findIndex((q, k) => k > 0 && wetDay(days[k]) && !WET.test(q.head) && q.bg === p.bg); if (j > 0) [row[i], row[j]] = [row[j], row[i]] } })
  row.forEach((p, i) => { p.date = days[i] }); ISR.unshift(first); afik.push(...ISR)
}

// Part E, plots (israel-e.mjs, ids from 3401): Sunday, Tuesday and Thursday from 3.1.2027, the days the first 200 leave free, so there is a post about land on every day from Sunday to Friday.
// Dealt apart from them: their dates never move. New posts go to the end of the file
const ISE = isrE.map((p, i) => ({ ...p, id: 3401 + i, set: 'afik', isr: 1, ...(p.chk ? { chk: LAWYER } : {}) }))
{
  const HOL = new Set([...OFF, '2027-04-21', '2027-04-22', '2027-06-10', '2027-10-03', '2027-10-10']), taken = new Set(ISR.map((p) => p.date)), left = [...ISE], row = []
  while (left.length) { const q = row.at(-1), j = left.findIndex((p) => !q || (p.bg !== q.bg && p.fmt !== q.fmt)), k = j < 0 ? left.findIndex((p) => p.bg !== q.bg) : j; row.push(...left.splice(k < 0 ? 0 : k, 1)) }
  for (let t = Date.UTC(2027, 0, 3); row.length; t += 864e5) { const x = new Date(t), s = x.toISOString().slice(0, 10); if ([0, 2, 4].includes(x.getUTCDay()) && !HOL.has(s) && !taken.has(s)) row.shift().date = s }
  ISR.push(...ISE); afik.push(...ISE)
}

// the character: his pose, size and place in each post, corrected by eye (cast.json, cast.mjs)
const CAST = JSON.parse(fs.readFileSync(new URL('./cast.json', import.meta.url)))
for (const p of [...shl, ...afik]) if (CAST[p.id]) p.html = cast(p.html, CAST[p.id])

const all = [...org, ...more], bad = [], lib = JSON.parse(fs.readFileSync(new URL('images.json', OUT)))
for (const p of [...more, ...lead150, ...shl, ...afik]) {
  const t = p.head + ' ' + p.cap + ' ' + p.html.replace(/<[^>]*>/g, ' ')
  if (/[–—]|!!!| - |הכי טוב שיש|ללא פשרות|בית החלומות|הזדמנות שלא תחזור|החומש/.test(t)) bad.push(`${p.id} forbidden wording`)
  // a brokerage does not say that it builds, does not promise a profit, and is not Kurkoos
  if (p.set === 'afik' && /קורקוס|ראיתה|שכינתא|אנחנו (בונים|מפקחים|משפצים)|אתר הבנייה שלנו|תשואה מובטחת|\d ?(₪|ש״ח)/.test(t)) bad.push(`${p.id} not for Afik`)
  if (p.head.split(' ').length > 9) bad.push(`${p.id} headline is long: ${p.head}`)
  for (const [, f] of p.html.matchAll(/(i\/[\w]+\.\w+)/g)) if (!(/\.(png|svg)$/.test(f) ? fs.existsSync(new URL(f, OUT)) : lib[f.slice(2, -5)])) bad.push(`${p.id} missing ${f}`)
}
for (const id in CAST) if (![...shl, ...afik].some((p) => p.id === +id)) bad.push(`cast.json: no post ${id}`)
if (lead150.length !== 150 || new Set(lead150.map((p) => p.date)).size !== 150) bad.push('the opinion series: 150 posts, one a day')
const old = afik.filter((p) => p.id < 2232), green = afik.filter((p) => p.id > 2231 && p.id < 3000)
if (old.length !== 231 || new Set(old.map((p) => p.date)).size !== 231) bad.push('Afik: 231 posts, one a day')
if (new Set(green.map((p) => p.date)).size !== glow.length) bad.push('Afik green: one a day')
for (const p of green) if (!p.html.includes('#82f67f')) bad.push(`${p.id} has no green`)
if (new Set(ISR.map((p) => p.date)).size !== ISR.length || ISR.some((p) => !p.date)) bad.push('Israel: one a day')
if (shl.some((p) => !p.date) || [shl.slice(0, n3), shl.slice(n3)].some((l) => new Set(l.map((p) => p.date)).size !== l.length)) bad.push('Shlomi: one a day in each part')
// a real person: nothing is said in his name
for (const p of shl) if (/אני שלומי|שלומי (אומר|אמר|מבטיח|ממליץ)/.test(p.cap + p.html)) bad.push(`${p.id} speaks in the name of Shlomi`)
if (all.some((p) => !p.date) || new Set(all.map((p) => p.date)).size !== all.length) bad.push('dates are missing or repeat')
const base = JSON.parse(fs.readFileSync(new URL('./base.json', import.meta.url)))
const heads = new Map(); for (const p of [...base, ...more, ...lead150, ...shl, ...afik]) { if (heads.has(p.head)) bad.push(`headline repeats: ${p.head}`); heads.set(p.head, 1) }
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
const save = (f, l) => fs.writeFileSync(new URL(f, OUT), '[\n' + l.sort((x, y) => x.id - y.id).map((p) => JSON.stringify(p)).join(',\n') + '\n]\n')
save('posts.json', base.map(relight)); save('originals.json', org); save('more.json', more); save('lead.json', lead150); save('shlomi.json', shl); save('afik.json', afik)
console.log(`${base.length} + ${org.length} + ${more.length} + ${lead150.length} = ${base.length + org.length + more.length + lead150.length} posts, ${shl.length} of Shlomi, and ${afik.length} for Afik HaNahal (${ISR.length} of Israel, ${afik.filter((p) => p.glow).length} with green) until ${afik.map((p) => p.date).sort().at(-1)}. ${all.map((p) => p.date).sort().at(0)} to ${all.map((p) => p.date).sort().at(-1)}`)
