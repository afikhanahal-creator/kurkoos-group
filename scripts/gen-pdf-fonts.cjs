// Writes server/finance/pdfFonts.js: the Heebo subsets the server's PDFs draw Hebrew and Latin text with.
const fs = require('fs')
const out = ['// Heebo (SIL OFL), the Hebrew and Latin subsets of public/fonts/quotes, for PDFs made on the server (bundlePdf.js).', '// Generated: node scripts/gen-pdf-fonts.cjs — do not edit by hand.']
for (const f of ['heebo-hebrew-400', 'heebo-hebrew-700', 'heebo-latin-400', 'heebo-latin-700']) out.push(`export const ${f.replace('heebo-', '').replace(/-/g, '_').toUpperCase()} = '${fs.readFileSync(`public/fonts/quotes/${f}.ttf`).toString('base64')}'`)
fs.writeFileSync('server/finance/pdfFonts.js', out.join('\n') + '\n')
