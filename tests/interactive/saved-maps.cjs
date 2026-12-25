// Mappings that are kept by name, in the real app, hidden: saved, changed since, used, on another screen, gone wires, undone, renamed, exported, imported into another project, damaged. node tests/interactive/saved-maps.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-saved-maps-'))), at = (...p) => path.join(tmp, ...p);
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const screen = (name, more) => ({ kind: 'screen', name, width: 1920, height: 1080, ...more }), whole = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { openProject, saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), { buildMpcdi } = await import(pathToFileURL(path.join(root, 'src/main/mpcdi.ts')));
  const make = (dir, outputs) => { fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/waves.mp4'), path.join(dir, 'assets/waves.mp4'));
    const nodes = { film: { use: 'artlux/timeline@1', at: [0, 0], set: { Loop: true, Length: 8000 }, in: { 'Film 1': { value: 'assets/waves.mp4' } } } }, wires = []; Object.keys(outputs).forEach((id, i) => { nodes[`on-${id}`] = { use: 'artlux/screen@1', at: [400, i * 200], set: { Output: id } }; wires.push({ from: ['film', 'Picture'], to: [`on-${id}`, 'Picture'] }); });
    for (const [f, t] of Object.entries(saveProject({ format: 1, name: path.basename(dir), blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs }, root: { nodes, wires } }))) fs.writeFileSync(path.join(dir, f), t); return dir; };
  const one = make(at('Piece'), { wall: screen('Wall'), side: screen('Side', { calibrated: { file: 'assets/calibration/North.mpcdi', region: 'P1' } }) }), two = make(at('Other'), { a: screen('WALL'), b: screen('Back') });
  { const w = 64, h = 36, xyz = Float32Array.from({ length: w * h * 3 }, (_, i) => { const p = Math.floor(i / 3); return [(p % w + 0.5) / w, (Math.floor(p / w) + 0.5) / h, 0][i % 3]; }); fs.mkdirSync(path.join(one, 'assets/calibration')); fs.writeFileSync(path.join(one, 'assets/calibration/North.mpcdi'), buildMpcdi([{ id: 'P1', projW: 1920, projH: 1080, geo: { w, h, xyz, kind: 'uv' }, alpha: { w: 16, h: 9, data: new Uint8Array(144).fill(255) } }])); }
  let dir = one;
  const word = () => a.text('.saved'), texts = () => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => /^(\w+|(blocks|pucks|mappings)\/[^/]+)\.json$/.test(f)).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  const doc = async () => { if (await word() !== 'Saved') { await a.button('Save'); await until('saved', async () => await word() === 'Saved'); } const r = openProject(texts()); assert.ok(r.ok, r.reason); return r.project; };
  const M = () => a.page.mouse, K = () => a.page.keyboard, dialog = () => a.text('.saved-maps'), closed = () => until('no dialog', async () => !await a.has('.saved-maps')), kept = async () => (await a.text('.kept')).replace(/^Saved mapping(?=[A-Z])/, ''), note = () => a.page.evaluate(() => [...document.querySelectorAll('.says, .ixc [role=status], .ixc [role=alert]')].map(e => e.textContent).join(' | '));
  const pull = async (i, dx, dy) => { const c = await a.center(`.m-wall .m-pt:nth-of-type(${i})`); await M().move(...c); await M().down(); await M().move(c[0] + dx, c[1] + dy, { steps: 4 }); await M().up(); await wait(100); };
  const row = async id => { await a.page.click(`.saved-maps [data-mapping="${id}"]`); await wait(50); }, open = async () => { await a.page.click('.kept button'); await a.see('.saved-maps'); await wait(80); }, undo = async (n = 1) => { for (let i = 0; i < n; i++) { await a.menu('undo'); await wait(80); } };
  const start = async (d, size = [1440, 900]) => { dir = d; a = await launch(at('profile'), [d]); await a.titled(new RegExp(`${path.basename(d)} - `)); await a.main.run(`void electron.BrowserWindow.getAllWindows()[0].setContentSize(${size})`); await a.see('.rail'); await a.lean(); await wait(400); /* The page that was open last is open again. */ if (!await a.has('.map-page')) await a.button('Mapping'); await a.see('.map-page .ixm'); await wait(500); };
  const end = async () => { await a.main.run('(electron.dialog.showMessageBox=async()=>({response:1}),true)'); await a.close().catch(() => {}); await Promise.race([a.end().catch(() => {}), wait(4000)]); assert.deepEqual(a.errors, []); };
  const pick = async name => { await a.page.evaluate(n => { const b = [...document.querySelectorAll('.m-screen')].find(x => x.title === n); b.click(); }, name); await wait(150); };

  const before = (dir = one, texts());
  await start(one);
  await step('the page says where one can save; looked at, nothing is changed', async () => {
    assert.equal(await kept(), 'Save mapping…'); await pick('Wall'); await shot('1-page'); await a.button('Save mapping…'); await a.see('.saved-maps input'); await shot('2-save'); await K().press('Escape'); await closed(); assert.equal(await word(), 'Saved'); assert.deepEqual(texts(), before);
  });
  let museum;
  await step('saved with a name: a file in the folder of the project, and the page says which one it is', async () => {
    await a.button('Split…'); await a.button('Split into 2'); await pull(1, 30, 40); const was = (await doc()).room.outputs;
    await a.button('Save mapping…'); await a.see('.saved-maps input'); await K().type('Museum'); await K().press('Enter'); await closed(); assert.equal(await kept(), 'Museum'); assert.equal(await word(), 'Not saved'); await shot('3-saved');
    const p = await doc(); museum = p.mappings.museum; assert.deepEqual(p.room.outputs, was); assert.deepEqual(Object.values(museum.screens).map(s => s.name).sort(), ['Side', 'Wall']); assert.equal(museum.screens.wall.pieces.length, 2); assert.equal(museum.screens.side.calibrated.region, 'P1'); assert.ok(Math.abs(Date.parse(museum.at) - Date.now()) < 60000); assert.deepEqual(p.room.mapped, { id: 'museum', on: { wall: 'wall', side: 'side' } });
  });
  await step('changed since, and one step back is as it was; another one beside it', async () => {
    await pull(3, -40, -30); await until('it says so', async () => /changed since/.test(await kept())); await undo(); assert.equal(await kept(), 'Museum'); await a.menu('redo'); await wait(80); await shot('4-changed');
    await open(); assert.match(await dialog(), /MuseumChanged since/); await shot('5-list'); await a.button('Save mapping…'); await K().type('museum '); assert.match(await dialog(), /There is already "Museum"/); await a.page.click('.saved-maps input', { count: 3 }); await K().type('Studio'); await K().press('Enter'); await closed(); assert.equal(await kept(), 'Studio');
    assert.deepEqual(Object.keys((await doc()).mappings).sort(), ['museum', 'studio']);
  });
  await step('back to the first one: it says what changes, and is one step', async () => {
    const was = await doc(); await open(); await row('museum'); await a.button('Use…'); await a.see('.saved-maps table'); const t = await dialog(); assert.match(t, /Side.*no change/); assert.match(t, /Wall.*other places/); await shot('6-use'); await a.button('Use'); await closed(); assert.equal(await kept(), 'Museum');
    const p = await doc(); assert.deepEqual(p.room.outputs.wall, { kind: 'screen', ...museum.screens.wall }); assert.deepEqual(p.root, was.root); await undo(); assert.equal(await kept(), 'Studio'); assert.deepEqual((await doc()).room, was.room); await a.menu('redo'); await wait(80); assert.deepEqual((await doc()).room, p.room);
  });
  await step('a screen without a partner, one chosen for it, and a wire that goes is said', async () => {
    // The wall has two pictures of its own by now, and another name.
    await pick('Wall'); await a.page.click('.map-page .m-plus .m-bt:nth-of-type(2)'); await wait(100); const p = await doc(), extra = p.room.outputs.wall.pieces.find(x => !x.part).name; await a.menu('save'); await end();
    const r = { ...p, room: { ...p.room, outputs: { ...p.room.outputs, wall: { ...p.room.outputs.wall, name: 'North' } } }, root: { ...p.root, wires: [...p.root.wires, { from: ['film', 'Picture'], to: ['on-wall', extra] }] } }; for (const [f, t] of Object.entries(saveProject(r))) fs.writeFileSync(path.join(one, f), t);
    await start(one); assert.match(await kept(), /Museum\s*changed since/); await open(); await row('museum'); await a.button('Go back to it…'); await a.see('.saved-maps table'); assert.match(await dialog(), /no screen of this name here/); assert.match(await dialog(), /North stays as it is/); await shot('7-unmatched');
    await a.page.select('.saved-maps [data-from="wall"] select', 'wall'); await wait(80); const t = await dialog(); assert.match(t, /2 slices and 1 picture → 2 slices/); assert.match(t, new RegExp(`This wire goes.*${extra}.*North`)); await shot('8-partner'); await a.button('Use'); await closed(); assert.match(await note(), /1 wire gone/); await shot('9-gone');
    const q = await doc(); assert.equal(q.room.outputs.wall.name, 'North'); assert.equal(q.root.wires.length, r.root.wires.length - 1); assert.equal(await kept(), 'Museum'); await undo(); assert.equal((await doc()).root.wires.length, r.root.wires.length); await a.menu('redo'); await wait(80);
  });
  await step('renamed; removed, and back with one step', async () => {
    await open(); await row('studio'); await a.button('Rename…'); await wait(80); await K().type('Museum'); assert.match(await dialog(), /There is already "Museum"/); await a.page.click('.saved-maps input', { count: 3 }); await K().type('The studio'); await K().press('Enter'); await until('renamed', async () => /The studio/.test(await dialog())); await a.button('Remove'); assert.doesNotMatch(await dialog(), /The studio/); await a.button('Close'); await closed();
    assert.deepEqual(Object.keys((await doc()).mappings), ['museum']); assert.ok(!fs.existsSync(path.join(one, 'mappings/studio.json'))); await undo(); assert.equal((await doc()).mappings.studio.name, 'The studio');
  });
  await step('exported, with its calibration file inside; a file that is none is refused', async () => {
    await a.folder(null); await open(); await row('museum'); await a.button('Export…'); await wait(150); assert.ok(!await a.has('.saved-maps [role=alert]')); await a.folder(at('museum.ixmap')); await a.button('Export…'); await until('the file', () => fs.existsSync(at('museum.ixmap'))); await until('ready', () => a.page.evaluate(() => !document.querySelector('.saved-maps footer button').disabled));
    const j = JSON.parse(fs.readFileSync(at('museum.ixmap'), 'utf8')); assert.deepEqual(Object.keys(j.files), ['assets/calibration/North.mpcdi']); assert.ok(!JSON.stringify({ ...j, files: 0 }).includes('waves'));
    fs.writeFileSync(at('bad.ixmap'), '{"kind":"x"}'); await a.folder(at('bad.ixmap')); await a.button('Import…'); await until('why not', async () => /is not a mapping of ArtLux Interactive/.test(await dialog())); await shot('10-refused'); await a.button('Close'); await closed(); await doc(); await end();
  });
  await step('imported into another project: its file comes along, and it lies on the screen of that name', async () => {
    await start(two, [960, 600]); await a.button('Save mapping…'); await a.see('.saved-maps input'); await a.folder(at('museum.ixmap')); await a.button('Import…'); await until('in the list', async () => /Museum/.test(await dialog())); await shot('11-imported'); assert.ok(fs.readFileSync(path.join(two, 'assets/calibration/North.mpcdi')).equals(fs.readFileSync(path.join(one, 'assets/calibration/North.mpcdi'))));
    await a.button('Use…'); await a.see('.saved-maps table'); assert.match(await dialog(), /Back stays as it is/); await a.page.select('.saved-maps [data-from="side"] select', 'b'); await wait(80); assert.match(await dialog(), /with North\.mpcdi \(P1\)/); assert.match(await dialog(), /one picture → 2 slices/); assert.doesNotMatch(await dialog(), /other (masks|soft)/); await shot('12-other'); await a.button('Use'); await closed();
    const p = await doc(); assert.deepEqual(p.room.outputs.a, { kind: 'screen', ...museum.screens.wall, name: 'WALL' }); assert.deepEqual(p.room.outputs.b.calibrated, museum.screens.side.calibrated); await shot('13-small');
    // Once more: another one beside it, with a name of its own.
    await open(); await a.button('Import…'); await until('two', async () => /Museum 2/.test(await dialog())); await a.button('Close'); await closed(); assert.deepEqual(Object.keys((await doc()).mappings).sort(), ['museum', 'museum-2']); await end();
  });
  await step('one that is damaged: the project opens, it is said, and its file stays as it is', async () => {
    fs.writeFileSync(path.join(two, 'mappings/museum-2.json'), '{ "format": 1,'); await start(two); assert.equal(await word(), 'Saved'); assert.equal(await kept(), 'Museum'); await open(); assert.match(await dialog(), /museum-2Cannot be read/); await row('museum-2'); assert.match(await dialog(), /this file is damaged/); await shot('14-damaged'); await a.button('Close'); await closed();
    await pick('WALL'); await pull(2, -20, 20); await doc(); assert.equal(fs.readFileSync(path.join(two, 'mappings/museum-2.json'), 'utf8'), '{ "format": 1,'); await open(); await row('museum-2'); await a.button('Remove'); await a.button('Close'); await closed(); await doc(); assert.ok(!fs.existsSync(path.join(two, 'mappings/museum-2.json'))); await end();
  });
  await step('saved again in a room with less: the screen that is not here stays in it, and it says so', async () => {
    await start(two); await open(); await row('museum'); await a.button('Save the changes'); await until('it says so', async () => /"Museum" is saved. Side is not in this room, and stays in it/.test(await note())); await shot('15-stays'); await a.button('Close'); await closed(); const p = await doc(); assert.deepEqual(Object.values(p.mappings.museum.screens).map(s => s.name).sort(), ['Back', 'Side', 'WALL']); assert.deepEqual(p.mappings.museum.screens.side, museum.screens.side); assert.equal(await kept(), 'Museum'); await end();
  });
  await step('files with other names among ours: said once, never touched, and the project can be saved', async () => {
    const odd = ['mappings/museum - Copy.json', 'blocks/Quiz (1).json', 'mappings/constructor.json', 'mappings/toString.json']; fs.mkdirSync(path.join(two, 'blocks'), { recursive: true }); for (const f of odd) fs.writeFileSync(path.join(two, f), `{ ${f}`); await start(two); await until('it is said', async () => /4 files, such as blocks\/Quiz \(1\)\.json, have names that cannot be used/.test(await a.page.evaluate(() => document.body.innerText))); await shot('16-strange');
    await pick('WALL'); await pull(2, -20, 20); if (await word() !== 'Saved') { await a.button('Save'); await until('saved', async () => await word() === 'Saved'); } for (const f of odd) assert.equal(fs.readFileSync(path.join(two, f), 'utf8'), `{ ${f}`); await end();
  });
  await step('a mapping of 33 MB: it says too large, stays through a save, and Remove says that it cannot be undone', async () => {
    const big = path.join(two, 'mappings/huge.json'); fs.writeFileSync(big, Buffer.alloc(33e6, 'y')); await start(two); await open(); await row('huge'); assert.match(await dialog(), /huge\.json is too large to be a mapping: 33 MB\. The file stays as it is\. If you remove it and save, that cannot be undone/); assert.doesNotMatch(await dialog(), /damaged/); await shot('17-too-large'); await a.button('Close'); await closed();
    const store = async () => { if (await word() !== 'Saved') { await a.button('Save'); await until('saved', async () => await word() === 'Saved'); } }; await pick('WALL'); await pull(2, 20, -20); await store(); assert.equal(fs.statSync(big).size, 33e6);
    await open(); await row('huge'); await a.button('Remove'); await until('it says so', async () => /After the next save Undo cannot bring it back/.test(await note())); await a.button('Close'); await closed(); await store(); assert.ok(!fs.existsSync(big)); await end();
  });
  a = null; console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
