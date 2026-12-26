// Shapes in a window that nobody sees: `node packages/ix-draw/test/shapes-real.cjs [smooth|large|path|cost] [--out=<folder>]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), path = require('node:path'), args = process.argv.slice(2), out = args.find(a => a.startsWith('--out='))?.slice(6), want = args.filter(a => !a.startsWith('--')), all = ['smooth', 'large', 'path', 'cost'];
const CHECK = {
  // How far the pixels of the edges are from a picture nine times as fine: `hard` has no smoothing at all.
  smooth(r) { for (const k of ['solid', 'clear']) { const { hard, fast, best, auto } = r[k]; assert.ok(fast.mean < hard.mean * 0.6 && best.mean < hard.mean * 0.55, JSON.stringify(r[k])); assert.deepEqual(auto, best); assert.ok(fast.elsewhere < 600 /* corners, of half a million pixels */, JSON.stringify(r[k])); } },
  large(r) { assert.ok(r.between > 1500, `hard edges in 4K: ${r.between}`); },
  path(r) {
    assert.deepEqual([r.written, r.sized, r.thick, r.lists, r.off, r.none, r.group], [[true, false, true, false], [true, false, true], [true, false, true], [true, false, true, false], [false], [false], [false, true, false]]);
    const w = Object.values(r.wrong).map(x => x.join()); assert.match(w[0], /no path/); assert.match(w[1], /starts with M/); assert.match(w[2], /without an inside/); assert.match(w[3], /cross each other/); assert.equal(w[4], ''); assert.ok(r.moved > 500, `Lean Away: ${r.moved}`); assert.deepEqual(r.which.slice(0, 2), ['0', '1'], r.which.join('|')); assert.equal(r.which[2], '', 'a finger in the hole');
  },
  cost() {},
};
(async () => {
  const w = await require('./window.cjs').open('shapes.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.shapes; i++) await new Promise(q => setTimeout(q, 20)); })()');
    for (const k of want.length ? want : all) {
      const r = await w.run(`window.shapes.${k}()`), pictures = [];
      console.log(k, JSON.stringify(r, (q, v) => { if (typeof v === 'string' && v.startsWith('data:')) { pictures.push([q, v]); return undefined; } return v; }));
      if (out) pictures.forEach(([q, v], i) => w.save(path.join(out, `${k}-${i}-${q}.png`), v));
      try { CHECK[k](r); console.log(`${k}: good`); } catch (e) { console.log(`${k}: ${e.message}`); bad++; }
    }
    const errors = w.errors.filter(e => !/warning X\d+/.test(e)); // The compiler of Windows about a sum of three.js.
    if (errors.length) { console.log(errors.join('\n')); bad++; }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
