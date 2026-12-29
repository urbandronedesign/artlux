// SDF things in a window that nobody sees: `node packages/ix-draw/test/sdf-real.cjs [same|rays|cells|quick|shaders|twin|views|cost]`. `cost` only when asked, with IX_ANGLE=default. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), all = ['same', 'rays', 'cells', 'quick', 'shaders', 'twin', 'views'], want = process.argv.slice(2);
const TOOLS = `window.apart = (a, b, much = 3) => { let n = 0, most = 0; for (let k = 0; k < a.data.length; k += 4) { const d = Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2])); if (d > much) n++; most = Math.max(most, d); } return { part: n / (a.data.length / 4), most }; }; 0`;
const CHECK = {
  /** The distance on the card, with cells and without, beside that of the processor: 4096 places in each of 60 trees made by chance. */
  same: [() => window.sdf.distances(Array.from({ length: 48 }, (_, i) => i + 1), 24).then(async a => [...a, ...await window.sdf.distances(Array.from({ length: 12 }, (_, i) => i + 101), 240)]), r => {
    const l = r.filter(x => x.shapes); assert.ok(l.length > 40); for (const x of l) { const size = 1e-4 * Math.max(1, x.lies); assert.ok(x.card < size, `${x.seed}: the card differs by ${x.card} at ${x.at}`); assert.ok(x.cells < 1e-4, `${x.seed}: the cells change the distance by ${x.cells}`); assert.ok(x.ink < 1e-3, `${x.seed}: and the colour by ${x.ink}`); }
    console.log(`  ${l.length} trees; card and processor at most ${Math.max(...l.map(x => x.card)).toExponential(1)} apart, cells on and off ${Math.max(...l.map(x => x.cells)).toExponential(1)}; ${l.filter(x => x.shapes > 100).map(x => `${x.kept} of ${x.shapes}`).join(', ')} shapes asked at a place`);
  }],
  rays: [() => window.sdf.rays(Array.from({ length: 20 }, (_, i) => i), 10), r => {
    const sum = k => r.reduce((s, x) => s + x[k], 0); console.log(`  ${sum('hits')} rays meet something; through ${sum('through')}, as shadow ${sum('shadow')}, stopped beside the wall ${sum('early')}, other with cells ${sum('cellsChange')}`); console.log(r.filter(x => x.through || x.shadow).map(x => '  ' + JSON.stringify(x)).join('\n'));
    assert.ok(sum('hits') > 3000); assert.equal(sum('through'), 0); assert.ok(sum('early') < 0.002 * sum('hits')); assert.ok(sum('shadow') < 0.002 * sum('hits')); assert.ok(sum('cellsChange') < 0.002 * sum('hits'));
  }],
  /** The distance is the same with cells (`same`), but a ray stops at other places on its way through air: so only the share that covers an edge may differ, a little. */
  cells: [async () => { const out = {}; for (const tree of ['many 32', 'many 120', 'many 250']) { const o = { width: 480, height: 270, t: 1, mesh: false, tree, sea: false }; out[tree] = window.apart(await window.sdf.look(o), await window.sdf.look({ ...o, all: true }), 8); } return out; }, r => { console.log(' ', JSON.stringify(r)); for (const x of Object.values(r)) assert.ok(x.part < 2e-3); }],
  /** Common shapes side by side have a shader of their own, twice as quick: it gives the same picture, and nobody waits when it comes or goes. */
  quick: [async () => { const { a, b, c, ...r } = await window.sdf.quick({ width: 640, height: 360, sea: false, tree: 'many 60', lamps: true }); return { ...r, ...window.apart(a, b, 4), garden: window.apart(b, c, 4).part }; }, r => { console.log(' ', JSON.stringify(r)); assert.ok(!r.was && r.there && r.full && r.again, 'which shader'); if (process.env.IX_ANGLE === 'default') assert.equal(r.waits, 0, 'the picture waited'); assert.ok(r.part < 2e-3); assert.ok(r.garden > 0.02); }],
  /** Other values, another count, another structure: never another shader, but for the quick one that comes once. */
  shaders: [async () => { const o = { width: 160, height: 90, sea: false }, r = []; await window.sdf.quick({ ...o, tree: 'many 10' }); r.push(window.sdf.seen.size); for (const q of [{}, { t: 1 }, { tree: 'many 10' }, { tree: 'many 250' }, { tree: 'none' }, { tree: 'twin' }, {}]) { await window.sdf.look({ ...o, ...q }); r.push(window.sdf.seen.size); } return r; }, r => { console.log('  shaders that ever were', r.join(' ')); assert.ok(r[0] > 5); assert.equal(new Set(r).size, 1); }],
  /** The same ball and box once as SDF, once as meshes, with a mesh through both: light, shadow on them and from them, and who is in front. */
  twin: [async () => { const out = {}, s = { width: 640, height: 360, sea: false, shade: 0 }; for (const [k, o] of Object.entries({ sun: {}, lamps: { lamps: true }, flat: { camera: { Flat: true, Height: 500 } }, shifted: { camera: { 'Shift X': 0.3, 'Shift Y': -0.2 } }, fog: { fog: true }, sea: { sea: true } })) out[k] = window.apart(await window.sdf.look({ ...s, ...o, twin: 'sdf' }), await window.sdf.look({ ...s, ...o, twin: 'mesh' }), 12); return out; }, r => { for (const [k, x] of Object.entries(r)) console.log(`  ${k}: ${(100 * x.part).toFixed(2)} % of the pixels differ by more than 12, at most ${x.most}`); // The shadow of a spot has more air in stage.ts than this box is high: that of the back of a mesh is lost under it, ours is there.
    for (const [k, x] of Object.entries(r)) assert.ok(x.part < (k === 'lamps' ? 0.012 : 0.004), k); }],
  views: [async () => { const out = {}, s = { width: 480, height: 270 }; for (const [k, o] of Object.entries({ inside: { sea: false, camera: { X: 30, Y: 170, Z: 60, 'Target X': -40, 'Target Y': 60, 'Target Z': -40, Angle: 70 } }, nothing: { tree: 'none' }, below: { camera: { X: 100, Y: -60, Z: 500, 'Target Y': -40 } }, three: { places: [[-300, 0, -100], [0, 0, 0], [320, 0, -200]].flatMap(([x, y, z]) => [0.8, 0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0.8, 0, x, y, z, 1]) } })) out[k] = (await window.sdf.see({ ...s, ...o })).said; return out; }, r => { for (const [k, l] of Object.entries(r)) assert.deepEqual(l, [], k); }],
  cost: [() => window.sdf.cost({ width: 1920, height: 1080 }), r => console.log(r)],
};
(async () => {
  const w = await require('./window.cjs').open('sdf.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.sdf; i++) await new Promise(q => setTimeout(q, 20)); })()'); await w.run(TOOLS);
    for (const k of want.length ? want : all) { const s = Date.now(); try { CHECK[k][1](await w.run(CHECK[k][0])); console.log(`ok   ${k} ${Date.now() - s} ms`); } catch (e) { bad++; console.log(`BAD  ${k}: ${e.message}`); } }
    const said = w.errors.filter(x => !/X4122|X4000/.test(x) && /rror/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
