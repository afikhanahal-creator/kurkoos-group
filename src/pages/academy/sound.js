/* Short, soft notes made in the browser, and under them real sounds of a building site and of a book (owner, 2027-01-02): wood, stone, a hammer, a page, a lock, a tape measure. All of them are CC0
   (docs/academy/SOUNDS.md), in one file of 40 KB that is asked for after the first touch. Without it the notes play alone. Off in one tap (lesson menu and settings) */
const KEY = 'acad-sound'
export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export const setSound = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* private window */ } }
let ctx = null
function note(f, at, len, gain = 0.09, type = 'sine') { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.03) }
/* a struck string: the note, and its octave a little softer. All the good moments are made of it, in one key, so two of them never quarrel */
const pluck = (f, at, len = 0.3, gain = 0.08) => { note(f, at, len, gain); note(f * 2, at, len * 0.6, gain * 0.3) }, run = (l, step, last = 0.5) => l.forEach((f, i) => pluck(f, i * step, i === l.length - 1 ? last : 0.22)), chord = (l, at, len) => l.forEach((f) => pluck(f, at, len, 0.045))
const CUE = {wood1: [0.1, 0.2], wood2: [0.42, 0.2], wood3: [0.74, 0.2], brick: [1.06, 0.42], plank: [1.6, 0.3], hammer: [2.02, 0.24], page: [2.38, 0.52], book: [3.02, 0.2], ratchet: [3.34, 0.397], lock: [3.857, 0.29], bell: [4.267, 1.35]}
let site = null, asked = false, last = 0
const wake = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); if (!asked) { asked = true; fetch('/academy-sfx/site-1.mp3').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => ctx.decodeAudioData(b)).then((b) => { site = b }).catch(() => { asked = false }) } }
if (typeof window !== 'undefined') window.addEventListener?.('pointerdown', () => { if (soundOn()) try { wake() } catch { /* no sound here */ } }, { once: true, passive: true })
/* one real sound, a little different each time, as in life. It says whether it was played, so a note can take its place */
const real = (k, at = 0, gain = 0.5) => { if (!site) return false; const [from, len] = CUE[k], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = site; s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = gain; s.connect(g).connect(ctx.destination); s.start(ctx.currentTime + at, from, len); return true }
const C5 = 523, D5 = 587, E5 = 659, G5 = 784, A5 = 880, C6 = 1047, D6 = 1175, E6 = 1319, G6 = 1568
/* one tune for each kind of moment, from the smallest to the biggest */
const TUNE = {
  tap: () => { real(`wood${1 + Math.floor(Math.random() * 3)}`, 0, 0.55) || note(523, 0, 0.07, 0.035) }, no: () => { note(233, 0, 0.2, 0.08, 'triangle'); note(196, 0.11, 0.3, 0.08, 'triangle') },
  ok: (up = 0) => { const k = 2 ** (Math.min(up, 7) / 12); real('brick', 0, 0.5); note(659 * k, 0, 0.16); note(988 * k, 0.09, 0.28) },
  streak: () => { const d = [0, 0.15, 0.3].filter((t) => real('hammer', t, 0.3)).length ? 0.42 : 0; [G5, C6, E6].forEach((f, i) => pluck(f, d + i * 0.07, i === 2 ? 0.4 : 0.22)) }, idea: () => run([E5, A5, E6], 0.08, 0.45), stamp: () => { real('plank', 0, 0.45); note(174, 0, 0.09, 0.09, 'triangle'); pluck(G5, 0.07, 0.25) }, floor: () => { real('plank', 0, 0.6); note(110, 0, 0.18, 0.1, 'triangle'); pluck(C5, 0.08, 0.2); pluck(G5, 0.17, 0.32) },
  sign: () => { run([E5, G5], 0.12, 0.2); chord([C5, E5, G5, C6], 0.3, 0.7) }, sent: () => { real('page', 0, 0.5); run([C5, E5, G5, D6], 0.06, 0.5) }, open: () => { real('lock', 0, 0.55); pluck(G5, 0, 0.18); chord([C6, E6], 0.16, 0.6) }, sun: () => { run([C5, G5], 0.16, 0.3); chord([E5, G5, C6], 0.36, 0.9) },
  win: () => { real('book', 0, 0.5); run([C5, E5, G5, C6], 0.11, 0.6); real('bell', 0.5, 0.22) }, prize: () => { run([G5, C6], 0.1, 0.18); chord([E6, G6], 0.22, 0.6) }, rise: () => { run([C5, D5, E5, G5, A5, C6], 0.07, 0.3); chord([C6, E6, G6], 0.46, 0.8) },
  perfect: () => { run([C6, E6, G6, E6, G6], 0.07, 0.3); chord([C5, G5, C6, E6], 0.4, 0.9) }, page: () => real('page', 0, 0.28), tape: () => { const t = Date.now(); if (t - last > 90) { last = t; real('ratchet', 0, 0.16) } }, chapter: () => { real('book', 0, 0.5); real('bell', 1.05, 0.3); run([C5, C5, G5, E5, G5], 0.13, 0.25); chord([C5, E5, G5, C6], 0.7, 1.1); pluck(E6, 0.9, 0.9, 0.05) },
}
export function play(k, up) { if (!soundOn()) return; try { wake(); TUNE[k](up) } catch { /* no sound here */ } }
/** The feeling of an answer: a note, and a short touch on phones that allow it. In a row of right answers the note climbs, half a tone each time */
export function feel(ok, row = 0) { play(ok ? 'ok' : 'no', row); if (ok && [2, 4, 7, 9].includes(row)) setTimeout(() => play('streak'), 420); try { navigator.vibrate?.(ok ? 14 : [18, 50, 18]) } catch { /* not allowed */ } }
