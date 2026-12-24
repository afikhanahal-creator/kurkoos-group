// Light, land, thickness and shadow: what every post of Afik HaNahal is drawn with (forms.mjs, israel-forms.mjs).
import { N, T, M, E, W, D, Z, dark, R, C, P, L, sv, seq } from '../lib.mjs'
// the colours of the library, and the colour of Afik each one becomes
export const PAL = { [N]: '#09090f', [T]: '#3e4796', [M]: '#8490d8', [E]: '#f6f4ec', [W]: '#e8e4d8', [D]: '#5a63be', [Z]: Z }
export const fit = (l, max, w) => Math.min(max, Math.floor(w / (Math.max(...l.map((s) => s.length)) * 0.45)))
export const heavy = (s, max, w) => Math.min(max, Math.floor(w / (s.length * 0.485)))
export const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0 }
export const move = (html, dx, dy = 0, k = 1, rot = 0, ox = 0, oy = 0) => `<div style="position:absolute;left:0px;top:0px;width:1080px;height:1350px;transform-origin:${ox}px ${oy}px;transform:translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${k})">${html}</div>`
export const box = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`

// ---------- light, land and shadow
// a soft light behind him at x, and a little dark (or colour) at the edges
export const light = (b, x, y = 760) => box(0, 0, 1080, 1350, `background:radial-gradient(circle at ${x}px ${y}px,${b === N ? 'rgba(126,138,224,.52)' : dark(b) ? 'rgba(150,162,246,.42)' : 'rgba(255,255,255,.55)'},${b === N ? 'rgba(126,138,224,0)' : dark(b) ? 'rgba(150,162,246,0)' : 'rgba(255,255,255,0)'} 640px)`)
  + box(0, 0, 1080, 1350, `background:linear-gradient(180deg,rgba(9,9,15,0) 55%,rgba(9,9,15,${dark(b) ? '.34' : '.07'}))`)
// the ground is a shade of the background, so the signature on it reads the same
export const SOIL = { [N]: '#1b1c33', [T]: '#323a80', [D]: '#4b54a8', [M]: '#7581cc', [E]: '#e4e0d2', [W]: '#d5d0bf', [Z]: '#6be068' }
export const LINE = (b) => dark(b) ? 'rgba(255,255,255,.08)' : 'rgba(9,9,15,.08)'
const FAR = [
  (c) => [seq(5, (i) => `<ellipse cx="${70 + i * 46}" cy="${1068 - (i % 2) * 10}" rx="15" ry="${66 + (i % 3) * 12}" fill="${c}"/>`)],                                  // cypresses
  (c) => [P('M52 1130V1072L104 1030L156 1072V1130Z', c), P('M176 1130V1086L212 1056L248 1086V1130Z', c), C(306, 1086, 34, c), R(300, 1100, 12, 34, c)],                 // houses and a tree
  (c) => [P('M96 1130L118 1000H162L184 1130H168L156 1060H124L112 1130Z', c), P('M84 1004V940Q140 910 196 940V1004Z', c), seq(3, (i) => C(290 + i * 74, 1100, 30, c))], // a water tower
  (c) => [seq(6, (i) => [C(50 + i * 78, 1092, 36, c), R(45 + i * 78, 1110, 10, 24, c)])],                                                                              // an orchard
]
export const land = (b, name) => sv(FAR[hash(name + 'far') % FAR.length](SOIL[b]), P('M0 1128Q420 1096 1080 1122V1350H0Z', SOIL[b]), seq(13, (i) => `<path d="M${460 + (i - 6) * 26} 1114Q${450 + (i - 6) * 90} 1190 ${430 + (i - 6) * 250} 1350" fill="none" stroke="${LINE(b)}" stroke-width="${5 + Math.abs(i - 6) * .6}"/>`))
// (a colour of the library is read as the colour of Afik it will become)
export const rgb = (c) => { const h = PAL[c] || c; return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }, rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`
// a quiet place for the signature, so that no ring or parcel line runs through the name
export const calm = (b, x) => box(x - 420, 1080, 840, 270, `background:radial-gradient(closest-side,${rgba(b, .96)} 45%,${rgba(b, 0)})`)
// thickness: the same drawing below itself in a darker shade, and a thin lit edge above it. Bare lines stay flat
export const mix = (h, to, k) => '#' + rgb(h).map((v, i) => Math.round(v + (rgb(to)[i] - v) * k).toString(16).padStart(2, '0')).join('')
export const deep = (h) => rgb(h).reduce((a, v) => a + v) < 110 ? '#34375c' : mix(h, '#07071c', .46)
export const solid = (art, b, deep_ = deep) => art.replace(/(<svg[^>]*)>([\s\S]*?)<\/svg>/g, (all, tag, body) => {
  const flat = body.replace(/<(path|circle|ellipse|rect|line)\b[^>]*fill="none"[^>]*\/>/g, ''), paint = (f) => flat.replace(/#[0-9a-f]{6}\b/gi, f)
  return `${tag}><g transform="translate(0 11)">${paint(deep_)}</g><g transform="translate(0 -3)">${paint((h) => mix(h, '#ffffff', .5))}</g>${body}</svg>`.replace('style="', `style="filter:drop-shadow(0px 20px 20px rgba(5,5,16,${dark(b) ? '.4' : '.2'}));`)
})
export const contact = (x, y, w, k = .5) => box(Math.round(x - w / 2), Math.round(y - w * .09), Math.round(w), Math.round(w * .18), `background:radial-gradient(closest-side,rgba(5,5,16,${k}),rgba(5,5,16,0));border-radius:50%`)

