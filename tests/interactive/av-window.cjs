// A page of the tests of sound, camera and microphone, in a hidden Electron window. `require('./av-window.cjs').open()` from Node; Electron runs this file too, as its main.
// It can never reach a real device: the switches for Chromium's made-up ones are set here, before anything else, and without them no page gets a permission. Nothing goes to the speakers either.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

if (process.versions.electron && process.type === 'browser') {
  const { app, BrowserWindow, session } = require('electron'), http = require('node:http'), { root, profile, y4m, wav, devices = '', ask = false, films = null } = JSON.parse(process.argv.at(-1));
  app.setPath('userData', profile);
  app.commandLine.appendSwitch('mute-audio'); if (!ask) app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); app.commandLine.appendSwitch('use-fake-device-for-media-stream', devices);
  if (y4m) app.commandLine.appendSwitch('use-file-for-fake-video-capture', y4m); if (wav) app.commandLine.appendSwitch('use-file-for-fake-audio-capture', wav);
  for (const s of ['disable-background-timer-throttling', 'disable-renderer-backgrounding']) app.commandLine.appendSwitch(s); app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('js-flags', '--expose-gc');
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = '1'; const safe = () => app.commandLine.hasSwitch('use-fake-device-for-media-stream'), say = m => process.send(m); let refuse = false;
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac' };
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_w, p, ok) => ok(safe() && !refuse && p === 'media')); session.defaultSession.setPermissionCheckHandler(() => safe());
    // The sound of films as the app reads it, by its own code.
    const film = films && require(path.join(root, 'film-sound.cjs')).createFilmSound();
    const server = http.createServer((q, a) => { const u = new URL(q.url, 'http://x'); if (film && u.pathname.startsWith('/film/')) { const p = path.join(films, path.basename(u.pathname)), g = k => Number(u.searchParams.get(k)); (u.searchParams.has('to') ? film.read(p, g('from'), g('to')) : film.look(p)).catch(() => null).then(r => a.end(JSON.stringify(r, (_, v) => (v instanceof Uint8Array ? { b64: Buffer.from(v).toString('base64') } : v)))); return; } const f = path.resolve(root, `.${decodeURIComponent(new URL(q.url, 'http://x').pathname)}`); if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f)) return a.writeHead(404).end(); const b = fs.readFileSync(f), r = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), from = r ? Number(r[1]) : 0, to = r && r[2] ? Number(r[2]) : b.length - 1; a.writeHead(r ? 206 : 200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(r && { 'content-range': `bytes ${from}-${to}/${b.length}` }) }); a.end(b.subarray(from, to + 1)); });
    server.listen(0, '127.0.0.1', () => {
      const w = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false, contextIsolation: false, autoplayPolicy: 'no-user-gesture-required', offscreen: true } }), url = `http://127.0.0.1:${server.address().port}/`;
      w.webContents.session.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !(d.url.startsWith(url) || /^(blob|data|devtools):/.test(d.url)) }));
      w.webContents.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') say({ log: `${e.level}: ${e.message}` }); });
      w.webContents.on('render-process-gone', (_, d) => say({ log: `error: the page is gone (${d.reason})` }));
      w.loadURL(`${url}index.html`).then(() => say({ ready: true }), e => say({ fail: String(e) }));
      process.on('message', m => { if (m.refuse !== undefined) { refuse = m.refuse; return; } w.webContents.executeJavaScript(m.code, true).then(value => say({ id: m.id, value }), e => say({ id: m.id, error: String(e?.stack ?? e) })); });
      process.on('disconnect', () => app.exit(0));
    });
  });
} else {
  /** `y4m`, `wav`: what the made-up camera shows and the made-up microphone hears. `devices`: such as `device-count=2`. `films`: a folder whose films the page may hear. `ask`: our own door is asked, as in the app; otherwise Chromium says yes by itself. */
  exports.open = async (o = {}) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-av-page-')), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-av-')), clean = () => { for (const d of [root, profile]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
    const { build } = await import('vite');
    try { await build({ root: path.join(__dirname, 'av-page'), publicDir: path.join(__dirname, 'sounds'), configFile: false, logLevel: 'error', build: { outDir: root, emptyOutDir: true, target: 'esnext', minify: false, chunkSizeWarningLimit: 9999 } }); if (o.films) await require('esbuild').build({ entryPoints: [path.join(__dirname, '../../src/interactive/main/film-sound.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: path.join(root, 'film-sound.cjs'), logLevel: 'error' }); } catch (e) { clean(); throw e; }
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const c = require('node:child_process').spawn(require('electron'), [__filename, JSON.stringify({ root, profile, ...o })], { env, stdio: ['ignore', 'ignore', process.env.IX_LOUD ? 'inherit' : 'ignore', 'ipc'], windowsHide: true }), errors = [], waits = new Map();
    let id = 0, up, down; const ready = new Promise((ok, no) => { up = ok; down = no; }), closed = new Promise(q => c.on('exit', q));
    c.on('exit', () => { down(new Error('The window ended.')); for (const w of waits.values()) w.no(new Error('The window ended.')); });
    c.on('message', m => { if (m.log) errors.push(m.log); else if (m.ready) up(); else if (m.fail) down(new Error(m.fail)); else { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w?.no(new Error(m.error)); else w?.ok(m.value); } });
    const stop = async () => { if (c.connected) c.disconnect(); await Promise.race([closed, new Promise(q => setTimeout(q, 4000))]); if (c.exitCode === null) c.kill(); clean(); };
    const run = (f, ...args) => new Promise((ok, no) => { waits.set(++id, { ok, no }); c.send({ id, code: typeof f === 'string' ? f : `(${f})(...${JSON.stringify(args)})` }); });
    try { await ready; await run('window.ready'); } catch (e) { await stop(); throw new Error(`${e.message}\n${errors.join('\n')}`); }
    return { run, errors, stop, refuse: on => c.send({ refuse: on }) };
  };
}
