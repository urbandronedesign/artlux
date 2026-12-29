// node packages/ix-draw/test/sdf-formulas.cjs : the GLSL of every SDF formula gives the same numbers as its TypeScript. In a hidden window, drawn by the processor.
const assert = require('node:assert/strict');
(async () => {
  const w = await require('./window.cjs').open('sdf-formulas.html');
  try {
    const r = await w.run('window.compare()');
    console.log(`drawn by: ${r.card}; shader made in ${Math.round(r.built)} ms`);
    for (const x of r.rows) console.log(`${x.bad ? 'BAD' : 'ok '} ${x.name.padEnd(20)} worst ${x.worst.toExponential(1)}${x.bad ? `, ${x.bad} numbers differ: ${x.first}` : ''}`);
    assert.deepEqual(r.rows.filter(x => x.bad), []);
    assert.equal(r.rows.length, 20 + 7 + 4 + 3);
    assert.equal(r.none[0], Math.fround(1e9)); assert.equal(r.error, 0); assert.deepEqual(w.errors, []);
    console.log('all the same');
  } finally { await w.stop(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
