/* Reads the first sheet of an .xlsx as plain rows, without a library: text, numbers, dates and the saved value of formulas. */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const plain = (s) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, hex, dec, name) => (name ? (ENTITIES[name] ?? m) : String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10))))
const attr = (s, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s)?.[1]
/* every <name> element, whatever its namespace prefix: [attributes, content] */
const all = (xml, name) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${name}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g'))].map((m) => [m[1], m[2] ?? ''])
const words = (xml) =>
  all(xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''), 't')
    .map(([, t]) => plain(t))
    .join('')

async function unzip(buffer) {
  const v = new DataView(buffer),
    files = new Map()
  let end = buffer.byteLength - 22
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip')
  for (let i = 0, at = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
    const size = v.getUint32(at + 20, true),
      name = v.getUint16(at + 28, true),
      head = v.getUint32(at + 42, true)
    files.set(new TextDecoder().decode(new Uint8Array(buffer, at + 46, name)), {
      method: v.getUint16(at + 10, true),
      size,
      start: head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true),
    })
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
  }
  return async (path) => {
    const f = files.get(path)
    if (!f) return ''
    const body = new Blob([new Uint8Array(buffer, f.start, f.size)])
    return new Response(f.method ? body.stream().pipeThrough(new DecompressionStream('deflate-raw')) : body).text()
  }
}

/* which cell styles show a date */
function dateStyles(xml) {
  const custom = new Map(all(xml, 'numFmt').map(([a]) => [attr(a, 'numFmtId'), /[dmy]/i.test(plain(attr(a, 'formatCode') ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))]))
  return all(all(xml, 'cellXfs')[0]?.[1] ?? '', 'xf').map(([a]) => {
    const id = attr(a, 'numFmtId')
    return custom.get(id) ?? (id >= 14 && id <= 22)
  })
}
const columnOf = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export async function readXlsx(buffer) {
  const file = await unzip(buffer)
  const first = attr(all(await file('xl/workbook.xml'), 'sheet')[0]?.[0] ?? '', '\\w+:id')
  const target = all(await file('xl/_rels/workbook.xml.rels'), 'Relationship').find(([a]) => attr(a, 'Id') === first)
  if (!target) throw new Error('no sheet')
  const path = attr(target[0], 'Target')
  const [sheet, strings, styles] = await Promise.all([file(path.startsWith('/') ? path.slice(1) : `xl/${path}`), file('xl/sharedStrings.xml'), file('xl/styles.xml')])
  const shared = all(strings, 'si').map(([, x]) => words(x)),
    dates = dateStyles(styles)
  return all(sheet, 'row').flatMap(([, cells]) => {
    const row = []
    all(cells, 'c').forEach(([a, x]) => {
      const type = attr(a, 't'),
        raw = all(x, 'v')[0]?.[1],
        ref = attr(a, 'r')
      let value = null
      if (type === 'inlineStr') value = words(x)
      else if (raw === undefined || type === 'e') value = null
      else if (type === 's') value = shared[Number(raw)] ?? null
      else if (type === 'str') value = plain(raw)
      else if (type === 'b') value = raw === '1'
      else value = dates[Number(attr(a, 's') ?? 0)] ? new Date(Date.UTC(1899, 11, 30) + Number(raw) * 864e5) : Number(raw)
      row[ref ? columnOf(ref) : row.length] = value
    })
    const full = Array.from(row, (c) => c ?? null)
    return full.some((c) => c !== null) ? [full] : []
  })
}
