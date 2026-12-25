// The page Content in the canvas, and what is dragged out of it: `node test/walk.cjs content`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const node = id => `[data-n="${id}"]`, input = (n, p) => `.r.i[data-node="${n}"][data-pin="${p}"]`, tile = f => `[data-key="file:assets/${f}"]`, z = 'z';
exports.content = async (b, w, h, looks, shots) => {
  const a = await open(b, w, h, '?line'); let count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-content-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${count}-${name}`); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; if (!process.env.IX_ALL) throw e; console.error(e.message); process.exitCode = 1; for (let i = 0; i < 3; i++) await a.key('Escape'); a.errors.length = 0; } };
  const past = () => a.project((p, d) => d.history.past.length), until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const root = () => a.project(p => p.root), undo = async n => { while (await past() > n) await a.key(z, 'Control'); };
  /** As a hand does, with the same events: a tile is taken, carried over a place, and let go. */
  const carry = async (from, to, light) => {
    const p = await a.at(to); await a.at(from);
    await a.page.evaluate((from, p) => { const d = window.__d = new DataTransfer(), e = document.querySelector(from), t = document.elementFromPoint(...p), ev = k => new DragEvent(k, { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], dataTransfer: d }); e.dispatchEvent(ev('dragstart')); t.dispatchEvent(ev('dragenter')); t.dispatchEvent(ev('dragover')); window.__drop = () => { document.elementFromPoint(...p).dispatchEvent(ev('drop')); e.dispatchEvent(ev('dragend')); }; }, from, p);
    if (light) { assert.ok(await a.has(light), `it does not light: ${light}`); await shot('over'); }
    await a.page.evaluate(() => window.__drop()); await a.wait(150);
  };
  await step('in the rail, between Channels and Table, and beside the nodes', async () => {
    assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.rail button')].map(e => e.textContent)), ['Canvas', 'Tree', 'Controls', 'Logic', 'Channels', 'Content', 'Table', 'Outputs', 'Timeline', 'Learn'].slice(0, await a.count('.rail button')));
    await a.rail('Content'); await until('the files', () => a.has(tile('sea.mp4'))); await shot('page'); await a.button('Dock in the canvas'); assert.ok(await a.has('.dock .ixf')); assert.ok(await a.has('.cv')); await until('the files', () => a.has(tile('sea.mp4'))); await a.button('Fit'); assert.equal(await past(), 0);
  });
  await step('dropped on an empty place: its node', async () => {
    const n = await past(), was = Object.keys((await root()).nodes); await carry(tile('waves.mp4'), await a.empty()); const g = await root(), made = Object.keys(g.nodes).filter(k => !was.includes(k)); assert.equal(made.length, 1); assert.equal(g.nodes[made[0]].set.File, 'assets/waves.mp4'); assert.equal(Math.abs(g.nodes[made[0]].at[0] % 8), 0); assert.ok(await a.has(`${node(made[0])}.sel`)); assert.equal(await past(), n + 1); await undo(n);
  });
  await step('on a file node: it shows this one', async () => { const n = await past(); await carry(tile('waves.mp4'), `${node('seafile')} > .h .nm`, `${node('seafile')}.drop`); assert.equal((await root()).nodes.seafile.set.File, 'assets/waves.mp4'); assert.equal(await past(), n + 1); await undo(n); });
  await step('on an input, and a film on a screen', async () => {
    const n = await past(); await carry(tile('hill.png'), input('side', 'Picture'), `${input('side', 'Picture')}.land`); let g = await root(), f = g.wires.find(w => w.to[0] === 'side').from; assert.equal(g.nodes[f[0]].set.File, 'assets/hill.png'); assert.equal(await past(), n + 1); await undo(n);
    await carry(tile('waves.mp4'), input('side', 'Picture')); g = await root(); f = g.wires.find(w => w.to[0] === 'side').from; assert.equal(g.nodes[f[0]].use, 'artlux/timeline@1'); assert.match(await a.text('.toast'), /needs a Timeline/); assert.equal(await past(), n + 1); await undo(n); await a.click('.toast').catch(() => {});
  });
  await step('Enter, or its button: in the middle of the canvas', async () => { const n = await past(); await a.click(tile('waves.mp4')); await a.key('Enter'); await a.wait(100); assert.equal(await past(), n + 1); await undo(n); });
  await step('on the setting File, and from its list to the page', async () => {
    const n = await past(); await a.click(`${node('seafile')} > .h .nm`); await carry(tile('waves.mp4'), '.insp .of-file'); assert.equal((await root()).nodes.seafile.set.File, 'assets/waves.mp4'); await undo(n);
    await carry(tile('hill.png'), '.insp .of-file'); assert.equal(await past(), n); assert.match(await a.text('.toast'), /A film belongs here/); await a.click('.toast');
    await a.click('.dock header [title="Close"]'); await a.click('.insp .of-file .file'); await a.wait(200); assert.equal(await a.count('.files img'), 2, 'small pictures'); await shot('list'); await a.click('.files [data-content]'); assert.ok(await a.has('.dock .ixf'));
  });
  await step('a 3D model: a Model, its list has only models, and no Timeline takes it', async () => {
    const n = await past(), was = Object.keys((await root()).nodes); await carry(tile('mill.glb'), await a.empty()); const id = Object.keys((await root()).nodes).find(k => !was.includes(k)), it = async () => (await root()).nodes[id]; assert.equal((await it()).use, 'artlux/model-file@1'); assert.equal((await it()).set.File, 'assets/mill.glb'); assert.equal(await a.count('.insp .of-file .gone'), 0);
    await a.click('.insp .of-file .file'); await a.wait(200); assert.deepEqual(await a.page.$$eval('.files [data-file]', l => l.map(e => e.dataset.file)), ['assets/mill.glb']); assert.equal(await a.count('.files .bring[data-bring=model]'), 1); await shot('models'); await a.key('Escape');
    await carry(tile('waves.mp4'), '.insp .of-file'); assert.equal((await it()).set.File, 'assets/mill.glb'); assert.match(await a.text('.toast'), /A 3D model belongs here/); await a.click('.toast'); await undo(n);
  });
  await step('a font: a Text, its field, a name of this PC, and the one click that brings it', async () => {
    const n = await past(), was = Object.keys((await root()).nodes), font = 'fonts/Playful.ttf'; await carry(tile(font), await a.empty()); const id = Object.keys((await root()).nodes).find(k => !was.includes(k)), it = async () => (await root()).nodes[id]; assert.equal((await it()).use, 'artlux/text-2d@1'); assert.equal((await it()).set.Font, `assets/${font}`); assert.equal(await a.count('.insp .font-note'), 0); assert.equal(await a.count('.insp .of-font .gone'), 0);
    const open = async () => { await a.click('.insp .of-font .file'); await a.wait(200); }, name = async t => { await open(); await a.click('.files input'); await a.key('a', 'Control'); await a.page.keyboard.type(t); await a.key('Enter'); await a.wait(100); };
    await open(); assert.deepEqual(await a.page.$$eval('.files [data-file]', l => l.map(e => e.dataset.file)), [`assets/${font}`]); await shot('fonts'); await a.key('Escape');
    await name('Georgia'); assert.equal((await it()).set.Font, 'Georgia'); assert.match(await a.text('.font-note'), /Only on this PC/); assert.equal(await a.count('.insp .of-font .gone'), 0); await shot('of-this-pc');
    await a.click('.font-note button'); await until('the file', async () => (await it()).set.Font === `assets/${font}`); assert.equal(await a.count('.font-note'), 0); await a.click('.toast').catch(() => {});
    await name('Nowhere'); await a.click('.font-note button'); await until('it is said', () => a.has('.of-font .problem')); assert.match(await a.text('.of-font .problem'), /Import the font file/); assert.equal((await it()).set.Font, 'Nowhere'); await shot('font-not-there');
    await open(); await a.click('.files .none-of'); assert.equal((await it()).set.Font, ''); assert.equal(await a.text('.insp .of-font .file'), 'the usual one'); assert.equal(await a.count('.font-note'), 0);
    await carry(tile(font), `${node(id)} > .h .nm`); assert.equal((await it()).set.Font, `assets/${font}`); await carry(tile('waves.mp4'), '.insp .of-file'); assert.match(await a.text('.toast'), /A font belongs here/); await a.click('.toast'); await undo(n);
  });
  await step('inside a block: it stands outside, and comes in', async () => {
    const n = await past(); await a.twice(`${node('day')} > .h .nm`); await a.wait(200); await a.button('Fit'); await a.wait(100); await carry(tile('waves.mp4'), await a.empty());
    const r = await a.project(p => ({ into: p.root.wires.filter(w => p.root.nodes[w.from[0]].set?.File === 'assets/waves.mp4').map(w => w.to[0]).sort(), pins: p.blocks.stones.inputs.length, inside: Object.values(p.blocks.stones.graph.nodes).some(x => x.use === 'artlux/video-file@1') })); assert.deepEqual(r.into, ['day', 'eve']); assert.equal(r.inside, false); assert.equal(await past(), n + 1); assert.match(await a.text('.toast'), /used 2 times/); await shot('block'); const pins = r.pins; await carry(tile('waves.mp4'), await a.empty()); assert.equal(await a.project(p => p.blocks.stones.inputs.length), pins, 'once is enough'); await undo(n); await a.key('Escape'); await a.key('Escape'); await a.click('.toast').catch(() => {});
  });
  await step('on the Timeline: a clip', async () => {
    const n = await past(); await a.rail('Canvas'); await a.rail('Content'); await a.button('Split'); await a.wait(200); if (!await a.has(node('reel'))) throw new Error('no canvas beside'); await a.twice(`${node('reel')} > .h .nm`); await a.wait(400); await carry(tile('waves.mp4'), '.lane[data-t="films"]'); await until('the clip', async () => await past() === n + 1); assert.equal(JSON.parse((await root()).nodes.reel.set.Tracks).tracks[1].clips.length, 3); await undo(n);
    await carry(tile('mill.glb'), '.lane[data-t="films"]'); await a.wait(200); assert.equal(await past(), n); assert.match(await a.text('.toast'), /3D model cannot lie on a Timeline/); await a.click('.toast');
    await carry(tile('fonts/Playful.ttf'), '.lane[data-t="films"]'); await a.wait(200); assert.equal(await past(), n); assert.match(await a.text('.toast'), /font cannot lie on a Timeline/); await a.click('.toast');
  });
  await a.page.close(); return count;
};
