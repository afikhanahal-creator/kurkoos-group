// Kurkoos villa journey: 62 s vertical reel. Pixar founder + real site footage, cut on the ElevenLabs voice-over.
// Brand: navy #07293a, blues #105572 / #16688c, red #a90b0c (one accent only), Almoni, RTL.
// ?subs=0 renders the clean version (no word captions); stage titles, tags and the end card stay in both.
const W = 1080, H = 1920;
const T = await (await fetch('timing.json')).json();
const WORDS = T.words, DUR = T.duration;
const SUBS = new URLSearchParams(location.search).get('subs') !== '0';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const lerp = (a, b, k) => a + (b - a) * k;
const NAVY = '#07293a', BLUE = '#105572', BLUE2 = '#16688c', RED = '#a90b0c';

// kind: ai (animation, house shown -> "הדמיה"), aiP (animation, no house), real (site footage)
const SHOTS = [
  { t0: 0, t1: 3.6, dir: 's01', n: 98, kind: 'aiP', from: [.5, .5, 1.0], to: [.5, .5, 1.08] },     // the empty plot
  { t0: 3.6, t1: 8.3, dir: 's02', n: 117, kind: 'aiP', from: [.5, .45, 1.0], to: [.5, .45, 1.05] }, // plans on the plot
  { t0: 8.3, t1: 12.3, dir: 'fteam', n: 118, fps: 30, kind: 'aiP', from: [.5, .45, 1.0], to: [.5, .45, 1.04] }, // architect, engineer, consultant
  { t0: 12.3, t1: 15.7, dir: 'fcheck', n: 102, fps: 30, kind: 'aiP', from: [.5, .45, 1.0], to: [.5, .45, 1.04] },
  { t0: 15.7, t1: 17.5, dir: 's05', n: 55, kind: 'aiP', from: [.5, .4, 1.0], to: [.5, .4, 1.04] },  // he raises the phone...
  { t0: 17.5, t1: 19.3, dir: 's06', n: 44, kind: 'real', from: [.5, .5, 1.0], to: [.5, .5, 1.03] }, // ...match cut: the real Shlomi on the phone
  { t0: 19.3, t1: 20.9, dir: 's07', n: 41, kind: 'real', from: [.5, .5, 1.0], to: [.5, .5, 1.04] }, // earthworks
  { t0: 20.9, t1: 22.3, dir: 's08', n: 34, kind: 'real', from: [.5, .5, 1.0], to: [.5, .5, 1.04] }, // basement walls
  { t0: 22.3, t1: 25.9, dir: 's09', n: 90, kind: 'real', from: [.5, .5, 1.0], to: [.5, .5, 1.05] }, // the skeleton
  { t0: 25.9, t1: 30.1, dir: 's10', n: 105, kind: 'aiP', from: [.5, .5, 1.0], to: [.5, .48, 1.05] }, // rebar checked before the pour
  { t0: 30.1, t1: 32.7, dir: 's11', n: 65, kind: 'ai', from: [.5, .45, 1.0], to: [.5, .45, 1.04] }, // pipes photographed
  { t0: 32.7, t1: 34.6, dir: 's12', n: 49, kind: 'ai', from: [.5, .5, 1.0], to: [.5, .5, 1.03] },   // windows
  { t0: 34.6, t1: 36.4, dir: 's13', n: 45, kind: 'ai', from: [.5, .5, 1.0], to: [.5, .5, 1.03] },   // finish
  { t0: 36.4, t1: 41.5, dir: 's14', n: 128, kind: 'ai', from: [.5, .55, 1.0], to: [.5, .5, 1.06] }, // pool and garden
  { t0: 41.5, t1: 44.8, dir: 'fready', n: 99, fps: 30, kind: 'aiP', from: [.5, .45, 1.0], to: [.5, .45, 1.04] }, // quality control
  { t0: 44.8, t1: 50.1, dir: 'fvilla', n: 160, fps: 30, kind: 'ai', from: [.5, .44, 1.08], to: [.5, .42, 1.18] }, // ready for handover
  { t0: 50.1, t1: 52.4, dir: 's17', n: 59, kind: 'real', from: [.5, .5, 1.0], to: [.5, .5, 1.04] }, // every professional, on site
  { t0: 52.4, t1: 55.4, dir: 's18', n: 70, kind: 'ai', from: [.5, .5, 1.0], to: [.5, .48, 1.06] },  // from planning to the key
];
const END_AT = 55.4;
const TITLES = [
  [0.45, 3.45, 'מהרעיון ועד המפתח'],
  [3.85, 8.15, 'תכנון | תקציב | היתרים'],
  [8.45, 15.55, 'תיאום מלא בין אנשי המקצוע'],
  [17.6, 22.2, 'עבודות עפר ויסודות'],
  [22.45, 29.95, 'שלד | פיקוח ובקרה'],
  [30.25, 36.25, 'מערכות | גמר | איכות'],
  [36.55, 41.35, 'בריכה | פיתוח | עיצוב'],
  [41.65, 49.95, 'בקרת איכות | מסירה'],
  [50.25, 55.15, 'מהתכנון ועד המפתח'],
];

const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 8) frames.delete(frames.keys().next().value); } return frames.get(src); };
const LOGO = await loadImg('/media/logo_white.png');

async function drawPlate(t, s, k0) {
  const fps = s.fps || 25;
  const img = await frame(`/plates/${s.dir}/${String(clamp(Math.round((t - s.t0) * fps), 0, s.n - 1) + 1).padStart(4, '0')}.jpg`);
  const sw = img.width, sh = img.height, k = k0 ?? eio(clamp((t - s.t0) / (s.t1 - s.t0)));
  const [cx, cy, z] = s.from.map((v, i) => lerp(v, s.to[i], k));
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  PL.save(); PL.imageSmoothingQuality = 'high';
  PL.filter = s.kind === 'real' ? 'saturate(1.08) contrast(1.07) brightness(1.02)' : 'saturate(1.03) contrast(1.03)';
  PL.drawImage(img, x, y, cw, ch, 0, 0, W, H); PL.filter = 'none';
  // a navy breath at the top (titles) and bottom (captions), the brand's colour in every frame
  let g = PL.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, 'rgba(7,41,58,.62)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 520);
  g = PL.createLinearGradient(0, H - 760, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.7)');
  PL.fillStyle = g; PL.fillRect(0, H - 760, W, 760);
  PL.restore();
}

function rr(x, y, w, h, r) { C.beginPath(); C.moveTo(x + r, y); C.arcTo(x + w, y, x + w, y + h, r); C.arcTo(x + w, y + h, x, y + h, r); C.arcTo(x, y + h, x, y, r); C.arcTo(x, y, x + w, y, r); C.closePath(); }

// stage title: slides 8 px and fades in, holds, fades out; a short red rule under it
function title(t) {
  const it = TITLES.find(([a, b]) => t >= a && t < b); if (!it) return;
  const [a, b, text] = it;
  const v = eout(P(t, a, .45)) * (1 - P(t, b - .35, .35));
  if (v <= 0) return;
  C.save(); C.globalAlpha = v; C.direction = 'rtl'; C.textAlign = 'center';
  const y = 318 - 8 * (1 - eout(P(t, a, .45)));
  C.font = '700 74px Almoni';
  C.shadowColor = 'rgba(0,0,0,.35)'; C.shadowBlur = 18; C.fillStyle = '#ffffff'; C.fillText(text, W / 2, y);
  C.shadowBlur = 0;
  const rw = 120 * eout(P(t, a + .15, .5));
  C.fillStyle = RED; C.fillRect(W / 2 - rw / 2, y + 30, rw, 6);
  C.restore();
}
// corner tags: "הדמיה" on every animated shot that shows a house, "צילום מהשטח" on real footage
function tag(t, s) {
  const text = s.kind === 'ai' ? 'הדמיה להמחשה' : s.kind === 'real' ? 'צילום מהשטח' : null; if (!text) return;
  const v = P(t, s.t0, .2) * (1 - P(t, s.t1 - .12, .12));
  C.save(); C.globalAlpha = .92 * v; C.font = '400 34px Almoni'; C.direction = 'rtl';
  const w = C.measureText(text).width + 40;
  rr(W - 60 - w, 1590, w, 54, 27); C.fillStyle = s.kind === 'real' ? 'rgba(169,11,12,.85)' : 'rgba(7,41,58,.78)'; C.fill();
  C.fillStyle = '#fff'; C.textAlign = 'center'; C.fillText(text, W - 60 - w / 2, 1629);
  C.restore();
}

// ---------- word captions (subtitled version only) ----------
const phrases = [];
{ let cur = [];
  WORDS.forEach((w, i) => { cur.push(w); const end = /[.,]$/.test(w.w) || cur.length >= 4 || i === WORDS.length - 1; if (end) { phrases.push(cur); cur = []; } }); }
phrases.forEach((p, i) => { p.s = p[0].s - .08; p.e = phrases[i + 1] ? Math.min(phrases[i + 1][0].s - .08, p[p.length - 1].e + .9) : p[p.length - 1].e + .6; });
function captions(t) {
  if (!SUBS || t >= END_AT) return;
  const p = phrases.find(p => t >= p.s && t < p.e); if (!p) return;
  const ws = p.map(w => w.w.replace(/[.,]/g, ''));
  let size = 66; C.font = `700 ${size}px Almoni`;
  const sp = () => size * .32, width = () => ws.reduce((a, w) => a + C.measureText(w).width, 0) + sp() * (ws.length - 1);
  while (width() > 900) { size -= 3; C.font = `700 ${size}px Almoni`; }
  const tot = width(), v = eout(P(t, p.s, .18)) * (1 - P(t, p.e - .12, .12)), y = 1480;
  C.save(); C.globalAlpha = v;
  rr(W / 2 - tot / 2 - 34, y - size * .95, tot + 68, size * 1.45, 22); C.fillStyle = 'rgba(7,41,58,.82)'; C.fill();
  C.direction = 'rtl'; C.textAlign = 'center';
  let x = W / 2 + tot / 2;
  p.forEach((w, i) => {
    const wd = C.measureText(ws[i]).width;
    const on = t >= w.s - .04;
    C.fillStyle = on ? (t < w.e + .06 ? '#9fd8ef' : '#ffffff') : 'rgba(255,255,255,.45)';
    C.fillText(ws[i], x - wd / 2, y);
    x -= wd + sp();
  });
  C.restore();
}

// ---------- end card: navy, the logo, קבוצת קורקוס, the line; on screen from 55.4 s to the end ----------
function endcard(t) {
  if (t < END_AT - .5) return;
  const v = eout(P(t, END_AT - .5, .6));
  C.save(); C.globalAlpha = v; C.fillStyle = NAVY; C.fillRect(0, 0, W, H);
  const g = C.createRadialGradient(W / 2, 760, 60, W / 2, 760, 900); g.addColorStop(0, 'rgba(22,104,140,.45)'); g.addColorStop(1, 'rgba(22,104,140,0)');
  C.fillStyle = g; C.fillRect(0, 0, W, H); C.restore();
  const k1 = eout(P(t, END_AT, .7)), k2 = eout(P(t, END_AT + .35, .6)), k3 = eout(P(t, END_AT + .75, .6));
  if (LOGO) { const lw = 300, lh = lw * LOGO.height / LOGO.width; C.save(); C.globalAlpha = k1; C.drawImage(LOGO, W / 2 - lw / 2, 560 + 10 * (1 - k1), lw, lh); C.restore(); }
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  C.globalAlpha = k2; C.fillStyle = '#fff'; C.font = '700 104px Almoni'; C.fillText('קבוצת קורקוס', W / 2, 1060 + 8 * (1 - k2));
  C.fillStyle = RED; C.fillRect(W / 2 - 70 * k2, 1100, 140 * k2, 6);
  C.globalAlpha = k3; C.fillStyle = '#cfe6f0'; C.font = '400 56px Almoni'; C.fillText('בונים נכון, מהיסודות ועד הבית.', W / 2, 1200 + 8 * (1 - k3));
  C.globalAlpha = k3 * .8; C.font = '400 40px Almoni'; C.fillStyle = '#9fc3d3'; C.fillText('kurkoos-group.co.il', W / 2, 1300);
  C.restore();
}

// ---------- the cover (renderAt(-1)): the founder and the family before the finished villa ----------
async function cover() {
  const s = SHOTS.find(s => s.dir === 'fvilla');
  await drawPlate(s.t0 + 3.0, { ...s, from: [.5, .42, 1.12], to: [.5, .42, 1.12] }, 0);
  let g = C.createLinearGradient(0, 1000, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(.35, 'rgba(7,41,58,.88)'); g.addColorStop(1, NAVY);
  C.fillStyle = g; C.fillRect(0, 1000, W, H - 1000);
  C.save(); C.direction = 'rtl'; C.textAlign = 'center'; C.fillStyle = '#fff';
  C.font = '700 118px Almoni'; C.fillText('מהרעיון', W / 2, 1300); C.fillText('ועד המפתח', W / 2, 1420);
  C.fillStyle = RED; C.fillRect(W / 2 - 70, 1462, 140, 7);
  C.font = '400 54px Almoni'; C.fillStyle = '#cfe6f0'; C.fillText('כך בונים וילה, שלב אחרי שלב', W / 2, 1550);
  C.restore();
  if (LOGO) { const lw = 150, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, 1610, lw, lh); }
  C.save(); C.globalAlpha = .9; C.font = '400 30px Almoni'; C.direction = 'rtl';
  const w = C.measureText('הדמיה להמחשה').width + 36; rr(W - 50 - w, 60, w, 48, 24); C.fillStyle = 'rgba(7,41,58,.7)'; C.fill();
  C.fillStyle = '#fff'; C.textAlign = 'center'; C.fillText('הדמיה להמחשה', W - 50 - w / 2, 95); C.restore();
}

async function renderAt(t) {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H);
  if (t < 0) return cover();
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  await drawPlate(t, shot);
  if (t < END_AT) { tag(t, shot); title(t); captions(t); }
  endcard(t);
  const f = Math.max(1 - P(t, 0, .3), P(t, DUR - .5, .5));
  if (f > 0) { C.fillStyle = `rgba(7,41,58,${f})`; C.fillRect(0, 0, W, H); }
}
window.renderAt = renderAt;
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
window.TIMES = { DUR };
window.READY = true;
