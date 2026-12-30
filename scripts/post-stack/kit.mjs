// Light, thickness, paper and the signature: what every drawn post of Kurkoos is made with (post.mjs, forms.mjs).
// The look is a construction drawing that became real: a drawing grid behind, solid things from the site in front, and one title strip at the bottom.
import { N, T, M, E, W, D, dark, R, C, P, L, sv, seq, tr, tc } from './lib.mjs'
export const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0 }
export const move = (html, dx, dy = 0, k = 1, rot = 0, ox = 0, oy = 0) => `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;transform-origin:${ox}px ${oy}px;transform:translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${k})">${html}</div>`
export const box = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`
export const mix = (h, to, k) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * k).toString(16).padStart(2, '0')).join('')
// the side of a thing: a white one has a blue side, a navy one a petrol side
export const deep = (h) => { const s = rgb(h).reduce((a, v) => a + v); return s < 130 ? '#1c4d66' : s > 640 ? '#9db8c6' : mix(h, '#020d14', .45) }
export const ink = (b) => dark(b) ? W : N, soft = (b) => b === N ? M : dark(b) ? W : b === M ? N : T

// the opening line of a headline: a lighter voice, still easy to read on the dark blue
export const lead = (b) => b === N || b === T ? '#cfe0e8' : dark(b) ? W : b === M ? N : T

// ---------- words, by the real width of a line in Almoni (hundredths of its size)
const ABC = 'אבגדהוזחטיכךלמםנןסעפףצץקרשת״׳־0123456789.,:?!" °%', W4 = [53, 49, 32, 47, 53, 24, 35, 54, 55, 24, 45, 40, 44, 53, 53, 31, 25, 53, 51, 54, 49, 52, 47, 55, 44, 65, 57, 38, 23, 30, 43, 25, 39, 40, 39, 43, 37, 37, 42, 37, 24, 21, 28, 39, 23, 29, 26, 36, 49], W7 = [58, 49, 36, 49, 55, 27, 40, 59, 57, 27, 46, 42, 45, 55, 56, 32, 25, 55, 53, 53, 52, 54, 48, 59, 43, 69, 60, 38, 23, 31, 45, 32, 40, 41, 44, 42, 40, 37, 42, 42, 28, 24, 32, 40, 27, 31, 26, 36, 52]
export const wide = (s, t = W7) => [...s].reduce((v, c) => v + (t[ABC.indexOf(c)] ?? 50), 0) / 100 - s.length * .02
// words that are small are always bold, so fitB measures the bold letters. fit is for the regular weight, from 60px up
export const fitB = (l, max, w) => Math.min(max, Math.floor(w / Math.max(...l.map((x) => wide(x, W7))) * .97))
// a line cut in two halves of the same length. A short word that belongs to the next one never closes a line
const GLUE = new Set('של את לא עם על אל גם רק כל מה כי אם או זה זו הוא היא אין יש בלי עד בין לפני אחרי יותר כמה איך למה מי הכי כבר עוד'.split(' '))
export const halve = (s) => { const w = s.split(' '); let best = s, d = 1e9; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), k = Math.abs(wide(a) - wide(b)) + (GLUE.has(w[i - 1]) ? 4 : 0) - (/[.,?!:]$/.test(a) ? 2 : 0); if (k < d) { d = k; best = a + '\n' + b } } return best }
export const fit = (l, max, w) => Math.min(max, Math.floor(w / Math.max(...l.map((x) => wide(x, W4))) * .97)), heavy = (s, max, w) => Math.min(max, Math.floor(w / wide(s) * .985))
// a headline in two voices: a small opening line and a large punch line. { html, end }
export function title(s, b, y = 76, top = 172) {
  const l = s.split('\n'), p = l.at(-1), a = l.slice(0, -1).join(' '), z1 = a ? fitB([a], 78, 900) : 0, z2 = heavy(p, top, 916), y2 = y + (a ? Math.round(z1 * 1.04) : 0)
  return { html: (a ? tr(a, 80, y, z1, lead(b), 700, 1.12) : '') + tr(p, 80, y2, z2, ink(b), 700, 1.06), end: Math.round(y2 + z2 * 1.06) }
}
// the title strip of a drawing sheet: a line, a red mark, the closing words and the logo. On every post in the same place
export const strip = (b, words, line = 1) => {
  if (words && !words.includes('\n') && fitB([words], 50, 690) < 46) words = halve(words)
  const l = (words || '').split('\n'), z = words ? fitB(l, l.length > 1 ? 46 : 50, 690) : 0
  return (line ? sv(R(80, 1142, 920, 3, soft(b), 0, 'opacity=".35"'), R(904, 1138, 96, 11, b === D ? W : D)) : '') + (words ? tr(words, 80, Math.round(1228 - l.length * z * .59), z, ink(b), 700, 1.18) : '')
    + `<img src="i/l${dark(b) ? 'w' : 'd'}.png" alt="" style="position:absolute;left:72px;top:1162px;height:140px">`
}

// ---------- light and things
export const light = (b, x = 540, y = 700) => box(0, 0, 1080, 1350, `background:radial-gradient(circle at ${x}px ${y}px,${b === N ? 'rgba(62,128,160,.5)' : b === D ? 'rgba(255,120,104,.3)' : b === T ? 'rgba(130,190,214,.36)' : 'rgba(255,255,255,.62)'},rgba(${b === D ? '169,11,12' : dark(b) ? '16,85,114' : '255,255,255'},0) 660px)`) + box(0, 0, 1080, 1350, `background:linear-gradient(180deg,rgba(2,13,20,0) 52%,rgba(2,13,20,${dark(b) ? '.32' : '.08'}))`)
export const grid = (b, a = 1) => { const c = dark(b) ? '255,255,255' : '7,41,58', g = (s, o) => `linear-gradient(rgba(${c},${o * a}) 2px,transparent 2px) 0px 0px/${s}px ${s}px,linear-gradient(90deg,rgba(${c},${o * a}) 2px,transparent 2px) 0px 0px/${s}px ${s}px`; return box(0, 0, 1080, 1350, `background:${g(180, .075)},${g(36, .034)}`) }
export const back = (b) => ({ [N]: T, [T]: N, [D]: '#7d0708', [M]: W, [E]: M, [W]: M })[b]
// a quiet shape far behind: the gable of a house, a hill, a wall, or a beam of light
export const far = (b, name) => sv([
  () => P('M190 1350V640L540 360L890 640V1350Z', back(b), 'opacity=".36"'), () => C(540, 760, 400, back(b), 'opacity=".34"'), () => P('M-40 1350L640 300H1180V800L600 1350Z', back(b), 'opacity=".24"'),
  () => P('M0 930H300V700H620V520H940V330H1080V1350H0Z', back(b), 'opacity=".24"'), () => C(160, 980, 430, back(b), 'opacity=".32"'),
][hash(name + 'far') % 5]()) + box(0, 960, 1080, 390, `background:linear-gradient(180deg,${rgba(b, 0)},${rgba(b, 1)} 46%)`)
export const paper = (b, name) => far(b, name) + grid(b) + light(b, [380, 540, 760][hash(name) % 3])
// thickness: the same drawing below itself in a darker shade, and a thin lit edge above it. Bare lines stay flat
export const solid = (art, b, dz = 11) => art.replace(/(<svg[^>]*)>([\s\S]*?)<\/svg>/g, (all, tag, body) => {
  const flat = body.replace(/<(path|circle|ellipse|rect|line)\b[^>]*fill="none"[^>]*\/>/g, '').replace(/<text[\s\S]*?<\/text>/g, '').replace(/<[a-z]+\b[^>]*stroke-width="(\d+(?:\.\d+)?)"[^>]*\/>/g, (e, w) => +w < 9 && !/fill="#/.test(e) ? '' : e), paint = (f) => flat.replace(/#[0-9a-f]{6}\b/gi, f)
  return `${tag}><g transform="translate(0 ${dz})">${paint(deep)}</g><g transform="translate(0 -3)">${paint((h) => mix(h, '#ffffff', .5))}</g>${body}</svg>`.replace('style="', `style="filter:drop-shadow(0px 20px 20px rgba(2,13,20,${dark(b) ? '.42' : '.24'}));`)
})
export const contact = (x, y, w, k = .5) => box(Math.round(x - w / 2), Math.round(y - w * .07), Math.round(w), Math.round(w * .14), `background:radial-gradient(closest-side,rgba(2,13,20,${k}),rgba(2,13,20,0));border-radius:50%`)
export const slab = (x, y, w, h, c, r = 18, dz = 14) => box(Math.round(x), Math.round(y), Math.round(w), Math.round(h), `border-radius:${r}px;background:linear-gradient(165deg,${mix(c, '#ffffff', .12)},${c} 46%,${mix(c, '#020d14', .1)});box-shadow:0 ${dz}px 0 ${deep(c)},0 ${dz + 22}px 44px rgba(2,13,20,.32),inset 0 2px 0 rgba(255,255,255,.28)`)
export const bolt = (x, y, r = 11, c = M) => box(x - r, y - r, r * 2, r * 2, `border-radius:50%;background:radial-gradient(circle at 36% 28%,${mix(c, '#ffffff', .6)},${c} 58%,${mix(c, '#020d14', .35)});box-shadow:0 ${Math.round(r * .4)}px ${Math.round(r * .8)}px rgba(2,13,20,.4)`)
export const thick = (html, c, n = 4, s = 5, side = deep(c)) => `<div style="text-shadow:${seq(n, (i) => `0 ${(i + 1) * s}px 0 ${side}`).join(',')}">${html}</div>`
// words in the middle of a thing: x is the centre, cy the middle
export const mid = (s, x, cy, z, c, k = 700, lh = 1.12) => tc(s, Math.round(x), Math.round(cy - s.split('\n').length * z * lh / 2), z, c, k, lh)
// a measuring line with its two ends, as on a drawing
export const measure = (x, y, w, c) => sv(L(`M${x} ${y}H${x + w} M${x} ${y - 22}v44 M${x + w} ${y - 22}v44 M${x + 24} ${y - 12}l-24 12l24 12 M${x + w - 24} ${y - 12}l24 12l-24 12`, c, 6))

// the first 154 posts (base.json) were drawn by hand, layer by layer: they keep their layout and words, and get paper, light and thickness. Photos stay as they are
export const relight = (p) => {
  if (/url\((?!#)|<image|<img(?! src="i\/l[wd])/.test(p.html) || !/^#[0-9a-f]{6}$/i.test(p.bg) || ![N, T, M, E, W, D].includes(p.bg)) return p
  // a patch of the background colour behind words would show on a lit background
  const patch = p.html.includes(`background:${p.bg}`)
  return { ...p, html: (patch ? '' : grid(p.bg) + light(p.bg, [380, 540, 760][hash(p.name) % 3])) + solid(p.html, p.bg, 9) }
}

// ---------- the stage: 0 words above, 1 words on a wall below, 2 words on a wall above. The things are drawn in x 80..1000, y 384..1096
export const wall = (b, red) => ({ [N]: red ? D : T, [T]: N, [D]: N, [M]: N, [E]: red ? D : N, [W]: red ? D : T })[b]
export function stage(b, name, head, foot, art, { allow = [0, 1, 2], v, red = !art.includes(D) } = {}) {
  const w = wall(b, red && hash(name + 'red') % 2 === 0), k = v ?? allow[hash(name + 'stage') % allow.length]
  if (k === 1) return paper(b, name) + move(art, 0, -332) + box(0, 830, 1080, 520, `background:${w};box-shadow:0 -16px 44px rgba(2,13,20,.36)`) + box(0, 830, 1080, 4, 'background:rgba(255,255,255,.22)') + title(head, w, 872, 160).html + strip(w, foot)
  if (k === 2) return paper(b, name) + box(0, 0, 1080, 440, `background:${w};box-shadow:0 16px 40px rgba(2,13,20,.32)`) + title(head, w, 68, 158).html + move(art, 0, 22) + strip(b, foot)
  return paper(b, name) + title(head, b).html + art + strip(b, foot)
}
