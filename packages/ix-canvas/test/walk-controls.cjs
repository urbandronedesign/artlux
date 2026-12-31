// The page Controls, its kinds, and a new ThreeJS: `node test/walk.cjs controls`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
exports.controls = async (b, w, h, looks, shots) => {
  const a = await open(b, w, h, '?controls'); let count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-controls-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${count}-${name}`); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; throw e; } };
  const past = () => a.project((p, d) => d.history.past.length), until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const fact = id => a.text(`[data-fact="${id}"] p`), kind = name => a.page.evaluate(n => [...document.querySelectorAll('.kinds button')].find(x => x.textContent === n).click(), name).then(() => a.wait(120)), where = () => a.page.evaluate(() => { const r = document.querySelector('.kinds').getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round); });
  let stood;
  await step('pucks first, with the kinds at the left', async () => {
    await a.rail('Controls'); assert.ok(await a.has('.ixp-design .kinds')); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.kinds button')].map(e => [e.textContent, e.getAttribute('aria-pressed')])), [['Pucks', 'true'], ['Touch', 'false'], ['People', 'false']]); stood = await where();
  });
  await step('touch: the kinds stay in their place', async () => { await kind('Touch'); assert.deepEqual(await where(), stood); assert.equal(await fact('fingers'), '0'); assert.equal(await fact('tap'), '–'); assert.equal(await a.has('.ixp-design'), false); });
  await step('a finger, then its tap', async () => {
    const p = await a.at('.glass'); await a.page.mouse.move(...p); await a.page.mouse.down(); await until('a finger', async () => await a.count('.glass .finger') === 1); assert.match(await fact('fingers'), /^1\d+, \d+ mm/); await shot('finger'); await a.page.mouse.up();
    await until('no finger', async () => await a.count('.glass .finger') === 0); await a.page.mouse.click(...p); await until('a tap', () => a.has('.glass .tap')); assert.match(await fact('tap'), /^\d s ago\d+, \d+ mm/); assert.match(await fact('idle'), /^[01] s/); await until('the time counts', async () => /^2 s/.test(await fact('idle')));
  });
  await step('people: one is put there, walks, and is taken away', async () => {
    await kind('People'); assert.deepEqual(await where(), stood); assert.equal(await fact('people'), '0'); assert.match(await a.text('.listens'), /No People node yet/);
    const [x, y] = await a.at('.floor'); await a.page.mouse.click(x, y); await until('somebody', async () => await a.count('.floor .person') === 1 && await fact('people') === '1');
    await a.page.mouse.move(x, y); await a.page.mouse.down(); await a.page.mouse.move(x + 90, y, { steps: 4 }); await until('they walk', () => a.has('.person path')); await shot('walks'); await a.page.mouse.up(); assert.equal(await a.count('.floor .body'), 1, 'the same one, no second');
    await a.page.evaluate(() => [...document.querySelectorAll('.floor-tools button')].at(-1).click()); await until('nobody', async () => await a.count('.floor .person') === 0); await kind('Touch');
  });
  await step('where the piece listens, and the way there', async () => {
    assert.equal(await a.count('.listen'), 2); assert.match(await a.text('[data-listens="root nobody"]'), /after 20 s/); await a.click('[data-listens="block:stones fingers"]'); await a.wait(300); assert.ok(await a.has('[data-n="fingers"].sel')); assert.equal(await past(), 0);
    await a.rail('Controls'); assert.ok(await a.has('.touch-page'), 'the kind is remembered'); await kind('Pucks'); assert.ok(await a.has('.ixp-design'));
  });
  await step('a new ThreeJS begins with a starter, and its code is no text in Details', async () => {
    await a.rail('Canvas'); await a.button('Fit'); const n = await past(), was = await a.project(p => Object.keys(p.root.nodes)); await a.twice(await a.empty()); await a.page.keyboard.type('ThreeJS'); await a.wait(100); await a.key('Enter'); await a.wait(150);
    const [id, node] = await a.page.evaluate(was => Object.entries(window.demo.project.root.nodes).find(([k]) => !was.includes(k)), was); assert.equal(node.use, 'artlux/three@1'); assert.match(node.set.Code, /BoxGeometry/); assert.ok(JSON.parse(node.set.Pins).inputs.length === 2); assert.equal(await past(), n + 1);
    assert.deepEqual(await a.page.evaluate(id => [...document.querySelectorAll(`[data-node="${id}"][data-pin]`)].map(e => e.dataset.pin).filter(p => p === 'Code' || p === 'Pins'), id), []); assert.ok(await a.has(`.r[data-node="${id}"][data-pin="Colour"]`)); assert.doesNotMatch(await a.text('.insp'), /BoxGeometry|"inputs"/); assert.match(await a.text('.insp'), /Open the code/); assert.match(await a.text('.insp'), /Space/);
    await a.twice(`[data-n="${id}"] > .h .nm`); await a.wait(100); assert.ok(await a.has('.dock .ixk'), 'its code opens'); await shot('three'); await a.click(`[data-n="${id}"] > .h`).catch(() => {}); await a.page.evaluate(() => document.querySelector('.ixc').focus()); await a.key('z', 'Control'); assert.equal(await past(), n);
  });
  await a.page.close();
  const r = await open(b, w, h, '?room'), wait = async (what, f) => { for (let t = 0; t < 4000; t += 50) { if (await f()) return; await r.wait(50); } throw new Error(`${w}x${h}, a room without a table: it never happens: ${what}`); }; count++;
  assert.deepEqual(await r.project(p => Object.values(p.room.outputs).map(o => o.kind)), ['screen', 'screen']); await r.rail('Controls'); assert.ok(await r.has('.glass.floor'), 'People is first where no table is'); const kinds = page => page.page.evaluate(() => [...document.querySelectorAll('.kinds button')].map(e => e.textContent)); assert.deepEqual(await kinds(r), ['People'], 'no pucks and no fingers without a table and a screen that listens'); assert.match(await r.text('.listens'), /People/);
  await r.page.evaluate(() => document.querySelector('[aria-label="Width of the floor"]').focus()); await r.page.keyboard.type('12.8'); await r.key('Enter'); await r.wait(150);
  await r.page.mouse.click(...await r.at('.floor')); await wait('somebody', async () => await r.count('.floor .person') === 1); if (shots) await r.shot(path.join(shots, `${w}-controls-room.png`));
  const box = await r.page.evaluate(() => { const b = document.querySelector('.glass.floor').getBoundingClientRect(); return b.width / b.height; }); assert.ok(Math.abs(box - 12.8 / 3.6) < 0.1, `as wide as two pictures: ${box}`); assert.deepEqual(await r.page.evaluate(looks), []); assert.deepEqual(r.errors, []);
  await r.page.close();
  const t = await open(b, w, h, '?room=touch'), until2 = async (what, f) => { for (let k = 0; k < 4000; k += 50) { if (await f()) return; await t.wait(50); } throw new Error(`${w}x${h}, fingers on a screen: it never happens: ${what}`); }; count++;
  await t.rail('Controls'); assert.ok(await t.has('.glass.floor'), 'a People node goes before a screen'); assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('.kinds button')].map(e => e.textContent)), ['Touch', 'People']);
  await t.page.evaluate(() => document.querySelector('.kinds button').click()); await t.wait(150);
  assert.deepEqual(await t.page.evaluate(() => [...document.querySelectorAll('[data-screen]')].map(e => e.dataset.screen)), ['left'], 'only the screen that is heard'); assert.doesNotMatch(await t.text('.touch-page'), /table|puck/i);
  await t.page.mouse.move(...await t.at('[data-screen]')); await t.page.mouse.down(); await until2('a finger, and the piece hears it', async () => await t.count('[data-screen] .finger') === 1 && await t.project((p, d) => d.sim.out.values['0/hands']?.Count) === 1); if (shots) await t.shot(path.join(shots, `${w}-controls-screens.png`)); await t.page.mouse.up();
  await until2('gone', async () => await t.count('[data-screen] .finger') === 0 && await t.project((p, d) => d.sim.out.values['0/hands']?.Count) === 0); assert.deepEqual(await t.page.evaluate(looks), []); assert.deepEqual(t.errors, []);
  await t.page.close();
  return count;
};
