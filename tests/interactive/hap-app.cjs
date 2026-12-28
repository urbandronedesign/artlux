// HAP films in the browser output, with the real reader (hap.node): node tests/interactive/hap-app.cjs [--no-build]
// The reader is a process of its own. It is ended from outside, and by a damaged film that it falls over: the windows stay, no black comes between, and only that film is left out.
// Needs ffmpeg, and ARTLUX_IX_ADDONS (or native/) with output-engine.node and hap.node. No window is shown, no lamp is lit.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { spawnSync } = require('node:child_process');
Object.assign(process.env, { ARTLUX_IX_OUTPUT: 'browser', ARTLUX_NVWARP_PRETEND: '1' }); if (process.env.IX_CARD !== '1') process.env.ARTLUX_IX_SOFTWARE = '1';
const { launch, killAll, until, build, tidy, root } = require('./app-driver.cjs'), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-hap-'))), dir = path.join(tmp, 'Piece'), assets = path.join(dir, 'assets');
let a = null; const ok = t => console.log(`ok  ${t}`), wait = ms => new Promise(r => setTimeout(r, ms)), NAME = 'ArtLux Interactive HAP films';
(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const screen = name => ({ kind: 'screen', name, width: 640, height: 360 }), film = (f, y, to) => ({ [f]: { use: 'artlux/video-file@1', at: [0, y], set: { File: `assets/${f}.mov` } }, [`${f}t`]: { use: 'artlux/timeline@1', at: [240, y], set: { Length: 10000, Loop: true } }, [to]: { use: 'artlux/screen@1', at: [500, y], set: { Output: to } } });
  const files = saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: screen('Wall'), side: screen('Side') } },
    root: { nodes: { ...film('a', 0, 'wall'), ...film('b', 400, 'side') }, wires: ['a', 'b'].flatMap(f => [{ from: [f, 'Film'], to: [`${f}t`, 'Film 1'] }, { from: [`${f}t`, 'Picture'], to: [f === 'a' ? 'wall' : 'side', 'Picture'] }]) } });
  for (const [f, text] of Object.entries(files)) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
  // One red, one blue; the green of both counts up with each image.
  fs.mkdirSync(assets, { recursive: true });
  for (const [f, r, b] of [['a', 200, 0], ['b', 0, 200]]) assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=black:s=640x360:r=60:d=10,format=gbrp,geq=r=${r}:g='mod(N*4,256)':b=${b}`, '-c:v', 'hap', path.join(assets, `${f}.mov`)], { windowsHide: true }).status, 0, 'ffmpeg writes HAP');
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Piece/); await a.see('.rail'); if (!await a.has('[data-output="wall"]')) await a.button('Outputs'); await a.see('[data-output="side"]');
  for (const o of ['wall', 'side']) { await a.see(`[data-output="${o}"]`); await a.page.evaluate(o => { [...document.querySelectorAll(`[data-output="${o}"] button`)].find(x => x.textContent.trim() === 'A window of its own' || x.ariaLabel === 'A window of its own').click(); }, o); await wait(400); }
  await until('the output is up', () => /\[browser-output\] up/.test(a.log()), 20000);
  const t = await until('the page of the outputs', async () => (await a.browser.targets()).find(t => t.url().startsWith('app://output/')), 10000), page = await t.asPage();
  // Each picture that is made for a window passes here: its middle point is written down.
  await page.evaluate(() => { window.seen = []; const g = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), f = OffscreenCanvas.prototype.transferToImageBitmap; OffscreenCanvas.prototype.transferToImageBitmap = function () { const b = f.call(this); g.drawImage(b, b.width >> 1, b.height >> 1, 1, 1, 0, 0, 1, 1); window.seen.push([performance.now(), ...g.getImageData(0, 0, 1, 1).data.slice(0, 3)]); return b; }; });
  const clear = () => page.evaluate(() => { window.seen = []; }), seen = () => page.evaluate(() => window.seen), of = (s, film) => s.filter(p => p[film === 'a' ? 1 : 3] > 100 && p[film === 'a' ? 3 : 1] < 60);
  const moves = async (films, what, ms = 8000) => { await clear(); const from = Date.now(); await until(what, async () => { const s = await seen(); return films.every(f => new Set(of(s, f).map(p => p[2])).size > 8); }, ms); return Date.now() - from; };
  /** New images a second of each film. Only with IX_RATE: it takes its time. */
  const rate = async () => { if (!process.env.IX_RATE) return null; await clear(); await wait(3000); const s = await seen(); return ['a', 'b'].map(f => { const x = of(s, f); return Math.round(x.filter((p, i) => i && p[2] !== x[i - 1][2]).length / 3); }); };
  await moves(['a', 'b'], 'both films are on their screens', 20000); ok('two HAP films play, each on its screen');
  const normal = await rate();
  const pid = () => a.main.run(`electron.app.getAppMetrics().filter(m => m.serviceName === '${NAME}' || m.name === '${NAME}').map(m => m.pid)`);
  const windows = () => a.main.run('electron.BrowserWindow.getAllWindows().map(w => `${w.id}:${w.webContents.id}:${w.webContents.getOSProcessId()}`).sort()'), ups = () => a.log().split('[browser-output] up').length - 1;
  const before = await windows();
  const endIt = async n => {
    const [was, ...rest] = await pid(); assert.ok(was && !rest.length, 'one reader'); await clear(); const from = Date.now(); process.kill(was);
    await until('another reader', async () => { const p = await pid(); return p.length === 1 && p[0] !== was; }); await wait(300);
    // All pictures since the end: none of them black.
    const since = await seen(); assert.deepEqual(since.filter(p => p[1] < 60 && p[3] < 60), [], 'no black picture');
    await moves(['a', 'b'], `both films go on after end ${n}`); return Date.now() - from;
  };
  const first = await endIt(1); assert.deepEqual(await windows(), before, 'the same page and windows'); assert.equal(ups(), 1); ok(`the reader is ended from outside: the same page and windows, no black picture, both films move again after ${(first / 1000).toFixed(1)} s`);
  const careful = await rate(); if (careful) console.log(`    new images a second, film a and b: ${normal} at first, ${careful} one at a time`);
  for (const n of [2, 3, 4]) await endIt(n);
  assert.doesNotMatch(a.log() + await a.page.evaluate(() => document.body.innerText), /ends the part of the app/); assert.deepEqual(await windows(), before); ok('ended four times from outside: no film is blamed, both play');
  if (careful) { await wait(7000); console.log(`    some seconds after: ${await rate()}`); }
  /* Its table of pieces says that it has a thousand entries: the app takes it for a film, and the reader of native/hap falls over it. */
  const bad = fs.readFileSync(path.join(assets, 'b.mov')); bad.writeUInt32BE(1000, bad.indexOf('stsc') + 8); fs.writeFileSync(path.join(assets, 'b.mov'), bad); const from = Date.now();
  await until('the film that ends the reader is named to the person', async () => /b\.mov[^\n]*ends the part of the app/.test(await a.page.evaluate(() => document.body.innerText)), 45000).catch(async e => { throw new Error(`${e.message}\n${await a.page.evaluate(() => document.body.innerText)}`); });
  const told = (await a.page.evaluate(() => document.body.innerText)).split('\n').find(l => /ends the part of the app/.test(l)); assert.doesNotMatch(told, /a\.mov|assets/, 'the name, not the path'); console.log(`    after ${((Date.now() - from) / 1000).toFixed(1)} s the app says: ${told}`);
  await moves(['a'], 'the other film goes on'); await clear(); await wait(3000); const s = await seen(); assert.equal(of(s, 'b').length, 0, 'b is left out'); assert.ok(new Set(of(s, 'a').map(p => p[2])).size > 20);
  const readers = await pid(); await wait(2000); assert.deepEqual(await pid(), readers, 'the reader stays'); assert.deepEqual(await windows(), before); assert.equal(ups(), 1); ok('only the film that ends the reader is left out; the other plays on, with the same page and windows');
  assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0); ok('no window was ever shown');
  await a.close(); assert.equal(await a.end(), 0); a = null;
})().catch(e => { console.error(`BAD ${e.message}`); if (a) console.error(a.errors, a.log().slice(-3000)); process.exitCode = 1; }).finally(async () => { await killAll(); tidy?.(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
