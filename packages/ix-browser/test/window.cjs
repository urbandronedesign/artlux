// A page of this package in a hidden Electron window. `open(html, folder with more files)` from Node; Electron runs this file too, as its main. As packages/ix-draw/test/window.cjs.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

if (process.versions.electron && process.type === 'browser') {
  const { app, BrowserWindow } = require('electron'), [root, files, profile, page] = process.argv.slice(-4), http = require('node:http');
  app.setPath('userData', profile);
  for (const s of ['force_high_performance_gpu', 'disable-background-timer-throttling', 'disable-renderer-backgrounding', 'ignore-gpu-blocklist']) app.commandLine.appendSwitch(s);
  // Drawn by the processor, as the native engine with --software: the same renderer of Windows for both. IX_ANGLE=default: the real card, only to measure it.
  if (process.env.IX_ANGLE !== 'default') app.commandLine.appendSwitch('use-angle', process.env.IX_ANGLE || 'd3d11-warp');
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = '1';
  const say = m => process.send(m), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
  app.whenReady().then(() => {
    const server = http.createServer((q, a) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), dir = p.startsWith('/files/') ? files : root, f = path.resolve(dir, `.${p.replace(/^\/files/, '')}`); if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f)) return a.writeHead(404).end(); a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
    server.listen(0, '127.0.0.1', () => {
      const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, contextIsolation: false } });
      w.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') say({ log: `${e.level}: ${e.message}` }); });
      w.loadURL(`http://127.0.0.1:${server.address().port}/${page}`).then(() => say({ ready: true }), e => say({ fail: String(e) }));
      process.on('message', m => { w.webContents.executeJavaScript(m.code, true).then(value => say({ id: m.id, value }), e => say({ id: m.id, error: String(e?.stack ?? e) })); });
      process.on('disconnect', () => app.exit(0));
    });
  });
} else {
  const here = path.join(__dirname, 'page');
  exports.open = async (page, files) => {
    const built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-browser-page-')), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-browser-')), clean = () => { for (const d of [built, profile]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
    const { build } = await import('vite');
    await build({ root: here, configFile: false, logLevel: 'error', build: { outDir: built, emptyOutDir: true, target: 'esnext', minify: false, rollupOptions: { input: path.join(here, page) } } });
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const c = require('node:child_process').spawn(require('electron'), [__filename, built, files, profile, page], { env, stdio: ['ignore', 'ignore', process.env.IX_LOUD ? 'inherit' : 'ignore', 'ipc'], windowsHide: true }), errors = [], waits = new Map(); let id = 0, up, down;
    const ready = new Promise((ok, no) => { up = ok; down = no; }), closed = new Promise(q => c.on('exit', q));
    c.on('exit', () => { down(new Error('The window ended.')); for (const w of waits.values()) w.no(new Error('The window ended.')); });
    c.on('message', m => { if (m.log) errors.push(m.log); else if (m.ready) up(); else if (m.fail) down(new Error(m.fail)); else { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w?.no(new Error(m.error)); else w?.ok(m.value); } });
    const stop = async () => { if (c.connected) c.disconnect(); await Promise.race([closed, new Promise(q => setTimeout(q, 4000))]); if (c.exitCode === null) c.kill(); clean(); };
    const run = (f, ...args) => new Promise((ok, no) => { waits.set(++id, { ok, no }); c.send({ id, code: `(${f})(${args.map(a => JSON.stringify(a)).join()})` }); });
    try { await ready; } catch (e) { await stop(); throw new Error(`${e.message}\n${errors.join('\n')}`); }
    return { run, errors, stop };
  };
}
