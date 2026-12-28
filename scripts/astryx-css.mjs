/* Astryx's stylesheet, cut to what a kit uses, and kept away from the rest of the site (docs/academy/ASTRYX.md).
   Import it as 'virtual:astryx/<kit>.css', where <kit> is src/components/astryx/<kit>.jsx.
   Three things happen here, and each one answers a real problem:
   1. The whole sheet is 348 KB for 180 components. A rule stays only if the kit's own code holds its class.
   2. The sheet sets --color-* and the like on :root, names that the site uses too. They move to the theme's own element.
   3. It lives in @layer, and any rule of the site that is not in a layer would win over it. The layers are opened. */
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), kits = join(root, 'src/components/astryx'), core = dirname(createRequire(join(root, 'package.json')).resolve('@astryxdesign/core'))
const HOME = '[data-astryx-theme="kurkoos"]', CLASS = /\.(x[0-9a-z]{4,})/g

const bundle = (kit) => build({ entryPoints: [join(kits, `${kit}.jsx`)], bundle: true, write: false, metafile: true, absWorkingDir: root, format: 'esm', jsx: 'automatic', external: ['react', 'react-dom', 'react/*', 'react-dom/*', 'virtual:*'], loader: { '.css': 'empty' }, logLevel: 'silent' })

/** The files a kit loads at once. What a component asks for later (a window from the bottom, a tooltip) stays a download of its own */
export async function kitFiles(kit) {
  const { inputs } = (await bundle(kit)).metafile, seen = new Set(), go = (f) => { if (seen.has(f) || !inputs[f]) return; seen.add(f); for (const x of inputs[f].imports) if (x.kind === 'import-statement') go(x.path) }
  go(`src/components/astryx/${kit}.jsx`); return new Set([...seen].filter((f) => f.startsWith('node_modules/') || /astryx\/(Kit|kurkoos)/.test(f)).map((f) => join(root, f)))
}

/** The Hebrew words of the parts we use: the full list is 199 KB, for all 180 components */
export async function astryxWords() {
  const all = JSON.parse(readFileSync(join(core, '../locales/he-IL.json'), 'utf8')), code = (await bundle('Office')).outputFiles[0].text
  return Object.fromEntries(Object.entries(all).filter(([k]) => code.includes(k)))
}

const usedBy = async (kit) => new Set((await bundle(kit)).outputFiles[0].text.match(/\bx[0-9a-z]{4,}\b/g))
export async function astryxCss(kit) {
  const had = kit === 'Office' ? await usedBy('Student') : null, out = await bundle(kit) /* the management loads the app's sheet too, so it brings only what is new */
  const used = new Set(out.outputFiles[0].text.match(/\bx[0-9a-z]{4,}\b/g)), sheet = postcss.parse(readFileSync(join(core, 'astryx.css'), 'utf8'))
  sheet.walkRules((r) => {
    if (r.parent.type === 'atrule' && /keyframes$/.test(r.parent.name)) return
    const keep = r.selectors.filter((s) => { const c = [...s.matchAll(CLASS)].map((m) => m[1]); return s.trim() === ':root' ? !had : c.every((x) => used.has(x)) && !(had && c.length && c.every((x) => had.has(x))) })
    if (!keep.length) r.remove(); else r.selectors = keep.map((s) => (s.trim() === ':root' ? HOME : s.replace(/:root/g, HOME)))
  })
  const text = sheet.toString()
  sheet.walkAtRules(/keyframes$/, (a) => { if (text.split(a.params).length < 3) a.remove() })
  const theme = postcss.parse(readFileSync(join(kits, 'kurkoos.css'), 'utf8'))
  theme.walkAtRules('layer', (a) => { if (a.params.trim() === 'reset' || !a.nodes) a.remove() }) /* headings and paragraphs of the page are the page's own */
  theme.walkRules((r) => { if (/^html/.test(r.selector)) r.remove(); else if (!/:scope\s*$/.test(r.selector)) r.selectors = r.selectors.map((s) => (/::/.test(s) ? s.replace('::', `${':not(#\\#)'.repeat(9)}::`) : s + ':not(#\\#)'.repeat(9))) })
  for (const t of had ? [sheet] : [sheet, theme]) { t.walkAtRules('layer', (a) => { if (a.nodes) a.replaceWith(a.nodes); else a.remove() }); t.walkComments((c) => c.remove()); for (let n = 1; n;) { n = 0; t.walkAtRules((a) => { if (a.nodes && !a.nodes.length) { a.remove(); n = 1 } }) } }
  if (had) return sheet.toString()
  const base = `:where(${HOME}) :where(*, *::before, *::after) { box-sizing: border-box; border-width: 0; border-style: solid; border-color: currentColor }`
  return `${base}\n${sheet}\n${theme}`
}

export default function astryx() {
  const ID = 'virtual:astryx/', watch = []
  return {
    name: 'kurkoos-astryx-css', enforce: 'pre',
    resolveId: (id) => (id.startsWith(ID) ? `\0${id}` : null),
    async load(id) { if (!id.startsWith(`\0${ID}`)) return null; if (id.endsWith('words.js')) return `export default ${JSON.stringify(await astryxWords())}`; const kit = id.slice(ID.length + 1).replace(/\.css$/, ''); watch.push(kit); this.addWatchFile(join(kits, `${kit}.jsx`)); return astryxCss(kit) },
  }
}
