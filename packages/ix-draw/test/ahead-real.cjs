// What is switched off is made ready beforehand, in a window that nobody sees: `node packages/ix-draw/test/ahead-real.cjs`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict');
(async () => {
  const w = await require('./window.cjs').open('ahead.html'); let bad = 0; const step = async (name, f, check) => { let r; try { r = await w.run(f); check(r); console.log(`ok   ${name}`, JSON.stringify(r).slice(0, 700)); } catch (e) { bad++; console.log(`BAD  ${name}: ${e.message}`, JSON.stringify(r)); } };
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.ahead; i++) await new Promise(q => setTimeout(q, 20)); })()');
    await step('nobody sees or hears it, and switched on it is whole at once', async () => window.ahead.ready(), r => {
      assert.equal(r.preparing, false); assert.equal(r.unseen, 0); assert.equal(r.said, 0); assert.deepEqual(r.read, ['a.glb', 'b.glb', 'c.glb']); assert.deepEqual(r.waits, []); assert.deepEqual(r.slept, []); assert.ok(r.grew > 60);
      for (const k of ['after', 'third', 'last']) assert.deepEqual({ p: r[k].programs, g: r[k].geometries }, { p: r.before.programs, g: r.before.geometries }, k); assert.ok(r.whole <= 2 && r.other <= 2, `${r.whole} ${r.other}`);
    });
    await step('a picture in a model is opened without an address, and is the same one', async () => window.ahead.direct(), r => { assert.equal(r.ours, 0); assert.ok(r.theirs > 0 && r.seen > 1000); assert.equal(r.apart, 0); assert.equal(r.wide, 1024); assert.equal(r.same[0], r.same[1]); });
    await step('models for later are opened one after the other, and at once for who is seen', async () => window.ahead.line(), r => { assert.ok(r.first <= 1 && r.hurried < 60, `${r.first} ${r.hurried}`); assert.ok(r.most <= 6, `${r.most} in one image`); assert.deepEqual([r.all, r.open], [40, 40]); });
    await step('a picture on a material that is still being opened: nothing, or the one before, never the plain colour', async () => window.ahead.opens(), r => { assert.deepEqual(r, { before: [0, true], red1: ['100', false], between: ['100', true], green1: ['010', false], gone: [true, false] }); });
    await step('a flat layer that is one switch away is drawn once before the piece counts as ready, and only then', async () => window.ahead.first(), r => { assert.deepEqual([r.with.layer, r.with.again, r.without.layer], [true, 0, false]); assert.ok(r.with.ms < 3000); });
    await step('the same picture in two models is there once', async () => window.ahead.once(), r => { assert.ok(r.two.b - r.one.b < 1e6, JSON.stringify(r)); assert.ok(r.other.b - r.one.b > 4e6); assert.ok(r.two.p > 50); });
    await step('a full card: only what is seen', async () => window.ahead.full(), r => { assert.ok(r.bytes < 26e6, String(r.bytes)); assert.equal(r.preparing, false); assert.ok(r.on > 1000); assert.ok(r.same <= 2, `another picture than with much room: ${r.same}`); });
    await step('switched on in the middle of it: whole all the same', async () => window.ahead.early(), r => { for (const v of r.out) assert.ok(v <= 2, String(r.out)); });
    await step('a store of models that are switched off: the next scene has its model at once', async () => window.ahead.store(), r => { assert.deepEqual([r.with.early, r.with.read], [['c.glb'], ['c.glb']], 'read once, before'); assert.deepEqual([r.with.images, r.with.whole <= 2], [1, true]); assert.deepEqual(r.without.early, []); assert.ok(r.without.images > 1); assert.ok(r.with.seen > 500); });
    await step('no image waits for a shader: neither for what is made ready beforehand, nor for what is seen at once', async () => window.ahead.links(), r => {
      assert.deepEqual(r.hidden.before, []); assert.deepEqual(r.hidden.after, []); assert.equal(r.hidden.now, 0, 'nothing is made when it is switched on'); assert.deepEqual(r.first.late, []); assert.ok(r.first.made > 15); assert.ok(r.hidden.seen > 10000 && r.hidden.seen === r.first.seen);
    });
    await step('a sky goes to the card in pieces, its light is made without waiting, and both are still there when it is seen much later', async () => window.ahead.sky(), r => { for (const x of [r.hidden, r.first]) { assert.equal(x.late, 0); assert.ok(x.most > 1e6 && x.most <= 4.1e6, `${x.most} bytes in one image`); assert.equal(x.picture, 480 * 270); } assert.deepEqual([r.hidden.images, r.hidden.again], [1, 0]); assert.ok(r.apart <= 1, String(r.apart)); });
    await step('clear things with two sides: ready some time, and no shaders are asked for while nothing changes', async () => window.ahead.sides(), r => { assert.equal(r.preparing, false, `not ready after ${r.images} images`); assert.deepEqual([r.quiet, r.made, r.waits], [0, 0, []]); assert.ok(r.on > 5000 && r.apart <= 2, `${r.on} ${r.apart}`); });
    await step('the code of an author: the scene asks for it with its own lamps at once, and not after the one made apart', async () => window.ahead.own(), r => { assert.ok(r.apart >= 1 && r.scene >= 1, JSON.stringify(r)); });
    await step('a heavy scene that nobody made ready: it comes in small steps too', async () => window.ahead.heavy(), r => { assert.ok(r.all > 24e6, `${r.all} bytes`); assert.ok(r.most <= 4.5e6, `${r.most} bytes in one image`); assert.equal(r.ready, 3); assert.ok(r.images < 60 && r.seen > 5000 && r.apart <= 2, `${r.images} ${r.seen} ${r.apart}`); });
    const said = w.errors.filter(x => !/X4122|X4000/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
