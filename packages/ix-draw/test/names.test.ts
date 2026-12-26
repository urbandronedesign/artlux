import { test } from 'node:test';
import assert from 'node:assert/strict';
import { namesOfPlan } from '../src/three-d/names.ts';

test('the names in a glTF plan are those that the drawn model has', () => {
  const prim = { attributes: { POSITION: 0 } }, meshes = [{ primitives: [prim] }, { primitives: [prim, prim] }], of = (nodes: unknown[], roots = [0]) => namesOfPlan({ nodes, meshes, scenes: [{ nodes: roots }] });
  assert.deepEqual(of([{ name: 'House', children: [1, 2] }, { name: 'Roof top', mesh: 0 }, { name: 'Walls', mesh: 1 }]), ['Roof top', 'Walls'], 'what holds everything is no part, and two surfaces are one part');
  assert.deepEqual(of([{ mesh: 0 }, { mesh: 0 }], [0, 1]), ['Part 1', 'Part 2']);
  assert.deepEqual(of([{ name: 'Wheel', children: [1] }, { mesh: 0 }, { mesh: 0 }], [0, 2]), ['Wheel', 'Part 2'], 'a piece without a name belongs to the one above');
  assert.deepEqual(of([{ name: 'A', children: [0], mesh: 0 }]), ['A'], 'a circle ends'); assert.deepEqual(namesOfPlan({}), []); assert.deepEqual(namesOfPlan({ nodes: [null], scenes: [{ nodes: [0, 'x', 9] }], meshes: 3 }), []);
});
