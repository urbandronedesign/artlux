// How large a model is: the same numbers as three.js gives, to the last digit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { skinBox, wholeOf } from '../src/core/size.ts';

/** A cylinder with bones that are bent, moved and scaled, hung in a node that is turned as well. */
function bent(form = false): THREE.Group {
  const g = new THREE.CylinderGeometry(0.3, 0.7, 4, 12, 24), n = g.attributes.position!.count, index: number[] = [], weight: number[] = [], bones = Array.from({ length: 6 }, () => new THREE.Bone()); let dice = 7; const next = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const w = [next(), i % 3 ? next() : 0, i % 5 ? next() : 0, 0], sum = w[0]! + w[1]! + w[2]!; for (let j = 0; j < 4; j++) { index.push(Math.floor(next() * 6)); weight.push(w[j]! / sum); } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  if (form) g.morphAttributes.position = [new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, next), 3)];
  bones.forEach((b, k) => { if (k) bones[k - 1]!.add(b); b.position.set(0.1 * k, 0.6, 0); });
  const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()), all = new THREE.Group(); m.add(bones[0]!); all.add(m); all.rotation.set(0.3, 1, -0.4); all.scale.set(2, 1.3, 0.7); m.position.set(3, -1, 2);
  all.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); bones.forEach((b, k) => { b.rotation.set(0.2 * k, -0.3, 0.25); b.scale.setScalar(1 + 0.05 * k); }); if (form) m.morphTargetInfluences = [0.8]; all.updateMatrixWorld(true); return all;
}
test('the box of a model with bones is that of three.js, and so is its longest side', () => {
  const a = bent(), m = a.children[0] as THREE.SkinnedMesh; m.computeBoundingBox(); assert.deepEqual(skinBox(m), m.boundingBox); assert.ok(m.boundingBox!.max.y > m.boundingBox!.min.y);
  for (const make of [() => bent(), () => bent(true), () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 5, 2)), bent()); return g; }]) { const s = new THREE.Box3().setFromObject(make()).getSize(new THREE.Vector3()); assert.equal(wholeOf(make()), Math.max(s.x, s.y, s.z)); }
  assert.equal(wholeOf(new THREE.Group()), 1);
});
