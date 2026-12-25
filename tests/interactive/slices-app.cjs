// Slices of a projector in the real app, hidden: cut, split, bend, hide, name, test, undo, save, open again; two projectors; two pictures. node tests/interactive/slices-app.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Every point of the picture has a colour of its own, so a pixel of a wall says which place of the picture lies there.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { PNG } = require('pngjs');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-slices-app-'))), at = (...p) => path.join(tmp, ...p), dir = at('Piece'), profile = at('profile');
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const paint = (file, blue) => { const p = new PNG({ width: 320, height: 180 }); for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) p.data.set([Math.round((x + 0.5) / 320 * 255), Math.round((y + 0.5) / 180 * 255), blue, 255], (y * 320 + x) * 4); fs.writeFileSync(file, PNG.sync.write(p)); };
const texts = () => Object.fromEntries(['project.json', 'room.json', 'channels.json'].map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
const near = (x, y, by, what) => assert.ok(Math.abs(x - y) <= by, `${what}: ${x}, not ${y}`), like = (x, y, by, what) => y.forEach((v, i) => near(x[i], v, by, `${what} ${i}`));

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { openProject, saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); paint(path.join(dir, 'assets/one.png'), 0); paint(path.join(dir, 'assets/two.png'), 255);
  const image = (n, y) => ({ use: 'artlux/image-file@1', at: [0, y], set: { File: `assets/${n}.png` } }), screen = (id, y) => ({ use: 'artlux/screen@1', at: [400, y], set: { Output: id } }), wall = name => ({ kind: 'screen', name, width: 1920, height: 1080 });
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: wall('Left'), right: wall('Right') } }, root: { nodes: { one: image('one', 0), two: image('two', 200), left: screen('left', 0), right: screen('right', 200) }, wires: [{ from: ['one', 'Picture'], to: ['left', 'Picture'] }, { from: ['one', 'Picture'], to: ['right', 'Picture'] }] } }))) fs.writeFileSync(path.join(dir, f), text);
  const first = texts(), word = () => a.text('.saved'), win = o => `[data-output="${o}"]`;
  /** The document, by way of the disk. */
  const doc = async () => { if (await word() !== 'Saved') { await a.button('Save'); await until('saved', async () => await word() === 'Saved'); } const r = openProject(texts()); assert.ok(r.ok, r.reason); return r.project; };
  const pieces = async (o = 'left') => (await doc()).room.outputs[o].pieces ?? [], of = async n => (await pieces()).find(p => p.name === n), wires = async id => (await doc()).root.wires.filter(w => w.to[0] === id).map(w => `${w.from[0]} > ${w.to[1]}`).sort();
  /** With room the picture and the wall stand side by side, and *Cut* and *Shape* are one tab, *Slices*: here the name says in which of the two the hand is. */
  let hand = '.m-wall';
  const click = sel => a.page.evaluate(s => { const e = document.querySelector(s); if (!e || e.disabled) throw new Error(`cannot be pressed: ${s}`); e.click(); }, sel).then(() => wait(60)), tab = t => { hand = t === 'Cut' ? '.m-flat' : '.m-wall'; return click(`.ixm .m-tabs button[aria-label="${/Cut|Shape/.test(t) ? 'Slices' : t}"]`); }, tool = t => click(`.ixm .m-now .m-bt[title="${t}"]`), row = n => `.ixm .m-row[data-name="${n}"]`;
  const light = () => a.page.evaluate(s => { const r = document.querySelector(`.map-page ${s}`).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, hand), on = async (u, v) => { const [x, y, w, h] = await light(); return [x + u * w, y + v * h]; };
  const M = () => a.page.mouse, K = () => a.page.keyboard, pull = async (from, to, held) => { await M().move(...from); await M().down(); await M().move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 }); await M().move(...to, { steps: 3 }); await held?.(); await M().up(); await wait(80); };
  const undo = async () => { await K().down('Control'); await K().press('z'); await K().up('Control'); await wait(60); };
  const type = async (i, v) => { await a.page.evaluate(i => document.querySelectorAll('.ixm .m-now .m-num input')[i].focus(), i); await K().type(String(v)); await K().press('Enter'); await wait(60); };
  const write = async (sel, n) => { await a.page.focus(sel); await K().press('F2'); await a.see('.ixm .m-row input'); await K().type(n); await K().press('Enter'); await wait(80); };
  /** Which place of the picture lies there, and its blue: in the editor, or in the small window. */
  const sees = (o, u, v) => a.page.evaluate((s, u, v) => new Promise(r => requestAnimationFrame(() => { const e = document.querySelector(s); if (!e?.width) return r(null); const c = new OffscreenCanvas(e.width, e.height).getContext('2d'); c.drawImage(e, 0, 0); const d = c.getImageData(Math.floor(u * e.width), Math.floor(v * e.height), 1, 1).data; r([d[0] / 255, d[1] / 255, d[2] / 255]); })), o === null ? '.map-page .m-wall canvas' : `${win(o)} canvas.preview`, u, v);
  const shows = (o, [u, v], want, by = 0.02) => { let is; return until('', async () => { is = await sees(o, u, v); return is && want.every((w, i) => Math.abs(is[i] - w) <= by); }, 4000).catch(() => { throw new Error(`${o ?? 'the editor'} at ${u}, ${v}: ${is?.map(x => x.toFixed(3))}, not ${want}`); }); };
  const map = async o => { await click(`${win(o)} [aria-label="Slices and mapping"]`); await a.see('.map-page .m-wall'); };
  const open = async () => { a = await launch(profile, [dir]); await a.titled(/Piece - /); await a.see('.rail'); if (!await a.has(win('left'))) await a.button('Outputs'); await a.see(`${win('left')} canvas.preview`); };

  await open(); await shows('left', [0.25, 0.75], [0.25, 0.75, 0]);
  await step('opened, and every tab of Mapping looked at: the document is not touched', async () => {
    await map('left'); await a.see('.ixm .m-pt'); await shot('1-map');
    for (const t of ['Aim', 'Mask', 'Overlap', 'Match', 'Shape', 'Cut']) await tab(t); await M().click(...await on(0.5, 0.5)); await wait(100); await shot('2-cut'); assert.equal(await word(), 'Saved'); assert.deepEqual(texts(), first);
  });
  await step('a slice is drawn: it takes this part, and lies where it lay', async () => {
    await pull(await on(0.1, 0.2), await on(0.6, 0.7)); const s = await of('Slice 1'); assert.equal(s.input, 'Picture'); like(s.part, [0.1, 0.2, 0.5, 0.5], 0.01, 'part'); like([...s.cornerPin.tl, ...s.cornerPin.br], [s.part[0], s.part[1], s.part[0] + s.part[2], s.part[1] + s.part[3]], 1e-9, 'place'); assert.deepEqual(await wires('left'), ['one > Picture']); await shot('3-slice');
    await tab('Shape'); await shows(null, [0.3, 0.5], [0.3, 0.5, 0]); await shows(null, [0.8, 0.5], [0, 0, 0]);
  });
  await step('split in four: no light has moved', async () => {
    await tab('Cut'); await tool('Split…'); await type(1, 2); await shot('4-split'); await tool('Split into 4'); assert.equal((await pieces()).length, 4); await tab('Shape'); for (const [u, v] of [[0.2, 0.3], [0.5, 0.3], [0.2, 0.6], [0.5, 0.6]]) await shows(null, [u, v], [u, v, 0]); await shot('5-four');
  });
  const corner = i => a.center(`.ixm .m-pt:nth-of-type(${i + 1})`);
  await step('one is bent; one is hidden; one gets a name; the wire stays', async () => {
    await click(row('Slice 1')).catch(() => {}); await a.page.focus(row('Slice 1')); await wait(60); await pull(await corner(0), await on(0.02, 0.03)); const s = await of('Slice 1'); like(s.cornerPin.tl, [0.02, 0.03], 0.01, 'its corner'); await shows(null, [0.05, 0.06], [0.115, 0.215, 0], 0.03);
    await click(`${row('Slice 4')} .m-eye`); assert.equal((await of('Slice 4')).hidden, true); await shows(null, [0.5, 0.6], [0, 0, 0]);
    await write(row('Slice 2'), 'Door'); assert.ok(await of('Door')); assert.deepEqual(await wires('left'), ['one > Picture']); await shot('6-bent');
  });
  await step('a test picture lies on one slice; the others keep their picture', async () => {
    const at = [0.5, 0.3]; await tab('Aim'); const box = '.ixm .m-tick input'; if (!await a.page.evaluate(s => document.querySelector(s).checked, box)) await click(box); await tool('Grid'); await wait(500); await shot('7-test');
    await until('the grid is on the one that is taken', async () => { const v = await sees(null, ...at); return v && Math.abs(v[2] - v[0]) + v[0] + v[1] > 0.01 && Math.abs(v[0] - at[0]) > 0.1; }); await shows(null, [0.2, 0.6], [0.2, 0.6, 0]); await click('.ixm .m-lit'); await shows(null, at, [...at, 0]); assert.equal((await pieces()).length, 4);
  });
  await step('undo in the middle of a drag; then all the way back: the files are what they were', async () => {
    await tab('Cut'); await a.page.focus(row('Door')); const was = await pieces(); await pull(await on(0.45, 0.3), await on(0.55, 0.35), async () => { await undo(); assert.deepEqual(await pieces(), was); await M().move(...await on(0.56, 0.36), { steps: 2 }); }); assert.equal((await pieces()).length, 4); await undo(); assert.deepEqual(await pieces(), was);
    for (let i = 0; i < 12; i++) await undo(); await doc(); assert.deepEqual(texts(), first); await shows(null, [0.8, 0.9], [0.8, 0.9, 0]); await shot('8-back');
  });
  await step('a second picture on the same projector: its own input, its own wire, its own slices', async () => {
    await tab('Cut'); await tool('Split…'); await tool('Split into 2'); await tab('Shape'); await click('.ixm .m-plus [title^="Another picture"]'); await wait(200); const all = await pieces(), more = all.find(p => !p.input); assert.equal(all.length, 3); assert.ok(more); assert.deepEqual(await wires('left'), ['one > Picture']);
    // Wired by the document, as somebody would on the canvas; the hand on wires has walks of its own.
    await a.close(); await a.end(); const p = await (async () => { const r = openProject(texts()); return r.project; })(); p.root.wires.push({ from: ['two', 'Picture'], to: ['left', more.name] }); for (const [f, t] of Object.entries(saveProject(p))) fs.writeFileSync(path.join(dir, f), t);
    await open(); const mid = (q => [(q.tl[0] + q.br[0]) / 2, (q.tl[1] + q.br[1]) / 2])(more.cornerPin); await shows('left', mid, [0.5, 0.5, 1], 0.04); await shows('left', [0.1, 0.9], [0.1, 0.9, 0], 0.03); await shot('9-two-pictures'); assert.equal(await word(), 'Saved');
    await map('left'); await a.see('.ixm .m-pt'); await write(row(more.name), 'Column'); assert.deepEqual(await wires('left'), ['one > Picture', 'two > Column'], 'its wire goes with its name'); await shows(null, mid, [0.5, 0.5, 1], 0.04);
    await a.page.focus(row('Slice 1')); await tab('Cut'); await shot('10-list'); await a.page.select('.ixm .m-pick select', 'Column'); await wait(100); assert.equal((await of('Slice 1')).input, 'Column'); assert.deepEqual(await wires('left'), ['one > Picture', 'two > Column']); await undo(); assert.equal((await of('Slice 1')).input ?? 'Picture', 'Picture');
  });
  await step('Spread over two projectors: one step, each half, the wires stay', async () => {
    const was = texts(); await tab('Cut'); await tool('One picture over several projectors'); await a.see('.ixm-spread'); await shot('11-spread'); await a.button('Spread over 2'); await wait(150); const p = await doc(), { left, right } = p.room.outputs; assert.deepEqual(left.picture, { width: 3648, height: 1080 }); assert.deepEqual(right.picture, left.picture);
    like(left.pieces[0].part, [0, 0, 1920 / 3648, 1], 1e-9, 'left'); like(right.pieces[0].part, [1728 / 3648, 0, 1920 / 3648, 1], 1e-9, 'right'); near(left.pieces[0].softEdge.right, 0.1, 1e-9, 'fades'); near(right.pieces[0].softEdge.left, 0.1, 1e-9, 'fades'); assert.ok((await wires('left')).includes('one > Picture')); assert.deepEqual(await wires('right'), ['one > Picture']);
    await tab('Shape'); await shows(null, [0.5, 0.5], [960 / 3648, 0.5, 0]); await a.button('Outputs'); await a.see(`${win('left')} canvas.preview`); await shows('left', [0.5, 0.5], [960 / 3648, 0.5, 0], 0.03); await shows('right', [0.5, 0.5], [(1728 + 960) / 3648, 0.5, 0], 0.03); await shot('12-both');
    await a.page.focus(win('left')); await undo(); await doc(); assert.deepEqual(texts(), was, 'one step');
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []); a = null;
  console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
