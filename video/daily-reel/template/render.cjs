// node render.cjs --job <job folder> --stills 0,3.2 --outdir <dir>   |   --job <job folder> --from 0 --to 240 --out part0.mp4
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const JOB = path.resolve(arg('job')), FONTS = path.resolve(__dirname, '../../fonts');
const { fps: FPS, duration: DUR } = JSON.parse(fs.readFileSync(path.join(JOB, 'out/film.json')));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg' };
const file = u => u.startsWith('/fonts/') ? path.join(FONTS, path.basename(u)) : u.startsWith('/job/') ? path.join(JOB, path.normalize(u.slice(4))) : path.join(__dirname, u === '/' ? 'index.html' : path.basename(u));
(async () => {
  const srv = http.createServer((q, r) => { const f = file(decodeURIComponent(q.url.split('?')[0]));
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://localhost:${srv.address().port}/${process.env.CLEAN ? '?clean=1' : ''}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 120000 });
  const shot = async t => { await page.evaluate(t => window.renderAt(t), t); return page.screenshot({ type: 'jpeg', quality: 93 }); };
  if (arg('stills')) { const dir = arg('outdir'); fs.mkdirSync(dir, { recursive: true });
    for (const s of arg('stills').split(',')) fs.writeFileSync(path.join(dir, `t${(+s).toFixed(2)}.jpg`), await shot(+s)); }
  else { const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', arg('out')], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let f = +arg('from'); f < Math.min(+arg('to'), Math.ceil(DUR * FPS)); f++) if (!ff.stdin.write(await shot(f / FPS))) await new Promise(r => ff.stdin.once('drain', r));
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  await browser.close(); srv.close();
})().catch(e => { console.error(e.message); process.exit(1); });
