// Points and things on points in a window that nobody sees: `node packages/ix-draw/test/scatter-real.cjs [pixels|apart|models|touch|speed|leak…]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), all = ['pixels', 'apart', 'models', 'touch', 'speed', 'leak'], want = process.argv.slice(2), R = [255, 0, 0], G = [0, 255, 0], NO = [0, 0, 0];
const CHECK = {
  pixels(r) { assert.deepEqual(r.foot, [R, R, R, NO, NO]); assert.deepEqual(r.list, [R, G, R]); assert.deepEqual(r.turn, [R, R, R, NO]); assert.deepEqual(r.inTurn, [R, G, R]); assert.ok(r.wall > 0.9 && r.wall < 1.1, `200 points are ${r.wall}`); assert.ok(r.ring[0] < r.ring[1] * 0.002 && r.ring[1] > 50_000, `${r.ring}`); assert.deepEqual(r.said, []); },
  apart(r) { assert.ok(Math.abs(r.one[1] / r.one[0] - 4) < 0.8, `${r.one}`); assert.equal(r.side, 0); assert.ok(r.same); assert.ok(r.two[0] > r.one[0] * 3 && r.two[1] === r.one[1], `${r.two}`); assert.ok(r.far < r.of * 0.05, `${r.far} of ${r.of} are elsewhere`); },
  models(r) { assert.deepEqual(r.early.filter(x => x !== 0), []); assert.deepEqual(r.late, [200]); assert.deepEqual(r.problems, []); assert.ok(r.moved > 300, `${r.moved}`); assert.deepEqual(r.more, [500]); assert.deepEqual(r.gone, [0]); },
  touch(r) { assert.deepEqual(r, ['2,Tapped', '1,Tapped', '0,Tapped', '']); },
  // The processor draws here: only the number of calls and the work of the page say something about another PC.
  speed(r) { for (const [k, v] of Object.entries(r)) { assert.ok(v.calls < 30, `${k}: ${v.calls} calls`); assert.ok(v.js < 60, `${k}: ${v.js} ms`); } },
  leak(r) { for (const k of ['textures', 'programs']) assert.ok(r.after[k] <= r.before[k] + 2, `${k}: ${JSON.stringify(r)}`); assert.ok(r.after.geometries < 120, 'unused shapes are kept, 96 at most'); assert.ok(r.after.heap - r.half.heap < 6, JSON.stringify(r)); },
};
(async () => {
  const w = await require('./window.cjs').open('scatter.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.points; i++) await new Promise(q => setTimeout(q, 20)); })()'); console.log(await w.run('document.title'));
    for (const k of want.length ? want : all) try { const r = await w.run(`window.points.${k}()`); console.log(k, JSON.stringify(r).replace(/},"/g, '},\n  "')); CHECK[k](r); console.log(`ok ${k}`); } catch (e) { bad++; console.log(`BAD ${k}: ${e.message}`); }
    const errors = w.errors.filter(e => !/X4122|X3557/.test(e)); if (errors.length) { bad++; console.log([...new Set(errors)].join('\n').slice(0, 4000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
