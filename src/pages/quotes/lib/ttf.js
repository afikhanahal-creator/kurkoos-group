/* The little that pdf-lib asks of a font: which glyph stands for a letter, how wide it is, and the font's measures.
   It takes the place of @pdf-lib/fontkit, which weighs 700 KB, and reads only the plain TrueType files in
   public/fonts/quotes. The whole file goes into the PDF, so there is nothing here about cutting a font down. */
function create(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at) => v.getUint16(at), i16 = (at) => v.getInt16(at), u32 = (at) => v.getUint32(at)
  const table = {}
  for (let i = 0, at = 12; i < u16(4); i++, at += 16) table[String.fromCharCode(...bytes.subarray(at, at + 4))] = u32(at + 8)
  const { head, hhea, hmtx, cmap, post, 'OS/2': os2 } = table

  /* letters to glyphs: the Unicode table, in either of its two usual forms */
  const ids = new Map()
  const found = Array.from({ length: u16(cmap + 2) }, (_, i) => ({ platform: u16(cmap + 4 + i * 8), at: cmap + u32(cmap + 8 + i * 8) })).filter((t) => t.platform === 0 || t.platform === 3)
  const sub = found.find((t) => u16(t.at) === 12) ?? found.find((t) => u16(t.at) === 4)
  if (!sub) throw new Error('קובץ הגופן אינו נתמך.')
  const at = sub.at
  if (u16(at) === 12) {
    for (let i = 0, g = at + 16; i < u32(at + 12); i++, g += 12) for (let c = u32(g); c <= u32(g + 4); c++) ids.set(c, u32(g + 8) + c - u32(g))
  } else {
    const size = u16(at + 6), ends = at + 14, starts = ends + size + 2, deltas = starts + size, offsets = deltas + size
    for (let s = 0; s < size; s += 2) {
      const start = u16(starts + s), offset = u16(offsets + s)
      for (let c = start; c <= u16(ends + s) && c < 0xffff; c++) {
        const raw = offset ? u16(offsets + s + offset + (c - start) * 2) : c
        const id = offset && !raw ? 0 : (raw + u16(deltas + s)) & 0xffff
        if (id) ids.set(c, id)
      }
    }
  }

  const letters = new Map()   // every letter that a glyph stands for, so text copied from the PDF comes out right
  for (const [c, id] of ids) letters.set(id, [...(letters.get(id) ?? []), c])
  const measured = u16(hhea + 34)
  const glyph = (id, codePoints) => ({ id, codePoints, advanceWidth: u16(hmtx + Math.min(id, measured - 1) * 4) })
  const glyphForCodePoint = (c) => { const id = ids.get(c) ?? 0; return glyph(id, letters.get(id)?.slice(0, 1) ?? [c]) }
  const tall = u16(os2) >= 2
  return {
    unitsPerEm: u16(head + 18),
    bbox: { minX: i16(head + 36), minY: i16(head + 38), maxX: i16(head + 40), maxY: i16(head + 42) },
    ascent: i16(hhea + 4),
    descent: i16(hhea + 6),
    italicAngle: v.getInt32(post + 4) / 65536,
    capHeight: tall ? i16(os2 + 88) : 0,
    xHeight: tall ? i16(os2 + 86) : 0,
    'OS/2': { sFamilyClass: i16(os2 + 30) },
    post: { isFixedPitch: u32(post + 12) },
    head: { macStyle: { italic: (u16(head + 44) & 2) !== 0 } },
    characterSet: [...ids.keys()],
    glyphForCodePoint,
    layout: (text) => ({ glyphs: Array.from(text, (char) => glyphForCodePoint(char.codePointAt(0))) }),
  }
}

export default { create }
