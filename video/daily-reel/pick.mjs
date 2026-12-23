// Picks today's article for the daily Shlomi reel from the content engine (src/content/<section>/*.js).
//   node video/daily-reel/pick.mjs --used used.txt [--root <repo>] [--slug <slug>]   -> JSON on stdout
// used.txt: one slug per line (the agent makes it from the marker files in Drive). Sections take turns: the section with the fewest
// reels so far goes first, and inside it the newest published article that has no reel yet.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const SITE = 'https://www.kurkoos-group.co.il';
const PREFIX = { constructions: '/constructions/', supervision: '/construction-supervision/', brokerage: '/real-estate-guide/', yazamut: '/yazamut-nadlan/', mentorguide: '/madrich-yazamim/' };
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const ROOT = path.resolve(arg('root') || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const used = new Set((arg('used') && fs.existsSync(arg('used')) ? fs.readFileSync(arg('used'), 'utf8') : '').split(/\s+/).filter(Boolean));
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });   // an article dated ahead is not on the site yet
const all = [];
for (const sec of Object.keys(PREFIX)) {
  const dir = path.join(ROOT, 'src/content', sec); if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
    try { const a = (await import(pathToFileURL(path.join(dir, f)).href)).default;
      if (a && a.slug && a.published !== false && String(a.date || '').slice(0, 10) <= TODAY) all.push({ sec, a }); } catch (e) { console.error('skip', f, e.message); }
  }
}
let pick;
if (arg('slug')) pick = all.find(x => x.a.slug === arg('slug'));
else {
  const count = s => all.filter(x => x.sec === s && used.has(x.a.slug)).length;
  const open = all.filter(x => !used.has(x.a.slug));
  const secs = [...new Set(open.map(x => x.sec))].sort((p, q) => count(p) - count(q));
  if (secs.length) pick = open.filter(x => x.sec === secs[0]).sort((p, q) => String(q.a.date).localeCompare(String(p.a.date)))[0];
}
if (!pick) { console.error('no article left'); process.exit(2); }
const a = pick.a, plain = s => String(s || '').replace(/\*\*|__|#+ |\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/<[^>]+>/g, '');
console.log(JSON.stringify({ slug: a.slug, section: pick.sec, url: SITE + PREFIX[pick.sec] + a.slug, title: a.title, date: a.date,
  focus: a.focusKeyword, excerpt: plain(a.excerpt), description: a.metaDescription, tags: a.tags, body: plain(a.body).slice(0, 9000),
  left: all.filter(x => !used.has(x.a.slug)).length - 1 }, null, 1));
