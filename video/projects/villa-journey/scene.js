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
// Every shot holds a locked frame (no zoom or pan); each cut lands just before the first word of its line.
// rate < 1 plays a plate slower; a shot longer than its plate holds the last frame.
const S = (t0, t1, dir, n, kind, o = {}) => ({ t0, t1, dir, n, kind, fps: o.fps || 25, rate: o.rate || 1, f: o.f || [.5, .5, 1], logo: o.logo });
const SHOTS = [
  S(0, 3.16, 'm_plot', 74, 'ai'),                                    // בניית וילה... Shlomi and Moti on an empty plot in Hod Hasharon
  S(3.16, 6.06, 'm_plans', 74, 'ai'),                                 // זהו תהליך שמתחיל בתכנון נכון
  S(6.06, 8.26, 'n02', 128, 'aiP', { f: [.5, .45, 1] }),             // ...Shlomi over the plans
  S(8.26, 12.38, 'fcheck', 102, 'aiP', { fps: 30, rate: .84, f: [.5, .45, 1] }), // אדריכלים, מהנדסים, יועצים
  S(12.38, 16.44, 'm_rebar', 78, 'ai', { rate: .77 }),               // קבלני ביצוע... בתיאום מלא: Moti checks the rebar
  S(16.44, 18.5, 's05', 55, 'aiP', { f: [.5, .4, 1] }),              // משם עוברים להיתרי בנייה
  S(18.5, 19.62, 'r_dig', 34, 'real'),                               // עבודות עפר (real, red soil)
  S(19.62, 21.02, 'r_found', 38, 'real'),                            // יסודות, מרתף (real)
  S(21.02, 22.87, 'r_sk1', 39, 'real'),                              // והקמת השלד (real skeleton, locked)
  S(22.87, 24.72, 'r_sk2', 39, 'real'),                              // בכל שלב נדרשים תכנון מדויק (real skeleton)
  S(24.72, 25.9, 'r_walls', 33, 'real'),                             // ניהול מקצועי (real walls)
  S(25.9, 30.2, 's10', 105, 'aiP'),                                  // ופיקוח צמוד...
  S(30.2, 33.02, 's11', 65, 'ai', { rate: .92, f: [.5, .45, 1] }),   // בהמשך מגיעים המערכות, האיטום
  S(33.02, 34.76, 's12', 49, 'ai'),                                  // החלונות ועבודות הגמר
  S(34.76, 38.14, 's14', 128, 'ai', { f: [.5, .52, 1] }),            // במקביל... הבריכה ופיתוח החצר
  S(38.14, 39.9, 's13', 45, 'ai'),                                   // עד שכל חלקי הפרויקט
  S(39.9, 41.64, 's18', 70, 'ai'),                                   // מתחברים לבית אחד שלם
  S(41.64, 46.3, 'm_binder', 69, 'ai', { rate: .6, logo: true }),    // ובסוף, אחרי בדיקות, בקרת איכות: the blue binder
  S(46.3, 51.18, 'm_villa', 75, 'ai', { rate: .62 }),                // הבית מוכן למסירה. בקבוצת קורקוס...
  S(51.18, 53.4, 'r_sk3', 27, 'real', { rate: .5 }),                 // ומלווים את הפרויקט לכל אורכו (real skeleton)
  S(53.4, 55.46, 'n03', 88, 'ai'),                                   // מהתכנון ועד המפתח: the keys
];
const END_AT = 55.46;
const TITLES = [
  [0.45, 3.1, 'מהרעיון ועד המפתח'],
  [3.4, 8.2, 'תכנון | תקציב | היתרים'],
  [8.5, 16.35, 'תיאום מלא בין אנשי המקצוע'],
  [18.6, 20.95, 'עבודות עפר ויסודות'],
  [21.15, 30.1, 'שלד | פיקוח ובקרה'],
  [30.3, 34.7, 'מערכות | גמר | איכות'],
  [34.86, 41.55, 'בריכה | פיתוח | עיצוב'],
  [41.74, 51.1, 'בקרת איכות | מסירה'],
  [51.28, 55.3, 'מהתכנון ועד המפתח'],
];

const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 8) frames.delete(frames.keys().next().value); } return frames.get(src); };
const LOGO = await loadImg('/media/logo_white.png');
const TRACK = await (await fetch('/media/binder_track.json')).json();

async function drawPlate(t, s) {
  const img = await frame(`/plates/${s.dir}/${String(clamp(Math.floor((t - s.t0) * s.fps * s.rate), 0, s.n - 1) + 1).padStart(4, '0')}.jpg`);
  const sw = img.width, sh = img.height, [cx, cy, z] = s.f;
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  PL.save(); PL.imageSmoothingQuality = 'high';
  PL.filter = s.kind === 'real' ? 'saturate(1.08) contrast(1.07) brightness(1.02)' : 'saturate(1.03) contrast(1.03)';
  PL.drawImage(img, x, y, cw, ch, 0, 0, W, H); PL.filter = 'none';
  // the Kurkoos logo printed in white on the blue binder's cover: level and square to the cover, never slanted;
  // it follows the binder's top-left corner (tracked per plate frame), above Shlomi's hands
  if (s.logo && LOGO && TRACK) {
    const fi = clamp(Math.floor((t - s.t0) * s.fps * s.rate), 0, s.n - 1), v = clamp((fi - 6) / 4);
    if (v > 0) {
      const [bx, by] = TRACK[fi], k = W / cw, lw = LW * k, lh = lw * LOGO.height / LOGO.width;
      PL.save(); PL.globalAlpha = .95 * v;
      PL.drawImage(LOGO, (bx + LDX - x) * k - lw / 2, (by + LDY - y) * k, lw, lh); PL.restore();
    }
  }
  let g = PL.createLinearGradient(0, 0, 0, 520); g.addColorStop(0, 'rgba(7,41,58,.62)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 520);
  g = PL.createLinearGradient(0, H - 760, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.7)');
  PL.fillStyle = g; PL.fillRect(0, H - 760, W, 760);
  PL.restore();
}
const LW = 190, LDX = 183, LDY = 34;   // logo width; offset from the binder's top-left corner to the logo's top centre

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
  const sh = SHOTS.find(s => t >= s.t0 && t < s.t1);
  const tot = width(), v = eout(P(t, p.s, .18)) * (1 - P(t, p.e - .12, .12)), y = sh && sh.logo ? 1760 : 1480;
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

// ---------- the cover (renderAt(-1)): Shlomi and Moti on the empty plot in Hod Hasharon ----------
async function cover() {
  const s = SHOTS.find(s => s.dir === 'm_plot');
  await drawPlate(s.t0 + 1.7, s);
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
