/* map.mjs -> src/lib/icons/icons.js, src/pages/library/glyphs.css and docs/academy/ICONS.md. Only the icons that are used reach the site. The family is not a dependency: node scripts/icons/build.mjs <folder where @iconify-json/ph is installed> */
import { readFileSync, writeFileSync } from 'node:fs'
import { ACTIONS, FULL, MARKS } from './map.mjs'
const from = process.argv[2]; if (!from) { console.error('npm i --prefix /tmp/ph @iconify-json/ph && node scripts/icons/build.mjs /tmp/ph'); process.exit(1) }
const at = `${from}/node_modules/@iconify-json/ph/`, ph = JSON.parse(readFileSync(`${at}icons.json`, 'utf8')), info = JSON.parse(readFileSync(`${at}info.json`, 'utf8')), root = new URL('../../', import.meta.url)
const paths = (id) => { const i = ph.icons[id]; if (!i) throw new Error(`no such icon: ${id}`); return [...i.body.matchAll(/<path ([^>]*?)\/?>/g)].map(([, a]) => ({ d: / ?\bd="([^"]+)"/.exec(a)[1], pale: /opacity/.test(a) })) }
/* a path may begin with a small m, which counts from the end of the path before it once they are joined: the first move is always made absolute */
const start = (d) => { const m = /^m\s*(-?(?:\d+(?:\.\d+)?|\.\d+))[\s,]*(-?(?:\d+(?:\.\d+)?|\.\d+))(?![\d])\s*,?\s*/.exec(d); if (!m) return d; const rest = d.slice(m[0].length); return `M${m[1]} ${m[2]}${/^[-.\d]/.test(rest) ? 'l' : ''}${rest}` }
const join = (l) => l.map((x) => start(x.d)).join('')
const marks = Object.entries(MARKS).map(([k, [n, , , flip]]) => { const p = paths(`${n}-duotone`); return [k, { l: join(p.filter((x) => !x.pale)), s: join(p.filter((x) => x.pale)), ...(FULL.includes(k) ? { f: join(paths(`${n}-fill`)) } : {}), ...(flip ? { flip: true } : {}) }] })
const acts = Object.entries(ACTIONS).map(([k, [n, , , flip]]) => { const [id, w = 'bold'] = n.split(':'); return [k, { d: join(paths(`${id}-${w}`)), ...(flip ? { flip: true } : {}) }] })
const js = (o) => `{\n${o.map(([k, v]) => `  ${k}: { ${Object.entries(v).map(([a, b]) => `${a}: ${b === true ? b : `'${b}'`}`).join(', ')} },`).join('\n')}\n}`
writeFileSync(new URL('src/lib/icons/icons.js', root), `/* Made by scripts/icons/build.mjs from scripts/icons/map.mjs. Do not edit here.\n   Phosphor Icons ${info.version}, MIT License, Copyright (c) 2020 Phosphor Icons, https://github.com/phosphor-icons/core. 256 by 256.\n   MARKS: l is the line, s is the pale layer behind it, f is the full sign of a menu. ACTIONS: one shape; flip turns it round for Hebrew */\nexport const MARKS = ${js(marks)}\nexport const ACTIONS = ${js(acts)}\n`)
const url = (k) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3Cpath d='${acts.find((x) => x[0] === k)[1].d}'/%3E%3C/svg%3E")`
writeFileSync(new URL('src/pages/library/glyphs.css', root), `/* Made by scripts/icons/build.mjs: the two signs that the stylesheets draw by themselves */\n:root { --i-check: ${url('check')}; --i-x: ${url('close')}; }\n`)
const row = (size, where) => ([k, [n, say, place, flip]]) => `| \`${k}\` | \`ph:${n.replace(':', '-')}${size === 'mark' ? '-duotone' : n.includes(':') ? '' : '-bold'}\` | ${say} | ${place} | ${where}${flip ? ', הפוך לעברית' : ''} |`
writeFileSync(new URL('docs/academy/ICONS.md', root), readFileSync(new URL('scripts/icons/head.md', root), 'utf8').replace('{V}', info.version).replace('{MARKS}', Object.entries(MARKS).map(row('mark', '22 עד 38')).join('\n')).replace('{ACTIONS}', Object.entries(ACTIONS).map(row('act', '14 עד 24')).join('\n')))
console.log(marks.length, 'marks', acts.length, 'actions')
