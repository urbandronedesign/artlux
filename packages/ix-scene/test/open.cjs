// node packages/ix-scene/test/open.cjs: pictures and models of a project are opened without `URL.createObjectURL`, which lets the page stand still, and look as they did with it. Drawn by the processor, nobody sees a window.
const assert = require('node:assert/strict'), { start } = require('./browser.cjs');
(async () => {
  const b = await start('open.html'); let bad = 0; const step = async (name, f, check) => { let r; try { r = await b.page.evaluate(f); check(r); console.log(`ok   ${name}`); } catch (e) { bad++; console.log(`BAD  ${name}: ${e.message}`, JSON.stringify(r)); } };
  try {
    await step('drawings, turned photos and odd files look the same, in a node and in code', 'pictures()', r => {
      for (const [name, x] of Object.entries(r.out)) assert.deepEqual({ ...x, space: 0 }, { wrong: '', calls: 0, size: x.was, was: x.was, node: 0, code: 0, space: 0 }, name);
      assert.deepEqual(r.out['turned.jpg'].was, [200, 320]); assert.deepEqual(r.out['sized.svg'].was, [180, 120]); assert.equal(Object.keys(r.out).length, 7);
      assert.equal(r.wrong, 'broken.png: This is no image a browser can show.'); assert.equal(r.broken, 'refused');
    });
    await step('a model in one file, and one with files beside it', 'models()', r => {
      assert.ok(r.theirs > 0); for (const [name, x] of Object.entries(r.out)) { assert.deepEqual([x.calls, x.apart, x.points], [0, 0, true], name); assert.deepEqual(x.about, x.was, name); } assert.match(r.lost, /needs "skins\/b\.png"\. There is no file/);
    });
    await step('nothing in the console', '0', () => assert.deepEqual(b.errors, []));
  } finally { await b.stop(); }
  process.exitCode = bad ? 1 : 0;
})();
