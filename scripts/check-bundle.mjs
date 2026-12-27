// No public page may pull in the admin bundle (2026-12-27: every article, the division pages, the FAQ and the site map did,
// about 280 KB more for each visitor). Reads dist/ after the build: the chunks that need it must be the admin's own.
import { readdirSync, readFileSync } from 'node:fs'
const dir = new URL('../dist/assets/', import.meta.url).pathname
const js = readdirSync(dir).filter((f) => f.endsWith('.js')), admin = js.filter((f) => /^admin-/.test(f))
if (!admin.length) { console.error('check-bundle: no admin chunk in dist/assets, update this check'); process.exit(1) }
// a static import only: import("./admin-x.js") is loaded when it is asked for
const pulls = (f) => admin.some((a) => new RegExp(`(from|import)\\s*"\\./${a.replace(/[.]/g, '\\.')}"`).test(readFileSync(dir + f, 'utf8')))
const bad = js.filter((f) => !admin.includes(f) && !/^Admin/.test(f) && pulls(f))
if (bad.length) { console.error(`check-bundle: public code loads the admin bundle:\n  ${bad.join('\n  ')}\nGive the shared module a chunk of its own in vite.config.js (manualChunks).`); process.exit(1) }
console.log('check-bundle: no public page loads the admin bundle')
