// Many copies that the graphics card places, in a window that nobody sees: `node packages/ix-draw/test/crowd-real.cjs [numbers|both|culled|places|touch|decides|lost|leak…]`. IX_SHEET=<file.png> keeps the picture of both ways.
const assert = require('node:assert/strict'), all = ['numbers', 'both', 'culled', 'places', 'touch', 'decides', 'lost', 'leak'], want = process.argv.slice(2);
const CHECK = {
  // Turns and sizes, and places in units: a thousandth of the picture is one.
  numbers(r) { assert.ok(!r.cannot, 'this card cannot do it'); assert.equal(r.error, 0); for (const [k, [turn, place]] of Object.entries(r.out)) assert.ok(turn < 0.03 && place < 0.12, `${k}: ${turn} ${place}`); },
  both(r) { for (const [k, v] of Object.entries(r.out)) { assert.deepEqual(v.said, [], k); assert.ok(v.asked[0] > 0 && v.asked[1] === 0, `${k}: ${v.asked}`); assert.ok(v.seen > 20, `${k} shows nothing`); assert.ok(v.far < 4 && v.mean < 0.6, `${k}: ${JSON.stringify(v)}`); } },
  culled(r) { for (const [k, v] of Object.entries(r.out)) { assert.ok(v.far <= 4, `${k}: ${JSON.stringify(v)}`); assert.ok(v.less <= 1.0001, k); } const less = Object.values(r.out).map(v => v.less).sort((a, b) => a - b); assert.ok(less[less.length >> 1] < 0.9, `hardly anything is left out: ${less}`); },
  // Units of a picture that is 1000 high. A ball seen from the side is not quite round, and its middle not quite its place.
  places(r) { for (const [k, v] of Object.entries(r.out)) { assert.deepEqual(v.said, [], k); assert.ok(v.off.every(d => d < 4), `${k}: ${v.off}`); assert.deepEqual(v.count, v.count.map((_, i) => k === 'a puck in mm' ? 1 : 1 - i % 2), k); } assert.deepEqual(r.counts, [0, 1, 2, 1, 2, 0, 2, 1, 0]); const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 2, `${a} is not ${b}`)), y = Math.sqrt(200 ** 2 - 60 ** 2); near(r.table.wired, [700, 200, 400]); near(r.table.first, [760, y, 400]); near(r.table.moved, [700, y, 460]); assert.deepEqual(r.table.count, [2, 1]); assert.equal(r.stay[0], 6); assert.ok(r.stay[1] <= 1, `${r.stay[1]} of 6 that have gone are still held`); },
  touch(r) { assert.ok(r.same.every(Boolean), JSON.stringify(r.which)); assert.ok(new Set(r.which[0]).size > 15); for (const [k, l] of Object.entries(r.ms)) { console.log(`       100,000 ${k}, a finger comes down: ${l[20].toFixed(1)} ms, the slowest ${l.at(-1).toFixed(1)}`); assert.ok(l[20] < 40, `${k} ${l[20]}`); } r.ms = {}; },
  decides(r) { assert.deepEqual(r.few, [0, []]); assert.ok(r.many[0] > 0); assert.equal(r['on copies'][0], 0); assert.match(r['on copies'][1][0], /12000 copies.*copies on copies/); assert.equal(r['no card'][0], 0); assert.match(r['no card'][1][0], /cannot do it/); assert.equal(r.still, 0); assert.equal(r.moving, 9); },
  lost(r) { assert.equal(r.after, r.before); assert.equal(r.asked > 0, true); assert.deepEqual(r.said, []); },
  leak(r) { for (const k of ['textures', 'programs']) assert.ok(r.after[k] <= r.before[k] + 2, `${k}: ${JSON.stringify(r)}`); assert.ok(r.after.buffers <= r.half.buffers + 8, JSON.stringify(r)); assert.ok(r.after.heap - r.half.heap < 6, JSON.stringify(r)); },
};
(async () => {
  const w = await require('./window.cjs').open('crowd.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.crowd; i++) await new Promise(q => setTimeout(q, 20)); })()'); console.log(new Date().toISOString(), await w.run('document.title'));
    for (const k of want.length ? want : all) try { const r = await w.run(`window.crowd.${k}(${/both|culled/.test(k) && process.env.IX_ONLY ? JSON.stringify(process.env.IX_ONLY) : ''})`); if (r.url) { if (process.env.IX_SHEET) w.save(process.env.IX_SHEET, r.url); delete r.url; } console.log(k, JSON.stringify(r).replace(/},"/g, '},\n  "').slice(0, 5000)); CHECK[k](r); console.log(`ok ${k}`); } catch (e) { bad++; console.log(`BAD ${k}: ${e.message}`); }
    const errors = w.errors.filter(e => !/X4122|X3557|CONTEXT_LOST|Context (Lost|lost)|Context Restored/.test(e)); if (errors.length) { bad++; console.log([...new Set(errors)].join('\n').slice(0, 4000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
