import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, importsOf, inside, plain, readAbout, relink, valuesFor, whereIn } from '../src/file.ts';
import { chance, endings, FAULTS, Health, layerSeed, LeakWatch, plan, Said, type LayerIn } from '../src/life.ts';
import { Fingers } from '../src/touch.ts';

const l = (run: number, o: Partial<LayerIn> = {}): LayerIn => ({ run, node: 'n', file: 'a', since: 0, inputs: {}, ...o }), alive = (x: LayerIn) => ({ ...x, file: x.file! });
test('a layer is made when it first stands in a picture, and lives as long as its run', () => {
  assert.deepEqual(plan([], [l(1), l(2)], new Set(['1/n'])).make.map(x => x.run), [1]);
  assert.deepEqual(plan([alive(l(1))], [l(1)], new Set()), { make: [], remove: [] });
  assert.deepEqual(plan([alive(l(1))], [], new Set(['1/n'])).remove.map(x => x.run), [1]);
  assert.deepEqual(plan([], [l(10), l(9), l(9, { node: 'a' })], new Set(['10/n', '9/n', '9/a'])).make.map(x => `${x.run}/${x.node}`), ['9/a', '9/n', '10/n']);
});
test('another file, or a new visit of run 0: another layer', () => {
  for (const now of [l(0, { file: 'b' }), l(0, { since: 5 })]) { const p = plan([alive(l(0))], [now], new Set(['0/n'])); assert.equal(p.remove.length, 1); assert.equal(p.make.length, 1); }
  assert.equal(plan([], [l(1, { file: null })], new Set(['1/n'])).make.length, 0);
});
test('a block that has ended stays while it is in the picture, with what it was told last', () => {
  const was = l(3, { inputs: { V: 4 } }), seen = new Set(['3/n', '4/n']);
  assert.deepEqual(endings([was], [l(4)], seen), [{ ...was, ended: true }]);
  assert.deepEqual(endings([was], [l(4)], new Set(['4/n'])), []);
  assert.deepEqual(endings([was], [l(3), l(4)], seen), []);
  // Given back by the app after a reload; what the host knows itself wins.
  assert.deepEqual(endings([], [{ ...was, ended: true }], seen).length, 1);
  assert.deepEqual(endings([l(3, { inputs: { V: 5 } })], [{ ...was, ended: true }], seen)[0]!.inputs, { V: 5 });
});
test('hidden after 60 faults in a row, tried again once in 60 images, back at the first good one', () => {
  const h = new Health(); assert.equal(h.shown, false); h.good(); assert.equal(h.shown, true);
  for (let i = 0; i < FAULTS - 1; i++) h.bad(); assert.equal(h.shown, true); h.bad(); assert.equal(h.shown, false);
  let tries = 0; for (let i = 0; i < 180; i++) if (h.tries) { tries++; h.bad(); } else h.skipped(); assert.equal(tries, 3);
  h.good(); assert.equal(h.shown, true);
});
test('left behind: three layers in a row, and more than a store for the next ones would hold; a saved file starts again', () => {
  const w = new LeakWatch(), m = (geometries: number, textures = 0, bytes = 0) => ({ geometries, textures, bytes });
  assert.deepEqual([30, 0, 30, 30].map(n => w.note('a', m(n))), [false, false, false, false]);
  assert.deepEqual([w.note('b', m(1)), w.note('a', m(0, 1))], [false, true]);
  // Few, but large.
  assert.deepEqual([1, 2, 3].map(() => w.note('c', m(0, 1, 1e8))), [false, false, true]);
  // A picture for each of 20 labels, kept in make(): it comes to an end.
  assert.ok(![5, 5, 5, 5, 0, 0].some(n => w.note('d', m(0, n))));
  w.clear('a'); assert.equal(w.note('a', m(100)), false);
});
test('chance: the same for the same layer of the same visit, another for the others', () => {
  const a = chance(layerSeed(1, 2, 'n')), b = chance(layerSeed(1, 2, 'n')), c = chance(layerSeed(1, 3, 'n'))();
  const first = a(); assert.equal(first, b()); assert.notEqual(first, c); let sum = 0; for (let i = 0; i < 1e4; i++) sum += a(); assert.ok(Math.abs(sum / 1e4 - 0.5) < 0.02);
});

const f = (phase: 'down' | 'move' | 'up' | 'cancel', x = 0, id = 1) => ({ kind: 'finger' as const, id, phase, at: { x, y: 0 } });
const play = (...e: [ReturnType<typeof f>, number][]) => { const h = new Fingers<string>(); return e.flatMap(([x, t]) => h.event(x, t, at => at.x < 50 ? 'stone' : null)).map(x => x.kind); };
test('a tap: near, soon, and not cancelled', () => {
  assert.deepEqual(play([f('down'), 0], [f('up', 9), 500]), ['down', 'up', 'tap']);
  assert.deepEqual(play([f('down'), 0], [f('up', 11), 100]), ['down', 'up']);
  assert.deepEqual(play([f('down'), 0], [f('up'), 501]), ['down', 'up']);
  assert.deepEqual(play([f('down'), 0], [f('cancel'), 100]), ['down', 'cancel']);
  assert.deepEqual(play([f('down'), 0], [f('move', 30), 50], [f('up'), 100]), ['down', 'move', 'up']);
});
test('a finger keeps what it took; one that took nothing gets nothing; a lost end is a cancel', () => {
  assert.deepEqual(play([f('down'), 0], [f('move', 400), 10], [f('up', 400), 20]), ['down', 'move', 'up']);
  assert.deepEqual(play([f('down', 60), 0], [f('move', 10), 10], [f('up', 10), 20]), []);
  assert.deepEqual(play([f('down'), 0], [f('down', 3), 50], [f('up', 3), 90]), ['down', 'cancel', 'down', 'up', 'tap']);
  const h = new Fingers<string>(); h.event(f('down'), 0, () => 'stone');
  assert.deepEqual(h.drop(x => x === 'stone').map(x => x.kind), ['cancel']); assert.deepEqual(h.event(f('up'), 10, () => 'stone'), []);
});

const about = (j: object) => readAbout(JSON.stringify({ scene: 1, name: 'x', ...j }));
test('scene.json: what is wrong is said in words, and the rest is used', () => {
  const r = about({ inputs: [{ name: 'Hour', kind: 'number', value: 12, min: 0, max: 24 }, { name: 'A', kind: 'film' }, { name: 'Hour', kind: 'number' }, { name: 'Scene', kind: 'text' }, { name: 'C', kind: 'choice' }], events: ['Tapped', '3D Scene'] });
  assert.deepEqual(r.about!.inputs.map(i => i.name), ['Hour']); assert.deepEqual(r.about!.events, ['Tapped']); assert.equal(r.wrong.length, 5);
  assert.equal(readAbout('{').about, null); assert.match(readAbout('{"scene":2,"name":"x"}').wrong[0]!, /newer/); assert.ok(readAbout('\uFEFF{"scene":1,"name":"x"}').about);
});
test('inputs: always all of them, of the right kind, in their limits', () => {
  const a = about({ inputs: [{ name: 'Hour', kind: 'number', value: 12, min: 0, max: 24 }, { name: 'On', kind: 'switch' }, { name: 'P', kind: 'point' }] }).about!;
  assert.deepEqual(valuesFor(a, { Hour: 99, On: true }), { inputs: { Hour: 24, On: true, P: { x: 0, y: 0 } }, wrong: [] });
  const r = valuesFor(a, { Hour: NaN, On: 'yes', Old: 1 }); assert.deepEqual(r.inputs, { Hour: 12, On: false, P: { x: 0, y: 0 } }); assert.equal(r.wrong.length, 3);
  assert.equal(fits('z', { name: 'c', kind: 'choice', choices: ['a'] }), false); assert.equal(plain({ a: [1, 'b', null] }), true); assert.equal(plain(new Map()), false); assert.equal(plain({ a: () => 1 }), false);
});
test('files stay inside the folder; the code is put together', () => {
  assert.equal(inside('./a/../b.js', 'x/y.js'), 'x/b.js'); for (const p of ['../a', '/a', 'C:/a', 'https://a.b/c', 'a\\b', '']) assert.equal(inside(p), null, p);
  const code = `import a, { b } from './a.js';\n// import c from 'three';\nimport "./d.js"; export * from './e.js'; const f = await import('./f.js');\nconst from = 'x';`;
  assert.deepEqual(importsOf(code), ['./a.js', './d.js', './e.js', './f.js']); assert.match(relink(code, p => p === './a.js' ? 'blob:1' : undefined), /from 'blob:1';\n\/\/ import c/);
  assert.equal(whereIn('Error: x\n    at layer (stones/scene.js:12:5)\n', 'assets/scenes/stones'), 'stones/scene.js, line 12'); assert.equal(whereIn('Error at host.ts:3:1', 'stones'), '');
});
test('code that says something else in each image does not fill the list', () => {
  const s = new Said(); for (let i = 0; i < 1000; i++) { s.add(`no value ${i}`); s.add('no value 3'); }
  assert.equal(s.size, 20); assert.equal([...s][0], 'no value 0');
});
