/* Short, soft notes made in the browser: no files, no noise. Off in one tap (lesson menu and settings), and never before the first touch */
const KEY = 'acad-sound'
export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export const setSound = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* private window */ } }
let ctx = null
function note(f, at, len, gain = 0.09, type = 'sine') { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.03) }
const TUNE = { ok: () => { note(659, 0, 0.16); note(988, 0.09, 0.28) }, no: () => { note(233, 0, 0.2, 0.08, 'triangle'); note(196, 0.11, 0.3, 0.08, 'triangle') }, tap: () => note(523, 0, 0.07, 0.035), win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, i === 3 ? 0.6 : 0.2)) }
export function play(k) { if (!soundOn()) return; try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); TUNE[k]() } catch { /* no sound here */ } }
/** The feeling of an answer: a note, and a short touch on phones that allow it */
export function feel(ok) { play(ok ? 'ok' : 'no'); try { navigator.vibrate?.(ok ? 14 : [18, 50, 18]) } catch { /* not allowed */ } }
