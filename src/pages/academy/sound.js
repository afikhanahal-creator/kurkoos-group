/* Short, soft notes made in the browser: no files, no noise. Off in one tap (lesson menu and settings), and never before the first touch */
const KEY = 'acad-sound'
export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export const setSound = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* private window */ } }
let ctx = null
function note(f, at, len, gain = 0.09, type = 'sine') { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.03) }
/* a struck string: the note, and its octave a little softer. All the good moments are made of it, in one key, so two of them never quarrel */
const pluck = (f, at, len = 0.3, gain = 0.08) => { note(f, at, len, gain); note(f * 2, at, len * 0.6, gain * 0.3) }, run = (l, step, last = 0.5) => l.forEach((f, i) => pluck(f, i * step, i === l.length - 1 ? last : 0.22)), chord = (l, at, len) => l.forEach((f) => pluck(f, at, len, 0.045))
const C5 = 523, D5 = 587, E5 = 659, G5 = 784, A5 = 880, C6 = 1047, D6 = 1175, E6 = 1319, G6 = 1568
/* one tune for each kind of moment, from the smallest to the biggest */
const TUNE = {
  tap: () => note(523, 0, 0.07, 0.035), no: () => { note(233, 0, 0.2, 0.08, 'triangle'); note(196, 0.11, 0.3, 0.08, 'triangle') },
  ok: (up = 0) => { const k = 2 ** (Math.min(up, 7) / 12); note(659 * k, 0, 0.16); note(988 * k, 0.09, 0.28) },
  streak: () => run([G5, C6, E6], 0.07, 0.4), idea: () => run([E5, A5, E6], 0.08, 0.45), stamp: () => { note(174, 0, 0.09, 0.09, 'triangle'); pluck(G5, 0.07, 0.25) }, floor: () => { note(110, 0, 0.18, 0.1, 'triangle'); pluck(C5, 0.08, 0.2); pluck(G5, 0.17, 0.32) },
  sign: () => { run([E5, G5], 0.12, 0.2); chord([C5, E5, G5, C6], 0.3, 0.7) }, sent: () => run([C5, E5, G5, D6], 0.06, 0.5), open: () => { pluck(G5, 0, 0.18); chord([C6, E6], 0.16, 0.6) }, sun: () => { run([C5, G5], 0.16, 0.3); chord([E5, G5, C6], 0.36, 0.9) },
  win: () => run([C5, E5, G5, C6], 0.11, 0.6), prize: () => { run([G5, C6], 0.1, 0.18); chord([E6, G6], 0.22, 0.6) }, rise: () => { run([C5, D5, E5, G5, A5, C6], 0.07, 0.3); chord([C6, E6, G6], 0.46, 0.8) },
  perfect: () => { run([C6, E6, G6, E6, G6], 0.07, 0.3); chord([C5, G5, C6, E6], 0.4, 0.9) }, chapter: () => { run([C5, C5, G5, E5, G5], 0.13, 0.25); chord([C5, E5, G5, C6], 0.7, 1.1); pluck(E6, 0.9, 0.9, 0.05) },
}
export function play(k, up) { if (!soundOn()) return; try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); TUNE[k](up) } catch { /* no sound here */ } }
/** The feeling of an answer: a note, and a short touch on phones that allow it. In a row of right answers the note climbs, half a tone each time */
export function feel(ok, row = 0) { play(ok ? 'ok' : 'no', row); if (ok && [2, 4, 7, 9].includes(row)) setTimeout(() => play('streak'), 420); try { navigator.vibrate?.(ok ? 14 : [18, 50, 18]) } catch { /* not allowed */ } }
