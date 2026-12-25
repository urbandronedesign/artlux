// A page of this package, built, in an installed Chrome or Edge that nobody sees.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const here = path.join(__dirname, '..');
const chrome = () => [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
/** Drawn by the processor: a shader of a test that hangs would stop the driver of the card, and with it every picture on this PC. `--card`: on the real one, to measure. */
const card = () => process.argv.includes('--card') ? ['--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] : ['--enable-gpu', '--ignore-gpu-blocklist', `--use-angle=${process.env.IX_ANGLE ?? 'd3d11-warp'}`];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

/** Built in a folder of its own, so two runs at once do not take the pages from each other. */
async function build(out, page, root = path.join(here, 'test/page')) {
  const { build } = await import('vite');
  await build({ root, configFile: false, logLevel: 'error', css: { postcss: { plugins: [] } }, build: { outDir: out, emptyOutDir: true, target: 'esnext', minify: false, chunkSizeWarningLimit: 9999, rollupOptions: { input: path.join(root, page) } } });
}
/** `folders`: what the page may read, under a name: `/files/<name>/…`. `also`: answers itself, or says false. `at`: 127.0.0.2 is another site, so a frame of it has its own process. Port 0: any free one. */
const serve = (built, folders, also = () => false, at = '127.0.0.1') => new Promise(res => {
  const inside = (dir, p) => { const f = path.resolve(dir, p); return f.startsWith(path.resolve(dir) + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null; };
  const list = (dir, at = '') => fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap(e => e.isDirectory() ? list(dir, `${at}${e.name}/`) : [`${at}${e.name}`]);
  const s = http.createServer((q, a) => {
    if (also(q, a)) return;
    const [, first, name, ...rest] = decodeURIComponent(new URL(q.url, 'http://x').pathname).split('/'), dir = folders[name];
    if (first === 'files' && dir && !rest.join('')) { a.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(list(dir))); return; }
    const f = first === 'files' ? dir && inside(dir, rest.join('/')) : inside(built, [first, name, ...rest].filter(Boolean).join('/'));
    if (!f) { a.writeHead(404).end(); return; }
    a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(a);
  });
  s.listen(0, at, () => res({ url: `http://${at}:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } }));
});

/** Opens a page and says which graphics card draws it: a measurement on the software renderer means nothing. */
async function start(page, folders = {}) {
  const built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-page-')), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-'));
  await build(built, page);
  const server = await serve(built, folders);
  const browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: profile, protocolTimeout: 120000, args: ['--no-first-run', ...card(), '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--js-flags=--expose-gc'] });
  const stop = async () => { await browser.close().catch(() => {}); server.close(); for (const d of [profile, built]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  try {
    const p = await browser.newPage(), errors = [];
    p.on('console', m => { if (['error', 'warn'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); });
    p.on('pageerror', e => errors.push(`thrown: ${e.message}`));
    // Nothing outside: neither for the tests, nor for a scene that tries.
    await p.setRequestInterception(true);
    p.on('request', r => { const ok = r.url().startsWith(server.url) || /^(blob|data):/.test(r.url()); if (ok) void r.continue(); else { errors.push(`it asks the network for ${r.url()}`); void r.abort(); } });
    const go = async () => { await p.goto(server.url + page, { waitUntil: 'load' }); await p.waitForFunction('window.ready === true', { timeout: 30000 }); };
    await go();
    const gpu = await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info'); const n = g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'none'; g?.getExtension('WEBGL_lose_context')?.loseContext(); return n; });
    // A page in an endless loop answers nobody. Only the debugger still gets in: it says where the loop is, then ends it.
    const cdp = await p.createCDPSession();
    let paused = null;
    const scripts = new Map();
    cdp.on('Debugger.scriptParsed', e => scripts.set(e.scriptId, decodeURI(e.url)));
    cdp.on('Debugger.paused', e => { if (paused) paused(e); else cdp.send('Debugger.resume').catch(() => {}); });
    await cdp.send('Debugger.enable'); await cdp.send('Runtime.enable');
    /** Like page.evaluate, but gives { loop: words } when the page has not answered for `ms`. */
    const run = async (f, args = [], ms = 20000) => {
      let done = false;
      const work = p.evaluate(f, ...args).then(value => ({ value })).finally(() => { done = true; });
      const guard = (async () => {
        while (!done) {
          const late = Symbol(), r = await Promise.race([p.evaluate('1').catch(() => {}), new Promise(q => setTimeout(q, ms, late))]);
          if (done) break;
          if (r === late) {
            const e = await new Promise(q => { paused = q; cdp.send('Debugger.pause').catch(() => q(null)); setTimeout(q, 5000, null); });
            paused = null;
            const at = (e?.callFrames ?? []).map(c => ({ name: c.functionName, line: c.location.lineNumber + 1, file: scripts.get(c.location.scriptId) })).filter(c => c.file && !/^(https?|blob):/.test(c.file));
            void cdp.send('Runtime.terminateExecution').catch(() => {}); void cdp.send('Debugger.resume').catch(() => {});
            return { loop: `An endless loop: cut after ${ms / 1000} s${at.length ? `, in ${at[0].name || 'a function without a name'}${at[0].name ? '()' : ''} (${at[0].file}, line ${at[0].line})${at[1] ? `, called from ${at[1].file}, line ${at[1].line}` : ''}` : ''}. A while or a for never ends.` };
          }
          await new Promise(q => setTimeout(q, 250));
        }
        return new Promise(() => {});
      })();
      return Promise.race([work, guard]);
    };
    return { page: p, run, errors, gpu, soft: /swiftshader|software|basic render|llvmpipe|^none$/i.test(gpu), reload: go, stop, save: (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64')) };
  } catch (e) { await stop(); throw e; }
}
module.exports = { card, start, build, serve, chrome };
