// The packaged app, hidden: it starts, draws a moving picture and ends; and what lies beside it can be loaded. build.yml runs this on the three systems.
// node tests/interactive/smoke.cjs [release folder] (ARTLUX_IX_RELEASE, else release/interactive).
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '../..'), release = path.resolve(root, process.argv[2] ?? process.env.ARTLUX_IX_RELEASE ?? 'release/interactive'), WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const mac = MAC && fs.existsSync(release) ? fs.readdirSync(release).filter(d => /^mac/.test(d)).map(d => path.join(release, d, 'ArtLux Interactive.app/Contents')).find(d => fs.existsSync(d)) : null;
const exe = WIN ? path.join(release, 'win-unpacked/ArtLux Interactive.exe') : mac ? path.join(mac, 'MacOS/ArtLux Interactive') : path.join(release, 'linux-unpacked/artlux-interactive'), resources = mac ? path.join(mac, 'Resources') : path.join(path.dirname(exe), 'resources');
if (!fs.existsSync(exe)) { console.error(`no packaged app: ${exe}`); process.exit(1); }
process.env.IX_EXE = exe; process.env.ARTLUX_IX_SOFTWARE = '1';
const { launch, killAll, until } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-smoke-'))), dir = path.join(tmp, 'Piece');
let a = null;
const ok = text => console.log(`ok  ${text}`);

/** Is it there, does it answer, and how long does a new 3D context take in it? */
const pageOfOutputs = async () => {
  const p = await (await a.browser.targets()).find(t => t.url().startsWith('app://output'))?.asPage(); if (!p) return 'the page of the outputs is not there';
  const late = new Promise(r => setTimeout(r, 15000, 'no answer within 15 s'));
  return `the page of the outputs: ${await Promise.race([late, p.evaluate(() => `${document.readyState}, ${performance.now() | 0} ms old, ${document.scripts.length} script(s)`)])}; a new context: ${await Promise.race([late, p.evaluate(() => { const t = performance.now(), g = new OffscreenCanvas(16, 16).getContext('webgl2'); return `${g ? 'yes' : 'none'} after ${performance.now() - t | 0} ms`; })])}`;
};

(async () => {
  const has = f => fs.existsSync(path.join(resources, f));
  for (const f of ['app.asar', 'THIRD-PARTY.txt', ...WIN ? ['engine/artlux-engine.exe', 'engine/dxcompiler.dll', 'engine/dxil.dll', 'feeds/ndi.node', 'feeds/spout-preview.node', ...process.env.ARTLUX_RELEASE_DLSS === '1' ? ['engine/nvngx_dlss.dll', 'engine/nvngx_dlssd.dll', 'engine/NVIDIA-DLSS-LICENSE.txt'] : []] : ['addons/output-engine.node', 'addons/hap.node'], ...MAC ? ['feeds/ndi.node', 'feeds/libndi.dylib', 'LICENSES.chromium.html'] : []]) assert.ok(has(f), `not in the package: ${f}`);
  ok('everything is in the package');
  // Only loaded, each in a process of its own: nothing is sent, and nothing is searched for in the network.
  // The addon for NDI needs the runtime, which the installer brings; on a runner the SDK has the same library.
  const ndi = WIN && [process.env.NDI_RUNTIME_DIR_V6, process.env.NDI_SDK_DIR && path.join(process.env.NDI_SDK_DIR, 'Bin/x64')].find(d => d && fs.existsSync(path.join(d, 'Processing.NDI.Lib.x64.dll')));
  for (const f of ['feeds', 'addons'].filter(has).flatMap(d => fs.readdirSync(path.join(resources, d)).filter(f => f.endsWith('.node')).map(f => `${d}/${f}`))) {
    if (WIN && !ndi && f.endsWith('/ndi.node')) { console.log(`--  ${f}: not tested, no NDI runtime here`); continue; }
    const r = spawnSync(process.execPath, ['-e', 'console.log(Object.keys(require(process.argv[1])).length)', path.join(resources, f)], { encoding: 'utf8', windowsHide: true, timeout: 60000, env: { ...process.env, ...ndi && { PATH: `${ndi};${process.env.PATH}` } } });
    assert.ok(r.status === 0 && Number(r.stdout) > 0, `${f} does not load: ${r.stderr || r.error || r.signal}`); ok(`${f} loads`);
  }
  if (WIN) { const r = spawnSync(path.join(resources, 'engine/artlux-engine.exe'), ['--info'], { encoding: 'utf8', windowsHide: true, timeout: 60000, env: { ...process.env, ARTLUX_NVWARP_PRETEND: '1' } }); assert.equal(r.status, 0, `the native engine does not start: ${r.stdout}${r.stderr}${r.error ?? ''}`); ok('the native engine starts and says what it finds'); }

  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), { STARTERS } = await import(pathToFileURL(path.join(root, 'packages/ix-contracts/src/three.ts')));
  const files = saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } },
    root: { nodes: { box: { use: 'artlux/three@1', at: [0, 0], set: { Space: '3D', Code: STARTERS['3D'].code, Pins: STARTERS['3D'].pins, Width: 640, Height: 360 } }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } } }, wires: [{ from: ['box', 'Picture'], to: ['wall', 'Picture'] }] } });
  for (const [f, text] of Object.entries(files)) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
  a = await launch(path.join(tmp, 'profile'), [dir]); /* The very first start on a slow PC. */ await a.titled(/Piece/, 60000); ok('the app starts and opens a project');
  assert.equal(await a.main.run('electron.app.isPackaged'), true);
  console.log(`    drawn by: ${await a.page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), i = g?.getExtension('WEBGL_debug_renderer_info'); return i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'no WebGL 2'; })}`);
  await a.see('.rail'); await a.button('Outputs'); await a.see('[data-output="wall"] canvas.preview');
  // Blue is only the box: a black or empty picture has none. A runner draws slowly, so there is time.
  const blue = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(160, 90).getContext('2d'); g.drawImage(c, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data; let n = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 60 && d[i + 2] > d[i] * 1.5) { n++; y += (i >> 2) / 160; } return { n, y: n ? y / n : 0 }; });
  const one = await until('a picture on the wall', async () => { const b = await blue(); return b && b.n > 100 && b; }, 60000); ok('a 3D picture is drawn');
  await until('the picture moves', async () => { const b = await blue(); return b && b.n > 100 && (Math.abs(b.y - one.y) > 1.5 || Math.abs(b.n - one.n) > 40); }, 60000); ok('and it moves');
  assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0);
  if (!WIN || process.env.ARTLUX_IX_OUTPUT === 'browser') {
    // Only an output that is open starts it. Hidden, its window is never shown.
    await a.page.evaluate(() => [...document.querySelectorAll('[data-output="wall"] button')].find(b => [b.textContent.trim(), b.ariaLabel].includes('A window of its own')).click());
    // The runner of a Mac draws with a slower processor renderer than Linux: its first picture alone takes 5 to 8 s. Should no word come, this says what the page is doing.
    const from = Date.now(), said = await until('a word from the output of the browser', () => /\[browser-output\] (up|refused).*/.exec(a.log())?.[0], 150000).catch(async e => { console.error(await pageOfOutputs().catch(x => `the page of the outputs: ${x.message}`)); throw e; });
    console.log(`    after ${((Date.now() - from) / 1000).toFixed(1)} s`);
    assert.match(said, /\] up/); ok(said);
    assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0);
  }
  assert.deepEqual(a.errors, []);
  await a.close(); assert.equal(await a.end(), 0); a = null; ok('it ends by itself, without a fault');
})().catch(e => { console.error(`BAD ${e.message}`); if (a) console.error(a.errors, a.log()); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
