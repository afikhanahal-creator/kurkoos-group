// Renders the three.js reel frame by frame in headless Chromium.
//   node render.cjs --stills 0,3.2,9 --outdir out/stills     one JPEG per time
//   node render.cjs --from 0 --to 300 --out out/part0.mp4     frames [from, to) at 30 fps, no sound
// THREE_DIR points at a folder holding three.module.js (npm i three, then node_modules/three/build).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const HERE = __dirname, VIDEO = path.resolve(HERE, '../..');
const THREE_DIR = process.env.THREE_DIR;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const FPS = 30;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
function file(u) {
  if (u.startsWith('/lib/')) return path.join(THREE_DIR, path.basename(u));
  if (u.startsWith('/addons/')) return path.join(THREE_DIR, '../examples/jsm', u.slice(8));
  if (u.startsWith('/fonts/')) return path.join(VIDEO, 'fonts', path.basename(u));
  if (u.startsWith('/assets/')) return path.join(VIDEO, 'assets', path.basename(u));
  if (u.startsWith('/media/')) return path.join(HERE, 'media', path.basename(u));
  if (u.startsWith('/plates/')) return path.join(HERE, 'out/plates', u.split('/')[2], path.basename(u));
  return path.join(HERE, u === '/' ? 'index.html' : path.basename(u));
}
(async () => {
  const srv = http.createServer((q, r) => {
    const f = file(decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); });
  }).listen(0);
  const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('[page]', m.text()); });
  page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction('window.READY === true', null, { timeout: 120000 });
  const info = await page.evaluate('window.TIMES');
  if (arg('times')) console.log(JSON.stringify(info, null, 1));
  const shot = async t => { await page.evaluate(t => window.renderAt(t), t); return page.screenshot({ type: 'jpeg', quality: 93 }); };
  if (arg('stills')) {
    const dir = arg('outdir', path.join(HERE, 'out/stills')); fs.mkdirSync(dir, { recursive: true });
    for (const s of arg('stills').split(',')) { const t0 = Date.now(); fs.writeFileSync(path.join(dir, `t${(+s).toFixed(2)}.jpg`), await shot(+s)); console.log('still', s, Date.now() - t0, 'ms'); }
  } else if (arg('out')) {
    const from = +arg('from', 0), to = +arg('to', Math.ceil(info.DUR * FPS));
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', arg('out')], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let f = from; f < to; f++) {
      const buf = await shot(f / FPS);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((f - from) % 60 === 0) console.log(arg('out'), f, `${((Date.now() - t0) / (f - from + 1)).toFixed(0)} ms/frame`);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await browser.close(); srv.close();
})();
