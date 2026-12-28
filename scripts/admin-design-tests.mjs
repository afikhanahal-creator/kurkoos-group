/* The look of the office (docs/admin/DESIGN.md). It fails when a generic sign comes back: an emoji for an icon, a heavy weight, a coloured glow, a second colour for the main action */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { DESK } from '../src/lib/icons/desk.js'
const dir = new URL('../src/pages/admin/', import.meta.url), files = readdirSync(dir), read = (f) => readFileSync(new URL(f, dir), 'utf8'), css = files.filter((f) => f.endsWith('.css')), jsx = files.filter((f) => f.endsWith('.jsx'))
let n = 0; const t = (name, f) => { f(); n++; console.log(`ok ${name}`) }
const code = (s) => s.replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
t('A1 no emoji stands for an icon, and no arrow or tick is typed as text on a button', () => { for (const f of jsx.filter((x) => x !== 'DmTab.jsx')) { const m = /[\u{1F000}-\u{1FAFF}\u2728\u2B50\u26A0]|>\s*[✕✎★↺↻]\s*</u.exec(code(read(f))); assert.ok(!m, `${f}: ${m?.[0]}`) } })
t('A2 two weights, no wide tracking, no glass', () => { for (const f of css) { const s = code(read(f)); for (const x of [/font-weight: *(800|900)/, /letter-spacing: *0?\.\d+em/, /backdrop-filter/, /transition: *all\b/]) assert.ok(!x.test(s), `${f} ${x}`) } })
t('A3 depth is a line: a shadow is only under what floats, and it has no colour', () => { for (const f of css.filter((x) => !/Library|Academy|Offsite|CourseInvites/.test(x))) for (const [, v] of code(read(f)).matchAll(/box-shadow: *([^;}]+)/g)) assert.ok(/^(none|inset|0 0 0 |0 0 60px|var\(--(adm-ring|adm-shadow))/.test(v.trim()), `${f}: ${v}`) })
t('A4 one colour for the main action, light and dark', () => { const s = read('admin.css'); assert.match(s, /\.adm \.btn--primary \{ background: var\(--adm-act\)/); assert.match(s, /--adm-act: #0b3a50/); assert.match(s, /--adm-act: #cfe0e8/) })
t('A5 every screen in the menu has a sign of its own', () => { const s = read('Admin.jsx'), ids = [...s.matchAll(/\{ id: '(\w+)', label: '[^']+', sub: '[^']*', icon: '(\w+)'/g)]; assert.ok(ids.length >= 31); for (const [, id, icon] of ids) { assert.equal(icon, id); assert.ok(DESK[icon], id) } assert.equal(new Set(Object.values(DESK)).size, Object.keys(DESK).length) })
t('A6 an error of the browser is said in Hebrew', async () => { const s = readFileSync(new URL('../src/lib/toast.js', import.meta.url), 'utf8'); assert.match(s, /failed to fetch/i); for (const f of jsx) assert.ok(!/setErr(or)?\((e|x|er|err)\.message\)/.test(read(f)), f) })
console.log(`${n}/6 passed`)
