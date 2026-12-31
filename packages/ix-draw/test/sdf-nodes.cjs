// The nodes of the wire `sdf` in a window that nobody sees: `node packages/ix-draw/test/sdf-nodes.cjs`. Each gives a picture, a change below comes through, and none of them makes a new shader. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict');
const ball = `n('sdf-sphere', { Radius: 90 })`, box = `n('sdf-box', { 'Size X': 120, 'Size Y': 300, 'Size Z': 120, Transform: T(60, 40, 0) })`, thing = x => `scene([n('sdf-thing', { SDFs: [${x}] })])`;
const PATCH = {
  ...Object.fromEntries(['sphere', 'box', 'cylinder', 'capsule', 'cone', 'torus', 'plane'].map(k => [k, thing(`n('sdf-${k}', {})`)])),
  ...Object.fromEntries(['Ellipsoid', 'Prism', 'Pyramid', 'Octahedron', 'Tetrahedron', 'Link', 'Frame', 'Lens', 'Scoop', 'Arc', 'Spring', 'Moebius', 'Gyroid'].map(k => [k, thing(`n('sdf-shape', { Kind: '${k}' })`)])),
  melt: thing(`n('sdf-melt', { SDFs: [${ball}, ${box}] })`), cut: thing(`n('sdf-cut', { SDF: ${box}, Cutters: [${ball}] })`), intersect: thing(`n('sdf-intersect', { SDFs: [${box}, ${ball}] })`),
  ...Object.fromEntries(['transform', 'repeat', 'ring', 'mirror', 'twist', 'bend', 'stretch', 'round', 'shell', 'displace', 'ripples'].map(k => [k, thing(`n('sdf-${k}', { SDF: ${box} })`)])),
};
(async () => {
  const w = await require('./window.cjs').open('sdf-nodes.html'); let bad = 0; const check = (what, f) => { try { f(); } catch (e) { bad++; console.log(`BAD  ${what}: ${e.message}`); } }, see = (code, o = {}) => w.run(`window.nodes.see(${JSON.stringify(code)}, ${JSON.stringify(o)})`);
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.nodes; i++) await new Promise(q => setTimeout(q, 20)); })()');
    const none = await see(thing('')), sums = new Map(), programs = new Set(); let ever = 0;
    for (const [k, code] of Object.entries(PATCH)) { const r = await see(code); programs.add(r.programs); ever = r.ever; check(k, () => { assert.deepEqual(r.said, []); assert.notEqual(r.sum, none.sum, 'nothing is seen'); assert.ok(!sums.has(r.sum), `it looks like ${sums.get(r.sum)}`); }); sums.set(r.sum, k); }
    // The shader for everything, and beside it the quick one with its shadow, when a plain list was there long enough.
    // HOW MANY are there at a moment says little: who is not used goes, and the quick one of a thing that is gone stays until the driver has made it. What counts is that none is new.
    check('programs', () => assert.ok(ever <= Math.max(...programs), `${ever} different ones, at most ${Math.max(...programs)} at once: ${[...programs].join(' ')}`));
    // Only the node in the middle hears something new, as in the app.
    const deep = a => thing(`n('sdf-ring', { SDF: n('sdf-transform', { SDF: n('sdf-capsule', { Transform: T(0, 130, 0) }, 'one'), Transform: T(0, 0, 0, 1, [0, 0, ${a}]) }, 'lean') }, 'ring')`), whole = await see(deep(-70)); await see(deep(-10));
    const moved = await see(`n('sdf-transform', { Transform: T(0, 0, 0, 1, [0, 0, -70]) })`, { only: 'lean' }); check('a change below', () => assert.equal(moved.sum, whole.sum));
    for (const [k, code, o] of [['slice', `n('sdf-slice', { SDFs: [${box}] })`], ['look', box, { look: 300 }], ['empty look', `n('sdf-melt', {})`, { look: 300 }]]) { const r = await see(code, o); check(k, () => { assert.deepEqual(r.said, []); assert.ok(r.sum > 0); }); }
    const said = w.errors.filter(x => !/X4122|X4000/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
    console.log(bad ? `${bad} BAD` : `ok   ${sums.size} nodes and kinds, ${Math.max(...programs)} shaders at most`);
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
