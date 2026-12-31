// Starts the real ArtLux Interactive for a test: hidden, with a profile and a project folder of its own, driven through CDP (the window) and the inspector of Node (the main process).
const fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process');
const puppeteer = require('puppeteer-core');
// Each walk has a build of its own, which goes with it: two at the same time must not build under each other. IX_OUT: a fixed one, that stays (for --no-build). IX_EXE: a packaged app in its place, with --no-build. Never `dist/interactive`: the app of the owner runs from it.
const root = path.join(__dirname, '../..'), out = process.env.IX_OUT ?? (process.argv.includes('--no-build') ? 'dist/interactive-test' : `dist/interactive-run-${process.pid}`), entry = path.join(root, out, 'main/index.js');
/** Drawn by the processor: the app of the owner may be open on the same card, and a driver that resets takes it along. IX_CARD=1: on the card, one test at a time over all agents. */
const CARD = process.env.IX_CARD === '1', SOFTWARE = process.platform === 'win32' ? ['--use-angle=d3d11-warp'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const wait = ms => new Promise(r => setTimeout(r, ms));

/** The Electron of this checkout, or the same version from the checkout beside it: npm does not always fetch the program itself. */
function electron() {
  const version = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version; } catch { return null; } };
  const mine = path.join(root, 'node_modules/electron'), want = version(mine), exe = d => path.join(d, 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  const beside = fs.readdirSync(path.join(root, '..')).filter(n => n.startsWith('artlux')).map(n => path.join(root, '..', n, 'node_modules/electron'));
  const found = [process.env.ELECTRON_EXEC_PATH, ...[mine, ...beside].filter(d => version(d) === want).map(exe)].find(p => p && fs.existsSync(p));
  if (!found) throw new Error(`Electron ${want} is not here: node node_modules/electron/install.js`);
  return found;
}
/** Beside the real one, never over it: the app may be open on this PC. */
function build() {
  if (path.resolve(root, out) === path.resolve(root, 'dist/interactive')) throw new Error('not into the build that is in use');
  const r = spawnSync(process.execPath, [path.join(root, 'node_modules/electron-vite/bin/electron-vite.js'), 'build', '-c', 'electron.vite.interactive.config.ts', '-l', 'warn'], { cwd: root, encoding: 'utf8', env: { ...process.env, ARTLUX_IX_OUT: out } });
  if (r.status !== 0) throw new Error(`the app does not build\n${r.stdout}${r.stderr}`);
}
const until = async (what, f, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`it never happens: ${what}`); await wait(40); } };

/** Code in the main process, with `electron` at hand: menus and folder dialogs are there. */
async function inspector(url) {
  const ws = new WebSocket(url), open = new Map();
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('no inspector')); });
  let n = 0;
  ws.onmessage = m => { const d = JSON.parse(m.data); open.get(d.id)?.(d); open.delete(d.id); };
  ws.onclose = () => { for (const f of open.values()) f({ error: { message: 'the app has ended' } }); };
  return { close: () => ws.close(), run: async code => {
    const id = ++n, d = await new Promise(res => { open.set(id, res); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(() => { const electron = process.mainModule.require('electron'); return (${code}); })()`, returnByValue: true } })); });
    if (d.error || d.result.exceptionDetails) throw new Error(`main: ${d.error?.message ?? d.result.exceptionDetails.exception?.description}`);
    return d.result.result.value;
  } };
}

const alive = new Set();
/** `raw`: only the process, for a second instance that must end by itself. */
async function launch(userData, args = [], raw = false) {
  const env = { ...process.env, ARTLUX_IX_HIDDEN: '1', ARTLUX_IX_NODE: process.execPath };
  // Set in a terminal of VS Code, it would make Electron a plain Node.
  delete env.ELECTRON_RUN_AS_NODE; delete env.ELECTRON_RENDERER_URL;
  // Left over in a shell, it would let a test app hear the real machines of the network and connect to one by itself. A walk with farms of its own gives a port.
  if (env.ARTLUX_IX_EARS === 'network') delete env.ARTLUX_IX_EARS;
  const child = spawn(process.env.IX_EXE ?? electron(), ['--inspect=127.0.0.1:0', ...process.env.IX_EXE ? [] : [entry], `--user-data-dir=${userData}`, '--remote-debugging-port=0', ...CARD ? [] : SOFTWARE, ...args], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  alive.add(child);
  let log = '';
  child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const ended = new Promise(res => child.on('exit', code => { alive.delete(child); res(code); }));
  if (raw) return { child, ended, log: () => log };
  const line = re => until(`${re} in:\n${log}`, () => re.exec(log)?.[1] ?? (child.exitCode !== null ? (() => { throw new Error(`the app ended: ${child.exitCode}\n${log}`); })() : null), 15000);
  const main = await inspector(await line(/Debugger listening on (ws:\S+)/)), browser = await puppeteer.connect({ browserWSEndpoint: await line(/DevTools listening on (ws:\S+)/), defaultViewport: null });
  const page = await until('the window', async () => (await browser.pages()).find(p => p.url().includes('index.html'))), errors = [];
  /** The window closes: the app has let go of the project, and its page may still ask for a picture of it. */ let leaving = false;
  page.on('console', m => { if (m.type() !== 'error') return; const load = /Failed to load resource/.test(m.text()), url = m.location()?.url ?? ''; if (load && leaving && url.startsWith('app://project/')) return; errors.push(load ? `${m.text()} ${url}` : m.text()); }); page.on('pageerror', e => errors.push(`thrown: ${e.message}`));
  const visible = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
  let cdp = null;
  const me = {
    child, main, browser, page, errors, ended, log: () => log, until,
    pid: child.pid,
    has: visible, see: sel => until(sel, () => visible(sel)),
    text: sel => page.evaluate(s => document.querySelector(s)?.textContent ?? null, sel),
    /** Of the app, also while the table has its window in the room. */
    title: () => main.run('electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).getTitle()'),
    titled: (re, ms) => until(`the title ${re}`, async () => re.test(await me.title()), ms),
    menu: id => main.run(`electron.Menu.getApplicationMenu().getMenuItemById('${id}').click()`),
    enabled: id => main.run(`electron.Menu.getApplicationMenu().getMenuItemById('${id}').enabled`),
    /** What the author will choose in the next folder dialogs. null: they give up. */
    folder: p => main.run(`(electron.dialog.showOpenDialog = async () => (${p === null} ? { canceled: true, filePaths: [] } : { canceled: false, filePaths: [${JSON.stringify(p)}] }), electron.dialog.showSaveDialog = async () => (${p === null} ? { canceled: true } : { canceled: false, filePath: ${JSON.stringify(p)} }), true)`),
    button: async text => { const h = await until(`the button "${text}"`, () => page.evaluateHandle(t => { const all = document.querySelector('dialog[open]') ?? document; return [...all.querySelectorAll('button')].find(b => b.textContent.trim() === t && b.getClientRects().length) ?? null; }, text).then(x => x.asElement())); await h.click(); },
    /** Without the Library: it stands open in a project nobody has looked at, and takes the place of the canvas. */
    lean: async () => { await until('the canvas', () => visible('.rail')); await wait(100); if (await visible('.lib')) { await page.click('.lib header .x'); await until('no Library', async () => !(await visible('.lib'))); /* The view follows a moment later. */ await wait(300); } },
    /** Zoomed out, or outside the view, the values of a node are hidden and nothing writes them. So all is shown, and the wheel is turned over the node, as one does to read it. */
    near: async n => {
      const sel = `.cv .n[data-n="${n}"]`, there = () => page.evaluate(s => { const e = document.querySelector(s); if (!e) return true; if (document.querySelector('.cv.less')) return false; const r = e.getBoundingClientRect(), v = document.querySelector('.cv').getBoundingClientRect(); return r.left >= v.left && r.right <= v.right && r.top >= v.top && r.bottom <= v.bottom; }, sel);
      if (await there()) return; await me.button('Fit'); await wait(150);
      for (let i = 0; i < 20 && await me.has('.cv.less'); i++) { await page.mouse.move(...await me.center(`${sel} > .h`)); await page.mouse.wheel({ deltaY: -120 }); await wait(60); }
    },
    center: sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel),
    drag: async (sel, dx, dy) => {
      const node = sel.includes('data-n'); if (node && await visible('.lib')) await me.lean();
      // A node beside what one sees, or under a panel: all of them in sight first.
      if (node && await page.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return !e.closest('[data-n]').contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }, sel)) await me.button('Fit');
      let was = ''; await until(`${sel} stands still`, async () => { const now = String(await me.center(sel)), is = now === was; was = now; await wait(100); return is; }); const [x, y] = await me.center(sel), m = page.mouse; await m.move(x, y); await m.down(); await m.move(x + dx / 2, y + dy / 2, { steps: 4 }); await m.move(x + dx, y + dy, { steps: 4 }); await m.up(); },
    close: () => { leaving = true; return main.run('void electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).close()'); },
    /** As a power cut: nothing is told to anybody. */
    kill: async () => { child.kill('SIGKILL'); await ended; },
    // Node waits for its inspector before it ends. What the app itself does gets 8 s, up to its last step ("[end] window").
    // After it Windows takes the process down: with every core busy that needs 20 s and more, for an empty Electron app as well, and for one that is killed.
    end: async () => {
      const t = Date.now(), gone = ended.then(() => { me.took = Date.now() - t; });
      main.close();
      const by = async (p, ms, what) => { let k; try { return await Promise.race([p, new Promise((_, no) => { k = setTimeout(() => no(new Error(`${what}\n${log}`)), ms); })]); } finally { clearTimeout(k); } };
      await by(Promise.race([gone, (async () => { while (!/\[end\] window/.test(log) && child.exitCode === null) await wait(20); })()]), 8000, 'the app does not end');
      const r = await by(ended, 60000, 'Windows does not end the app');
      if (process.env.IX_END_LOG) console.log(`    ended after ${me.took ?? Date.now() - t} ms: ${[...log.matchAll(/\[end\] (.*)/g)].map(m => m[1].trim()).join(', ')}`);
      return r;
    },
    /** Not `page.screenshot`: it brings the window to the front first. */
    shot: async file => { if (!file) return; const { data } = await (cdp ??= await page.createCDPSession()).send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(data, 'base64')); },
  };
  return me;
}
/** What the page of the table shows, in its frame: here in `page`, that may be the window of the table in the room. Nobody clicks in there: a finger comes down on the glass, and the page decides whose it is. */
const glass = page => {
  const inside = async (f, v) => { const x = page.frames().find(f => f.url() === 'app://table/' && !f.detached); try { return x ? await x.evaluate(f, v) : null; } catch { return null; } };
  const first = (sel = '.button') => inside(s => { const b = [...document.querySelectorAll(`.ixp-puckpage ${s}`)].find(b => b.getClientRects().length), r = b?.getBoundingClientRect(); return b ? { text: b.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
  return { inside, button: async () => (await first())?.text ?? null, there: () => until('a button on the page of a puck', () => first()),
    /** The first button, or what `sel` names on the page of the puck. */
    press: async sel => {
      const b = await until(`the button ${sel ?? ''}`, () => first(sel)), [x, y, k] = await page.evaluate(() => { const f = document.querySelector('iframe'); if (!f) return [0, 0, 1]; const r = f.getBoundingClientRect(); return [r.x, r.y, r.width / f.offsetWidth]; });
      await page.mouse.move(x + b.x * k, y + b.y * k); await page.mouse.down(); await wait(100); await page.mouse.up();
    } };
};
/** Only what this test started, by pid. */
const killAll = async () => { for (const c of [...alive]) { if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { windowsHide: true }); else c.kill('SIGKILL'); } await wait(100); /* Given by IX_OUT it belongs to the walk that started this one, and others still play from it. */ if (!process.env.IX_OUT && /interactive-run-\d+$/.test(out)) fs.rmSync(path.join(root, out), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
module.exports = { glass, build, launch, killAll, until, wait, root, out };
