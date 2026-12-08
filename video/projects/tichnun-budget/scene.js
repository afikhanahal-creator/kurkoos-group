// תכנון בית פרטי בלי חריגה מהתקציב: the short reel (about 39 s).
// Animated shots (H3 Max) and the owner's site footage, one grade; every text on screen comes from the voiceover.
const W = 1080, H = 1920;
const CSS = { night: '#07293a', teal: '#105572', mist: '#8fb6c8', red: '#a90b0c', redl: '#ffb3b3' };
const T = await (await fetch('timing.json')).json();
const WORDS = T.words, DUR = T.duration, VO_END = T.vo_end;
const strip = s => s.replace(/[^֐-׿0-9]/g, '');
const at = (word, after = 0) => { const w = WORDS.find(w => w.s >= after - 1e-3 && strip(w.w) === word); if (!w) throw new Error('not in the voiceover: ' + word); return w.s; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;

// the cut, on the words
const K = {
  rov: at('רוב'), lifnei1: at('לפני'), martef: at('מרתף'), mifl: at('מפלסים'), chal: at('חלונות'), brecha: at('בריכה'), maar: at('ומערכות'),
  kol: at('כל'), aval: at('אבל'), tichnun: at('התכנון'), derech: at('הדרך'), taktziv: at('התקציב'), leteam: at('לתאם'),
  adr: at('האדריכל'), mehn: at('המהנדס'), yoatz: at('והיועצים'), lehachin: at('ולהכין'), lifnei2: at('לפני', 26), bitzua: at('בביצוע'),
  shar: at('מתכננים', 28), hiknesu: at('היכנסו'), madrich: at('המדריך'), kvutza: at('קבוצת'),
};
const cut = w => w - .12;
const SHOTS = [
  { t0: 0, t1: cut(K.rov), dir: 'plot', n: 93, from: [.5, .5, 1.0], to: [.5, .47, 1.08] },                    // the couple on their empty plot
  { t0: cut(K.rov), t1: cut(K.martef), dir: 'site_frame_villa', n: 156, from: [.5, .5, 1.0], to: [.5, .47, 1.08] },  // a real frame: where the money ends up
  { t0: cut(K.martef), t1: cut(K.kol), dir: 'model', n: 144, from: [.5, .55, 1.0], to: [.5, .55, 1.06] },     // the model: basement, levels, glass, pool
  { t0: cut(K.kol), t1: cut(K.aval), dir: 'site_frame_pan', n: 252, at: 2.0, from: [.5, .5, 1.0], to: [.5, .5, 1.04] }, // real concrete and steel
  { t0: cut(K.aval), t1: cut(K.derech), dir: 'decide', n: 101, from: [.5, .55, 1.12], to: [.5, .58, 1.2] },  // the architect circles the basement
  { t0: cut(K.derech), t1: cut(K.leteam), dir: 'tcheck', n: 104, from: [.2, .4, 1.45], to: [.2, .39, 1.52] }, // Shlomi goes over the budget with the couple
  { t0: cut(K.leteam), t1: cut(K.lehachin), dir: 'tteam', n: 118, from: [.5, .42, 1.1], to: [.5, .42, 1.16] }, // architect, Shlomi, consultant: one table
  { t0: cut(K.lehachin), t1: cut(K.lifnei2), dir: 'tready', n: 114, at: 1.0, from: [.5, .5, 1.0], to: [.5, .48, 1.06] }, // Shlomi squares the drawings and closes the binder
  { t0: cut(K.lifnei2), t1: cut(K.shar), img: 'photo_excavation.jpg', from: [.45, .55, 1.0], to: [.45, .55, 1.12] }, // execution starts
  { t0: cut(K.shar), t1: DUR, dir: 'tvilla', n: 158, from: [.5, .44, 1.22], to: [.5, .42, 1.3] },       // Shlomi and the couple in front of the finished house
];

// ---------- canvases ----------
const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 8) frames.delete(frames.keys().next().value); } return frames.get(src); };
const PHOTOS = {};
let LOGO = null;

// one grade for animation and footage: warm and natural, a soft navy vignette
async function drawPlate(t, s, blur) {
  const img = s.dir ? await frame(`/plates/${s.dir}/${String(clamp(Math.round(((s.at || 0) + t - s.t0) * 30), 0, s.n - 1) + 1).padStart(4, '0')}.jpg`) : PHOTOS[s.img];
  const sw = img.width, sh = img.height, k = eio(clamp((t - s.t0) / (s.t1 - s.t0)));
  const [cx, cy, z] = s.from.map((v, i) => lerp(v, s.to[i], k));
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  PL.save(); PL.imageSmoothingEnabled = true; PL.imageSmoothingQuality = 'high';
  PL.filter = `saturate(.92) contrast(1.05) brightness(1.0) sepia(.06)${blur > 0 ? ` blur(${blur.toFixed(1)}px)` : ''}`;
  PL.drawImage(img, x, y, cw, ch, 0, 0, W, H); PL.filter = 'none';
  const g = PL.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .8);
  g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.42)'); PL.fillStyle = g; PL.fillRect(0, 0, W, H);
  if (s.floor) { // the front row of the table is kept under a navy floor
    const f = PL.createLinearGradient(0, H * .62, 0, H); f.addColorStop(0, 'rgba(7,41,58,0)'); f.addColorStop(.42, 'rgba(7,41,58,.95)'); f.addColorStop(1, 'rgba(7,41,58,1)');
    PL.fillStyle = f; PL.fillRect(0, H * .62, W, H * .38);
  }
  PL.restore();
}

// ---------- text ----------
const SAFE = { top: 250, bottom: 1480, side: 80 };
function drawRich(text, cx, y, size, o = {}) {
  const red = o.red || [], weight = o.weight || 700;
  C.font = `${weight} ${size}px Almoni, Heebo`; C.direction = 'rtl'; C.textAlign = 'right'; C.textBaseline = 'alphabetic';
  const ws = text.split(' '), sp = size * .28, wd = ws.map(w => C.measureText(w).width), tot = wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let x = cx + tot / 2;
  ws.forEach((w, i) => {
    const isRed = red.includes(strip(w));
    if (isRed) { C.save(); C.fillStyle = CSS.red; rrect(C, x - wd[i] - size * .16, y - size * .86, wd[i] + size * .32, size * 1.12, size * .18); C.fill(); C.restore(); }
    C.save(); C.fillStyle = isRed ? '#fff' : (o.color || '#fff');
    if (!isRed && o.shadow !== false) { C.shadowColor = 'rgba(7,41,58,.85)'; C.shadowBlur = 26; C.shadowOffsetY = 3; }
    C.fillText(w, x, y); C.restore();
    x -= wd[i] + sp;
  });
  return tot;
}
function fitFont(text, size, weight, maxW) {
  let s = size; C.font = `${weight} ${s}px Almoni, Heebo`;
  while (C.measureText(text).width > maxW && s > 30) { s -= 2; C.font = `${weight} ${s}px Almoni, Heebo`; }
  return s;
}
function uiCard(x, y, w, h, o = {}) {
  C.save(); C.shadowColor = 'rgba(4,20,30,.35)'; C.shadowBlur = 34; C.shadowOffsetY = 10;
  C.fillStyle = o.fill || 'rgba(7,41,58,.84)'; rrect(C, x, y, w, h, o.r ?? 30); C.fill(); C.restore();
  if (o.bar !== false) { C.fillStyle = CSS.red; rrect(C, x + w / 2 - 40, y - 5, 80, 10, 5); C.fill(); }
}
// a title card: settles in with a small overshoot-free ease, leaves before the next idea
function title(t, a, b, lines, y0 = 300) {
  const k = eout(P(t, a, .45)) * (1 - P(t, b - .3, .3)); if (k <= 0) return;
  const maxW = W - 2 * SAFE.side - 80;
  const L = lines.map(ln => ({ ...ln, size: fitFont(ln.text, ln.size, 700, maxW) }));
  const widths = L.map(ln => { C.font = `700 ${ln.size}px Almoni, Heebo`; return C.measureText(ln.text).width + (ln.red ? ln.size * .6 : 0); });
  const cw = Math.min(W - 2 * SAFE.side, Math.max(...widths) + 90), ch = L.reduce((s, ln) => s + ln.size * 1.28, 0) + 46;
  C.save(); C.globalAlpha = k;
  const yy = y0 + (1 - k) * 36;
  uiCard(W / 2 - cw / 2, yy, cw, ch);
  let y = yy + 28;
  for (const ln of L) {
    y += ln.size * 1.02;
    const kk = ln.at ? eout(P(t, ln.at, .4)) : 1;
    if (kk > 0) { C.globalAlpha = k * kk; drawRich(ln.text, W / 2, y + (1 - kk) * 16, ln.size, { ...ln, shadow: false }); }
    y += ln.size * .26;
  }
  C.restore();
}
// chips that name what is on the model, each on its word
function chips(t, a, b, list, y0) {
  const out = 1 - P(t, b - .3, .3); if (out <= 0) return;
  list.forEach(([s, tt], i) => {
    const k = eout(P(t, tt - .08, .35)) * out; if (k <= 0) return;
    C.save(); C.font = '700 62px Almoni, Heebo'; const w = C.measureText(s).width + 110, h = 104;
    const x = W - SAFE.side - w + (1 - k) * 50, y = y0 + i * 124;
    C.globalAlpha = k; uiCard(x, y, w, h, { bar: false, r: 52 });
    C.fillStyle = CSS.red; C.beginPath(); C.arc(x + w - 46, y + h / 2, 14, 0, 7); C.fill();
    C.fillStyle = '#fff'; C.direction = 'rtl'; C.textAlign = 'right'; C.fillText(s, x + w - 78, y + h / 2 + 22);
    C.restore();
  });
}
// three roles, joined by one red line once all three are at the table
function roles(t) {
  const a = cut(K.leteam), b = cut(K.lehachin), out = 1 - P(t, b - .3, .3); if (out <= 0) return;
  const R = [['אדריכל', K.adr], ['מהנדס', K.mehn], ['יועצים', K.yoatz]];
  const y = 1120, w = 270, gap = 30, x0 = W / 2 + (w * 3 + gap * 2) / 2;
  const kl = eio(P(t, K.yoatz + .25, .4)) * out;
  if (kl > 0) { C.save(); C.globalAlpha = kl; C.fillStyle = CSS.red; const lw = (w * 3 + gap * 2 - w) * kl; rrect(C, x0 - w / 2 - lw, y + 128, lw, 8, 4); C.fill(); C.restore(); }
  R.forEach(([s, tt], i) => {
    const k = eout(P(t, tt - .08, .35)) * out; if (k <= 0) return;
    const x = x0 - (i + 1) * w - i * gap;
    C.save(); C.globalAlpha = k; uiCard(x, y + (1 - k) * 30, w, 110, { bar: false, r: 55 });
    C.fillStyle = '#fff'; C.font = '700 62px Almoni, Heebo'; C.textAlign = 'center'; C.direction = 'rtl'; C.fillText(s, x + w / 2, y + 76 + (1 - k) * 30);
    C.fillStyle = CSS.red; C.beginPath(); C.arc(x + w / 2, y + 132, 12 * k, 0, 7); C.fill();
    C.restore();
  });
}
// the guide: a card on "היכנסו לאתר שלנו וקראו את המדריך המלא"
function guideCard(t) {
  const k = eout(P(t, K.hiknesu - .1, .45)) * (1 - P(t, cut(K.kvutza) - .2, .3)); if (k <= 0) return;
  const x = SAFE.side + 20, w = W - 2 * x, y = 1050 + (1 - k) * 40, h = 300;
  C.save(); C.globalAlpha = k; uiCard(x, y, w, h);
  C.textAlign = 'center'; C.direction = 'rtl';
  C.fillStyle = CSS.mist; C.font = '400 50px Almoni, Heebo'; C.fillText('המדריך המלא באתר', W / 2, y + 88);
  C.fillStyle = '#fff'; C.font = '700 64px Almoni, Heebo'; C.fillText('תכנון בית פרטי בלי חריגה מהתקציב', W / 2, y + 170, w - 60);
  const k2 = eout(P(t, K.madrich, .4)); C.globalAlpha = k * k2;
  C.fillStyle = CSS.red; rrect(C, W / 2 - 300, y + 205, 600, 70, 35); C.fill();
  C.fillStyle = '#fff'; C.font = '700 46px Almoni, Heebo'; C.direction = 'ltr'; C.fillText('kurkoos-group.co.il', W / 2, y + 255);
  C.restore();
}
// captions: word by word in a soft pill, above the app's own caption area
const KEY = ['לפני', 'התכנון', 'התקציב', 'מדויקות', 'בשרון', 'קורקוס'];
const chunks = [];
{ let cur = []; WORDS.forEach((w, i) => { cur.push(w); if (/[?.,]$/.test(w.w) || cur.length >= 4 || i === WORDS.length - 1) { chunks.push(cur); cur = []; } }); }
function captions(t) {
  const ci = chunks.findIndex((c, i) => t >= c[0].s - .06 && t < (chunks[i + 1] ? chunks[i + 1][0].s - .06 : c[c.length - 1].e + .5));
  if (ci < 0 || t >= cut(K.kvutza)) return;
  const ch = chunks[ci], y = 1420;
  const ws = ch.map(w => w.w.replace(/[.,]/g, ''));
  const size = fitFont(ws.join(' '), 64, 700, 800);
  C.font = `700 ${size}px Almoni, Heebo`; C.direction = 'rtl'; C.textAlign = 'right';
  const sp = size * .27, wd = ws.map(w => C.measureText(w).width), tot = wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  const pk = eout(P(t, ch[0].s - .06, .15));
  C.save(); C.globalAlpha = .78 * pk; C.fillStyle = CSS.night; rrect(C, W / 2 - tot / 2 - 34, y - size * .95, tot + 68, size * 1.36, size * .68); C.fill(); C.restore();
  let x = W / 2 + tot / 2;
  ch.forEach((w, i) => {
    const k = eout(P(t, w.s - .05, .16));
    if (k > 0) {
      const key = KEY.includes(strip(w.w)), cur = t >= w.s - .05 && t < w.e + .05;
      C.save(); C.globalAlpha = k; C.fillStyle = key ? CSS.redl : (cur ? '#fff' : '#dce8ee');
      C.fillText(ws[i], x, y + (1 - k) * 12); C.restore();
    }
    x -= wd[i] + sp;
  });
}
// the close: the picture blurs under a navy veil, the logo and the line
function closing(t) {
  const a = cut(K.kvutza), k = eout(P(t, a, .6)); if (k <= 0) return;
  C.save(); C.globalAlpha = k; C.fillStyle = 'rgba(7,41,58,.86)'; C.fillRect(0, 0, W, H);
  if (LOGO) { const lw = 260, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, 520 + (1 - k) * 30, lw, lh); }
  C.textAlign = 'center'; C.direction = 'rtl';
  [['קבוצת קורקוס', 100, 700, '#fff', 1070, K.kvutza], ['מקרקע ועד מסירת מפתח', 64, 400, CSS.mist, 1165, at('מקרקע')]].forEach(([s, size, wt, col, y, tt]) => {
    const kk = eout(P(t, tt - .1, .5)); C.globalAlpha = k * kk; C.fillStyle = col; C.font = `${wt} ${size}px Almoni, Heebo`; C.fillText(s, W / 2, y + (1 - kk) * 24);
  });
  const kc = eout(P(t, VO_END + .1, .5)); C.globalAlpha = k * kc;
  C.fillStyle = CSS.red; C.fillRect(W / 2 - 60, 1225, 120, 8);
  C.fillStyle = '#fff'; C.font = '400 50px Almoni, Heebo'; C.direction = 'ltr'; C.fillText('kurkoos-group.co.il', W / 2, 1330);
  C.restore();
}


// the cover (t < 0): one still from the animation, the hook line of the voiceover, the brand. -1: the table, -2: the plot, -3: Shlomi and the couple at their finished house
async function cover(t) {
  const v = Math.round(-t);
  const s = v === 3 ? { t0: 0, t1: 1, dir: 'tvilla', n: 158, at: 5.2, from: [.5, .42, 1.25], to: [.5, .42, 1.25] }
          : v === 2 ? { t0: 0, t1: 1, dir: 'plot', n: 93, at: 3.0, from: [.5, .30, 1.0], to: [.5, .30, 1.0] }
                    : { t0: 0, t1: 1, dir: 'decide', n: 101, at: 2.0, from: [.5, .30, 1.0], to: [.5, .30, 1.0] };
  await drawPlate(0, s, 0);
  // a navy floor under the headline, so the faces stay bright above it
  const f = C.createLinearGradient(0, H * .50, 0, H); f.addColorStop(0, 'rgba(7,41,58,0)'); f.addColorStop(.28, 'rgba(7,41,58,.88)'); f.addColorStop(1, 'rgba(7,41,58,.97)');
  C.fillStyle = f; C.fillRect(0, H * .50, W, H * .50);
  const top = C.createLinearGradient(0, 0, 0, 300); top.addColorStop(0, 'rgba(7,41,58,.75)'); top.addColorStop(1, 'rgba(7,41,58,0)');
  C.fillStyle = top; C.fillRect(0, 0, W, 300);
  const maxW = W - 2 * SAFE.side;
  drawRich('רוב החריגות בתקציב', W / 2, 1160, fitFont('רוב החריגות בתקציב', 112, 700, maxW));
  drawRich('מתחילות הרבה לפני', W / 2, 1302, fitFont('מתחילות הרבה לפני', 120, 700, maxW - 40), { red: ['לפני'] });
  drawRich('שהקבלן מגיע לאתר', W / 2, 1418, fitFont('שהקבלן מגיע לאתר', 84, 700, maxW), { color: CSS.mist });
  C.fillStyle = CSS.red; rrect(C, W / 2 - 60, 1462, 120, 8, 4); C.fill();
  if (LOGO) { const lw = 112, lh = lw * LOGO.height / LOGO.width; C.drawImage(LOGO, W / 2 - lw / 2, 1492, lw, lh); }
}
async function renderAt(t) {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H);
  if (t < 0) return cover(t);
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  await drawPlate(t, shot, P(t, cut(K.kvutza), .7) * 10);
  title(t, .15, cut(K.rov), [{ text: 'מתכננים לבנות', size: 96 }, { text: 'בית פרטי?', size: 120 }], 300);
  title(t, cut(K.rov) + .1, cut(K.martef), [{ text: 'רוב החריגות בתקציב', size: 86 }, { text: 'מתחילות הרבה לפני', size: 86, red: ['לפני'], at: K.lifnei1 - .1 }, { text: 'שהקבלן מגיע לאתר', size: 70 }], 290);
  chips(t, cut(K.martef), cut(K.kol), [['מרתף', K.martef], ['מספר מפלסים', K.mifl], ['חלונות גדולים', K.chal], ['בריכה', K.brecha], ['מערכות מתקדמות', K.maar]], 290);
  title(t, cut(K.kol) + .05, cut(K.aval), [{ text: 'כל אלה משפיעים', size: 88 }, { text: 'על עלות הבנייה', size: 88 }], 300);
  title(t, cut(K.aval) + .05, cut(K.derech), [{ text: 'ההחלטות מתקבלות', size: 84 }, { text: 'כבר בשלב התכנון', size: 92, red: ['התכנון'], at: K.tichnun - .1 }], 290);
  title(t, cut(K.derech) + .05, cut(K.leteam), [{ text: 'הדרך הנכונה', size: 80 }, { text: 'לבדוק את התקציב', size: 92, red: ['התקציב'], at: K.taktziv - .1 }, { text: 'לאורך כל התכנון', size: 74 }], 900);
  roles(t);
  title(t, cut(K.lehachin) + .05, cut(K.shar), [{ text: 'מפרט טכני ותוכניות עבודה', size: 76 }, { text: 'לפני שמתחילים בביצוע', size: 84, red: ['לפני'], at: K.lifnei2 - .1 }], 940);
  title(t, cut(K.shar) + .05, K.hiknesu - .1, [{ text: 'מתכננים לבנות בית', size: 88 }, { text: 'בשרון?', size: 120 }], 300);
  guideCard(t);
  captions(t);
  closing(t);
}
window.renderAt = renderAt;
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
LOGO = await loadImg('/assets/logo-white.png');
PHOTOS['photo_excavation.jpg'] = await loadImg('/media/photo_excavation.jpg');
window.TIMES = { DUR, VO_END, ...K };
window.READY = true;
