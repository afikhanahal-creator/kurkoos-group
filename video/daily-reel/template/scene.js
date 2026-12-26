// The daily Shlomi reel: one template, driven by out/film.json (written by build.py from the day's job.json).
// Brand: navy #07293a, blue #105572, red #a90b0c, Almoni, RTL. renderAt(-1) is the cover. ?clean=1 leaves out the word captions.
const W = 1080, H = 1920;
const F = await (await fetch('/job/out/film.json')).json();
const { words: WORDS, duration: DUR, end_at: END_AT, fps: FPS, shots: SHOTS } = F;
const CLEAN = new URLSearchParams(location.search).has('clean');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const NAVY = '#07293a', RED = '#a90b0c', SKY = '#cfe6f0', HAZE = '#9fc3d3';

const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; document.body.appendChild(c); return c.getContext('2d'); };
const PL = mk(), C = mk();
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const cache = new Map();
const frame = src => { if (!cache.has(src)) { cache.set(src, loadImg(src)); if (cache.size > 10) cache.delete(cache.keys().next().value); } return cache.get(src); };
const LOGO = await loadImg('/logo_white.png');
if (!LOGO) throw new Error('the Kurkoos logo is missing');
const rr = (x, y, w, h, r) => { C.beginPath(); C.roundRect(x, y, w, h, r); };
function logo(ctx, cx, cy, w, a = 1) { const h = w * LOGO.height / LOGO.width; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(LOGO, cx - w / 2, cy - h / 2, w, h); ctx.restore(); }

// f = [cx, cy, zoom] or kb = [from, to] (one slow push over the whole shot); logo = [cx, cy, width, from_s, to_s] in the
// clip's own pixels and in shot time: the original logo, level, on the cover of the binder while he holds it still
// logo_track = [[dx, dy], ...], one per frame of the shot: how far the binder has moved from the place given in logo
async function drawShot(t, s, o = {}) {
  const n = clamp(Math.floor((t - s.t0) * FPS + 1e-6), 0, s.frames - 1);
  const img = await frame(`/job/out/plates/${s.id}/${String(n + 1).padStart(4, '0')}.jpg`);
  if (!img) throw new Error(`missing plate ${s.id} ${n + 1}`);
  const sw = img.width, sh = img.height;
  let [cx, cy, z] = o.f || s.f || [.5, .5, 1];
  if (s.kb && !o.f) { const k = eio(P(t, s.t0, s.t1 - s.t0)); [cx, cy, z] = s.kb[0].map((v, i) => lerp(v, s.kb[1][i], k)); }
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch), k = W / cw;
  PL.imageSmoothingQuality = 'high'; PL.drawImage(img, x, y, cw, ch, 0, -(o.lift || 0), W, H);
  if (s.logo) { let [lx, ly, lw, a, b] = s.logo; const q = sh / s.src_h, u = t - s.t0, d = s.logo_track?.[Math.min(n, s.logo_track.length - 1)]; if (d) { lx += d[0]; ly += d[1]; }
    const v = P(u, a, .12) * (1 - P(u, b - .12, .12)); if (v > 0) logo(PL, (lx * q - x) * k, (ly * q - y) * k, lw * q * k, .96 * v); }
  if (o.plain) return;
  let g = PL.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, 'rgba(7,41,58,.5)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 380);
  g = PL.createLinearGradient(0, H - 820, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.62)');
  PL.fillStyle = g; PL.fillRect(0, H - 820, W, 820);
}

// ---------- graphics: number (a big figure), steps (a checklist that ticks on its words), wrong / right (a verdict), moral ----------
function fit(text, weight, size, max) { C.font = `${weight} ${size}px Almoni`; while (C.measureText(text).width > max && size > 30) { size -= 2; C.font = `${weight} ${size}px Almoni`; } return size; }
function mark(cx, cy, r, ok, k) {
  C.save(); C.translate(cx, cy); C.scale(k, k); C.beginPath(); C.arc(0, 0, r, 0, 7); C.fillStyle = ok ? '#16688c' : RED; C.fill();
  C.strokeStyle = '#fff'; C.lineWidth = r * .22; C.lineCap = C.lineJoin = 'round'; C.beginPath();
  if (ok) { C.moveTo(-r * .45, 0); C.lineTo(-r * .1, r * .36); C.lineTo(r * .48, -r * .34); }
  else { C.moveTo(-r * .36, -r * .36); C.lineTo(r * .36, r * .36); C.moveTo(r * .36, -r * .36); C.lineTo(-r * .36, r * .36); }
  C.stroke(); C.restore();
}
function graphics(t) {
  for (const g of F.graphics) {
    if (t < g.t0 - .05 || t >= g.t1) continue;
    const a = P(t, g.t0 - .05, .14) * (1 - P(t, g.t1 - .18, .18)), k = back(P(t, g.t0 - .05, .32)), y = g.y;
    C.save(); C.globalAlpha = a; C.direction = 'rtl';
    if (g.type === 'steps') {
      const row = 92, h = row * g.items.length + 48, w = 800, x = W / 2 + w / 2;
      rr(x - w, y, w, h, 28); C.fillStyle = 'rgba(7,41,58,.86)'; C.fill(); C.textAlign = 'right';
      g.items.forEach(it => { const i = g.items.indexOf(it), q = P(t, it.t - .05, .24); if (q <= 0) return;
        const yy = y + 24 + row * (i + .5); C.globalAlpha = a * clamp(q * 1.6); mark(x - 62, yy, 28, true, back(q));
        const s = fit(it.text, 700, 52, w - 170); C.fillStyle = '#fff'; C.fillText(it.text, x - 114, yy + s * .32); });
    } else if (g.type === 'moral') {   // the moral of the reel: a red label over the line itself
      const s = fit(g.text, 700, 76, 860), w = C.measureText(g.text).width + 100, cy = y + 90;
      C.translate(W / 2, cy); C.scale(k, k); C.textAlign = 'center'; rr(-w / 2, -s * .85, w, s * 1.7, 28); C.fillStyle = 'rgba(7,41,58,.92)'; C.fill();
      C.fillStyle = '#fff'; C.fillText(g.text, 0, s * .32);
      C.font = '700 44px Almoni'; const lw = C.measureText('מוסר ההשכל').width + 52; rr(-lw / 2, -s * .85 - 52, lw, 68, 20); C.fillStyle = RED; C.fill(); C.fillStyle = '#fff'; C.fillText('מוסר ההשכל', 0, -s * .85 - 4);
    } else if (g.type === 'place') {   // where the story happens: a street-name plate, the street over the city
      const s = fit(g.text, 700, 82, 780), tw = C.measureText(g.text).width, s2 = 54; C.font = `400 ${s2}px Almoni`;
      const w = Math.max(tw, C.measureText(g.sub || '').width) + 120, h = s * 1.02 + (g.sub ? 74 : 0) + 58;
      C.translate(W / 2, y + h / 2); C.scale(k, k); C.textAlign = 'center';
      rr(-w / 2, -h / 2, w, h, 22); C.fillStyle = '#0f4c81'; C.fill(); rr(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 14); C.strokeStyle = '#fff'; C.lineWidth = 5; C.stroke();
      C.fillStyle = '#fff'; C.font = `700 ${s}px Almoni`; C.fillText(g.text, 0, -h / 2 + 26 + s * .8);
      if (g.sub) { C.font = `400 ${s2}px Almoni`; C.fillText(g.sub, 0, h / 2 - 38); }
    } else {
      const big = g.type === 'number', s = fit(g.text, 700, big ? 168 : 84, 760), tw = C.measureText(g.text).width;
      const s2 = g.sub ? fit(g.sub, 400, 52, 760) : 0, w2 = g.sub ? C.measureText(g.sub).width : 0;
      const pad = big ? 0 : 96, w = Math.max(tw + pad, w2) + 110, h = s * 1.06 + (g.sub ? s2 * 1.5 : 0) + 56;
      C.translate(W / 2, y + h / 2); C.scale(k, k);
      rr(-w / 2, -h / 2, w, h, 30); C.fillStyle = big ? RED : 'rgba(7,41,58,.9)'; C.fill();
      C.textAlign = 'center'; C.fillStyle = '#fff'; C.font = `700 ${s}px Almoni`; C.fillText(g.text, -pad / 2, -h / 2 + 28 + s * .82);
      if (!big) mark(tw / 2 + 20, -h / 2 + 28 + s * .52, 34, g.type === 'right', 1);
      if (g.sub) { C.fillStyle = big ? '#fff' : SKY; C.font = `400 ${s2}px Almoni`; C.fillText(g.sub, 0, h / 2 - 34); }
    }
    C.restore();
  }
}

// ---------- word captions ----------
const CAP_Y = 1420, KEYS = new Set(F.key);
const PH = []; { let i = 0; for (const n of F.chunks) { PH.push(WORDS.slice(i, i + n).map((w, j) => ({ ...w, i: i + j }))); i += n; } }
PH.forEach((p, i) => { p.s = p[0].s - .05; p.e = Math.min(END_AT - .1, PH[i + 1] ? Math.min(PH[i + 1][0].s - .05, p.at(-1).e + .6) : p.at(-1).e + .4); });
function captions(t) {
  if (CLEAN) return;
  const p = PH.find(p => t >= p.s && t < p.e); if (!p) return;
  const ws = p.map(x => x.w.replace(/[.,?!:;…"״]+$|^["״]+/g, ''));
  let size = 84; C.font = `700 ${size}px Almoni`;
  const sp = () => size * .32, width = () => ws.reduce((a, x) => a + C.measureText(x).width, 0) + sp() * (ws.length - 1);
  while (width() > 900 && size > 54) { size -= 3; C.font = `700 ${size}px Almoni`; }
  const tot = width(), v = eout(P(t, p.s, .12)) * (1 - P(t, p.e - .1, .1));
  C.save(); C.globalAlpha = v; rr(W / 2 - tot / 2 - 36, CAP_Y - size * .98, tot + 72, size * 1.42, 24); C.fillStyle = 'rgba(7,41,58,.86)'; C.fill();
  C.direction = 'rtl'; C.textAlign = 'center'; let x = W / 2 + tot / 2;
  p.forEach((wd, j) => { const ww = C.measureText(ws[j]).width, on = t >= wd.s - .04, key = KEYS.has(wd.i);
    C.save(); C.translate(x - ww / 2, CAP_Y); if (key && on) { const k = 1 + .14 * (1 - eout(P(t, wd.s - .04, .2))); C.scale(k, k); rr(-ww / 2 - 12, -size * .8, ww + 24, size * 1.04, 14); C.fillStyle = RED; C.fill(); }
    C.fillStyle = on ? '#fff' : 'rgba(255,255,255,.4)'; C.fillText(ws[j], 0, 0); C.restore(); x -= ww + sp(); });
  C.restore();
}

// ---------- end card: the original logo for at least 3 seconds, the moral, the site ----------
function endcard(t) {
  if (t < END_AT - .3) return;
  C.save(); C.globalAlpha = eout(P(t, END_AT - .3, .35)); C.fillStyle = NAVY; C.fillRect(0, 0, W, H);
  const g = C.createRadialGradient(W / 2, 700, 60, W / 2, 700, 900); g.addColorStop(0, 'rgba(22,104,140,.45)'); g.addColorStop(1, 'rgba(22,104,140,0)'); C.fillStyle = g; C.fillRect(0, 0, W, H); C.restore();
  const k1 = P(t, END_AT - .1, .45), k2 = eout(P(t, END_AT + .1, .4)), k3 = eout(P(t, END_AT + .35, .4));
  if (k1 > 0) logo(C, W / 2, 560, 320 * back(k1), clamp(k1 * 1.6));
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  C.globalAlpha = k2; C.fillStyle = '#fff'; C.font = '700 104px Almoni'; C.fillText('קבוצת קורקוס', W / 2, 920); C.fillStyle = RED; C.fillRect(W / 2 - 70 * k2, 962, 140 * k2, 6);
  C.globalAlpha = k3; F.end.lines.forEach((l, i) => { const s = fit(l, i ? 700 : 400, 62, 900); C.fillStyle = i ? '#fff' : SKY; C.fillText(l, W / 2, 1080 + i * 82); });
  C.fillStyle = HAZE; C.font = '400 42px Almoni'; C.fillText('הכתבה המלאה: kurkoos-group.co.il', W / 2, 1300);
  if (F.end.note) { fit(F.end.note, 400, 30, 940); C.globalAlpha = k3 * .8; C.fillText(F.end.note, W / 2, 1400); }
  C.restore();
}

// ---------- cover: his face, a two-line title, everything inside the 3:4 area the profile grid shows ----------
async function cover() {
  const c = F.cover; if (c.lift) { PL.fillStyle = NAVY; PL.fillRect(0, 0, W, H); }
  await drawShot(c.t, SHOTS.find(s => s.id === c.id) || { id: c.id, t0: 0, frames: 1 }, { f: c.f || [.5, .5, 1], plain: true, lift: c.lift });
  let g = PL.createLinearGradient(0, 960, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(.3, 'rgba(7,41,58,.88)'); g.addColorStop(1, NAVY);
  PL.fillStyle = g; PL.fillRect(0, 960, W, H - 960);
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  let y = 1290; c.lines.forEach((l, i) => { const s = fit(l, 700, 128, 920), w = C.measureText(l).width;
    if (i === c.lines.length - 1) { rr(W / 2 - w / 2 - 30, y - s * .82, w + 60, s * 1.1, 24); C.fillStyle = RED; C.fill(); }
    C.fillStyle = '#fff'; C.fillText(l, W / 2, y); y += 146; });
  C.font = '700 46px Almoni'; const sw = C.measureText(F.series).width + 64; rr(W / 2 - sw / 2, 1072, sw, 76, 38); C.fillStyle = '#105572'; C.fill(); C.fillStyle = '#fff'; C.fillText(F.series, W / 2, 1125);
  if (c.sub) { const s = fit(c.sub, 400, 54, 900); C.fillStyle = SKY; C.fillText(c.sub, W / 2, y - 24); }
  C.restore(); logo(C, W / 2, 1640, 120);
}

window.renderAt = async t => {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H);
  if (t < 0) return cover();
  if (t < END_AT + .1) { await drawShot(t, SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS.at(-1)); if (t < END_AT) { graphics(t); captions(t); } }
  endcard(t);
};
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
window.READY = true;
