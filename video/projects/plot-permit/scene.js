// Kurkoos "קניתי מגרש. אפשר להתחיל?": a 50 s vertical campaign reel. Pixar-style Shlomi and a client, cut fast on the
// ElevenLabs narration (tightened and 8% faster). Brand: navy #07293a, blues #105572 / #16688c, red #a90b0c, Almoni, RTL.
// ?clean=1 renders without the word captions (the location tag, steps, tags and end card stay).
const W = 1080, H = 1920;
const T = await (await fetch('timing.json')).json();
const NF = await (await fetch('frames.json')).json();
const WORDS = T.words, DUR = T.duration;
const CLEAN = new URLSearchParams(location.search).has('clean');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const NAVY = '#07293a', BLUE = '#105572', BLUE2 = '#16688c', RED = '#a90b0c';

// S(t0, t1, plate, opts): f = [cx, cy, zoom]; kb = [[from], [to]] slow push; villa = shows the (illustrative) house;
// logo = the Kurkoos logo on the binder cover (tracked); punch = a quick zoom-in at the start (comic beat)
const S = (t0, t1, dir, o = {}) => ({ t0, t1, dir, f: o.f || [.5, .5, 1], kb: o.kb, villa: o.villa, logo: o.logo, punch: o.punch, rate: o.rate || 1, off: o.off || 0 });
// cut on the narration (times are the sped-up voice-over's own; the cover lead is added in the mux)
const SHOTS = [
  S(0, 2.4, 'a1', { kb: [[.5, .5, 1], [.5, .52, 1.08]] }),                  // the empty plot from above
  S(2.4, 4.35, 'a2', { kb: [[.5, .52, 1], [.5, .55, 1.06]] }),              // plans in the binder: תוכניות / אדריכל
  S(4.35, 7.7, 'a3', { kb: [[.5, .5, 1], [.5, .55, 1.05]] }),               // the pool he already sees on the soil
  S(7.7, 9.3, 'a4', { f: [.5, .5, 1.02] }),                                  // ready to build, by the excavator
  S(9.3, 11.4, 'a5', { punch: .08 }),                                        // "אבל": Shlomi walks in, one finger up
  S(11.4, 13.4, 'b1', { kb: [[.5, .42, 1.05], [.5, .38, 1.22]], punch: .1 }), // the client freezes: "אסור לכם לבנות"
  S(13.4, 17.3, 'b2', { logo: true, kb: [[.5, .5, 1], [.5, .48, 1.1]] }),   // the Kurkoos binder opens
  S(17.3, 19.45, 'b3'), S(19.45, 21.45, 'b4'), S(21.45, 25.9, 'b5', { kb: [[.5, .5, 1], [.5, .55, 1.08]] }),
  S(25.9, 28.6, 'c1'), S(28.6, 30.55, 'c2', { punch: .06 }),                // בזמן / בכסף / ובעוגמת נפש
  S(30.55, 33.2, 'c3'), S(33.2, 35.6, 'c4', { f: [.68, .42, 1.45], punch: .04 })   /* framed on Shlomi: the client stands nearer the lens here and would read as tall as him */, S(35.6, 37.7, 'c5'),
  S(37.7, 39.02, 'd1', { villa: true }),                                     // the build: one continuous time-lapse,
  S(39.02, 40.6, 'd1', { villa: true, off: 39.02 - 37.7, f: [.5, .52, 1.07] }), // re-framed on "והביצוע" and again
  S(40.6, 42.44, 'd1', { villa: true, off: 40.6 - 37.7, f: [.5, .5, 1] }),
  S(42.44, 44.7, 'd2', { villa: true, kb: [[.5, .5, 1], [.5, .45, 1.12]] }), // the finished villa at dusk
  S(44.7, 51.0, 'd3', { villa: true, kb: [[.5, .55, 1], [.5, .5, 1.05]] }),  // Shlomi and the client in front of it
];
const END_AT = T.end_at;

const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 10) frames.delete(frames.keys().next().value); } return frames.get(src); };
const LOGO = await loadImg('/media/logo_white.png');
const TRACK = await (await fetch('/media/binder_track.json')).json();
function rr(x, y, w, h, r) { C.beginPath(); C.roundRect(x, y, w, h, r); }

async function drawShot(t, s) {
  const fi = clamp(Math.floor((t - s.t0 + s.off) * 30 * s.rate), 0, NF[s.dir] - 1);
  const img = await frame(`/plates/${s.dir}/${String(fi + 1).padStart(4, '0')}.jpg`);
  const sw = img.width, sh = img.height;
  let [cx, cy, z] = s.f;
  if (s.kb) { const k = eio(P(t, s.t0, s.t1 - s.t0)); [cx, cy, z] = s.kb[0].map((v, i) => lerp(v, s.kb[1][i], k)); }
  if (s.punch) z *= 1 + s.punch * eout(P(t, s.t0, .22));
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  PL.save(); PL.imageSmoothingQuality = 'high';
  PL.filter = 'saturate(1.04) contrast(1.04)'; PL.drawImage(img, x, y, cw, ch, 0, 0, W, H); PL.filter = 'none';
  // the original Kurkoos logo, white, level and centred on the binder's black cover while the cover faces the camera
  if (s.logo && LOGO) {
    const tr = TRACK[fi], v = clamp(P(fi, 2, 3)) * (1 - clamp(P(fi, 21, 4)));
    if (tr && v > 0) {
      const k = W / cw, cxB = (359 + 769) / 2, lw = 236 * k, lh = lw * LOGO.height / LOGO.width;
      PL.globalAlpha = .96 * v; PL.drawImage(LOGO, (cxB - x) * k - lw / 2, (tr[1] + 74 - y) * k, lw, lh); PL.globalAlpha = 1;
    }
  }
  // brand grade: a navy veil top and bottom so the tags and captions sit on it
  let g = PL.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, 'rgba(7,41,58,.55)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 420);
  g = PL.createLinearGradient(0, H - 820, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.62)');
  PL.fillStyle = g; PL.fillRect(0, H - 820, W, 820);
  PL.restore();
}

// ---------- small brand tags ----------
function pill(text, xr, y, size, bg, alpha) {
  C.save(); C.globalAlpha = alpha; C.font = `400 ${size}px Almoni`; C.direction = 'rtl';
  const w = C.measureText(text).width + size * 1.1, h = size * 1.55;
  rr(xr - w, y, w, h, h / 2); C.fillStyle = bg; C.fill();
  C.fillStyle = '#fff'; C.textAlign = 'center'; C.fillText(text, xr - w / 2, y + h * .7); C.restore();
}
function locationTag(t) {   // "הוד השרון · מערב העיר" over the opening shots
  const [a, b] = T.location; if (t < a || t > b) return;
  const v = eout(P(t, a, .35)) * (1 - P(t, b - .3, .3));
  C.save(); C.globalAlpha = v; C.direction = 'rtl'; C.textAlign = 'right';
  const x = W - 70, y = 300 - 10 * (1 - v);
  C.fillStyle = RED; C.fillRect(x - 8, y - 62, 8, 78);
  C.font = '700 66px Almoni'; C.fillStyle = '#fff'; C.shadowColor = 'rgba(0,0,0,.45)'; C.shadowBlur = 14;
  C.fillText('הוד השרון', x - 28, y);
  C.font = '400 40px Almoni'; C.fillStyle = '#dbeaf2'; C.fillText('מערב העיר', x - 28, y + 52);
  C.restore();
}
function villaTag(t, s) { if (s.villa) pill('הדמיה להמחשה', W - 60, 250, 32, 'rgba(7,41,58,.78)', .92 * P(t, s.t0, .2) * (1 - P(t, s.t1 - .12, .12))); }

// ---------- the road before the tractor: a checklist that stamps in item by item ----------
function steps(t) {
  const L = T.steps; if (!L.length || t < L[0][0] - .2 || t > T.steps_end) return;
  const out = 1 - P(t, T.steps_end - .3, .3);
  const x = W - 70, y0 = 930, rowH = 80, wBox = 700;
  C.save(); C.globalAlpha = out;
  rr(x - wBox, y0 - 30, wBox, rowH * L.length + 40, 26); C.fillStyle = 'rgba(7,41,58,.80)'; C.fill();
  C.direction = 'rtl'; C.textAlign = 'right';
  L.forEach(([at, text], i) => {
    const k = P(t, at - .06, .22); if (k <= 0) return;
    const y = y0 + 40 + i * rowH, sc = lerp(1.6, 1, eout(k)), a = clamp(k * 1.6);
    C.save(); C.globalAlpha = out * a; C.translate(x - 40, y); C.scale(sc, sc);
    // the stamped tick: a red circle with a white check
    C.beginPath(); C.arc(-18, -16, 26, 0, Math.PI * 2); C.fillStyle = RED; C.fill();
    C.strokeStyle = '#fff'; C.lineWidth = 6; C.lineCap = 'round'; C.lineJoin = 'round';
    C.beginPath(); C.moveTo(-31, -17); C.lineTo(-21, -6); C.lineTo(-5, -28); C.stroke();
    C.font = '700 50px Almoni'; C.fillStyle = '#fff'; C.fillText(text, -64, 0);
    C.restore();
  });
  C.restore();
}

// ---------- word captions: Almoni on a navy band in the reel safe zone; only the key words in red-accented white ----------
const CAP_Y = 1300;
const phrases = [];
{ const ws = WORDS.filter(w => w.s < END_AT - .1); let i = 0; for (const n of T.chunks) { phrases.push(ws.slice(i, i + n)); i += n; } if (i !== ws.length) throw new Error(`captions: ${i} of ${ws.length}`); }
phrases.forEach((p, i) => { p.s = p[0].s - .05; p.e = phrases[i + 1] ? Math.min(phrases[i + 1][0].s - .05, p[p.length - 1].e + .7) : Math.min(END_AT - .1, p[p.length - 1].e + .5); });
const KEY = new RegExp(T.key.join('|'));
function captions(t) {
  if (CLEAN || t >= END_AT - .1) return;
  if (t >= T.steps[0][0] - .05 && t < T.steps_end) return;   // the checklist carries these words
  const p = phrases.find(p => t >= p.s && t < p.e); if (!p) return;
  const ws = p.map(w => w.w.replace(/[.,]/g, ''));
  let size = 88; C.font = `700 ${size}px Almoni`;
  const sp = () => size * .3, width = () => ws.reduce((a, w) => a + C.measureText(w).width, 0) + sp() * (ws.length - 1);
  while (width() > 900 && size > 54) { size -= 3; C.font = `700 ${size}px Almoni`; }
  const tot = width(), v = eout(P(t, p.s, .12)) * (1 - P(t, p.e - .1, .1));
  C.save(); C.globalAlpha = v;
  rr(W / 2 - tot / 2 - 36, CAP_Y - size * .98, tot + 72, size * 1.42, 24); C.fillStyle = 'rgba(7,41,58,.84)'; C.fill();
  C.direction = 'rtl'; C.textAlign = 'center';
  let x = W / 2 + tot / 2;
  p.forEach((w, i) => {
    const wd = C.measureText(ws[i]).width, on = t >= w.s - .04, key = KEY.test(ws[i]);
    const pop = key && on ? 1 + .12 * (1 - eout(P(t, w.s - .04, .18))) : 1;
    C.save(); C.translate(x - wd / 2, CAP_Y); C.scale(pop, pop);
    C.fillStyle = on ? (key ? '#ffffff' : '#bcd3e0') : 'rgba(255,255,255,.38)';
    C.fillText(ws[i], 0, 0);
    if (key && on) { C.fillStyle = RED; C.fillRect(-wd / 2, size * .16, wd * eout(P(t, w.s, .2)), 6); }
    C.restore();
    x -= wd + sp();
  });
  C.restore();
}

// ---------- end card: navy, the original logo, קבוצת קורקוס, the line ----------
function endcard(t) {
  if (t < END_AT - .4) return;
  const v = eout(P(t, END_AT - .4, .45));
  C.save(); C.globalAlpha = v; C.fillStyle = NAVY; C.fillRect(0, 0, W, H);
  const g = C.createRadialGradient(W / 2, 760, 60, W / 2, 760, 900); g.addColorStop(0, 'rgba(22,104,140,.45)'); g.addColorStop(1, 'rgba(22,104,140,0)');
  C.fillStyle = g; C.fillRect(0, 0, W, H); C.restore();
  const k1 = back(P(t, END_AT, .5)), k2 = eout(P(t, END_AT + .3, .5)), k3 = eout(P(t, END_AT + .7, .5));
  if (LOGO) { const lw = 320 * k1, lh = lw * LOGO.height / LOGO.width; C.save(); C.globalAlpha = clamp(P(t, END_AT, .3)); C.drawImage(LOGO, W / 2 - lw / 2, 640 - lh / 2, lw, lh); C.restore(); }
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  C.globalAlpha = k2; C.fillStyle = '#fff'; C.font = '700 104px Almoni'; C.fillText('קבוצת קורקוס', W / 2, 1010 + 8 * (1 - k2));
  C.fillStyle = RED; C.fillRect(W / 2 - 70 * k2, 1050, 140 * k2, 6);
  C.globalAlpha = k3; C.fillStyle = '#cfe6f0'; C.font = '400 54px Almoni'; C.fillText('מהתכנון והאישורים', W / 2, 1150 + 8 * (1 - k3));
  C.fillText('ועד הביצוע והמפתח', W / 2, 1222 + 8 * (1 - k3));
  C.globalAlpha = k3 * .85; C.font = '400 40px Almoni'; C.fillStyle = '#9fc3d3'; C.fillText('kurkoos-group.co.il', W / 2, 1330);
  C.restore();
}

// ---------- the cover (renderAt(-1)) ----------
async function cover() {
  const c = T.cover, s = SHOTS.find(s => s.dir === c.dir);
  await drawShot(c.t, s);
  let g = C.createLinearGradient(0, 880, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(.3, 'rgba(7,41,58,.86)'); g.addColorStop(1, NAVY);
  C.fillStyle = g; C.fillRect(0, 880, W, H - 880);
  C.save(); C.direction = 'rtl'; C.textAlign = 'center'; C.fillStyle = '#fff';
  C.font = '700 112px Almoni'; C.fillText('קניתי מגרש.', W / 2, 1180); C.fillText('אפשר להתחיל?', W / 2, 1300);
  C.fillStyle = RED; C.fillRect(W / 2 - 70, 1342, 140, 7);
  C.font = '400 52px Almoni'; C.fillStyle = '#cfe6f0'; C.fillText('מה קורה לפני הטרקטור הראשון', W / 2, 1430);
  C.restore();
  if (LOGO) { const lw = 150, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, 1490, lw, lh); }
  pill('הוד השרון', W - 50, 70, 32, 'rgba(7,41,58,.75)', .92);
}

async function renderAt(t) {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H);
  if (t < 0) return cover();
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  await drawShot(t, shot);
  if (t < END_AT) { villaTag(t, shot); locationTag(t); steps(t); captions(t); }
  endcard(t);
  const f = P(t, DUR - .4, .4); if (f > 0) { C.fillStyle = `rgba(7,41,58,${f})`; C.fillRect(0, 0, W, H); }
}
window.renderAt = renderAt;
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
window.TIMES = { DUR };
window.READY = true;
