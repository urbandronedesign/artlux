// The lens shift of the Camera in a window that nobody sees: `node packages/ix-draw/test/shift-real.cjs [zero|moves|window|touch|views|shadow|names] [--out=<folder>]`. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), path = require('node:path'), args = process.argv.slice(2), out = args.find(a => a.startsWith('--out='))?.slice(6), want = args.filter(a => !a.startsWith('--')), all = ['zero', 'moves', 'window', 'touch', 'views', 'shadow', 'names'];
const CHECK = {
  // The processor draws these always in the same way (IX_ANGLE unset), so a change of three.js or of the look may change them, and the shift may not.
  zero(r) { if (!process.env.IX_ANGLE) assert.deepEqual(r, { camera: '4d60a504', flat: 'cd3d692a', roll: '9534a06c', orbit: '9d2a0114' }); },
  // A quarter of the width and a fifth of the height: whole pixels, so the picture is the same one, moved. The edges of the shadows are a little other ones: their map lies elsewhere.
  moves(r) { for (const k of ['camera', 'flat', 'roll']) assert.ok(r[k].all > 300_000 && r[k].bad < r[k].all * 0.006 && r[k].worst < 50, `${k}: ${JSON.stringify(r[k])}`); },
  window(r) { for (const k of ['side', 'high']) { r[k].frame.slice(0, 2).forEach((v, i) => assert.ok(Math.abs(v - r.middle.frame[i]) < 1.5, `the frame moved: ${JSON.stringify(r)}`)); assert.ok(Math.hypot(r[k].ball[0] - r.middle.ball[0], r[k].ball[1] - r.middle.ball[1]) > 60, 'what is behind goes'); } },
  touch(r) {
    for (const k of ['deep', 'flat']) { assert.deepEqual(r[k].rest, ['0 tapped', '1 tapped', '2 tapped', ''], k); assert.deepEqual(r[k].shifted, ['0 tapped', '1 tapped', '2 tapped', ''], k); }
    // The wall is 10 behind the boxes: with perspective a place on it is a hundredth farther out.
    assert.deepEqual([r.flat.lies, r.flat.then], [[200, 100, -10], [644, 300, -10]]); assert.deepEqual([r.deep.lies, r.deep.then], [[202, 101, -10], [651, 303, -10]]);
  },
  views(r) { assert.ok(r.near.bad < r.near.all * 0.01, JSON.stringify(r.near)); assert.ok(r.own < 20 && !r.front && !r.corner, 'whoever looks from elsewhere sees no shift (a shade in a shadow aside, which is made for the eye of the piece)'); },
  shadow(r) { assert.ok(r.dark > 2000, `${r.dark}`); },
  names(r) { const of = w => r.find(p => w.test(p.text)); assert.equal(of(/cross each other/).key, 'star'); assert.deepEqual([of(/not known/).key, of(/not known/).line], ['paint', 2]); assert.equal(of(/Only 4 lights/).key, 'sun'); },
};
(async () => {
  const w = await require('./window.cjs').open('shift.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.shift; i++) await new Promise(q => setTimeout(q, 20)); })()');
    for (const k of want.length ? want : all) {
      const r = await w.run(`window.shift.${k}()`), pictures = [];
      console.log(k, JSON.stringify(r, (q, v) => { if (typeof v === 'string' && v.startsWith('data:')) { pictures.push([q, v]); return undefined; } return v; }));
      if (out) pictures.forEach(([q, v]) => w.save(path.join(out, `${k}-${q.replace(/ .*/, '')}.png`), v));
      for (const q in r) if (typeof r[q] === 'string' && r[q].startsWith('data:')) delete r[q]; try { CHECK[k](r); console.log(`${k}: good`); } catch (e) { console.log(`${k}: ${e.message.slice(0, 1500)}`); bad++; }
    }
    const errors = w.errors.filter(e => !/warning X\d+/.test(e)); // The compiler of Windows about a sum of three.js.
    if (errors.length) { console.log(errors.join('\n')); bad++; }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
