// Every internal link in an article leads to a page that exists, directly (not through a redirect), and no published
// article sits on an address that vercel.json redirects away (2026-12-27: one did, and nobody could open it).
import { readFileSync, readdirSync } from 'node:fs'
const root = new URL('..', import.meta.url).pathname
const { STATIC } = await import('../server/sitemap.js')
const moved = new Map(JSON.parse(readFileSync(root + 'vercel.json', 'utf8')).redirects.map((r) => [r.source, r.destination]))
const ROUTE = { yazamut: '/yazamut-nadlan', constructions: '/constructions', supervision: '/construction-supervision', brokerage: '/real-estate-guide', mentorguide: '/madrich-yazamim' }
const pages = new Set(STATIC.map((p) => p.path)), files = [], bad = []
for (const [dir, route] of Object.entries(ROUTE)) for (const f of readdirSync(`${root}src/content/${dir}`).filter((x) => x.endsWith('.js'))) {
  const src = readFileSync(`${root}src/content/${dir}/${f}`, 'utf8')
  if (/["']?published["']?\s*:\s*false/.test(src)) continue
  const path = `${route}/${/["']?slug["']?\s*:\s*["']([^"']+)/.exec(src)?.[1]}`
  pages.add(path); files.push([`${dir}/${f}`, src])
  if (moved.has(path)) bad.push(`${dir}/${f}: published at ${path}, which redirects to ${moved.get(path)}`)
}
for (const [f, src] of files) for (const m of src.matchAll(/\]\((\/[^)\s#?]*)/g)) {
  const to = m[1].replace(/(.)\/$/, '$1')
  if (moved.has(to)) bad.push(`${f}: links to ${to}, now ${moved.get(to)}`)
  else if (!pages.has(to) && !to.startsWith('/projects/')) bad.push(`${f}: links to ${to}, no such page`)
}
// No prices of building work (owner, 2026-12-27), whoever wrote the article: a sum in shekels, or a price per square metre
for (const [f, src] of files) {
  const text = src.replace(/\\"/g, '"'), sum = /[0-9][0-9,.]*(?: אלף| מיליון)? ?(?:ש"ח|₪|שקל)/
  const hit = (/^(constructions|supervision)\//.test(f) && sum.exec(text)) || /[0-9][0-9,.]* ?(?:ש"ח|₪|שקל(?:ים)?) (?:למ"ר|למטר)/.exec(text)
  if (hit) bad.push(`${f}: a building price ("${hit[0]}"). The site does not publish prices`)
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log(`${files.length} articles, all internal links are direct`)
// An article no other article links to: on 2026-12-27 all seven pages Google read and left out were such. A note, not a failure
const linked = new Set(files.flatMap(([, src]) => [...src.matchAll(/\]\((\/[^)\s#?]*)/g)].map((m) => m[1].replace(/(.)\/$/, '$1'))))
const alone = [...pages].filter((p) => Object.values(ROUTE).some((r) => p.startsWith(r + '/')) && !linked.has(p))
if (alone.length) console.log(`${alone.length} articles that no article links to:\n  ${alone.join('\n  ')}`)
