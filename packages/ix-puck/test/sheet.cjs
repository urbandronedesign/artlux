// The contact sheet of the widgets as pictures: `node test/sheet.cjs <folder> [widget…]`. To LOOK at: no test can say if it is beautiful. Nobody sees a window.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const puppeteer = require('puppeteer-core');
const here = path.join(__dirname, '..'), to = path.resolve(process.argv[2] ?? path.join(os.tmpdir(), 'ix-widgets')), only = process.argv.slice(3);
const chrome = () => [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
/** Of each text: its colour against what is really seen under and at its letters, the poorest tenth of it (WCAG). Pictures are compared, for a surface may be half clear. */
async function contrast(page) {
  const shot = async c => { await page.evaluate(c => { document.body.className = c; }, c); await new Promise(r => setTimeout(r, 300)); return page.screenshot({ encoding: 'base64', fullPage: true }); };
  const letters = await shot('letters'), under = await shot('under'); await page.evaluate(() => { document.body.className = ''; });
  return page.evaluate(async (a, b) => {
    const read = async s => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); return c; }, A = await read(a), B = await read(b);
    const light = c => { const l = v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return 0.2126 * l(c[0]) + 0.7152 * l(c[1]) + 0.0722 * l(c[2]); }, out = [];
    for (const t of document.querySelectorAll('.ixp-page .w .words')) {
      const r = t.getBoundingClientRect(), x = Math.floor(r.x + scrollX), y = Math.floor(r.y + scrollY), w = Math.ceil(r.width), h = Math.ceil(r.height); if (w < 2 || h < 2 || t.closest('.item')?.style.display === 'none') continue;
      const p = A.getImageData(x, y, w, h).data, q = B.getImageData(x, y, w, h).data, fill = getComputedStyle(t).fill.match(/[\d.]+/g).map(Number), alpha = fill[3] ?? 1, ls = [];
      for (let i = 0; i < p.length; i += 4) if (p[i] < 12 && p[i + 1] > 243 && p[i + 2] < 12) { const u = [q[i], q[i + 1], q[i + 2]], l1 = light(u.map((v, k) => fill[k] * alpha + v * (1 - alpha))), l2 = light(u); ls.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); }
      if (!ls.length) continue; ls.sort((a, b) => a - b); out.push({ where: t.closest('figure').querySelector('figcaption').textContent, text: t.textContent, ratio: ls[Math.floor(ls.length / 10)] });
    }
    return out.sort((a, b) => a.ratio - b.ratio);
  }, letters, under);
}
(async () => {
  const { build } = await import('vite'), react = (await import('@vitejs/plugin-react')).default, built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-sheet-')), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-sheet-p-'));
  fs.mkdirSync(to, { recursive: true });
  await build({ configFile: false, root: path.join(here, 'demo'), logLevel: 'warn', plugins: [react()], css: { postcss: { plugins: [] } }, build: { outDir: built, emptyOutDir: true, target: 'esnext', rollupOptions: { input: path.join(here, 'demo/sheet.html') } } });
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
  const server = http.createServer((q, a) => { if (q.url === '/favicon.ico') { a.writeHead(204).end(); return; } const f = path.join(built, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(built) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await puppeteer.launch({ executablePath: chrome(), headless: true, userDataDir: profile, args: ['--no-first-run'] }), page = await b.newPage(), url = `http://127.0.0.1:${server.address().port}/sheet.html`;
  let bad = 0;
  page.on('console', m => { if (['error', 'warn'].includes(m.type())) { bad++; console.log(m.text().slice(0, 400)); } }); page.on('pageerror', e => { bad++; console.log(e.message); });
  try {
    await page.setViewport({ width: 1640, height: 900 }); await page.goto(url); await page.waitForSelector('figure');
    const all = await page.evaluate(() => window.sheets);
    for (const w of only.length ? only : ['', ...all]) {
      await page.goto(`${url}${w && w !== 'all' ? `?w=${w}` : ''}`); await page.waitForSelector('figure'); await page.evaluate(() => document.fonts.ready); await new Promise(r => setTimeout(r, 400));
      const e = await page.$('main'); await e.screenshot({ path: path.join(to, `${w || 'all'}.png`) });
      if (w === 'grounds') { const l = await contrast(page), poor = l.filter(x => x.ratio < 4.5); bad += poor.length; console.log(`${l.length} texts, the poorest: ${l.slice(0, 12).map(x => `${x.where} "${x.text}" ${x.ratio.toFixed(1)}`).join(' · ')}`); }
    }
  } finally { await b.close(); server.close(); await new Promise(r => setTimeout(r, 200)); for (const d of [built, profile]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(`${to}${bad ? `, ${bad} messages in the console` : ''}`);
  process.exit(bad ? 1 : 0);
})();
