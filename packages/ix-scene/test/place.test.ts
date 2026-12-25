import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { placeOf, puckIn, readTransform, toLayer, viewFrom } from '../src/place.ts';
import { endsOf, importsOf, nearest, readAbout, readCode, relink, strict, lacks, valuesFor } from '../src/file.ts';

const H = 3550, view = { x: 830, y: 467, width: 1660 };
const m = (x: number, y: number, z: number, turn = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(sx, sy, sz)).toArray();
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const puck = (x: number, y: number, angle: number) => ({ puck: 1 as const, at: { x, y }, angle, turned: angle, state: 'here' as const });

test('a transform: read, or refused', () => {
  assert.equal(readTransform(undefined), undefined); assert.equal(readTransform(null), undefined);
  assert.equal(readTransform({ kind: 'transform', m: [1, 2] }), null); assert.equal(readTransform({ kind: 'transform', m: [...m(0, 0, 0).slice(1), NaN] }), null); assert.equal(readTransform(3), null);
  assert.equal(readTransform({ kind: 'transform', m: m(1, 2, 3) })?.length, 16);
});
test('a layer that is moved, turned, mirrored or flat finds a puck where it stands in its own space', () => {
  let p = puckIn(puck(700, 500, 30), { x: 700, y: 500 }, placeOf(m(300, 0, 100)), view, H)!; near(p.at.x, 400); near(p.at.y, 400); near(p.angle, 30);
  p = puckIn(puck(0, 0, 0), { x: 100, y: -200 }, placeOf(m(0, 0, 0, Math.PI / 2)), view, H)!; near(p.at.x, 200); near(p.at.y, 100); near(p.angle, 90);
  p = puckIn(puck(0, 0, 30), { x: 100, y: 50 }, placeOf(m(0, 0, 0, 0, -1)), view, H)!; near(p.at.x, -100); near(p.at.y, 50); near(p.angle, 330);
  p = puckIn(puck(0, 0, 0), { x: 100, y: 50 }, placeOf(m(0, 0, 0, 0, 2, 0, 2)), view, H)!; near(p.at.x, 50); near(p.at.y, 25);
  // Lifted: what is seen at this place of the table lies nearer to the middle.
  near(toLayer({ x: 830 + 355, y: 467 }, placeOf(m(0, 355, 0)), view, H)!.x, 830 + 355 * 0.9);
  assert.equal(puckIn(puck(0, 0, 0), { x: 1, y: 1 }, placeOf(m(0, 0, 0, 0, 0, 0, 0)), view, H), null);
});
test('flat stays a hair thick, and its light goes back up; a line or a point is not drawn', () => {
  const p = placeOf(m(10, 5, 20, 1, 2, 0, 2)); assert.equal(p.nothing, false); assert.ok(p.m.determinant() > 0);
  const lamp = new THREE.Vector3(3, 100, 4).applyMatrix4(p.m); near(lamp.y, 5.1); lamp.applyMatrix4(p.up!); assert.ok(Math.abs(lamp.y - 105) < 1e-6);
  assert.equal(placeOf(m(0, 0, 0, 0, 0, 0, 1)).nothing, true); assert.equal(placeOf(m(0, 0, 0, 0, 0, 0, 0)).nothing, true); assert.equal(placeOf(m(0, 0, 0, 0, -1)).nothing, false);
});
test('the camera goes with the layer', () => {
  const v = viewFrom({ x: 100, y: 0, width: 200 }, placeOf(m(300, 0, 100, Math.PI / 2, 2, 2, 2)))!; near(v.x, 300); near(v.y, -100); near(v.width, 400);
  assert.equal(viewFrom(view, placeOf(m(0, 0, 0, 0, 0, 0, 0))), null); assert.equal(viewFrom(view, null), view);
});
test('an import is only one where code stands', () => {
  const code = `// import a from './no1.js'\nimport { x } from './a.js';\nconst s = 'you can import "Stones" here', r = /import "x"/, t = \`import './no2.js' \${await import('./b.js')} export * from "./no3.js"\`;\nexport * from "./c.js"; o.import('./no4.js'); const k = 4 / 2; /* import './no5.js' */ import './d.js';`;
  assert.deepEqual(importsOf(code), ['./a.js', './b.js', './c.js', './d.js']);
  const out = relink(code, p => p === './b.js' ? 'blob:1' : undefined); assert.ok(out.includes("import('blob:1')") && out.includes("./no2.js") && out.includes("'./a.js'"));
  assert.equal(readCode(code).code.split('\n').length, code.split('\n').length); assert.ok(!/Stones|no1|no5/.test(readCode(code).code));
});
test('names: what was meant; Transform belongs to the app', () => {
  assert.equal(nearest('season', ['Season', 'Wind']), 'Season'); assert.equal(nearest('Hours', ['Hour']), 'Hour'); assert.equal(nearest('colour', ['Hour']), undefined);
  const p = strict({ a: 1 }, lacks('A puck', ['a'])); assert.equal(p.a, 1); assert.throws(() => (p as Record<string, unknown>).b, /A puck has no "b"/); assert.equal(JSON.stringify(p), '{"a":1}');
  const { about, wrong } = readAbout('{"scene":1,"name":"x","inputs":[{"name":"Transform","kind":"number"},{"name":"C","kind":"choice","choices":["a","b"]}]}');
  assert.match(wrong.join(), /"Transform" is already a pin/); assert.deepEqual(endsOf(about!), [{ C: 'a' }, { C: 'b' }]);
  assert.deepEqual(valuesFor(about!, { Transform: { kind: 'transform', m: m(0, 0, 0) }, Scene: 'x' }), { inputs: { C: 'a' }, wrong: [] });
});
