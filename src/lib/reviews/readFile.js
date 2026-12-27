/* קובץ אנשי קשר -> אנשים: Excel ‏(xlsx), CSV, טקסט, או כרטיסים מהטלפון (vcf). בלי ספרייה: xlsx הוא zip של XML, והדפדפן פותח אותו לבד */
import { parseText, peopleOf } from './core.js'

async function unzip(buf, wanted) {
  const v = new DataView(buf), out = {}
  let e = buf.byteLength - 22
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error('not a zip')
  let p = v.getUint32(e + 16, true)
  for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, n))
    if (wanted(name)) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = new Blob([new Uint8Array(buf, start, size)])
      out[name] = method === 0 ? await raw.text() : await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
    }
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return out
}
const plain = (x) => x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/&amp;/g, '&')
export async function readXlsx(buf) {
  const z = await unzip(buf, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n))
  const shared = [...(z['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => plain(m[1]))
  const sheets = Object.keys(z).filter((n) => n.includes('sheet') && n.includes('worksheets')).sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10))
  const rows = []
  for (const s of sheets) for (const r of z[s].matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = []
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (/r="([A-Z]+)/.exec(c[1]) || [])[1], i = ref ? [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length
      const val = (/<v>([\s\S]*?)<\/v>/.exec(c[2] || '') || [])[1]
      if (i < 60) row[i] = /t="s"/.test(c[1]) ? shared[+val] ?? '' : /t="inlineStr"/.test(c[1]) ? plain(c[2] || '') : plain(val || '')
    }
    rows.push(Array.from(row, (x) => x ?? ''))
  }
  return rows
}
export async function readContacts(file) {
  if (file.size > 5e6) throw new Error('הקובץ גדול מדי. עד 5MB')
  if (/\.xlsx$/i.test(file.name)) { try { return peopleOf(await readXlsx(await file.arrayBuffer())) } catch { throw new Error('לא הצלחנו לקרוא את קובץ האקסל. אפשר להעתיק את הטבלה ולהדביק כאן') } }
  if (/\.xls$/i.test(file.name)) throw new Error('זה קובץ אקסל ישן. שומרים אותו כ-xlsx, או מעתיקים את הטבלה ומדביקים כאן')
  const buf = await file.arrayBuffer()
  let text = new TextDecoder('utf-8').decode(buf)
  if (text.includes('\ufffd')) text = new TextDecoder('windows-1255').decode(buf)   // CSV בעברית שנשמר מאקסל ישן
  return parseText(text.replace(/^\ufeff/, ''))
}
