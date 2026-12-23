// Checks public/engine/fx-lib/fx-lib.js in a real Chrome: every animation runs, starts and ends where it should, and is deterministic.
//   node scripts/fx-lib/check.mjs [photoA] [photoB]     contact sheets go to /tmp/fxlib/ ; exit code 1 on any failure
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.env.FXLIB_OUT || '/tmp/fxlib';
let chromium;
for (const base of [ROOT + '/', '/opt/npm-tools/node_modules/', '/opt/node22/lib/node_modules/']) {
  for (const name of ['playwright', 'playwright-core']) {
    if (!chromium) try { ({ chromium } = createRequire(base)(name)); } catch { /* the next place */ }
  }
}
if (!chromium) { console.error('playwright was not found'); process.exit(1); }

const [A, B] = [process.argv[2] || ROOT + '/public/execution-gallery/1.jpg', process.argv[3] || ROOT + '/public/divisions/humash-22-24-house.jpg'];
const uri = (f, mime) => `data:${mime};base64,${fs.readFileSync(f).toString('base64')}`;
const img = f => uri(f, /webp$/.test(f) ? 'image/webp' : /png$/.test(f) ? 'image/png' : 'image/jpeg');
const fonts = [400, 700].map(w => `@font-face{font-family:Almoni;font-weight:${w === 700 ? '700 900' : w};src:url(${uri(`${ROOT}/public/engine/studio/stack/almoni-${w}.woff2`, 'font/woff2')})}`).join('');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [], requests = [];
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', e => errors.push('page: ' + e.message));
await page.setContent(`<!doctype html><style>${fonts}</style><body>`);
page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
await page.addScriptTag({ path: ROOT + '/public/engine/fx-lib/fx-lib.js' });

const fails = await page.evaluate(async ([a, b]) => {
  await Promise.all([400, 700, 800].map(w => document.fonts.load(w + ' 40px Almoni', 'שלום abc')));
  const load = u => new Promise((r, x) => { const i = new Image(); i.onload = () => r(i); i.onerror = x; i.src = u; });
  const W = 216, H = 384, F = window.reelFx, bad = [];
  const mk = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cx = c => c.getContext('2d', { willReadFrequently: true });
  const cover = i => { const c = mk(), k = Math.max(W / i.width, H / i.height); cx(c).drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k); return c; };
  const px = c => cx(c).getImageData(0, 0, c.width, c.height).data;
  // mean difference per channel; alpha counts too
  const diff = (p, q) => { let s = 0; for (let i = 0; i < p.length; i++) s += Math.abs(p[i] - q[i]); return s / p.length; };
  const ink = p => { let n = 0; for (let i = 3; i < p.length; i += 4) if (p[i] > 8) n++; return n; };
  const same = (p, q) => { for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false; return true; };
  const ia = await load(a), ib = await load(b), CA = cover(ia), CB = cover(ib), PA = px(CA), PB = px(CB);
  window.__m = { W, H, mk, cx, CA, CB, media: { a: ia, b: ib } };
  const fail = (id, m) => bad.push(id + ': ' + m);
  const draw = f => { const c = mk(); f(cx(c)); return px(c); };
  if (!F.hasGL()) bad.push('WebGL2 is missing, so the transitions were not really checked');
  F.warm();
  const big = cx(mk(W * 1.5, H * 1.5));
  const ids = F.list.map(x => x.id);
  if (new Set(ids).size !== ids.length) bad.push('an id appears twice');
  const LS = [
    { text: 'בונים בית', x: W / 2, y: H / 2, fs: 34, font: 'Almoni', weight: 800, color: '#ffffff', align: 'center' },
    { text: 'קומה 22 של Kurkoos Group (חדש), 50% הנחה', x: W / 2, y: H / 2, fs: 24, font: 'Almoni', weight: 800, color: '#ffffff', outline: true, align: 'right' },
    { text: 'פגישה ב-12:30\nבמשרד', x: W / 2, y: H / 2, fs: 26, font: 'Almoni', weight: 700, color: '#07293a', bg: '#f7f8fa', align: 'center' },
  ];
  // what a real mistake costs: the resting text moved by a third of a letter. The last animated frame must be far below it
  const wrong = LS.map(L => diff(draw(c => F.textRest(c, L, W, H)), draw(c => F.textRest(c, { ...L, x: L.x + L.fs * .15 }, W, H))));
  window.__late = {};
  for (const it of F.list) {
    const id = it.id;
    try {
      for (const k of ['id', 'cat', 'name', 'desc', 'src']) if (!it[k]) fail(id, 'missing ' + k);
      if (/[-\u2013\u2014]/.test(it.name + it.desc)) fail(id, 'dash in the Hebrew text');
      if (it.desc.split(/\s+/).length > 12) fail(id, 'the description is too long');
      if (!F.cats.some(c => c[0] === it.cat)) fail(id, 'unknown category');
      if (it.cat === 'transition') {
        const f = u => draw(c => F.transition(id, c, CA, CB, u, W, H)), R = [0, .25, .5, .75, 1].map(f);
        if (diff(R[0], PA) > .5) fail(id, 'does not start on A');
        if (diff(R[4], PB) > .5) fail(id, 'does not end on B');
        if (diff(R[2], PA) < 3 || diff(R[2], PB) < 3) fail(id, 'the middle is not a mix: ' + diff(R[2], PA).toFixed(1) + ' / ' + diff(R[2], PB).toFixed(1));
        // the first and last drawn frames must be close to the clips, or the cut pops
        const s = diff(f(.004), PA), e = diff(f(.996), PB);
        if (s > 9) fail(id, 'pops at the start: ' + s.toFixed(1));
        if (e > 9) fail(id, 'pops at the end: ' + e.toFixed(1));
        if (!same(R[2], f(.5))) fail(id, 'not deterministic');
        // a bigger frame in between must not disturb a small one (they share one WebGL canvas)
        F.transition(id, big, CA, CB, .5, W * 1.5, H * 1.5);
        if (!same(R[2], f(.5))) fail(id, 'changes after a bigger frame');
        for (const p of R) if (ink(p) < W * H) fail(id, 'has transparent pixels');
      } else if (it.cat === 'text') {
        LS.forEach((L, n) => {
          const f = u => draw(c => F.textIn(id, c, L, u, W, H)), g = u => draw(c => F.textOut(id, c, L, u, W, H));
          const rest = draw(c => F.textRest(c, L, W, H)), R = [0, .25, .5, .75, 1].map(f);
          [.25, .5, .75].forEach(g);
          const t = (m, x) => { if (!x) fail(id, m + ' (sample ' + n + ')'); };
          t('u=1 is not the resting state', same(R[4], rest));
          t('u=0 is not empty', ink(R[0]) === 0);
          t('textOut does not start at rest', same(g(0), rest));
          t('textOut does not end empty', ink(g(1)) === 0);
          t('the middle is empty', ink(R[2]) > 0);
          t('the middle equals the rest', diff(R[2], rest) > .02);
          t('not deterministic', same(R[2], f(.5)));
          // letters drawn one by one must land where the whole line is drawn
          const late = diff(f(.9999), rest); window.__late[id + '/' + n] = +(late / wrong[n]).toFixed(2);
          t('jumps at the end: ' + late.toFixed(2), late < wrong[n] * .35);
        });
      } else if (it.cat === 'camera') {
        const st = [0, .25, .5, .75, 1].map(u => F.camera(id, u, W, H));
        const idt = o => Math.abs(o.scale - 1) < .002 && Math.abs(o.x) < .05 && Math.abs(o.y) < .05 && Math.abs(o.rot) < .0005 && !o.filter && o.alpha === 1;
        if (!it.starts && !idt(st[0])) fail(id, 'does not start at rest');
        if (!it.ends && !idt(st[4])) fail(id, 'does not end at rest');
        let moves = false;
        for (let i = 0; i <= 60; i++) {
          const o = F.camera(id, i / 60, W, H);
          if (!idt(o)) moves = true;
          for (const k of ['scale', 'x', 'y', 'rot', 'alpha']) if (!Number.isFinite(o[k])) fail(id, k + ' is not a number');
          if (JSON.stringify(o) !== JSON.stringify(F.camera(id, i / 60, W, H))) fail(id, 'not deterministic');
          if (i % 15 === 7) { const p = draw(c => { F.applyCamera(c, Object.assign({}, o, { filter: '' }), W, H); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); }); for (let j = 3; j < p.length; j += 4) if (p[j] < 250) { fail(id, 'shows an edge at u=' + (i / 60).toFixed(2)); break; } }
        }
        if (!moves) fail(id, 'does nothing');
      } else {
        const D = it.dur, f = (u, o) => draw(c => F.overlay(id, c, u * D, D, W, H, o)), R = [0, .25, .5, .75, 1].map(u => f(u));
        if (ink(R[2]) < 40) fail(id, 'draws nothing');
        if (!same(R[2], f(.5))) fail(id, 'not deterministic');
        if (it.params.includes('text')) f(.5, { text: 'טקסט אחר | שורה שנייה', color: '#8fb6c8' });
        f(.5, { text: '', x: .3, y: .3, size: .5 });
        const s = draw(c => F.overlay(id, c, .2, .5, W, H)); if (!s) fail(id, 'short run');
      }
      const c = mk(); for (const t of [0, .7, 1.9]) F.preview(id, c, t, window.__m.media);
    } catch (e) { fail(id, 'threw ' + (e && e.stack || e)); }
  }
  // the canvas state must come back as it was
  const c = cx(mk()); c.globalAlpha = .5; F.list.forEach(it => { if (it.cat === 'transition') F.transition(it.id, c, CA, CB, .5, W, H); if (it.cat === 'text') F.textIn(it.id, c, LS[0], .5, W, H); if (it.cat === 'overlay') F.overlay(it.id, c, 1, it.dur, W, H); F.preview(it.id, c.canvas, 1, window.__m.media); });
  if (c.globalAlpha !== .5 || c.filter !== 'none' || !c.getTransform().isIdentity) bad.push('the canvas state leaks');
  return bad;
}, [img(A), img(B)]);

// how long a preview card takes (software WebGL here, so a real computer is much faster)
const times = await page.evaluate(() => { const { W, H, mk, media } = window.__m, F = window.reelFx, r = []; for (const it of F.list) { const c = mk(), x = c.getContext('2d', { willReadFrequently: true }); F.preview(it.id, c, .3, media); x.getImageData(0, 0, 1, 1); const s = performance.now(); for (let i = 0; i < 6; i++) { F.preview(it.id, c, .5 + i * .13, media); x.getImageData(0, 0, 1, 1); } r.push([it.cat, it.id, (performance.now() - s) / 6]); } return r; });

// contact sheets
const sheets = await page.evaluate(() => {
  const { W, H, mk, CA, CB } = window.__m, F = window.reelFx, out = {}, cw = 108, ch = 192, gap = 10, lab = 20;
  const L = { x: W / 2, y: H / 2, fs: 32, font: 'Almoni', weight: 800, color: '#ffffff', align: 'center' };
  const cell = {
    transition: (c, it, u) => F.transition(it.id, c, CA, CB, u, W, H),
    text: (c, it, u) => { c.drawImage(CA, 0, 0); c.fillStyle = 'rgba(7,41,58,.62)'; c.fillRect(0, 0, W, H); F.textIn(it.id, c, { ...L, text: 'קומה 22 בפרויקט\nבונים איכות' }, u, W, H); },
    camera: (c, it, u) => { F.applyCamera(c, F.camera(it.id, u, W, H), W, H); c.drawImage(CB, 0, 0); },
    overlay: (c, it, u) => { c.drawImage(CB, 0, 0); F.overlay(it.id, c, u * it.dur, it.dur, W, H, it.id === 'o_arrow' ? { text: 'תראו את זה' } : it.id === 'o_underline' ? { text: 'בלי הפתעות' } : {}); },
  };
  const US = { transition: [.15, .32, .5, .68, .85], text: [.12, .3, .5, .72, 1], camera: [.05, .2, .45, .7, 1], overlay: [.08, .18, .35, .6, .95] };
  for (const [cat] of F.cats) {
    const its = F.list.filter(x => x.cat === cat), per = 12, cols = 3;
    for (let s = 0; s * per < its.length; s++) {
      const set = its.slice(s * per, s * per + per), S = mk(cols * (cw * 5 + gap), Math.ceil(set.length / cols) * (ch + lab + 4)), x = S.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, S.width, S.height);
      set.forEach((it, i) => {
        const ox = i % cols * (cw * 5 + gap), oy = Math.floor(i / cols) * (ch + lab + 4);
        x.fillStyle = '#07293a'; x.font = '700 14px Almoni, Arial'; x.textAlign = 'left'; x.direction = 'ltr'; x.fillText(it.id, ox + 2, oy + 14); x.textAlign = 'right'; x.direction = 'rtl'; x.fillText(it.name, ox + cw * 5 - 4, oy + 14);
        US[cat].forEach((u, j) => { const c = mk(), g = c.getContext('2d'); g.save(); cell[cat](g, it, u); g.restore(); x.drawImage(c, ox + j * cw, oy + lab, cw - 2, ch); });
      });
      out[`${cat}-${s + 1}`] = S.toDataURL('image/jpeg', .88);
    }
  }
  return out;
});
for (const [n, d] of Object.entries(sheets)) fs.writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
const late = await page.evaluate(() => Object.entries(window.__late).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x.join(' ')).join(', '));
const count = await page.evaluate(() => window.reelFx.cats.map(([k]) => k + ' ' + window.reelFx.list.filter(x => x.cat === k).length).join(', '));
await browser.close();

const all = [...fails, ...errors, ...requests.map(u => 'network request: ' + u)];
const size = fs.statSync(ROOT + '/public/engine/fx-lib/fx-lib.js').size;
if (size > 250 * 1024) all.push('fx-lib.js is over 250 KB');
console.log(`${count}. ${(size / 1024).toFixed(0)} KB. Contact sheets: ${OUT}/`);
for (const cat of ['transition', 'text', 'camera', 'overlay']) { const t = times.filter(x => x[0] === cat).sort((x, y) => y[2] - x[2]); console.log(`preview ${cat}: average ${(t.reduce((s, x) => s + x[2], 0) / t.length).toFixed(1)} ms, slowest ${t.slice(0, 4).map(x => x[1] + ' ' + x[2].toFixed(0)).join(', ')}`); }
if (process.env.FXLIB_DEBUG) console.log(late);
if (all.length) { console.error(`\n${all.length} problems\n` + all.join('\n')); process.exit(1); }
console.log('all checks passed');
