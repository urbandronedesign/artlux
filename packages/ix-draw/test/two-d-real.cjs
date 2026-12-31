// The 2D sheet on the real graphics card, in a window that nobody sees: `node packages/ix-draw/test/two-d-real.cjs [colours|empties|same|speed|leak|others…]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), all = ['colours', 'empties', 'same', 'others', 'leak', 'speed'], want = process.argv.slice(2);
const near = (a, b, what, by = 2) => { assert.equal(a.length, b.length); a.forEach((v, i) => v.forEach((x, k) => assert.ok(Math.abs(x - b[i][k]) <= by, `${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`))); };
const CHECK = {
  empties(r) { const no = [0, 0, 0, 0]; assert.equal(Object.keys(r).length, 30); for (const [k, v] of Object.entries(r)) assert.deepEqual(v, [no, no, [0, 255, 0, 255]], k); },
  colours(r) {
    near(r.red, [[255, 0, 0, 255], [0, 0, 0, 0]], 'red'); near(r.half, [[128, 64, 0, 128]], 'half, premultiplied'); near(r.ground, [[128, 0, 128, 255], [0, 0, 255, 255]], 'on a ground'); near(r.group, [[0, 128, 0, 128]], 'a group fades as one');
    near(r.Add, [[255, 255, 192, 255]], 'Add'); near(r.Multiply, [[64, 64, 0, 255]], 'Multiply'); near(r.Screen, [[255, 192, 192, 255]], 'Screen'); near(r.Difference, [[191, 0, 192, 255]], 'Difference'); near(r.over, [[160, 128, 96, 255]], 'Over, half');
    near(r.mask, [[128, 128, 128, 128], [0, 0, 0, 0]], 'mask'); near(r.picture, [[128, 64, 0, 128], [0, 0, 0, 0], [0, 0, 0, 0]], 'a picture in a picture'); near(r.gradient, [[255, 0, 0, 255], [128, 0, 128, 255], [0, 0, 255, 255]], 'gradient', 3); near(r.upright, [[255, 255, 255, 255], [0, 0, 0, 255]], 'a picture stands upright');
  },
  // The edges of two ways to draw are never the same to the last step; no more than 0.5 % of what is drawn may be far away.
  same(r) { for (const [k, v] of Object.entries(r)) assert.ok(v.mean < 5 && v.far < 0.5, `${k}: ${JSON.stringify(v)}`); },
  others(r) {
    assert.equal(r.words, 0); assert.equal(r.moving.painted, 0); assert.equal(r.moving.again, 1); assert.equal(r.moving.rest, 0); assert.ok(r.moving.far < 18, JSON.stringify(r.moving)); assert.deepEqual(r.fontFile, { differs: true, said: [] }); assert.ok(r.part.same && !r.part.none && r.part.share > 0.5 && r.part.share < 0.75, JSON.stringify(r.part)); assert.ok(r.fontMissing.length === 1, String(r.fontMissing)); assert.deepEqual(r.kept, [[255, 0, 0], [255, 0, 255]]); assert.deepEqual(r.keptAfterView, [255, 0, 255]);
    assert.deepEqual(r.touch, { hits: [true, false, true], outs: ['Down true', 'Which 1', 'At {"x":200,"y":0}', 'At {"x":210,"y":0}', 'Down false'], events: ['Tapped'] }); assert.deepEqual(r.gone, ['Down false']); near(r.nested, [[0, 128, 0], [64, 64, 0]], 'a group in a group, moved'); for (const v of Object.values(r.looks)) assert.ok(parseInt(v) > 1000, JSON.stringify(r.looks)); assert.deepEqual(r.problems, []); assert.deepEqual([r.size, r.turns, r.flood, r.back], [[4096, 4096], 1, 1, true]);
  },
  leak(r) { assert.ok(r.after.textures <= r.before.textures && r.after.geometries <= r.before.geometries, JSON.stringify(r)); assert.ok(r.heap[1] - r.heap[0] < 5, `${r.heap} MB`); },
  speed(r) { if (process.env.IX_ANGLE !== 'default') return; for (const k of ['circles', 'lines', 'group of 10,000', 'dots 2,000']) assert.ok(r[k].all < 16, `${k}: ${JSON.stringify(r[k])}`); },
};
(async () => {
  const w = await require('./window.cjs').open('two-d.html'); let bad = 0;
  try { await w.run('(async () => { for (let i = 0; i < 500 && !window.two; i++) await new Promise(q => setTimeout(q, 20)); })()'); console.log(await w.run(`(() => { const g = window.ix.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })()`)); for (const k of want.length ? want : all) { const r = await w.run(`window.two.${k}()`); console.log(k, JSON.stringify(r).replace(/},"/g, '},\n  "')); try { CHECK[k](r); console.log(`ok ${k}`); } catch (e) { bad++; console.log(`BAD ${k}: ${e.message}`); } } /* A program expected: Chrome goes on asking the driver for a shader that was thrown away young. In the app the kiln of ix-scene keeps it until the answer; this page has none. */ const errors = w.errors.filter(e => !/glGetProgramiv: (Program object expected|Expected a program name)|CONTEXT_LOST|Context (Lost|lost)|Context has been lost/.test(e)); if (errors.length) { bad++; console.log([...new Set(errors)].join('\n')); } } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
