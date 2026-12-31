// The help patch on slices in the real ArtLux Interactive, with a real mouse: F1 on Screen, Slices, then the page Mapping: Shape, Cut. Hidden, with a profile of its own.
//   node tests/interactive/slices-help.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-slices-help-'))), W = '.helpbox .map-page', SCREEN = 'artlux/screen@1';
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); } };
const step = async (name, f) => { try { await f(); } catch (e) { await shot('FAILED').catch(() => {}); e.message = `${name}: ${e.message}\n${a.errors.join('\n')}`; throw e; } done++; console.log(`ok  ${name}`); };
/** How bright the picture of the Wall is, at these places of it: 0 to 1 from the top left. */
const light = async l => {
  const clip = await a.page.evaluate(w => { const r = document.querySelector(`${w} .m-wall`)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 }; }, W); if (!clip) return null; const c = await a.page.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png', clip }); await c.detach();
  return a.page.evaluate(async (d, l) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const g = new OffscreenCanvas(i.width, i.height).getContext('2d'); g.drawImage(i, 0, 0); return l.map(([x, y]) => { const d = g.getImageData(Math.floor(x * i.width), Math.floor(y * i.height), 1, 1).data; return d[0] + d[1] + d[2]; }); }, data, l);
};
const box = sel => a.page.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [r.x, r.y, r.width, r.height].map(Math.round); }, sel);
const pull = async (sel, dx, dy) => { const [x, y, w, h] = await box(sel), m = a.page.mouse; await m.move(x + w / 2, y + h / 2); await m.down(); await m.move(x + w / 2 + dx, y + h / 2 + dy, { steps: 6 }); await m.up(); await wait(200); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  // The author's own project is open meanwhile, with an output of the same name as in the help: nothing done in the help may reach it.
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), dir = path.join(tmp, 'Mine'); fs.mkdirSync(dir);
  const mine = saveProject({ format: 1, name: 'Mine', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { wall: { use: 'artlux/screen@1', at: [0, 0], set: { Output: 'wall' } } }, wires: [] } });
  for (const [f, text] of Object.entries(mine)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  const files = () => Object.fromEntries(Object.keys(mine).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')])), first = files();
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.folder(null); await a.main.run('(electron.dialog.showMessageBox = async () => ({ response: 1 }), electron.dialog.showErrorBox = () => {}, true)');
  await step('from the help of Screen one goes to Slices', async () => {
    await a.titled(/Mine - /); await a.see('.rail .learn'); await a.lean(); await a.page.click('.rail .learn'); await a.see(`[data-help="${SCREEN}"]`); await a.page.evaluate(s => document.querySelector(s).click(), `[data-help="${SCREEN}"]`);
    await until('its help', async () => (await a.text('.help-head b')) === 'Help: Screen'); await a.page.evaluate(() => [...document.querySelectorAll('.helpbox button')].find(b => b.textContent.trim() === 'Slices' && !b.closest('[data-output]')).click()); await until('Slices', async () => (await a.text('.help-head b')) === 'Help: Slices');
  });
  await step('the film lies on three things, and between them it is dark', async () => {
    const on = [[0.17, 0.5], [0.48, 0.5], [0.85, 0.5]], off = [[0.02, 0.5], [0.33, 0.5], [0.62, 0.5], [0.99, 0.5], [0.38, 0.06], [0.06, 0.14]];
    await until('light on each of the three', async () => (await light(on))?.every(v => v > 60), 20000); assert.deepEqual((await light(off)).map(v => v > 12), off.map(() => false)); await shot('1-help');
    const was = await light([[0.1, 0.35], [0.5, 0.35], [0.85, 0.35], [0.1, 0.6], [0.5, 0.6], [0.85, 0.6]]); await until('it runs', async () => JSON.stringify(await light([[0.1, 0.35], [0.5, 0.35], [0.85, 0.35], [0.1, 0.6], [0.5, 0.6], [0.85, 0.6]])) !== JSON.stringify(was));
  });
  await step('the three slices are in its list', async () => {
    await a.see(`${W} .ixm`); await wait(600);
    const names = await a.page.evaluate(w => document.querySelector(`${w} .ixm`).innerText, W); for (const n of ['Round', 'Slanted', 'Bent']) assert.ok(names.includes(n), `${n} is not in the list: ${names.slice(0, 200)}`); await shot('2-map');
  });
  const tab = t => a.page.click(`${W} [role="tab"][aria-label="${t}"]`), slices = () => a.page.evaluate(w => [...document.querySelectorAll(`${w} .m-slice`)].map(e => e.getAttribute('d')), W);
  await step('Cut: an edge of a slice is pulled', async () => {
    await tab('Cut'); await a.see(`${W} .m-cutter`); await wait(300); const was = await slices(); assert.equal(was.length, 3); await shot('3-cut');
    await pull(`${W} [aria-label="Bottom edge"], ${W} [aria-label="Bottom right corner"]`, 0, -40); assert.notDeepEqual(await slices(), was); await shot('4-cut-done');
  });
  await step('Shape: a corner is pulled', async () => {
    await tab('Shape'); await wait(300); const c = `${W} [aria-label="Top left"]`; await a.see(c); const was = await box(c); await pull(c, 20, 25); assert.notDeepEqual(await box(c), was); await shot('5-shape');
  });
  await step('and the picture is so', async () => { await until('light', async () => (await light([[0.17, 0.5]]))?.[0] > 60); await wait(300); await shot('6-after'); assert.equal(await a.has('.helpbox .broken'), false); assert.deepEqual(a.errors, []); });
  await step('the own project did not notice: nothing to save, the same files', async () => { await wait(1500); assert.equal(await a.text('.saved'), 'Saved'); assert.deepEqual(files(), first); assert.match(await a.title(), /^[^*•]*Mine - /); });
  await a.close(); await a.end(); console.log(`${done} steps`);
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(async () => { await killAll?.(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
