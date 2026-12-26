// Scenes written as a text, as an assistant answers. `node test/walk.cjs scenes`.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const SKILL = fs.readFileSync(path.join(__dirname, '../../ix-code/skill/node-scenes-in-one-file.md'), 'utf8'), EXAMPLES = [...SKILL.matchAll(/```json\r?\n([^]*?)```/g)].map(m => m[1]).filter(t => /"scene"/.test(t));
exports.scenes = async (b, w, h, looks, shots) => {
  const a = await open(b, w, h), p = a.page; let count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-scenes-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${count}-${name}`); assert.deepEqual(await p.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const past = () => a.project((p, d) => d.history.past.length), doc = () => a.project(p => JSON.stringify(p)), ids = () => a.project(p => Object.keys(p.root.nodes)), chosen = () => p.evaluate(() => [...document.querySelectorAll('.n.sel')].map(e => e.dataset.n));
  const give = async text => { await p.evaluate(t => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.ixc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text); await a.wait(200); };
  assert.ok(EXAMPLES.length >= 5, `${EXAMPLES.length} examples`);
  for (const [i, text] of EXAMPLES.entries()) { const scene = JSON.parse(text); await step(`the example ${scene.scene}`, async () => {
    const was = await doc(), before = await ids(), n = await past(), wires = await a.project(p => p.root.wires.length); if (i % 2) await a.move(await a.empty());
    await give(`Here is your scene, with *everything* in it:\n\n\`\`\`json\n${text}\`\`\`\n\nTurn "Speed" first. {Have fun}`);
    const made = (await ids()).filter(x => !before.includes(x)); assert.equal(made.length, Object.keys(scene.nodes).length); assert.equal(await a.project(p => p.root.wires.length), wires + scene.wires.length); assert.equal(await past(), n + 1, 'one step'); assert.equal(await a.text('.notes'), null, 'nothing to say'); assert.deepEqual((await chosen()).sort(), made.sort());
    assert.equal(await p.evaluate(made => { const v = document.querySelector('.cv').getBoundingClientRect(); return made.filter(id => { const r = document.querySelector(`[data-n="${id}"] > .h`).getBoundingClientRect(); return r.left < v.left || r.right > v.right || r.top < v.top || r.bottom > v.bottom; }).join(); }, made), '', 'all of it is in view');
    const over = await p.evaluate(made => { const l = [...document.querySelectorAll('.world > .n')].map(e => ({ id: e.dataset.n, r: e.getBoundingClientRect() })); return l.filter(x => made.includes(x.id)).flatMap(x => l.filter(y => y.id !== x.id && x.r.left < y.r.right - 1 && y.r.left < x.r.right - 1 && x.r.top < y.r.bottom - 1 && y.r.top < x.r.bottom - 1).map(y => `${x.id} on ${y.id}`)); }, made); assert.deepEqual(over, []);
    await a.button('Fit'); await shot(scene.scene); await a.key('z', 'Control'); assert.equal(await doc(), was, 'one undo');
  }); }
  const BAD = 'Sure!\n```json\n{ "scene": "Red box", "nodes": { "cube": { "use": "box", "in": { "Colour": "red" } }, "x": { "use": "teapot" }, "view": { "use": "renderer-3d" }, "look": { "use": "preview" } }, "wires": ["cube.Entity -> view.Scene", "view.Picture -> look.Picture", "nobody.Value -> cube.Size X"] }\n```';
  await step('one with mistakes: what is right is there, the rest is said until it is closed', async () => {
    const was = await doc(), n = await past(), k = (await ids()).length; await give(BAD); assert.equal((await ids()).length, k + 3); assert.equal(await past(), n + 1); assert.equal(await a.count('.notes li'), 3); assert.match(await a.text('.notes'), /Red box: 3 things.*teapot/); await shot('notes');
    await a.wait(4200); assert.ok(await a.has('.notes'), 'it stays'); await p.evaluate(() => { window.sent = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.sent.push(t); } } }); });
    await a.button('Copy', '.notes'); assert.equal((await p.evaluate(() => window.sent[0])).split('\n').length, 3); assert.equal(await a.text('.notes .bt'), 'Copied'); await a.click('.notes .x'); assert.equal(await a.has('.notes'), false); await a.click('.top .project'); await a.key('z', 'Control'); assert.equal(await doc(), was, 'one undo');
  });
  await step('words without a scene, and a scene among states', async () => {
    const was = await doc(); await give('Hello, how are you?'); assert.match(await a.text('.toast'), /no scene/); assert.equal(await doc(), was);
    await a.button('Fit'); await a.twice('[data-n="logic"] > .h .nm'); await a.wait(200); await give(EXAMPLES[0]); assert.match(await a.text('.toast'), /not among states/); assert.equal(await doc(), was); await a.click('.crumbs button'); await a.wait(150);
  });
  const first = Object.keys(JSON.parse(EXAMPLES[0]).nodes).length;
  await step('for an assistant: the rules, these nodes, room for the wish; and back again', async () => {
    await p.evaluate(() => { window.sent = []; }); await a.key('Escape'); await a.button('Copy for an assistant', '.insp'); let t = await p.evaluate(() => window.sent.at(-1)); assert.match(t, /# Scenes made of nodes/); assert.match(t, /# My nodes/); assert.match(t, /# What I want:\s*$/); assert.match(await a.text('.toast'), /Copied/); const long = t.length; await p.evaluate(() => [...document.querySelectorAll('.insp button')].find(b => b.textContent === 'Copy for an assistant').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))); await a.wait(200); t = await p.evaluate(() => window.sent.at(-1)); assert.match(t, /# My nodes/); assert.ok(t.length < long - 12000, 'with Shift the short rules');
    await give(EXAMPLES[0]); await a.button('Copy for an assistant', '.insp'); t = await p.evaluate(() => window.sent.at(-1)); const mine = /# The nodes I have chosen\s+```json\n([^]*?)```/.exec(t)[1], n = (await ids()).length; assert.equal(Object.keys(JSON.parse(mine).nodes).length, first); await give(mine); assert.equal((await ids()).length, n + first); assert.equal(await a.has('.notes'), false);
  });
  await p.close(); return count;
};
