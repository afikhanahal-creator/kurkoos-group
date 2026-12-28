/* A worksheet as a list for a phone: nothing to push sideways. It reads the rows the way a person does. One cell is a title or a remark; a row of bold words above others is a heading, and its words
   become the names of the values under it; words above numbers are tiles; a small table of numbers stays a table, because its sense is in the crossing.
   rows: [[{ v, num, look, c }]] from readSheets, `c` is the column. Returns [{ t: 'line'|'tiles'|'grid'|'row' }] */
const full = (r) => (r || []).filter((c) => c && String(c.v ?? '').trim() !== ''), nums = (r) => r.filter((c) => c.num).length, same = (a, b) => a.length === b.length && a.every((c, i) => c.c === b[i].c)
export function listOf(rows) {
  const out = []; let head = null
  for (let i = 0; i < rows.length; i++) {
    const a = full(rows[i]), b = full(rows[i + 1])
    if (!a.length) { head = null; continue }
    if (a.length === 1) { head = null; out.push({ t: 'line', v: a[0].v, num: a[0].num, look: a[0].look }); continue }
    if (!nums(a) && nums(b) === b.length && same(a, b)) { head = null; out.push({ t: 'tiles', items: a.map((c, k) => ({ l: c.v, v: b[k].v, look: b[k].look })) }); i++; continue }
    if (!head && nums(a) >= 4 && a.length - nums(a) <= 1 && nums(b) >= 4) { const g = []; while (i < rows.length && full(rows[i]).length === a.length && nums(full(rows[i])) >= 4) g.push(full(rows[i++])); i--; out.push({ t: 'grid', rows: g }); continue }
    if (!nums(a) && a.every((c) => c.look?.bold) && b.length > 1) { head = new Map(a.map((c) => [c.c, c.v])); continue }
    if (!head && a.length === 4 && !a[0].num && !a[2].num && !a[0].look?.bold && !a[2].look?.bold) { for (const k of [0, 2]) out.push({ t: 'row', no: '', title: a[k].v, rest: [val(a[k + 1])] }); continue }
    const lead = (a[0].num || String(a[0].v).length < 4) && !a[1].num && a.length > 1, [no, title, rest] = lead ? [a[0].v, a[1].v, a.slice(2)] : ['', a[0].v, a.slice(1)]
    out.push({ t: 'row', no, title, strong: !!(a[0].look?.bold && a[0].look?.bg), look: a[lead ? 1 : 0].look, rest: rest.map((c) => ({ ...val(c), l: head?.get(c.c) || '' })) })
  }
  /* a long table, like a cash flow by months: each row opens with a tap */
  for (let i = 0; i < out.length;) { let j = i; while (j < out.length && out[j].t === 'row' && out[j].rest.length >= 4) j++; if (j - i > 20) for (let k = i; k < j; k++) out[k].fold = true; i = Math.max(j, i + 1) }
  return out
}
const val = (c) => ({ l: '', v: c.v, num: !!c.num, long: !c.num && String(c.v).length > 24, bold: !!c.look?.bold })
