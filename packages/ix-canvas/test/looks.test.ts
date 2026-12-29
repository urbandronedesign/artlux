// The live pictures: which nodes have one, how the mouse turns them, and what *Keep this view* writes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAW, libraryPins, LIBRARY, makesPicture, THREE_CODE } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { eyeOf, keepView, lookHeight, lookOf, matrixOf, movedBy, nearer, ORBIT, orbitFrom, spotIn, START_VIEW, turnedBy } from '../src/looks.ts';
import type { Orbit } from '../src/looks.ts';
import { NODE_W } from '../src/geometry.ts';
import { BEST, findNodes, shelves } from '../src/search.ts';

const near = (a: readonly number[], b: readonly number[], e = 1e-6) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < e, `${a} is not ${b}`));
const make = (edits: Parameters<typeof applyEdits>[1], p: Project = { ...autumn(), root: { nodes: {}, wires: [] } }): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
const O: Orbit = { yaw: 0.1, pitch: 0.05, distance: 800, target: [10, 20, 30], angle: 45 };

test('what makes a picture shows it: open where it is the point of the node, folded for a filter', () => {
  for (const use of Object.keys(DRAW)) assert.equal(!!lookOf({ use }), makesPicture(use) || DRAW[use]!.out[0]!.kind === 'sdf', use);
  assert.deepEqual(lookOf({ use: 'artlux/sdf-melt@1' }), { pin: 'SDF', ratio: 1, open: false }, 'a shape that melts shows what it is so far');
  for (const n of ['renderer-3d', 'renderer-2d', 'preview', 'shader', 'three']) assert.equal(lookOf({ use: `artlux/${n}@1` })?.open, true, n);
  assert.equal(lookOf({ use: 'artlux/blur-fx@1' })!.open, false); assert.equal(lookOf({ use: 'artlux/box@1' }), null);
  assert.equal(lookOf({ use: THREE_CODE, set: { Space: 'Table' } }), null);
  assert.equal(lookOf({ use: 'artlux/renderer-2d@1', set: { Width: 1080, Height: 1920 } })!.ratio, 1080 / 1920);
  assert.ok(lookHeight(0.1) <= NODE_W * 1.2 + 1 && lookHeight(20) >= 40);
});
test('the camera looks at its target, wherever the hand turned it', () => {
  for (const o of [START_VIEW, O, turnedBy(O, 300, -120, 400), { ...O, pitch: 0.249 }]) {
    const { m } = matrixOf(o), e = eyeOf(o); near(m.slice(12, 15), e);
    near(e.map((v, i) => v - m[8 + i]! * o.distance), o.target);
    for (const [a, b] of [[0, 4], [0, 8], [4, 8]] as const) near([[0, 1, 2].reduce((s, i) => s + m[a + i]! * m[b + i]!, 0)], [0]);
  }
  near(eyeOf({ ...START_VIEW, yaw: 0, pitch: 0 }), [0, 0, 1200]);
});
test('the hand turns, moves and comes nearer', () => {
  assert.ok(turnedBy(O, 10, 0, 400).yaw < O.yaw); assert.ok(turnedBy(O, 0, 1e6, 400).pitch < 0.25); assert.ok(turnedBy(O, 0, -1e6, 400).pitch > -0.25);
  // A hand over the whole height moves by just what the picture shows at the target.
  const flat = { ...START_VIEW, yaw: 0, pitch: 0, angle: 90 }; near(movedBy(flat, 0, 400, 400).target, [0, 2 * 1200, 0]); near(movedBy(flat, 400, 0, 400).target, [-2400, 0, 0]);
  assert.ok(nearer(O, -100).distance < O.distance && nearer(O, 100).distance > O.distance); assert.equal(nearer(O, -1e9).distance, 1);
});
test('the first touch starts from the camera of the patch', () => {
  near(eyeOf(orbitFrom('artlux/camera@1', { X: 300, Y: 200, Z: -500, 'Target X': 10, 'Target Y': 20, 'Target Z': 30 })), [300, 200, -500]);
  // Shifted: the orbit looks at what stands in the middle of that picture. A quarter of a picture of 16:9 that is 1000 high is 444.
  const shifted = orbitFrom('artlux/camera@1', { X: 0, Y: 0, Z: 1000, Angle: 2 * Math.atan(0.5) * 180 / Math.PI, 'Shift X': 0.25, 'Shift Y': -0.1 }); near(shifted.target, [4000 / 9, -100, 0]); near(eyeOf(shifted), [0, 0, 1000]);
  const o = orbitFrom(ORBIT, { Yaw: 0.1, Pitch: 0.05, Distance: 800, 'Target X': 10, 'Target Y': 20, 'Target Z': 30, Angle: 45 }); assert.deepEqual(o, O);
});
test('a view is kept as one camera, one step; kept again, the same camera moves', () => {
  let p = make([{ do: 'addNode', graph: 'root', id: 'r', node: { use: 'artlux/renderer-3d@1', at: [600, 0] } }]);
  const one = keepView(p, 'root', 'r', O)!; p = make(one.edits, p);
  assert.equal(p.root.nodes[one.id]!.use, ORBIT); assert.deepEqual(p.root.wires, [{ from: [one.id, 'Camera'], to: ['r', 'Camera'] }]); assert.deepEqual(p.root.nodes[one.id]!.in!.Distance, { value: 800 });
  const two = keepView(p, 'root', 'r', { ...O, distance: 500 })!; assert.equal(two.id, one.id); p = make(two.edits, p); assert.equal(Object.keys(p.root.nodes).length, 2); assert.deepEqual(p.root.nodes[one.id]!.in!.Distance, { value: 500 });
  // One that also serves another picture is left alone.
  p = make([{ do: 'addNode', graph: 'root', id: 's', node: { use: 'artlux/renderer-3d@1', at: [600, 500] } }, { do: 'connect', graph: 'root', from: [one.id, 'Camera'], to: ['s', 'Camera'] }], p);
  const three = keepView(p, 'root', 'r', O)!; assert.notEqual(three.id, one.id); p = make(three.edits, p); assert.deepEqual(p.root.wires.filter(w => w.to[0] === 'r').map(w => w.from[0]), [three.id]); assert.ok(p.root.wires.some(w => w.to[0] === 's' && w.from[0] === one.id));
  assert.equal(keepView(p, 'root', 'gone', O), null);
});
test('a thing that waits is offered what shows it, then what holds it', () => {
  assert.deepEqual(findNodes(autumn(), 'root', LIBRARY, '', () => true, 'entity').slice(0, 5).map(f => f.key), ['artlux/renderer-3d@1', 'artlux/group-3d@1', 'artlux/touch-3d@1', 'artlux/copy-to-points@1', 'artlux/scatter@1']);
  const s = shelves(autumn(), 'root', LIBRARY, [], () => true, 'entity')[0]!; assert.equal(s.name, BEST); assert.equal(s.groups[0]!.items.length, 5); assert.notEqual(shelves(autumn(), 'root', LIBRARY, [], () => true, 'number')[0]!.name, BEST);
  assert.equal(findNodes(autumn(), 'root', LIBRARY, '', () => true, 'layer')[0]!.key, 'artlux/renderer-2d@1');
});
test('where a tap is in the picture, moved, zoomed and between bars', () => {
  // 16:9 in a window of 1000 × 1000: bars of 218.75 above and below.
  const rect = (f = { x: 0, y: 0, z: 1 }) => { const w = 1000, h = 562.5, cx = 500 + f.x * h, cy = 500 + f.y * h; return { left: cx - (w * f.z) / 2, top: cy - (h * f.z) / 2, width: w * f.z, height: h * f.z }; };
  assert.deepEqual(spotIn(rect(), 500, 500), { x: 0.5, y: 0.5 }); assert.deepEqual(spotIn(rect(), 0, 218.75), { x: 0, y: 0 }); assert.equal(spotIn(rect(), 500, 200), null, 'the bar');
  const r = rect({ x: 0.2, y: -0.1, z: 3 }), p = spotIn(r, r.left + 0.25 * 3000, r.top + 0.75 * 1687.5)!; near([p.x, p.y], [0.25, 0.75]);
  assert.deepEqual(spotIn(rect({ x: 0, y: 0, z: 2 }), 500, 500), { x: 0.5, y: 0.5 }); assert.equal(spotIn({ left: 0, top: 0, width: 0, height: 0 }, 0, 0), null);
});
