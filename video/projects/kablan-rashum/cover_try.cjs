// tries camera positions for the cover (t = 0)
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const HERE = __dirname, VIDEO = path.resolve(HERE, '../..'), THREE_DIR = process.env.THREE_DIR;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };
const file = u => u.startsWith('/addons/') ? path.join(THREE_DIR, '../examples/jsm', u.slice(8)) : u.startsWith('/lib/') ? path.join(THREE_DIR, path.basename(u)) : u.startsWith('/fonts/') ? path.join(VIDEO, 'fonts', path.basename(u)) : u.startsWith('/assets/') ? path.join(VIDEO, 'assets', path.basename(u)) : path.join(HERE, u === '/' ? 'index.html' : path.basename(u));
(async () => {
  const srv = http.createServer((q, r) => { const f = file(q.url.split('?')[0]); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(f)] }); r.end(b); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.READY === true');
  const C = JSON.parse(process.argv[2]); fs.mkdirSync(path.join(HERE, 'out/cover'), { recursive: true });
  for (let i = 0; i < C.length; i++) { await p.evaluate(c => { window.CAMOVR = c; window.renderAt(0); }, C[i]); await p.screenshot({ path: path.join(HERE, `out/cover/t${i}.jpg`), type: 'jpeg', quality: 90 }); }
  await b.close(); srv.close();
})();
