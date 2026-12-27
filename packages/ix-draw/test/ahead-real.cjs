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
    await step('the same picture in two models is there once', async () => window.ahead.once(), r => { assert.ok(r.two.b - r.one.b < 1e6, JSON.stringify(r)); assert.ok(r.other.b - r.one.b > 4e6); assert.ok(r.two.p > 50); });
    await step('a full card: only what is seen', async () => window.ahead.full(), r => { assert.ok(r.bytes < 26e6, String(r.bytes)); assert.equal(r.preparing, false); assert.ok(r.on > 1000); assert.ok(r.same <= 2, `another picture than with much room: ${r.same}`); });
    await step('switched on in the middle of it: whole all the same', async () => window.ahead.early(), r => { for (const v of r.out) assert.ok(v <= 2, String(r.out)); });
    await step('a store of models that are switched off: the next scene has its model at once', async () => window.ahead.store(), r => { assert.deepEqual([r.with.early, r.with.read], [['c.glb'], ['c.glb']], 'read once, before'); assert.deepEqual([r.with.images, r.with.whole <= 2], [1, true]); assert.deepEqual(r.without.early, []); assert.ok(r.without.images > 1); assert.ok(r.with.seen > 500); });
    await step('no image waits for a shader: neither for what is made ready beforehand, nor for what is seen at once', async () => window.ahead.links(), r => {
      assert.deepEqual(r.hidden.before, []); assert.deepEqual(r.hidden.after, []); assert.equal(r.hidden.now, 0, 'nothing is made when it is switched on'); assert.deepEqual(r.first.late, []); assert.ok(r.first.made > 15); assert.ok(r.hidden.seen > 10000 && r.hidden.seen === r.first.seen);
    });
    await step('a sky goes to the card in pieces, its light is made without waiting, and both are still there when it is seen much later', async () => window.ahead.sky(), r => { for (const x of [r.hidden, r.first]) { assert.equal(x.late, 0); assert.ok(x.most > 1e6 && x.most <= 4.1e6, `${x.most} bytes in one image`); assert.equal(x.picture, 480 * 270); } assert.deepEqual([r.hidden.images, r.hidden.again], [1, 0]); assert.ok(r.apart <= 1, String(r.apart)); });
    const said = w.errors.filter(x => !/X4122|X4000/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
