// Where the character stands in each post: which pose, how large and where. cast.json is { "<post id>": { k, x, y, h, flip, pos } }, every field optional:
//   k pose without its prefix (sh_c_ or isr_), x the middle of the picture, y its top, h its height in pixels on the 1080x1350 canvas, flip 1 or 0, pos the part of a whole scene that shows ("50% 30%").
// It is applied last, on the finished layers, and touches the picture of the character only: words, dates and captions cannot change here.
const MAN = /<img src="i\/(sh_c_|isr_)([a-z0-9_]+)\.webp"([^>]*?)style="([^"]*)">/
export function cast(html, f) {
  if (!f) return html
  let out = html.replace(MAN, (all, set, k, mid, css) => {
    if (f.x != null) css = css.replace(/left:-?[\d.]+px/, `left:${f.x}px`)
    if (f.y != null) css = css.replace(/top:-?[\d.]+px/, `top:${f.y}px`)
    if (f.h != null) css = css.replace(/height:[\d.]+px/, `height:${f.h}px`)
    if (f.flip != null) css = css.replace(/ scaleX\(-1\)/, '').replace(/translateX\(-50%\)/, (t) => t + (f.flip ? ' scaleX(-1)' : ''))
    return `<img src="i/${set}${f.k || k}.webp"${mid}style="${css}">`
  })
  if (f.pos) out = out.replace(/(url\(i\/sh_(?!c_)[a-z0-9_]+\.webp\)) [\d.]+% [\d.]+%/g, `$1 ${f.pos}`)
  return out
}
