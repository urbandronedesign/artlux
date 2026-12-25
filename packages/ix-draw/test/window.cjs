// A page of this package in a hidden Electron window, on the real graphics card. `require('./window.cjs').open(page)` from Node; Electron runs this file too, as its main.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

if (process.versions.electron && process.type === 'browser') {
  const { app, BrowserWindow } = require('electron'), [root, profile, page] = process.argv.slice(-3), http = require('node:http');
  app.setPath('userData', profile);
  for (const s of ['force_high_performance_gpu', 'disable-background-timer-throttling', 'disable-renderer-backgrounding', 'ignore-gpu-blocklist']) app.commandLine.appendSwitch(s);
  // Drawn by the processor, so a shader that hangs stops nothing else on this PC. IX_ANGLE=default: the real card, only to measure it.
  if (process.env.IX_ANGLE !== 'default') app.commandLine.appendSwitch('use-angle', process.env.IX_ANGLE || 'd3d11-warp');
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = '1'; app.commandLine.appendSwitch('js-flags', '--expose-gc'); app.commandLine.appendSwitch('enable-precise-memory-info');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }, say = m => process.send(m);
  app.whenReady().then(() => {
    const server = http.createServer((q, a) => { const f = path.resolve(root, `.${decodeURIComponent(new URL(q.url, 'http://x').pathname)}`); if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f)) return a.writeHead(404).end(); a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
    server.listen(0, '127.0.0.1', () => {
      const w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { backgroundThrottling: false, contextIsolation: false } }), url = `http://127.0.0.1:${server.address().port}/`;
      w.webContents.session.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !(d.url.startsWith(url) || /^(blob|data|devtools):/.test(d.url)) }));
      w.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') say({ log: `${e.level}: ${e.message}` }); });
      w.webContents.on('render-process-gone', (_, d) => say({ log: `error: the page is gone (${d.reason})` }));
      w.loadURL(url + page).then(() => say({ ready: true }), e => say({ fail: String(e) }));
      process.on('message', m => { w.webContents.executeJavaScript(m.code, true).then(value => say({ id: m.id, value }), e => say({ id: m.id, error: String(e?.stack ?? e) })); });
      process.on('disconnect', () => app.exit(0));
    });
  });
} else {
  const here = path.join(__dirname, 'page');
  exports.open = async page => {
    const built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-draw-page-')), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-draw-'));
    const clean = () => { for (const d of [built, profile]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
    const { build } = await import('vite');
    try { await build({ root: here, configFile: false, logLevel: 'error', css: { postcss: { plugins: [] } }, build: { outDir: built, emptyOutDir: true, target: 'esnext', minify: false, chunkSizeWarningLimit: 9999, rollupOptions: { input: path.join(here, page) } } }); } catch (e) { clean(); throw e; }
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const c = require('node:child_process').spawn(require('electron'), [__filename, built, profile, page], { env, stdio: ['ignore', 'ignore', process.env.IX_LOUD ? 'inherit' : 'ignore', 'ipc'], windowsHide: true }), errors = [], waits = new Map();
    let id = 0, up, down; const ready = new Promise((ok, no) => { up = ok; down = no; }), closed = new Promise(q => c.on('exit', q));
    c.on('exit', () => { down(new Error('The window ended.')); for (const w of waits.values()) w.no(new Error('The window ended.')); });
    c.on('message', m => { if (m.log) errors.push(m.log); else if (m.ready) up(); else if (m.fail) down(new Error(m.fail)); else { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w?.no(new Error(m.error)); else w?.ok(m.value); } });
    const stop = async () => { if (c.connected) c.disconnect(); await Promise.race([closed, new Promise(q => setTimeout(q, 4000))]); if (c.exitCode === null) c.kill(); clean(); };
    /** Runs a function (or a text) in the page. */
    const run = (f, ...args) => new Promise((ok, no) => { waits.set(++id, { ok, no }); c.send({ id, code: typeof f === 'string' ? f : `(${f})(...${JSON.stringify(args)})` }); });
    try { await ready; await run('window.ready'); } catch (e) { await stop(); throw new Error(`${e.message}\n${errors.join('\n')}`); }
    return { run, errors, stop, save: (file, url) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); } };
  };
}
