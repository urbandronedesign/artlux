// SVGFile in a window that nobody sees: `node packages/ix-draw/test/svg-real.cjs [same|pins|fade|speed] [--out=<folder>]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), path = require('node:path'), args = process.argv.slice(2), out = args.find(a => a.startsWith('--out='))?.slice(6), want = args.filter(a => !a.startsWith('--')), all = ['same', 'pins', 'fade', 'speed'];
const near = (a, b, what, by = 3) => a.forEach((v, i) => v.forEach((x, k) => assert.ok(Math.abs(x - b[i][k]) <= by, `${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`))), no = [0, 0, 0, 0], red = [239, 71, 111, 255], gold = [255, 209, 102, 255];
const CHECK = {
  // The browser is the judge. The edges of two ways to draw are never the same to the last step.
  same(r) { for (const [k, v] of Object.entries(r)) { assert.ok(v.mean < 1 && v.far < 0.3, `${k}: ${v.mean} ${v.far} %`); assert.deepEqual(v.said, [], k); } },
  pins(r) {
    near(r.whole, [gold, red, no], 'whole'); assert.deepEqual(r.outs, { Names: ['Left', 'Right'], Width: 1000, Height: 1000 }); near(r.left, [red, red], 'Left'); near(r.right, [gold, no], 'Right'); near(r.red, [[0, 0, 255, 255], [0, 0, 255, 255]], 'Colour'); near(r.half, [gold, red].map(c => c.map(v => v / 2)), 'half, as one');
    near(r.part, [gold, no], 'Part'); for (const k of ['none', 'off', 'empty', 'noColour']) near(r[k], [no], k); near(r.lists, [[255, 0, 0, 255], [0, 128, 0, 128]], 'lists');
    assert.deepEqual(r.wrongPart, ['This drawing has no part "Lef". It has: "Left", "Right".']); assert.match(r.bad[0], /^bad\.svg: This is no SVG drawing/); assert.equal(r.gone.length, 1); assert.deepEqual(r.words, ['Not all of this drawing can be drawn. Missing: text: "Title", turn it into paths in the drawing program.']);
    assert.deepEqual([r.taps, r.which], [[true, true, false, false], [1]]); assert.ok(r.edge[0] < 4000 && r.edge[1] > 1e5, String(r.edge));
  },
  fade(r) { assert.deepEqual(r, { before: 0, after: 0 }); },
  speed(r) { assert.ok(r['heart x 300'].mid < 33 && r['icon x 300'].mid < 33, 'too slow'); },
};
(async () => {
  const w = await require('./window.cjs').open('svg.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.svg; i++) await new Promise(q => setTimeout(q, 20)); })()');
    for (const k of want.length ? want : all) { const r = await w.run(`window.svg.${k}()`); if (k === 'same' && out) for (const [name, v] of Object.entries(r)) { w.save(path.join(out, `${name}-ours.png`), v.ours); w.save(path.join(out, `${name}-browser.png`), v.theirs); } console.log(k, JSON.stringify(r, (q, v) => (q === 'ours' || q === 'theirs' ? undefined : v), k === 'speed' ? 1 : 0)); try { CHECK[k](r); console.log(`${k}: good`); } catch (e) { bad++; console.log(`${k}: WRONG ${e.message}`); } }
    if (w.errors.length) { console.log(w.errors.join('\n')); bad++; }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
