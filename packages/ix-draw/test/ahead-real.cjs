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
    const said = w.errors.filter(x => !/X4122|X4000/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
