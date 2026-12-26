// Live pictures: on a node, in windows, beside the canvas, at a wire. `node test/walk.cjs looks`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
exports.pictures = async (b, w, h, looks, shots) => {
  const a = await open(b, w, h, '?draw'); let count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-looks-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${count}-${name}`); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const past = () => a.project((p, d) => d.history.past.length), until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const views = () => a.page.evaluate(() => Object.fromEntries([...window.demo.looks.asked.views].map(([k, v]) => [k.replace(/^\d+\//, ''), v]))), asked = () => a.page.evaluate(() => window.demo.looks.asked.looks);
  const win = n => `.viewers .viewer[data-viewer="${n}"]`, box = s => a.page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }, s), tool = (n, t) => a.click(`[data-viewer="${n}"] .t-${t}`);
  /** Is anything drawn there? */
  const ink = s => a.page.evaluate(s => { const c = document.querySelector(s); if (!c || c.width < 32) return false; const k = Object.assign(document.createElement('canvas'), { width: 200, height: 120 }), x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 200, 120); const d = x.getImageData(0, 0, 200, 120).data, first = d.slice(0, 3).join(); for (let i = 0; i < d.length; i += 4) if (d.slice(i, i + 3).join() !== first) return true; return false; }, s);
  await a.button('Fit'); await a.wait(200);
  await step('pictures on the nodes; a filter is folded', async () => {
    for (const n of ['scene', 'see', 'sheet', 'own']) await until(`a picture on ${n}`, () => ink(`[data-n="${n}"] > .look canvas`)); assert.equal(await a.has('[data-n="blur"] > .look'), false); assert.equal(await a.has('[data-n="box"] > .look'), false);
    const r = await box('[data-n="sheet"] > .look'), q = await box('[data-n="scene"] > .look'); assert.ok(Math.abs(r[2] / r[3] - 1) < 0.05, `${r}`); assert.ok(Math.abs(q[2] / q[3] - 16 / 9) < 0.08, `${q}`);
  });
  await step('fold and unfold: no edit', async () => {
    const n = await asked(); await a.click('[data-n="blur"] .fold'); await until('the filter shows it', () => ink('[data-n="blur"] > .look canvas')); assert.equal(await asked(), n + 1); await a.click('[data-n="scene"] .fold'); assert.equal(await a.has('[data-n="scene"] > .look'), false); await a.click('[data-n="blur"] .fold'); await a.click('[data-n="scene"] .fold'); await a.wait(150); assert.equal(await asked(), n); assert.equal(await past(), 0);
  });
  await step('three in windows, moved and sized', async () => {
    await a.twice('[data-n="scene"] > .look'); await until('its window', () => ink(`${win('scene')} canvas`)); assert.match(await a.text(`${win('scene')} .bar`), /Boxes1920 × 1080/); await a.wait(100); const r = await box(`${win('scene')} canvas`); assert.ok(Math.abs(r[2] / r[3] - 16 / 9) < 0.03, `${r}`);
    const [x, y, ww] = await box(win('scene')); await a.drag(`${win('scene')} .name`, [x - 260, y + 60]); const m = await box(win('scene')); assert.ok(m[0] < x - 150, `${m}`); await a.drag([m[0] + m[2] - 1, m[1] + m[3] - 1], [m[0] + m[2] + 60, m[1] + m[3] + 40]); const s = await box(win('scene')); assert.ok(s[2] > ww + 20, `${s}`);
    await a.page.evaluate(() => { for (const n of ['sheet', 'see']) document.querySelector(`[data-n="${n}"] .x:not(.fold)`).click(); }); await until('all three', () => a.count('.viewers .viewer').then(n => n === 3)); await until('the flat one', () => ink(`${win('sheet')} canvas`)); assert.equal(await past(), 0);
    await tool('see', 'close'); await tool('sheet', 'close'); assert.equal(await a.count('.viewers .viewer'), 1);
  });
  await step('the mouse turns, moves and comes nearer', async () => {
    const s = `${win('scene')} canvas`, c = await a.at(s), v = async () => (await views()).scene?.camera?.orbit; assert.equal(await v(), undefined);
    await a.drag(c, [c[0] + 50, c[1] + 20]); const one = await v(); assert.ok(one.yaw < 0 && one.pitch > 0.05, JSON.stringify(one)); await a.page.mouse.move(...c); await a.page.mouse.down({ button: 'right' }); await a.page.mouse.move(c[0] + 30, c[1], { steps: 4 }); await a.page.mouse.up({ button: 'right' }); const two = await v(); assert.notDeepEqual(two.target, one.target); assert.equal(two.yaw, one.yaw);
    await a.page.mouse.wheel({ deltaY: -300 }); await a.wait(80); assert.ok((await v()).distance < two.distance); await a.wait(300); assert.ok((await v()).distance < two.distance, 'kept when the hand rests'); assert.equal(await past(), 0);
  });
  await step('its keys', async () => {
    await a.key('F2'); await until('the speed', async () => /60 images\/s · 1.2 ms · 200 copies/.test(await a.text(`${win('scene')} .numbers`))); await a.key('F4'); assert.equal((await views()).scene.helpers, true); await a.key('F2'); await a.key('F4');
    const small = await box(win('scene')); await a.key('F11'); assert.ok((await box(win('scene')))[2] > small[2] * 1.2); await shot('big'); await a.key('Escape'); assert.deepEqual(await box(win('scene')), small);
  });
  await step('keep this view: one camera, wired, in one step', async () => {
    const o = (await views()).scene.camera.orbit; await a.button('Keep this view'); assert.equal(await past(), 1); const w = await a.project(p => p.root.wires.find(w => w.to[0] === 'scene' && w.to[1] === 'Camera')), n = await a.page.evaluate(id => window.demo.project.root.nodes[id], w.from[0]); assert.equal(n.use, 'artlux/orbit-camera@1'); assert.ok(Math.abs(n.in.Yaw.value - o.yaw) < 1e-3); assert.equal((await views()).scene, undefined);
    await a.key('r'); await a.click('.crumbs'); await a.key('z', 'Control'); assert.equal(await past(), 0); assert.equal(await a.project(p => p.root.wires.some(w => w.to[1] === 'Camera')), false);
  });
  await step('beside the canvas, and out again', async () => {
    await tool('scene', 'dock'); await until('a pane', () => ink('.viewer.docked canvas')); assert.equal(await a.count('.viewers .viewer'), 0); assert.ok(await a.has('[data-n="scene"]')); await shot('docked'); await tool('scene', 'out'); await until('a window', () => ink(`${win('scene')} canvas`)); assert.equal(await a.has('.docked'), false);
  });
  await step('it stays when one enters a block', async () => { await a.button('Fit'); await a.page.evaluate(() => document.querySelector('[data-n="part"] .x').click()); await until('inside', () => a.has('[data-n="inner"]')); assert.ok(await ink(`${win('scene')} canvas`)); await a.page.evaluate(() => document.querySelector('.crumbs button').click()); await a.wait(200); });
  await step('its node is gone, so is the window; undone, it is back', async () => { await a.page.evaluate(() => document.querySelector('[data-viewer="scene"] .t-close').click()); await a.twice('[data-n="scene"] > .look'); await a.wait(200); await a.click('[data-n="scene"] > .h .nm'); await a.key('Delete'); assert.equal(await a.has(win('scene')), false); await a.key('z', 'Control'); await until('it is back', () => ink(`${win('scene')} canvas`)); await tool('scene', 'close'); assert.deepEqual(await views(), {}); });
  await step('at a wire: what goes through it', async () => {
    const p = await a.page.evaluate(() => { for (const e of document.querySelectorAll('path[data-wire]')) if (e.dataset.wire.includes('"Entity"')) { const l = e.getTotalLength(), m = e.getScreenCTM(); for (let i = 0.2; i < 0.8; i += 0.05) { const q = e.getPointAtLength(l * i).matrixTransform(m), t = document.elementFromPoint(q.x, q.y); if (t?.dataset?.wire === e.dataset.wire) return [q.x, q.y]; } } return null; }); assert.ok(p, 'a wire under the hand');
    await a.page.mouse.move(p[0] - 1, p[1]); await a.page.mouse.move(...p, { steps: 3 }); await until('the picture', () => ink('.tip .look canvas')); assert.match(await a.text('.tip'), /Entity/); const t = await box('.tip .look'), c = await box('.tip .look canvas'); assert.deepEqual(c, t); await shot('tip'); assert.ok(await a.count('path.w.lots') > 0, 'a list is a thicker wire');
  });
  await step('in Details, on top', async () => { await a.click('[data-n="sheet"] > .h .nm'); await until('the picture', () => ink('.insp .look canvas')); assert.match(await a.text('.insp'), /Open the picture/); await a.click('[data-n="own"] > .h .nm'); assert.match(await a.text('.insp'), /Open the code/); });
  await step('a thing dropped on nothing is offered what shows it', async () => {
    await a.button('Fit'); await a.drag('.r.o[data-node="box"][data-pin="Entity"] .s', await a.empty()); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.add .found .item b')].map(e => e.textContent)), ['Renderer', 'Group', 'Touchable', 'CopyToPoints', 'Scatter']); await shot('offered');
    const n = await past(); await a.key('Enter'); assert.equal(await past(), n + 1); assert.equal(await a.project(p => p.root.wires.filter(w => w.from[0] === 'box' && w.to[1] === 'Scene').length), 2); await a.key('z', 'Control'); assert.equal(await past(), n);
  });
  await step('a new Shader begins with a code that runs, and its inputs', async () => {
    const was = await a.project(p => Object.keys(p.root.nodes)), n = await past(); await a.twice(await a.empty()); await a.page.keyboard.type('Shader'); await a.wait(100); await a.key('Enter'); const [id, node] = await a.page.evaluate(was => Object.entries(window.demo.project.root.nodes).find(([k]) => !was.includes(k)), was);
    assert.equal(node.use, 'artlux/shader@1'); for (const pin of ['Zoom', 'Swirl', 'Colour']) assert.ok(await a.has(`[data-node="${id}"][data-pin="${pin}"]`), pin); assert.doesNotMatch(await a.text('.insp'), /void main/); await a.button('Fit'); await until('its picture', () => ink(`[data-n="${id}"] > .look canvas`)); await a.key('z', 'Control'); assert.equal(await past(), n);
  });
  await step('a text changes the picture while it is written: one step, and Escape takes it back', async () => {
    const id = 'words', k = a.page.keyboard, now = () => a.project(p => p.root.nodes.words.in?.Text?.value ?? null), box = '.insp .row textarea[aria-label="Text"]'; await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'words', node: { use: 'artlux/text-2d@1', at: [0, 1600], in: { Text: { value: 'Old' } } } }])); await a.button('Fit'); await a.click(`[data-n="${id}"] > .h .nm`); const n = await past();
    await a.page.evaluate(() => { window.said = []; let p = window.demo.project; const f = () => { if (!window.said) return; if (window.demo.project !== p) { p = window.demo.project; window.said.push([performance.now(), p.root.nodes.words?.in?.Text?.value]); } requestAnimationFrame(f); }; f(); });
    await a.click(box); await k.down('Control'); await k.press('a'); await k.up('Control'); await k.type('Hello you', { delay: 60 }); await until('it is used, and the hand is still in it', async () => await now() === 'Hello you'); assert.ok(await a.page.evaluate(() => document.activeElement.matches('textarea'))); assert.equal(await past(), n + 1, 'one step');
    const said = await a.page.evaluate(() => window.said); assert.ok(said.length >= 3 && said.length <= 6, `${said.length} changes`); assert.ok(said.slice(1).every((x, i) => x[0] - said[i][0] > 150), 'not faster than five in a second');
    await a.key('Escape'); assert.equal(await now(), 'Old'); assert.equal(await past(), n, 'nothing to undo is left'); assert.equal(await a.page.evaluate(b => document.querySelector(b).value, box), 'Old');
    await a.click(box); await k.press('End'); await k.type('er', { delay: 20 }); await a.click('.top .project'); await a.wait(80); assert.equal(await now(), 'Older'); assert.equal(await past(), n + 1); await a.key('z', 'Control'); assert.equal(await now(), 'Old', 'one undo'); await a.page.evaluate(() => { window.said = null; }); await a.key('z', 'Control');
  });
  await step('from one\'s own place in a 3D picture a click presses nothing', async () => {
    const taps = () => a.page.evaluate(() => window.demo.looks.asked.taps.length); await a.button('Fit'); if (!await a.has(win('scene'))) await a.twice('[data-n="scene"] > .look'); await until('the window', () => ink(`${win('scene')} canvas`)); const c = `${win('scene')} canvas`, n = await taps();
    await a.click(c); assert.equal(await taps(), n + 1, 'as the patch says: a tap'); const p = await a.at(c); await a.drag(p, [p[0] + 60, p[1]]); await a.wait(300); assert.equal(await taps(), n + 1, 'a drag turns'); await a.click(c); assert.equal(await taps(), n + 1); await tool('scene', 'close');
  });
  await step('a tap in the picture of the help on touch', async () => {
    const o = await open(b, w, h, '?help=all'), c = '.helpbox .viewer.docked canvas', taps = () => o.page.evaluate(() => window.helpLooks.asked.taps), m = o.page.mouse; await o.click('.rail .learn'); await o.wait(150); await o.page.evaluate(() => document.querySelector('[data-help="artlux/touch-2d@1"]').click()); await o.wait(600);
    const spot = async (x, y) => { const q = await o.page.evaluate(c => { const r = document.querySelector(c).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, c); return [q[0] + q[2] * x, q[1] + q[3] * y]; }, close = (t, x, y) => { assert.equal(t[0], 'renderer'); assert.ok(Math.abs(t[1] - x) < 0.01 && Math.abs(t[2] - y) < 0.01, `${t}`); };
    let p = await spot(0.4, 0.6); await m.click(...p); close((await taps()).at(-1), 0.4, 0.6); await m.move(...p); await m.down(); await m.move(p[0] + 3, p[1] + 2); await m.up(); assert.equal((await taps()).length, 2, 'a hand that shakes'); await m.down(); await o.wait(350); await m.up(); assert.equal((await taps()).length, 2, 'too long');
    await m.move(...await spot(0.5, 0.5)); await m.wheel({ deltaY: -300 }); await o.wait(300); await o.drag(await spot(0.5, 0.5), await spot(0.55, 0.45)); await o.wait(300); assert.equal((await taps()).length, 2, 'moved, not tapped'); p = await spot(0.45, 0.55); await m.click(...p); assert.equal((await taps()).length, 3); close((await taps()).at(-1), 0.45, 0.55); if (shots) await o.shot(path.join(shots, `${w}-looks-tap.png`)); assert.deepEqual(o.errors, []);
    // Where something can be touched the finger pulls that, also beside the picture; with Shift it moves the picture.
    await o.page.evaluate(() => { window.helpLooks.asked.holds = true; }); const held = () => o.page.evaluate(() => window.helpLooks.asked.held.splice(0)), n = (await taps()).length, view = () => o.page.evaluate(() => document.querySelector('.helpbox .viewer.docked .flat').style.transform), was = await view();
    await m.move(...await spot(0.4, 0.5)); await m.down(); await m.move(...await spot(0.6, 0.5)); await m.move(...await spot(1.2, 0.5)); await m.up(); let l = await held(); assert.equal(l[0][0], 'down renderer'); assert.equal(l.at(-1)[0], 'up'); assert.ok(l.slice(1, -1).length >= 2 && l.slice(1, -1).every(x => x[0] === 'move')); assert.ok(Math.abs(l[0][2] - 0.4) < 0.01 && Math.abs(l.at(-1)[2] - 1.2) < 0.01, JSON.stringify(l));
    assert.equal(await view(), was, 'the picture stays'); assert.equal((await taps()).length, n, 'one of both ways, never both'); await o.page.keyboard.down('Shift'); await o.drag(await spot(0.5, 0.5), await spot(0.6, 0.5)); await o.page.keyboard.up('Shift'); await o.wait(300); assert.notEqual(await view(), was); assert.deepEqual(await held(), []);
    const t = o.page.touchscreen, [x1, y1] = await spot(0.3, 0.4), [x2, y2] = await spot(0.6, 0.4), f1 = await t.touchStart(x1, y1), f2 = await t.touchStart(x2, y2); await f1.move(x1 + 30, y1); await f2.move(x2 + 30, y2); await f1.end(); await f2.end(); l = await held(); assert.equal(new Set(l.map(x => x[1])).size, 2, 'two fingers'); assert.deepEqual([l.filter(x => x[0] === 'up').length, l.filter(x => x[2] === -9).length], [2, 0], JSON.stringify(l));
    await m.move(...await spot(0.4, 0.5)); await m.down(); await o.page.keyboard.press('Escape'); await o.wait(200); await m.up(); await o.page.evaluate(() => dispatchEvent(new Event('blur'))); l = await held(); assert.deepEqual([l[0][0], l.at(-1)[0], l.filter(x => x[0] === 'up').length], ['down renderer', 'up', 1], 'it ends once');
    assert.deepEqual(o.errors, []); await o.page.close();
  });
  await a.page.close();
  return count;
};
/** Twenty at once. */
exports.many = async b => {
  const a = await open(b, 1440, 900, '?draw=20'); await a.button('Fit'); await a.wait(600);
  const time = async (name, f) => { const t = a.page.evaluate(() => new Promise(r => { const l = []; let p = performance.now(); const g = () => { const n = performance.now(); l.push(n - p); p = n; if (l.length < 150) requestAnimationFrame(g); else { l.sort((x, y) => x - y); r({ mean: l.reduce((x, y) => x + y) / l.length, p95: l[142] }); } }; requestAnimationFrame(g); })); await f?.(); const r = await t; console.log(`  ${name}: ${r.mean.toFixed(1)} ms an image, 95 in 100 below ${r.p95.toFixed(1)}`); return r; };
  const still = await time('20 live pictures', null), e = await a.empty(), hand = await time('the same under the hand', async () => { await a.page.mouse.move(...e); await a.page.mouse.down({ button: 'middle' }); for (let i = 0; i < 100; i++) { await a.page.mouse.move(e[0] - i, e[1] - i); await a.wait(12); } await a.page.mouse.up({ button: 'middle' }); });
  assert.deepEqual(a.errors, []); assert.ok(still.mean < 18 && hand.mean < 18, 'less than 55 images a second'); await a.page.close();
};
