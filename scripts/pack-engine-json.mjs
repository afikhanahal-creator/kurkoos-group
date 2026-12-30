// Runs at the end of `npm run build`: the big data files of the content engine stay in dist only as .json.gz, read by public/engine/packed.js.
// Nothing is lost: every file is unpacked and compared before the plain copy is removed. The sources in public/ do not change.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('../dist/engine/', import.meta.url))
const FILES = ['copy_v91', 'new_templates', ...['engine', 'images', 'posts', 'originals', 'more', 'lead', 'shlomi', 'afik'].map((n) => 'studio/stack/' + n)]
let a = 0, b = 0
for (const n of FILES) {
  const f = `${dir}${n}.json`
  if (!existsSync(f)) { console.error(`✗ אריזת נתוני המנוע: חסר ${n}.json`); process.exit(1) }
  const raw = readFileSync(f), gz = gzipSync(raw, { level: 9 })
  if (!gunzipSync(gz).equals(raw)) { console.error(`✗ אריזת נתוני המנוע: ${n}.json לא נפתח זהה`); process.exit(1) }
  writeFileSync(f + '.gz', gz); rmSync(f); a += raw.length; b += gz.length
}
console.log(`✓ נתוני המנוע נארזו: ${(a / 1048576).toFixed(1)} MB ← ${(b / 1048576).toFixed(1)} MB`)
