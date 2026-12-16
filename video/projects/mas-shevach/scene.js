// Kurkoos "מכרתם דירה? כמה כסף באמת נשאר לכם?": a ~50 s vertical reel on capital-gains tax (מס שבח).
// Pixar-style Shlomi in the Kurkoos office explains, on the ElevenLabs recording (17% faster). Every speaking shot is
// lip-synced (lipsync_shots.sh). Brand: navy #07293a, blues #105572 / #16688c, red #a90b0c, Almoni, RTL.
// The original logo (media/logo_white.png) is drawn on the binder (tracked, media/track.json) and on the end card.
// ?clean=1 renders without the word captions (the graphics and end card stay).
const W = 1080, H = 1920;
const T = await (await fetch('timing.json')).json();
const NF = await (await fetch('frames.json')).json();
const TR = await (await fetch('/media/track.json')).json();
const WORDS = T.words, DUR = T.duration, END_AT = T.end_at;
const CLEAN = new URLSearchParams(location.search).has('clean');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const P = (t, a, d) => clamp((t - a) / d);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const lerp = (a, b, k) => a + (b - a) * k;
const NAVY = '#07293a', BLUE = '#105572', BLUE2 = '#16688c', RED = '#a90b0c', SKY = '#cfe6f0';
const w = i => WORDS[i];   // word i of the recording (sped-up clock)

// S(t0, t1, plate, opts): f = [cx, cy, zoom]; kb = [[from], [to]] slow push; punch = quick zoom at the cut (a beat);
// whip = the plate slides in sideways with a motion blur (1 from the right, -1 from the left)
const S = (t0, t1, dir, o = {}) => ({ t0, t1, dir, f: o.f || [.5, .5, 1], kb: o.kb, punch: o.punch, whip: o.whip, at: o.at });
const SHOTS = [
  S(0, 2.8, 'a2', { kb: [[.5, .5, 1], [.5, .48, 1.06]] }),                 // מכרתם דירה ברווח? רגע לפני שאתם חוגגים (finger up)
  S(2.8, 5.5, 'a3', { whip: 1 }),                                             // someone else wants part of the profit
  S(5.5, 6.6, 'a4', { punch: .1, at: w(14).s }),                              // מס שבח! (stamp on the sale document)
  S(6.6, 10.05, 'b1', { whip: -1, kb: [[.5, .5, 1], [.52, .5, 1.07]] }),     // the house model: not on the whole price
  S(10.05, 13.16, 'b2', { punch: .05 }),                                      // the gap between buying and selling
  S(13.16, 16.75, 'b3', { kb: [[.5, .5, 1], [.5, .46, 1.06]] }),            // the expenses, counted on his fingers
  S(16.75, 18.3, 'b4', { punch: .12 }),                                       // ועכשיו שימו לב
  S(18.3, 22.9, 'c1', { whip: 1, kb: [[.5, .5, 1], [.55, .45, 1.08]] }),    // 30 days, on the calendar
  S(22.9, 25.8, 'c2', { punch: .06 }),                                        // 60 days, his watch
  S(25.8, 29.4, 'c3', { kb: [[.5, .5, 1], [.52, .48, 1.04]] }),             // he points at the timeline
  S(29.4, 32.1, 'd1', { whip: -1 }),                                          // a single apartment: פטור?
  S(32.1, 34.2, 'd2', { punch: .06 }),                                        // אבל יש תנאים
  S(34.2, 38.95, 'c4', { kb: [[.5, .5, 1], [.5, .47, 1.05]] }),             // the conditions, ticked on his fingers
  S(38.95, 42.4, 'd3', { whip: 1, kb: [[.5, .5, 1], [.5, .45, 1.08]] }),    // the biggest mistake
  S(42.4, 44.98, 'd4', { punch: .05 }),                                       // close the binder: check in advance
  S(44.98, 49.4, 'd5', { kb: [[.5, .5, 1], [.5, .47, 1.06]] }),             // standing with the binder: קבוצת קורקוס
];

const plateCv = document.createElement('canvas'); plateCv.width = W; plateCv.height = H; document.body.appendChild(plateCv);
const PL = plateCv.getContext('2d');
const ov = document.createElement('canvas'); ov.width = W; ov.height = H; document.body.appendChild(ov);
const C = ov.getContext('2d');
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const frames = new Map();
const frame = src => { if (!frames.has(src)) { frames.set(src, loadImg(src)); if (frames.size > 12) frames.delete(frames.keys().next().value); } return frames.get(src); };
const LOGO = await loadImg('/media/logo_white.png');
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

// the plate → screen mapping of the current shot, so tracked props can be drawn in screen space
let MAP = null;
async function drawShot(t, s, wo) {   // wo: {dx, blur} forces the whip offset (the outgoing shot during a whip)
  const fi = clamp(Math.floor((t - s.t0) * 30 + 1e-4), 0, NF[s.dir] - 1);
  const img = await frame(`/plates/${s.dir}/${String(fi + 1).padStart(4, '0')}.jpg`);
  const sw = img.width, sh = img.height;
  let [cx, cy, z] = s.f;
  if (s.kb) { const k = eio(P(t, s.t0, s.t1 - s.t0)); [cx, cy, z] = s.kb[0].map((v, i) => lerp(v, s.kb[1][i], k)); }
  if (s.punch) z *= 1 + s.punch * eout(P(t, s.at ?? s.t0, .2));
  let cw, ch; if (sw / sh > W / H) { ch = sh; cw = sh * W / H; } else { cw = sw; ch = sw * H / W; }
  cw /= z; ch /= z;
  const x = clamp(cx * sw - cw / 2, 0, sw - cw), y = clamp(cy * sh - ch / 2, 0, sh - ch);
  const k = W / cw;
  let dx = 0;
  PL.save(); PL.imageSmoothingQuality = 'high';
  if (wo) { dx = wo.dx; PL.filter = `blur(${wo.blur.toFixed(1)}px) saturate(1.04) contrast(1.04)`; }
  else if (s.whip) { const q = P(t, s.t0, .16); if (q < 1) { dx = s.whip * W * .42 * (1 - eout(q)); PL.filter = `blur(${(18 * (1 - q)).toFixed(1)}px) saturate(1.04) contrast(1.04)`; } }
  if (!PL.filter || PL.filter === 'none') PL.filter = 'saturate(1.04) contrast(1.04)';
  PL.drawImage(img, x, y, cw, ch, dx, 0, W, H); PL.filter = 'none';
  MAP = { fi, x, y, k, dx, dir: s.dir };
  // the original Kurkoos logo, white, level and centred on the binder's black cover while it faces the camera
  if ((s.dir === 'a1' || s.dir === 'd5') && LOGO) {
    const b = (TR[s.dir] || [])[fi];
    if (b) {
      const v = s.dir === 'a1' ? 1 : clamp(P(fi, 1, 5));
      const sx = (b[0] + b[2] / 2 - x) * k + dx, lw = b[2] * .52 * k, lh = lw * LOGO.height / LOGO.width;
      const sy = (b[1] + b[3] * .5 - y) * k - lh / 2;
      PL.globalAlpha = .95 * v; PL.drawImage(LOGO, sx - lw / 2, sy, lw, lh); PL.globalAlpha = 1;
    }
  }
  // brand grade: a navy veil top and bottom so the captions and cards sit on it
  let g = PL.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, 'rgba(7,41,58,.5)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 380);
  g = PL.createLinearGradient(0, H - 760, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.66)');
  PL.fillStyle = g; PL.fillRect(0, H - 760, W, 760);
  PL.restore();
}
// a tracked box (plate pixels) of the current shot, in screen pixels
function tracked() {
  const b = MAP && (TR[MAP.dir] || [])[MAP.fi]; if (!b) return null;
  return { x: (b[0] - MAP.x) * MAP.k + MAP.dx, y: (b[1] - MAP.y) * MAP.k, w: b[2] * MAP.k, h: b[3] * MAP.k };
}

// ---------- building blocks ----------
function txt(s, x, y, size, color, weight = 700, align = 'right') {
  C.font = `${weight} ${size}px Almoni`; C.direction = 'rtl'; C.textAlign = align; C.fillStyle = color; C.fillText(s, x, y);
}
// a navy glass card that pops in (back ease) and fades out; returns false when not on screen
function card(t, a, b, x, y, cw, chh, fn, o = {}) {
  if (t < a || t > b) return;
  const kin = back(P(t, a, .32)), kout = 1 - eout(P(t, b - .18, .18)), al = clamp(P(t, a, .14)) * kout;
  C.save(); C.globalAlpha = al;
  C.translate(x + cw / 2, y + chh / 2 + 24 * (1 - eout(P(t, a, .3)))); C.scale(lerp(.86, 1, kin), lerp(.86, 1, kin)); C.translate(-cw / 2, -chh / 2);
  C.shadowColor = 'rgba(0,0,0,.35)'; C.shadowBlur = 30; C.shadowOffsetY = 10;
  rr(C, 0, 0, cw, chh, 28); C.fillStyle = o.bg || 'rgba(7,41,58,.9)'; C.fill();
  C.shadowColor = 'transparent';
  C.lineWidth = 2; C.strokeStyle = 'rgba(255,255,255,.14)'; C.stroke();
  C.fillStyle = RED; rr(C, cw - 10, 22, 10, chh - 44, 5); C.fill();   // the red line, on the reading side
  fn(cw, chh);
  C.restore();
}
// a rubber stamp that slams in: two red frames, rotated, with a white-ish ink texture of the card behind
function stamp(t, at, cx, cy, text, size = 92, rot = -.14, color = RED, sub) {
  if (t < at) return;
  const k = P(t, at, .16), s = lerp(2.3, 1, eout(k)), al = clamp(k * 2.2);
  C.save(); C.globalAlpha = al; C.translate(cx, cy); C.rotate(rot); C.scale(s, s);
  C.font = `700 ${size}px Almoni`; const tw = C.measureText(text).width, bw = tw + size * .9, bh = size * (sub ? 1.95 : 1.45);
  C.lineWidth = 9; C.strokeStyle = color; rr(C, -bw / 2, -bh / 2, bw, bh, 18); C.stroke();
  C.lineWidth = 3; rr(C, -bw / 2 + 14, -bh / 2 + 14, bw - 28, bh - 28, 10); C.stroke();
  C.fillStyle = color; C.textAlign = 'center'; C.direction = 'rtl';
  C.fillText(text, 0, sub ? -size * .05 : size * .34);
  if (sub) { C.font = `400 ${size * .42}px Almoni`; C.fillText(sub, 0, size * .55); }
  C.restore();
}
function check(cx, cy, r, color = RED, mark = 'v') {
  C.beginPath(); C.arc(cx, cy, r, 0, Math.PI * 2); C.fillStyle = color; C.fill();
  C.strokeStyle = '#fff'; C.lineWidth = r * .24; C.lineCap = 'round'; C.lineJoin = 'round'; C.beginPath();
  if (mark === 'v') { C.moveTo(cx - r * .48, cy); C.lineTo(cx - r * .12, cy + r * .38); C.lineTo(cx + r * .5, cy - r * .36); }
  else { C.moveTo(cx - r * .38, cy - r * .38); C.lineTo(cx + r * .38, cy + r * .38); C.moveTo(cx + r * .38, cy - r * .38); C.lineTo(cx - r * .38, cy + r * .38); }
  C.stroke();
}

// ---------- the graphics, scene by scene ----------
const POS = T.pos || {};
function gProfit(t) {   // הרווח שלכם: a bar fills; on "חלק" a slice is marked; on "שלכם" it breaks off
  const a = w(7).s + .1, b = 5.5, [x, y] = POS.profit || [90, 1185];
  card(t, a, b, x, y, 900, 140, (cw, chh) => {
    txt('הרווח שלכם', cw - 40, 88, 50, '#fff');
    const bx = 36, by = 42, bw = cw - 340, bh = 56, f = eout(P(t, a + .15, .6));
    rr(C, bx, by, bw, bh, 18); C.fillStyle = 'rgba(255,255,255,.1)'; C.fill();
    const g = C.createLinearGradient(bx + bw, 0, bx, 0); g.addColorStop(0, BLUE2); g.addColorStop(1, '#3d9cc4');
    const fill = bw * f, cut = bw * .32;   // the slice at the far end of the bar (RTL: the left end)
    const off = P(t, w(13).s, .5), drop = eout(off);
    const kept = f >= 1 && off > 0 ? fill - cut : fill;
    rr(C, bx + bw - kept, by, kept, bh, 18); C.fillStyle = g; C.fill();
    if (f >= 1) {
      const mk = P(t, w(11).s - .05, .2);
      if (mk > 0) {
        C.save(); C.translate(-24 * drop, 60 * drop); C.rotate(-.22 * drop); C.globalAlpha *= 1 - .85 * drop;
        rr(C, bx, by, cut, bh, 18); C.fillStyle = off > 0 ? RED : `rgba(169,11,12,${.25 + .5 * mk})`; C.fill();
        C.setLineDash([10, 8]); C.lineWidth = 4; C.strokeStyle = '#fff'; C.stroke(); C.setLineDash([]);
        txt('?', bx + cut / 2, by + 44, 44, '#fff', 700, 'center');
        C.restore();
      }
    }
    txt('₪', bx + bw - 16, by + 42, 40, '#fff', 700);
  });
}
function gStampTax(t) {   // מס שבח! slammed on the sale document he holds
  if (t < 5.5 || t >= 6.6) return; const d = tracked(); if (!d) return;
  stamp(t, w(14).s + .04, d.x + d.w * .5, d.y + d.h * .52, 'מס שבח', 104, -.16);
}
function gPriceTag(t) {   // not on the whole sale price: a tag on the house, crossed out
  const a = w(23).s - .05, b = 10.05, [hx, hy] = POS.tag || [790, 930];
  if (t < a || t > b) return;
  const k = back(P(t, a, .35)), al = clamp(P(t, a, .12)) * (1 - P(t, b - .15, .15)), sw = Math.sin((t - a) * 5) * .05 * (1 - P(t, a, 1.2));
  C.save(); C.globalAlpha = al; C.translate(hx, hy); C.rotate(-.1 + sw);
  C.strokeStyle = '#e8eef2'; C.lineWidth = 4; C.beginPath(); C.moveTo(0, 0); C.lineTo(-120 * k, -110 * k); C.stroke();
  C.translate(-120 * k, -110 * k); C.scale(k, k);
  const tw = 430, th = 130;
  C.beginPath(); C.moveTo(0, 0); C.lineTo(-50, -th / 2); C.lineTo(-50 - tw, -th / 2); C.lineTo(-50 - tw, th / 2); C.lineTo(-50, th / 2); C.closePath();
  C.fillStyle = '#fff'; C.shadowColor = 'rgba(0,0,0,.3)'; C.shadowBlur = 18; C.fill(); C.shadowColor = 'transparent';
  C.beginPath(); C.arc(-34, 0, 9, 0, Math.PI * 2); C.fillStyle = '#9fb3bf'; C.fill();
  txt('כל מחיר המכירה', -76, 16, 52, NAVY);
  const x1 = P(t, w(25).s + .1, .25);
  if (x1 > 0) { C.strokeStyle = RED; C.lineWidth = 9; C.lineCap = 'round'; C.beginPath(); C.moveTo(-70, 4); C.lineTo(-70 - (tw - 40) * eout(x1), -4); C.stroke(); }
  C.restore();
  if (x1 >= 1) stamp(t, w(25).s + .35, hx - 360, hy - 250, 'לא', 64, .12);
}
function gCalc(t) {   // the profit = sale − purchase, then the recognised expenses come off it one by one
  const a = w(26).s - .05, b = 16.7, [x, y] = POS.calc || [50, 960];
  card(t, a, b, x, y, 980, 330, (cw, chh) => {
    const bx = 50, bw = cw - 110, rows = [['מחיר מכירה', 1, BLUE2], ['מחיר רכישה', .52, '#5d7f90']];
    rows.forEach(([lab, f, col], i) => {
      const yy = 40 + i * 86, g = eout(P(t, a + .12 + i * .12, .45));
      txt(lab, cw - 40, yy + 40, 40, SKY, 400);
      rr(C, bx, yy + 6, (bw - 230) * f * g, 46, 14); C.fillStyle = col; C.fill();
    });
    // the gain bracket: from the purchase bar's end to the sale bar's end; expenses eat into it
    const exp = [w(35).s, w(39).s, w(40).s, w(42).s].filter(s => t >= s).length;
    const gx0 = bx + (bw - 230) * (1 - .52) * 0, full = (bw - 230), pur = full * .52;
    const ga = P(t, w(28).s - .05, .3);
    if (ga > 0) {
      const eat = exp * .09 * full, gx = bx + pur + eat, gw = full - pur - eat;
      C.globalAlpha *= 1; rr(C, bx + pur, 152, eat, 52, 10); C.fillStyle = 'rgba(169,11,12,.0)';
      if (eat > 0) { C.save(); rr(C, bx + pur, 146, eat, 46, 12); C.fillStyle = '#8aa3b0'; C.fill(); txt('הוצאות', bx + pur + eat / 2, 180, 28, NAVY, 700, 'center'); C.restore(); }
      C.save(); C.globalAlpha = ga; rr(C, gx, 140, gw, 58, 14); C.lineWidth = 5; C.strokeStyle = RED; C.setLineDash([12, 8]); C.stroke(); C.setLineDash([]);
      C.fillStyle = 'rgba(169,11,12,.28)'; C.fill(); C.restore();
      C.save(); C.globalAlpha = ga; txt('השבח', gx + gw / 2, 252, 46, '#fff', 700, 'center'); txt('המס מחושב על זה', gx + gw / 2, 296, 30, SKY, 400, 'center'); C.restore();
    }
  });
  // the expense chips, stamped in on the words (the captions step aside for them)
  const L = [[w(35).s, 'שכר טרחת עו״ד'], [w(39).s, 'תיווך'], [w(40).s, 'מס רכישה'], [w(42).s, 'השבחות']];
  if (t < L[0][0] - .1 || t > b) return;
  const out = 1 - P(t, b - .2, .2), [cx, cy] = POS.chips || [540, 1360];
  L.forEach(([at, s], i) => {
    const kk = P(t, at - .04, .2); if (kk <= 0) return;
    const col = i % 2, row = (i / 2) | 0, xx = cx + (col ? -250 : 250), yy = cy + row * 104, sc = lerp(1.6, 1, eout(kk));
    C.save(); C.globalAlpha = out * clamp(kk * 1.8); C.translate(xx, yy); C.scale(sc, sc);
    rr(C, -230, -44, 460, 88, 44); C.fillStyle = '#fff'; C.shadowColor = 'rgba(0,0,0,.3)'; C.shadowBlur = 14; C.fill(); C.shadowColor = 'transparent';
    check(180, 0, 28, RED, 'v'); txt('− ' + s, 136, 16, 46, NAVY, 700);
    C.restore();
  });
}
function g30(t) {   // "30 יום" written on the blank desk calendar he holds, then the duty beneath it
  if (t < 18.3 || t >= 22.9) return; const d = tracked(); if (!d) return;
  const k = P(t, w(47).s - .03, .18); if (k <= 0) return;
  C.save(); C.globalAlpha = clamp(k * 2);
  const cx = d.x + d.w / 2, top = d.y + d.h * .2, s = lerp(1.5, 1, eout(k));
  C.translate(cx, top + d.h * .36); C.scale(s, s);
  txt('30', 0, 0, d.h * .5, NAVY, 700, 'center');
  txt('יום', 0, d.h * .24, d.h * .17, RED, 700, 'center');
  C.restore();
  const [x, y] = POS.report || [60, 1110];
  card(t, w(52).s - .05, 22.85, x, y, 620, 170, (cw) => {
    txt('דיווח לרשות המסים', cw - 40, 74, 48, '#fff');
    txt('גם כשמבקשים פטור', cw - 40, 128, 36, t >= w(55).s ? SKY : 'rgba(207,230,240,.25)', 400);
  });
}
function g60(t) {   // 60 days: payment (when there is no exemption)
  const a = w(64).s, b = 25.78, [x, y] = POS.d60 || [60, 1000];
  card(t, a, b, x, y, 560, 230, (cw) => {
    const k = back(P(t, w(66).s - .02, .3));
    C.save(); C.translate(cw - 150, 122); C.scale(k, k); txt('60', 0, 52, 150, '#fff', 700, 'center'); C.restore();
    txt('יום', cw - 250, 96, 50, RED, 700);
    txt('תשלום, אם אין פטור', cw - 250, 150, 34, SKY, 400);
  });
}
function gTimeline(t) {   // from the day of signing: 30 → 60 (time runs right to left)
  const a = w(70).s - .1, b = 29.35, [x, y] = POS.timeline || [440, 500];
  card(t, a, b, x, y, 600, 320, (cw) => {
    const y0 = 160, x0 = cw - 70, x1 = 70, gl = eout(P(t, a + .1, .6));
    C.strokeStyle = 'rgba(255,255,255,.35)'; C.lineWidth = 6; C.beginPath(); C.moveTo(x0, y0); C.lineTo(lerp(x0, x1, gl), y0); C.stroke();
    const kf = clamp(P(t, a + .05, .25));
    C.save(); C.globalAlpha *= kf; txt('יום החתימה', cw - 34, 86, 46, '#fff', 700); C.restore();
    const pts = [[x0, '', a + .05, true], [lerp(x0, x1, .6), '30', a + .35], [x1, '60', a + .55]];
    pts.forEach(([px, lab, at, first]) => {
      const k = back(P(t, at, .3)); if (k <= 0) return;
      C.save(); C.translate(px, y0); C.scale(k, k);
      C.beginPath(); C.arc(0, 0, first ? 22 : 16, 0, Math.PI * 2); C.fillStyle = first ? RED : '#fff'; C.fill();
      if (!first) { txt(lab, 0, 76, 64, SKY, 700, 'center'); txt('יום', 0, 116, 36, SKY, 400, 'center'); }
      C.restore();
    });
    const pulse = P(t, w(75).s, .5);
    if (pulse > 0 && pulse < 1) { C.beginPath(); C.arc(x0, y0, 22 + 40 * pulse, 0, Math.PI * 2); C.strokeStyle = `rgba(169,11,12,${1 - pulse})`; C.lineWidth = 6; C.stroke(); }
    txt('נקודת ההתחלה', cw - 34, 250, 40, t >= w(75).s ? '#fff' : 'rgba(255,255,255,.3)', 400);
  });
}
function gExempt(t) {   // a single apartment? פטור? stamped beside the house he holds
  if (t < 29.4 || t >= 32.1) return;
  const [x, y] = POS.exempt || [300, 560];
  stamp(t, w(84).s - .02, x, y, 'פטור?', 96, -.12, BLUE2);
  if (t >= w(79).s && t < 32.1) {
    const [px, py] = POS.single || [800, 330];
    const k = back(P(t, w(79).s - .03, .3));
    C.save(); C.globalAlpha = clamp(P(t, w(79).s, .12)); C.translate(px, py); C.scale(k, k);
    rr(C, -200, -50, 400, 100, 50); C.fillStyle = 'rgba(7,41,58,.88)'; C.fill();
    txt('דירה יחידה?', 0, 18, 52, '#fff', 700, 'center'); C.restore();
  }
}
function gConditions(t) {   // the conditions, ticked as he counts them
  const a = w(87).s - .05, b = 38.92, [x, y] = POS.cond || [50, 930];
  const L = [[w(90).s, 'בעלות של לפחות', '18 חודשים'], [w(96).s, 'מגבלות על מכירות קודמות'], [w(100).s, 'תקרת שווי']];
  card(t, a, b, x, y, 980, 420, (cw) => {
    txt('תנאים לפטור', cw - 40, 70, 54, '#fff');
    txt('בין היתר', cw - 360, 70, 36, t >= w(88).s ? SKY : 'rgba(207,230,240,.2)', 400);
    L.forEach(([at, s, hi], i) => {
      const kk = P(t, at - .05, .22); const yy = 150 + i * 92;
      C.save(); C.globalAlpha *= kk > 0 ? 1 : .22;
      const sc = kk > 0 ? lerp(1.5, 1, eout(kk)) : 1;
      C.translate(cw - 70, yy); C.scale(sc, sc);
      if (kk > 0) check(0, -14, 26, RED, 'v'); else { C.beginPath(); C.arc(0, -14, 26, 0, Math.PI * 2); C.strokeStyle = 'rgba(255,255,255,.5)'; C.lineWidth = 3; C.stroke(); }
      C.font = '700 46px Almoni'; C.direction = 'rtl'; C.textAlign = 'right'; C.fillStyle = '#fff'; C.fillText(s, -50, 2);
      if (hi) {
        const sw = C.measureText(s).width; C.font = '700 46px Almoni'; const hw = C.measureText(hi).width;
        rr(C, -50 - sw - 22 - hw - 24, -38, hw + 24, 58, 12); C.fillStyle = RED; C.fill();
        C.fillStyle = '#fff'; C.fillText(hi, -50 - sw - 22 - 12, 2);
      }
      C.restore();
    });
  });
}
function gMistake(t) {   // checking only after signing ✗ → checking in advance ✓
  const [x, y] = POS.mistake || [60, 1000];
  card(t, w(105).s - .05, 42.38, x, y, 620, 150, (cw) => {
    const on = t >= w(109).s; check(cw - 70, 75, 34, on ? RED : 'rgba(255,255,255,.25)', 'x');
    txt('בודקים אחרי שחתמתם', cw - 125, 92, 46, '#fff');
    if (on) { const k = eout(P(t, w(110).s, .3)); C.strokeStyle = RED; C.lineWidth = 6; C.beginPath(); C.moveTo(cw - 125, 78); C.lineTo(cw - 125 - 420 * k, 78); C.stroke(); }
  });
  const [x2, y2] = POS.advance || [60, 1000];
  card(t, w(111).s - .05, 44.96, x2, y2, 620, 230, (cw) => {
    check(cw - 70, 75, 34, BLUE2, 'v'); txt('בודקים מראש', cw - 125, 92, 52, '#fff');
    const k = P(t, w(113).s, .3);
    C.globalAlpha *= clamp(k); txt('כמה באמת יישאר בכיס', cw - 125, 170, 40, SKY, 400);
  });
}

// ---------- word captions: Almoni on a navy band; key words on a red box (the brand's highlight) ----------
const CAP_Y = T.cap_y || 1420;
const KEYI = new Set(T.key_idx || []);
const phrases = [];
{ let i = 0; for (const n of T.chunks) { phrases.push(WORDS.slice(i, i + n).map((x, j) => ({ ...x, i: i + j }))); i += n; } }
phrases.forEach((p, i) => { p.s = p[0].s - .05; p.e = phrases[i + 1] ? Math.min(phrases[i + 1][0].s - .05, p[p.length - 1].e + .6) : Math.min(END_AT - .1, p[p.length - 1].e + .4); });
const HIDE = T.hide_caps || [];
function captions(t) {
  if (CLEAN || t >= END_AT - .1) return;
  if (HIDE.some(([a, b]) => t >= a && t < b)) return;
  const p = phrases.find(p => t >= p.s && t < p.e); if (!p) return;
  const ws = p.map(x => x.w.replace(/[.,?]/g, '').replace('?', ''));
  let size = 84; C.font = `700 ${size}px Almoni`;
  const sp = () => size * .32, width = () => ws.reduce((a, x) => a + C.measureText(x).width, 0) + sp() * (ws.length - 1);
  while (width() > 900 && size > 54) { size -= 3; C.font = `700 ${size}px Almoni`; }
  const tot = width(), v = eout(P(t, p.s, .12)) * (1 - P(t, p.e - .1, .1));
  C.save(); C.globalAlpha = v;
  rr(C, W / 2 - tot / 2 - 36, CAP_Y - size * .98, tot + 72, size * 1.42, 24); C.fillStyle = 'rgba(7,41,58,.86)'; C.fill();
  C.direction = 'rtl'; C.textAlign = 'center';
  let x = W / 2 + tot / 2;
  p.forEach((wd, j) => {
    const ww = C.measureText(ws[j]).width, on = t >= wd.s - .04, key = KEYI.has(wd.i);
    const pop = key && on ? 1 + .14 * (1 - eout(P(t, wd.s - .04, .2))) : 1;
    C.save(); C.translate(x - ww / 2, CAP_Y); C.scale(pop, pop);
    if (key && on) { rr(C, -ww / 2 - 12, -size * .8, ww + 24, size * 1.04, 14); C.fillStyle = RED; C.fill(); }
    C.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,.4)';
    C.fillText(ws[j], 0, 0);
    C.restore();
    x -= ww + sp();
  });
  C.restore();
}

// ---------- end card: navy, the original logo, קבוצת קורקוס, the line on the voice, a note that the info is general ----------
function endcard(t) {
  if (t < END_AT - .4) return;
  const v = eout(P(t, END_AT - .4, .45));
  C.save(); C.globalAlpha = v; C.fillStyle = NAVY; C.fillRect(0, 0, W, H);
  const g = C.createRadialGradient(W / 2, 760, 60, W / 2, 760, 900); g.addColorStop(0, 'rgba(22,104,140,.45)'); g.addColorStop(1, 'rgba(22,104,140,0)');
  C.fillStyle = g; C.fillRect(0, 0, W, H); C.restore();
  const k1 = back(P(t, END_AT - .1, .5)), k2 = eout(P(t, END_AT + .1, .45));
  if (LOGO) { const lw = 320 * k1, lh = lw * LOGO.height / LOGO.width; C.save(); C.globalAlpha = clamp(P(t, END_AT - .1, .3)); C.drawImage(LOGO, W / 2 - lw / 2, 600 - lh / 2, lw, lh); C.restore(); }
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  C.globalAlpha = k2; C.fillStyle = '#fff'; C.font = '700 104px Almoni'; C.fillText('קבוצת קורקוס', W / 2, 960 + 8 * (1 - k2));
  C.fillStyle = RED; C.fillRect(W / 2 - 70 * k2, 1000, 140 * k2, 6);
  const L1 = eout(P(t, w(120).s - .05, .35)), L2 = eout(P(t, w(122).s - .05, .35));
  C.font = '400 58px Almoni'; C.fillStyle = SKY;
  C.globalAlpha = L1; C.fillText('החלטות נדל״ן', W / 2, 1110 + 8 * (1 - L1));
  C.globalAlpha = L2; C.font = '700 58px Almoni'; C.fillStyle = '#fff'; C.fillText('מתחילות בתכנון נכון', W / 2, 1186 + 8 * (1 - L2));
  C.globalAlpha = k2 * .85; C.font = '400 40px Almoni'; C.fillStyle = '#9fc3d3'; C.fillText('kurkoos-group.co.il', W / 2, 1300);
  C.globalAlpha = k2 * .7; C.font = '400 30px Almoni'; C.fillStyle = '#9fc3d3';
  C.fillText('המידע כללי ואינו ייעוץ מס. לפני עסקה בדקו מול יועץ מס או עורך דין.', W / 2, 1420);
  C.restore();
}

// ---------- the cover (renderAt(-1)): Shlomi at his desk with the Kurkoos binder, the title above him ----------
async function cover() {
  const c = T.cover, s = SHOTS.find(s => s.dir === c.dir) || S(0, 1, c.dir);
  s.f = [.5, .5, 1.12]; const kb = s.kb; s.kb = null;
  await drawShot(c.t, s); s.kb = kb;
  // lower the picture: draw the plate again shifted down, leaving the navy wall area for the title
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').drawImage(plateCv, 0, 0);
  PL.fillStyle = NAVY; PL.fillRect(0, 0, W, H); PL.drawImage(tmp, 0, 470);
  let g = PL.createLinearGradient(0, 0, 0, 1000); g.addColorStop(0, NAVY); g.addColorStop(.62, 'rgba(7,41,58,.92)'); g.addColorStop(1, 'rgba(7,41,58,0)');
  PL.fillStyle = g; PL.fillRect(0, 0, W, 1000);
  g = PL.createLinearGradient(0, 1700, 0, H); g.addColorStop(0, 'rgba(7,41,58,0)'); g.addColorStop(1, 'rgba(7,41,58,.85)');
  PL.fillStyle = g; PL.fillRect(0, 1700, W, H - 1700);
  C.save(); C.direction = 'rtl'; C.textAlign = 'center';
  C.fillStyle = '#fff'; C.font = '700 150px Almoni'; C.fillText('מכרתם דירה?', W / 2, 430);
  // line 2 with the red highlight box on "באמת"
  C.font = '700 90px Almoni';
  const parts = ['כמה כסף', 'באמת', 'יישאר לכם?'], sp = 26, ws = parts.map(p => C.measureText(p).width), tot = ws.reduce((a, b) => a + b, 0) + sp * 2;
  let x = W / 2 + tot / 2;
  parts.forEach((p, i) => {
    const cx = x - ws[i] / 2;
    if (i === 1) { rr(C, cx - ws[i] / 2 - 18, 496, ws[i] + 36, 122, 20); C.fillStyle = RED; C.fill(); }
    C.fillStyle = '#fff'; C.fillText(p, cx, 588); x -= ws[i] + sp;
  });
  C.fillStyle = '#9fc3d3'; C.font = '700 68px Almoni'; C.fillText('המדריך למס שבח', W / 2, 712);
  C.fillStyle = RED; C.fillRect(W / 2 - 60, 744, 120, 7);
  C.restore();
}

async function renderAt(t) {
  C.clearRect(0, 0, W, H); PL.clearRect(0, 0, W, H);
  if (t < 0) return cover();
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  // whip: the outgoing shot slides out with the incoming one, so the frame is always full (no empty strip)
  const prev = SHOTS[SHOTS.indexOf(shot) - 1];
  if (shot.whip && prev) { const q = P(t, shot.t0, .16); if (q < 1) {
    const dxIn = shot.whip * W * .42 * (1 - eout(q));
    await drawShot(shot.t0 - .001, prev, { dx: dxIn - shot.whip * W, blur: 18 * (1 - q) });
  } }
  await drawShot(t, shot);
  if (t < END_AT) {
    gProfit(t); gStampTax(t); gPriceTag(t); gCalc(t); g30(t); g60(t); gTimeline(t); gExempt(t); gConditions(t); gMistake(t);
    captions(t);
  }
  endcard(t);
  const f = P(t, DUR - .35, .35); if (f > 0) { C.fillStyle = `rgba(7,41,58,${f})`; C.fillRect(0, 0, W, H); }
}
window.renderAt = renderAt;
await document.fonts.load('700 40px Almoni'); await document.fonts.load('400 40px Almoni');
window.TIMES = { DUR };
window.READY = true;
