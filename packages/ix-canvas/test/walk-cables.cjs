// Groups of pins, and the cables between them. `node test/walk.cjs cables`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const n = id => `[data-n="${id}"]`, title = id => `${n(id)} > .h .nm`, dot = (side, id, pin) => `.r.${side}[data-node="${id}"][data-pin="${pin}"] .s`, line = (side, id, g) => `[data-g="${g}"][data-gside="${side}"][data-node="${id}"]`, grip = (...a) => `${line(...a)} .s`, name = (...a) => `${line(...a)} button`;
exports.cables = async (b, w, h, looks, shots) => {
  let count = 0, a = await open(b, w, h, '?cables');
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-cables-${String(count).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(name); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const past = () => a.project((p, d) => d.history.past.length), toast = () => a.text('.toast'), undo = async (times = 1) => { for (let i = 0; i < times; i++) await a.key('z', 'Control'); }, fit = async () => { await a.button('Fit'); await a.wait(120); };
  const between = (from, to, graph) => a.page.evaluate((f, t, g) => (g ? window.demo.project.blocks[g].graph : window.demo.project.root).wires.filter(w => w.from[0] === f && w.to[0] === t).map(w => `${w.from[1]} > ${w.to[1]}`), from, to, graph), part = id => a.page.evaluate(id => window.demo.project.blocks[id], id);
  const right = async sel => { const p = await a.at(sel); await a.page.mouse.click(p[0], p[1], { button: 'right' }); await a.wait(80); }, choose = async text => { const p = await a.page.evaluate(t => { const e = [...document.querySelectorAll('.pin-menu button')].find(x => x.textContent === t); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text); if (!p) throw new Error(`the menu has no "${text}": ${await a.text('.pin-menu')}`); await a.page.mouse.click(...p); await a.wait(100); };
  /** A place on a cable, for the mouse. */
  const onCable = i => a.page.evaluate(i => { const e = document.querySelectorAll('path.hit[data-hover]')[i], p = e.getPointAtLength(e.getTotalLength() / 2), m = e.getScreenCTM(); return [p.x * m.a + m.e, p.y * m.d + m.f]; }, i), cable = () => a.page.evaluate(() => { const all = [...document.querySelectorAll('path.hit[data-hover]')]; return all.findIndex(e => e.previousElementSibling?.classList.contains('cable') || e.parentElement.querySelector('.cable')); });
  await fit();
  await step('groups are closed, and their wires are one', async () => {
    assert.equal(await a.text(name('out', 'hands', 'Camera')), '▸Camera8'); assert.equal(await a.count('path.w.cable'), 3, 'from hands to the world, to the Automata, to Multiply'); assert.equal(await a.has(dot('o', 'hands', 'X')), false); assert.equal(await past(), 0);
  });
  await step('pointing at a cable tells its names and values', async () => {
    await a.move(await onCable(await cable())); await a.wait(250); const t = await a.text('.tip.cable'); assert.match(t, /^Hands → The world · Camera/); for (const x of ['X', 'Y', 'Z', 'Turn', 'Tilt', 'Zoom']) assert.ok(t.includes(x), t); assert.match(t, /X-?\d/);
  });
  await step('from far away the names are there in full, and a cable has its name', async () => {
    const zoom = d => a.page.evaluate(d => { const e = document.querySelector('.cv'), r = e.getBoundingClientRect(); e.dispatchEvent(new WheelEvent('wheel', { deltaY: d, ctrlKey: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true })); }, d);
    for (let i = 0; i < 12 && !(await a.has('.cv.far')); i++) { await zoom(60); await a.wait(60); } assert.ok(await a.has('.cv.far'));
    const cut = await a.page.evaluate(() => [...document.querySelectorAll('.n:not(.st, .au, .fr, .note) > .h .nm, .n.st b')].filter(e => { const box = e.closest('.n').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return r.right > box.right + 1 || r.bottom > box.bottom + 1; }).map(e => e.textContent)); assert.deepEqual(cut, []);
    const i = await cable(); await a.move(await onCable(i)); await a.wait(200); assert.ok((await a.page.evaluate(() => [...document.querySelectorAll('text.cn.on')].map(e => [e.textContent, getComputedStyle(e).opacity].join()))).includes('Camera,1')); await fit();
  });
  await step('a pin that has no room for its name tells it when pointed at', async () => { const bad = await a.page.evaluate(() => [...document.querySelectorAll('.n .r.i .k, .n .r.o .k')].filter(e => !e.closest("button") && !e.title.startsWith(e.textContent)).map(e => e.textContent)); assert.deepEqual(bad, []); });
  await step('a cable is chosen, taken away, and undone', async () => {
    await a.click(await onCable(await cable())); assert.match(await a.text('.insp h3'), /Cable: 6 wires/); await shot('chosen'); await a.key('Delete'); assert.deepEqual(await between('hands', 'world'), ['Calm > Light']); assert.equal(await past(), 1); await undo(); assert.equal((await between('hands', 'world')).length, 7);
  });
  await step('a group opens to its pins, and closes', async () => {
    await a.click(name('out', 'hands', 'Camera')); assert.ok(await a.has(dot('o', 'hands', 'X'))); assert.equal(await past(), 0, 'it is only looked at'); await shot('open'); assert.equal(await a.count('path.w.cable'), 3); await a.click(name('out', 'hands', 'Camera')); assert.equal(await a.has(dot('o', 'hands', 'X')), false);
    // On top of what it covers, while one works with it; a wire from elsewhere and a drag of the view leave it open.
    await a.click(name('out', 'hands', 'Camera')); const e = await a.empty(); await a.drag(e, [e[0] + 40, e[1] + 10]); assert.ok(await a.has(dot('o', 'hands', 'X')), 'the view was moved'); assert.equal(await a.page.evaluate(() => { const r = document.querySelector('[data-n="mul"]').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + 10).closest('[data-n]').dataset.n; }), 'hands', 'it lies on top');
    await a.drag(dot('o', 'hands', 'X'), dot('i', 'twice', 'A')); assert.ok(await a.has(dot('o', 'hands', 'X')), 'a wire was drawn'); await undo(); await a.click(title('sound')); assert.equal(await a.has(dot('o', 'hands', 'X')), false, 'a click elsewhere closes it'); await fit();
  });
  await step('a group goes by its names, in one step', async () => {
    let says; await a.drag(grip('out', 'hands', 'Camera'), title('world'), async () => { says = await a.text('.hint'); await shot('over-node'); }); assert.match(says, /Camera: 7 of 8 go to The world/); assert.match(await toast(), /Camera: 7 joined\. Not: Speed/); assert.deepEqual((await between('hands', 'world')).at(-1), 'Depth > Depth'); assert.equal(await past(), 1); await undo(); assert.equal((await between('hands', 'world')).length, 7);
  });
  await step('from the group that receives, too', async () => { await a.drag(grip('in', 'world', 'Camera'), grip('out', 'hands', 'Camera')); assert.equal((await between('hands', 'world')).length, 8); await undo(); });
  await step('a patch without such names gets the group', async () => {
    await a.drag(grip('out', 'hands', 'Camera'), title('sound')); assert.match(await toast(), /Sound has Camera now, with 8 inputs/); assert.equal((await part('sound')).inputs.length, 8); assert.equal((await between('hands', 'sound')).length, 8); assert.ok(await a.has(line('in', 'sound', 'Camera'))); assert.equal(await past(), 1); await undo(); assert.equal((await part('sound')).inputs.length, 0);
  });
  await step('nothing that fits, and nothing under it: nothing happens, and it is said', async () => {
    await a.drag(grip('out', 'hands', 'Camera'), title('twice')); assert.match(await toast(), /has no pin with the name of one in Camera/); await a.drag(grip('out', 'hands', 'Camera'), await a.empty()); assert.match(await toast(), /Let it go on a node or a group/); assert.equal(await past(), 0);
  });
  await step('one wire waits on a closed group, and it opens for it', async () => {
    const at = await a.at(name('in', 'world', 'Camera')), p = await a.at(dot('o', 'hands', 'Calm')); await a.page.mouse.move(...p); await a.page.mouse.down(); await a.page.mouse.move(at[0], at[1], { steps: 6 }); await a.wait(500); await a.page.mouse.move(at[0] + 1, at[1]); await a.wait(80); assert.ok(await a.has(dot('i', 'world', 'Fog')), 'it opened'); await shot('over-opened');
    const q = await a.at(dot('i', 'world', 'Fog')); await a.page.mouse.move(...q, { steps: 4 }); await a.wait(40); await a.page.mouse.up(); await a.wait(120); assert.ok((await between('hands', 'world')).includes('Calm > Fog')); assert.equal(await a.has(dot('i', 'world', 'Fog')), false, 'and closed again'); assert.equal(await past(), 1); await undo();
  });
  await step('a node is moved, and its cables go along', async () => {
    const t = await a.at(title('world')), d = () => a.page.evaluate(() => [...document.querySelectorAll('path.w.cable')].map(e => e.getAttribute('d'))); let during; await a.drag(title('world'), [t[0] + 24, t[1] + 32], async () => { during = await d(); }); assert.deepEqual(await d(), during); await undo();
  });
  await step('by the menu: renamed, taken apart, made again', async () => {
    await right(name('out', 'hands', 'Hand')); await shot('over-menu'); await choose('Rename'); await a.page.keyboard.type('Arms'); await a.page.keyboard.press('Enter'); await a.wait(100); assert.deepEqual((await part('hands')).outputs.filter(p => p.group === 'Arms').map(p => p.name), ['Left', 'Right', 'Near']); assert.equal((await between('hands', 'mul')).length, 2);
    await right(name('out', 'hands', 'Arms')); await choose('Take apart'); assert.ok(await a.has(dot('o', 'hands', 'Left'))); assert.equal((await part('hands')).outputs.some(p => p.group === 'Arms'), false);
    await right(`.r.o[data-node="hands"][data-pin="Left"] .k`); await choose('New group'); await a.page.keyboard.press('Enter'); await a.wait(80); await right(`.r.o[data-node="hands"][data-pin="Near"] .k`); const g = (await part('hands')).outputs.find(p => p.name === 'Left').group; assert.ok(g); await choose(`Into ${g}`); assert.deepEqual((await part('hands')).outputs.filter(p => p.group === g).map(p => p.name), ['Left', 'Near']); assert.deepEqual((await part('hands')).outputs.map(p => p.name).slice(8), ['Left', 'Right', 'Near', 'Calm'], 'the order stays');
    await undo(await past()); assert.equal((await part('hands')).outputs.filter(p => p.group === 'Hand').length, 3);
  });
  await step('without a mouse', async () => {
    await a.page.focus(name('out', 'hands', 'Camera')); await a.key('Enter'); assert.ok(await a.has(dot('o', 'hands', 'X'))); await a.key('Enter'); assert.equal(await a.has(dot('o', 'hands', 'X')), false); await a.key('ContextMenu'); assert.ok(await a.has('.pin-menu')); await a.key('Escape'); assert.equal(await a.has('.pin-menu'), false);
  });
  await step('in Details: pins are chosen, and become a group', async () => {
    await a.click(title('hands')); await a.click('.insp summary'); await a.wait(80); const box = p => `.insp input[aria-label="Choose ${p}"]`, press = async t => { const i = await a.page.evaluate(t => { const l = [...document.querySelectorAll('.insp button')].filter(b => b.textContent.trim() === t); const e = l.at(-1); e?.scrollIntoView({ block: 'nearest' }); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t); if (!i) throw new Error(`no ${t}`); await a.click(i); };
    await press('Group pins'); await a.click(box('Speed')); await a.click(box('Calm')); await shot('choosing'); await press('New group'); assert.deepEqual((await part('hands')).outputs.filter(p => p.group === 'Group').map(p => p.name), ['Speed', 'Calm']); await undo(); assert.equal(await past(), 0);
  });
  await step('a patch made of nodes gets its groups by itself', async () => {
    await a.click(title('world')); await a.key('g', 'Control'); const id = await a.page.evaluate(() => document.querySelector('.n.sel').dataset.n), use = await a.page.evaluate(id => window.demo.project.root.nodes[id].use.slice(6), id), p = await part(use); assert.deepEqual([...new Set(p.inputs.map(x => x.group))].sort(), ['Camera', undefined]); assert.deepEqual([...new Set(p.outputs.map(x => x.group))], ['Said']); await shot('made'); await undo(); assert.equal(await past(), 0);
  });
  await step('copied, and the copy has its groups', async () => { await a.click(title('world')); await a.key('d', 'Control'); assert.equal(await a.count(`[data-g="Camera"][data-gside="in"]`), 2); await undo(); });
  await step('inside, In shows the same group, and gives it on', async () => {
    await a.twice(title('world')); await a.wait(200); await fit(); assert.ok(await a.has(line('out', 'in', 'Camera'))); assert.ok(await a.has(line('in', 'eye', 'Camera'))); await a.drag(grip('out', 'in', 'Camera'), grip('in', 'eye', 'Camera')); assert.match(await toast(), /Camera: 7 joined\. Not: Fog/); assert.equal((await between('in', 'eye', 'world')).length, 7); await a.wait(80); await fit();
  });
  await step('onto the edge: Out gets the group of a node', async () => {
    await undo(); await a.drag(grip('in', 'eye', 'Camera'), `.r.new[data-node="in"]`); assert.match(await toast(), /The world has Camera 2 now, with 8 inputs/); assert.equal((await part('world')).inputs.filter(p => p.group === 'Camera 2').length, 8); await fit();
  });
  await step('saved and read again, it is the same', async () => { const { openProject, saveProject } = await import('@artlux/ix-project'), p = await a.project(p => p), r = openProject(saveProject(p)); assert.ok(r.ok); assert.deepEqual(r.project.blocks.world.inputs, p.blocks.world.inputs); assert.ok(p.blocks.world.inputs.some(x => x.group === 'Camera 2')); });
  await a.page.close();
  return count;
};
/** The same wires with groups and without: what one image of a moving node costs. */
exports.cablesSpeed = async b => {
  const cost = async q => { const a = await open(b, 1440, 900, q); await a.wait(600); const r = await a.page.evaluate(async () => { const t = [], e = document.querySelector('[data-n="n5"] > .h'), r = e.getBoundingClientRect(), x = r.x + 40, y = r.y + 8, ev = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, buttons: type === 'pointerup' ? 0 : 1, button: 0 }); e.dispatchEvent(ev('pointerdown', x, y)); for (let i = 1; i <= 60; i++) { await new Promise(requestAnimationFrame); const s = performance.now(); window.dispatchEvent(ev('pointermove', x + 5 + i, y + i)); t.push(performance.now() - s); } window.dispatchEvent(ev('pointerup', x + 65, y + 60)); t.sort((a, b) => a - b); return { mid: t[30], most: t[58], wires: window.demo.project.root.wires.length, paths: document.querySelectorAll('.ws path').length }; }); await a.page.close(); return r; };
  const plain = await cost('?cables=600&plain-pins'), grouped = await cost('?cables=600');
  console.log(`ok  ${grouped.wires} wires, one node in the hand: ${grouped.mid.toFixed(2)} ms as cables (most ${grouped.most.toFixed(2)}, ${grouped.paths} lines), ${plain.mid.toFixed(2)} ms one by one (most ${plain.most.toFixed(2)}, ${plain.paths} lines)`);
  assert.equal(grouped.wires, 600); assert.ok(grouped.mid <= plain.mid * 1.2 + 0.5, 'cables cost no more than their wires');
};
