// ForEach and Repeat on the canvas. `node test/walk.cjs frames`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const n = id => `[data-n="${id}"]`, title = id => `${n(id)} > .h .nm`, dot = (side, id, pin) => `.r.${side}[data-node="${id}"][data-pin="${pin}"] .s`;
exports.frames = async (b, w, h, looks, shots) => {
  let count = 0, a;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-frames-${String(count).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(name); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const past = () => a.project((p, d) => d.history.past.length), toast = () => a.text('.toast'), z = async (times = 1) => { for (let i = 0; i < times; i++) await a.key('z', 'Control'); }, fit = async () => { await a.button('Fit'); await a.wait(120); };
  const until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const part = id => a.page.evaluate(id => window.demo.project.blocks[id], id), root = () => a.project(p => p.root), sel = () => a.page.evaluate(() => [...document.querySelectorAll('.n.sel')].map(e => e.dataset.n).sort()), box = s => a.page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, s), problems = () => a.project((p, d) => d.problems.map(x => x.text));
  const inside = async (id, fx = 0.6, fy = 0.85) => { const r = await box(`${n(id)} > .fr-in`); return [r.x + r.w * fx, r.y + r.h * fy]; };

  /** Until its small things can be read and pressed. */
  const near = async s => { for (let i = 0; i < 12 && await a.has('.cv.far, .cv.less'); i++) { await a.page.mouse.move(...await a.at(s)); await a.page.mouse.wheel({ deltaY: -120 }); await a.wait(60); } };
  // ── around nodes that are there ──
  a = await open(b, w, h, '?frames=loose'); await fit();
  let made;
  await step('Ctrl+Shift+G around two', async () => {
    const at = await box(n('damper')); await a.click(title('mul')); await a.page.keyboard.down('Shift'); await a.click(title('damper')); await a.page.keyboard.up('Shift'); assert.deepEqual(await sel(), ['damper', 'mul']); assert.ok(await a.page.evaluate(() => [...document.querySelectorAll('.insp button')].some(e => e.textContent === 'ForEach around them')));
    await a.key('g', 'Control', 'Shift'); const r = await root(); made = Object.keys(r.nodes).find(k => r.nodes[k].use.startsWith('block:')); assert.ok(made); assert.deepEqual(await sel(), [made]); assert.equal(await past(), 1);
    const p = await part(r.nodes[made].use.slice(6)); assert.equal(p.region.kind, 'each'); assert.equal(p.inputs[0].edge, 'split'); assert.equal(p.inputs[1].edge, undefined, 'the wave goes to all runs');
    const now = await box(n('damper')); assert.ok(Math.abs(now.x - at.x) < 1.5 && Math.abs(now.y - at.y) < 1.5, `it stays where it was: ${JSON.stringify([at, now])}`);
    await until('twenty runs', async () => (await a.text(`${n(made)} .runs .of`)) === '1 of 20'); assert.deepEqual(await problems(), []);
  });
  await fit();
  await step('it is stepped through, and only what is looked at changes', async () => {
    await near(n('mul'));
    const say = () => a.text(`${n(made)} .runs .of`), item = () => a.page.evaluate(() => document.querySelector('[data-n="mul"] .r.i[data-pin="A"] [data-live], [data-n="mul"] .r.i[data-pin="A"] .v')?.textContent), one = await item(); await a.click(`${n(made)} .runs .x:last-child`); assert.equal(await say(), '2 of 20'); await a.wait(80); assert.notEqual(await item(), one, 'the item of the second run'); await a.click(`${n(made)} .runs .x`); await a.click(`${n(made)} .runs .x`); assert.equal(await say(), '20 of 20'); await a.click(`${n(made)} .runs .of`); await a.page.keyboard.type('12'); await a.page.keyboard.press('Enter'); await a.wait(80); assert.equal(await say(), '12 of 20'); assert.equal(await past(), 1, 'nothing to undo');
  });
  await step('a node inside is chosen, moved, removed, and undone', async () => {
    await a.click(title('mul')); assert.deepEqual(await sel(), ['mul']); assert.match(await a.text('.insp .title'), /\*|Multiply/); const p = await a.at(title('mul')); await a.drag(title('mul'), [p[0] + 30, p[1] + 40]); assert.equal(await past(), 2); await a.key('ArrowRight'); assert.ok(await past() >= 2); await a.key('Delete'); assert.equal(await a.has(n('mul')), false); await z(); assert.ok(await a.has(n('mul'))); await a.click(title('mul')); await a.key('Escape'); assert.deepEqual(await sel(), [made], 'Escape goes to the frame'); while (await past() > 1) await z();
  });
  await step('out over the edge, and in again, with its wires', async () => {
    const use = (await root()).nodes[made].use.slice(6), wide = await box(n(made)); const to = [wide.x + wide.w / 2, wide.b + 60]; let says;
    await a.drag(title('damper'), to, async () => { says = await a.text('.hint'); await shot('over-out'); }); assert.match(says, /Goes out of/); let r = await root(); const out = Object.keys(r.nodes).find(k => /damper/.test(r.nodes[k].use)); assert.ok(out, `it stands outside: ${await toast()}`); assert.deepEqual(await sel(), [out]); assert.ok((await part(use)).outputs.length); assert.match(await toast(), /no longer fits, and is gone: "ForEach" to "Damper"/, 'a Damper takes no list, and it is said'); assert.ok(r.wires.some(x => x.from[0] === out && x.to[0] === 'slice')); await shot('out'); assert.equal(await past(), 2);
    await a.drag(title(out), await inside(made, 0.7, 0.6), async () => { says = await a.text('.hint'); await shot('over-in'); }); assert.match(says, /Goes into .*once for each/); r = await root(); assert.equal(Object.values(r.nodes).some(x => /damper/.test(x.use)), false); assert.equal(await past(), 3); assert.deepEqual(await problems(), []); await until('it runs', async () => /of 20/.test(await a.text(`${n(made)} .runs .of`))); await z(2);
  });
  await step('Alt keeps it on its side', async () => { const r = await box(n(made)); await a.page.keyboard.down('Alt'); await a.drag(title('slice'), await inside(made)); await a.page.keyboard.up('Alt'); assert.ok((await root()).nodes.slice); await z(); assert.equal(await past(), 1); assert.ok(r); });
  await step('a wire over the edge, in and out', async () => {
    let says; await a.drag(dot('o', 'wave', 'Phase'), dot('i', 'damper', 'Time'), async () => { says = await a.text('.hint'); await shot('over-wire'); }); assert.match(says ?? '', /same for all runs/); const use = (await root()).nodes[made].use.slice(6); let p = await part(use); assert.ok(p.inputs.some(x => x.name === 'Time' && !x.edge)); assert.ok(p.graph.wires.some(x => x.to[0] === 'damper' && x.to[1] === 'Time')); assert.equal(await past(), 2);
    await a.drag(dot('o', 'mul', 'Result'), dot('i', 'slice', 'Index'), async () => { says = await a.text('.hint'); }); assert.match(says ?? '', /as a list of all runs/); assert.equal(await past(), 3); await z(); await a.drag(dot('o', 'mul', 'Result'), dot('i', 'spread', 'Count')); assert.equal(await past(), 2, 'a circle is refused'); assert.ok((await toast()).length > 10); await z(); assert.equal(await past(), 1);
    await a.drag(dot('o', 'spread', 'Values'), dot('i', 'damper', 'Time'), async () => { says = await a.text('.hint'); }); assert.match(says ?? '', /One item for each run/); p = await part(use); assert.equal(p.inputs.filter(x => x.edge === 'split').length, 1, 'the pin that is there is used'); await z();
  });
  await step('a list dropped on the frame as a whole, and the mark', async () => {
    const r = await box(`${n(made)} > .h`); await a.drag(dot('o', 'spread', 'Values'), [r.x + 60, r.y + r.h / 2], () => shot('over-frame')); assert.match(await toast() ?? '', /has it already/); assert.equal(await past(), 1);
    const mark = `${n(made)} .fr-edge.in .mark`, first = async () => (await part((await root()).nodes[made].use.slice(6))).inputs[0].edge; await a.click(mark); assert.equal(await first(), undefined); await a.click(mark); assert.equal(await first(), 'split'); await a.click(mark); await a.click(title(made)); await a.button('Make it a Repeat'); assert.equal(await a.text(title(made)), 'Repeat'); await a.click(mark); assert.equal(await first(), 'carry'); assert.ok((await part((await root()).nodes[made].use.slice(6))).outputs.some(x => x.edge === 'carry')); await shot('carry'); await a.click(mark); assert.equal(await first(), 'split'); await z(6); assert.equal(await past(), 1);
  });
  await step('larger with the corner, folded, and open again', async () => {
    const was = await box(n(made)), c = await a.at(`${n(made)} > .corner`); await a.drag(`${n(made)} > .corner`, [c[0] + 90, c[1] + 70]); const now = await box(n(made)); assert.ok(now.w > was.w + 40 && now.h > was.h + 30); assert.equal(await past(), 2, 'one step'); await z();
    await a.click(`${n(made)} .runs .x:last-child`); await a.click(`${n(made)} .runs .x:last-child`); assert.equal(await a.text(`${n(made)} .runs .of`), '3 of 20'); await a.click(`${n(made)} > .h .fold`); await a.wait(80); assert.equal(await a.has(`${n(made)} > .fr-in`), false); assert.equal(await a.text(`${n(made)} .runs .of`), '3 of 20'); await shot('folded'); await a.click(`${n(made)} > .h .fold`); assert.ok(await a.has(`${n(made)} > .fr-in`)); assert.equal(await past(), 1);
  });
  await step('a copy has an inside of its own', async () => {
    await a.click(title(made)); await a.key('d', 'Control'); let r = await root(); const two = Object.keys(r.nodes).filter(k => r.nodes[k].use.startsWith('block:')); assert.equal(two.length, 2); assert.notEqual(r.nodes[two[0]].use, r.nodes[two[1]].use); await z(); await a.click(title('damper')); await a.clip('copy'); await a.move(await inside(made, 0.8, 0.9)); await a.clip('paste'); const use = (await root()).nodes[made].use.slice(6); assert.equal(Object.values((await part(use)).graph.nodes).filter(x => /damper/.test(x.use)).length, 2, `it is pasted where the hand is: ${await toast()}`); await z(); assert.equal(await past(), 1);
  });
  await step('entered alone, and back', async () => {
    await a.twice(title(made)); await a.wait(150); assert.equal(await a.has(n(made)), false); assert.ok(await a.has('.cv > .world > .fr-edge.in')); await fit(); assert.match(await a.text('.crumbs .runs .of'), /of 20/); await shot('alone'); await a.click(title('damper')); assert.deepEqual(await sel(), ['damper']); await a.key('Escape'); assert.deepEqual(await sel(), [made]); await fit();
  });
  await step('the frame is taken away, and all is as before', async () => { await a.click(title(made)); await a.button('Take the frame away'); const r = await root(); assert.equal(Object.values(r.nodes).some(x => x.use.startsWith('block:')), false); assert.equal(r.wires.length, 4); assert.match((await problems()).join(), /^damper: Input takes one value/, 'as it was before the frame'); await z(2); assert.equal(await past(), 0); assert.equal(await a.has('.fr'), false); });
  await step('from the browser: empty, then with nodes in it', async () => {
    for (const [word, name] of [['foreach', 'ForEach'], ['for loop', 'ForEach'], ['repeat', 'Repeat'], ['loop', 'ForEach']]) { await a.twice(await a.empty()); await a.page.keyboard.type(word); await a.wait(90); assert.equal(await a.text('.found .on b'), name, word); if (word !== 'loop') await a.key('Escape'); }
    await shot('browser'); await a.page.keyboard.press('Enter'); await a.wait(150); const id = (await sel())[0]; assert.ok(await a.has(`${n(id)}.fr .fr-empty`)); await fit(); await shot('empty-frame'); await a.twice(await inside(id, 0.5, 0.5)); await a.page.keyboard.type('automata'); await a.wait(90); assert.match(await a.page.evaluate(() => [...document.querySelectorAll('.found .item')].map(e => e.textContent).find(t => t.startsWith('Automata')) ?? ''), /Not here: it does not run in ForEach\. States belong/); await shot('not-here'); await a.page.keyboard.press('Escape'); await a.wait(60); await a.twice(await inside(id, 0.5, 0.5)); await a.page.keyboard.type('damper'); await a.wait(90); await a.page.keyboard.press('Enter'); await a.wait(150); const p = await part((await root()).nodes[id].use.slice(6)); assert.equal(Object.values(p.graph.nodes).filter(x => /damper/.test(x.use)).length, 1); assert.equal(await past(), 2); await fit();
    // The free place of an edge: a wire makes the input.
    await a.drag(dot('o', 'spread', 'Values'), `${n(id)} .r.i .s`); await z(await past()); assert.equal(await past(), 0);
  });
  await a.page.close();

  // ── one in another ──
  a = await open(b, w, h, '?frames'); await fit();
  await step('nested, each with its own runs', async () => {
    await until('its runs', async () => (await a.text(`${n('fish')} > .h .of`)) === '1 of 20' && (await a.text(`${n('arms')} > .h .of`)) === '1 of 6'); assert.deepEqual(await problems(), []); await near(title('arms')); await a.click(`${n('arms')} > .h .runs .x:last-child`); assert.equal(await a.text(`${n('arms')} > .h .of`), '2 of 6'); assert.equal(await a.text(`${n('fish')} > .h .of`), '1 of 20'); assert.equal(await a.text(`${n('sum')} > .h .of`), '1 of 20');
    await a.click(title('mul')); assert.deepEqual(await sel(), ['mul']); await a.key('Escape'); assert.deepEqual(await sel(), ['arms']); await a.key('Escape'); assert.deepEqual(await sel(), ['fish']); await a.key('Escape'); assert.deepEqual(await sel(), []);
  });
  await step('a frame in a block: it runs there, one steps through it, and back', async () => {
    await fit(); await a.click(title('fish')); await a.key('g', 'Control'); const id = (await sel())[0]; assert.ok((await root()).nodes[id]?.use.startsWith('block:') && !(await root()).nodes.fish); assert.deepEqual(await problems(), []);
    await a.twice(title(id)); await a.wait(150); await until('its runs', async () => (await a.text(`${n('fish')} > .h .of`)) === '1 of 20' && (await a.text(`${n('arms')} > .h .of`)) === '1 of 6'); await fit(); await near(title('arms')); await a.click(`${n('arms')} > .h .runs .x:last-child`); assert.equal(await a.text(`${n('arms')} > .h .of`), '2 of 6'); await fit(); await shot('in-a-block');
    await a.key('Escape'); await a.key('Escape'); await z(await past()); assert.ok((await root()).nodes.fish); await fit();
  });
  await step('the tree goes to a node in a frame', async () => { await a.key('t'); await a.page.evaluate(() => { const o = [...document.querySelectorAll('.tr-row')].find(e => e.textContent.includes('Fish')); o.querySelector('.fold').click(); }); await a.wait(80); await a.page.evaluate(() => [...document.querySelectorAll('.tr-row')].find(e => e.textContent.includes('Damper')).querySelector('.go-to').click()); await a.wait(120); assert.ok(await a.has(`${n('fish')} .fr-in`), 'the frame stays open around it'); assert.deepEqual(await sel(), ['slow']); await a.key('t'); await fit(); });
  await step('Repeat: a round after the other', async () => { await near(title('sum')); for (let i = 0; i < 3; i++) await a.click(`${n('sum')} .runs .x:last-child`); assert.equal(await a.text(`${n('sum')} .of`), '4 of 20'); });
  await step('far away only the names', async () => { await a.page.mouse.move(...await a.empty()); for (let i = 0; i < 6; i++) await a.page.mouse.wheel({ deltaY: 240 }); await a.wait(150); await shot('far'); await fit(); });
  await a.page.close(); return count;
};
/** Three frames with twenty nodes in each, all of it moving, and one node dragged. */
exports.framesSpeed = async b => {
  const a = await open(b, 1440, 900, '?frames=60'); await a.button('Fit'); await a.wait(400);
  const t = await a.page.evaluate(() => new Promise(done => { const l = []; let was = performance.now(); const f = now => { l.push(now - was); was = now; if (l.length < 181) requestAnimationFrame(f); else done(l.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); }));
  console.log(`  3 frames, 60 nodes, 20 runs each: median ${t[90].toFixed(1)} ms, p95 ${t[171].toFixed(1)}, worst ${t.at(-1).toFixed(1)}`);
  const p = await a.at('[data-n="n7"] > .h .nm'), m = a.page.mouse; await m.move(...p); await m.down();
  const d = a.page.evaluate(() => new Promise(done => { const l = []; let was = performance.now(); const f = now => { l.push(now - was); was = now; if (l.length < 91) requestAnimationFrame(f); else done(l.slice(1).sort((x, y) => x - y)); }; requestAnimationFrame(f); }));
  for (let i = 0; i < 60; i++) await m.move(p[0] + i * 2, p[1] + (i % 9)); const l = await d; await m.up(); console.log(`  while a node is dragged: median ${l[45].toFixed(1)} ms, p95 ${l[85].toFixed(1)}`); assert.deepEqual(a.errors, []); await a.page.close();
};
