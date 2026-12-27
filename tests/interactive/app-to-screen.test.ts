// The graph counts where a place is in the picture; here it is held against the camera that draws the picture, and against a flock that swims on meanwhile.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { Value } from '@artlux/ix-contracts';
import { lensOf, onScreen } from '../../packages/ix-graph/src/screen.ts';
import { around, usualEye } from '../../packages/ix-draw/src/three-d/around.ts';
import type { Eye } from '../../packages/ix-draw/src/three-d/entity.ts';
import { Flock, TOLD } from '../../packages/ix-draw/src/three-d/flock.ts';
import { offAxis, point } from '../../packages/ix-draw/src/three-d/stage.ts';
import { follow } from '../../packages/ix-draw/src/three-d/to-screen.ts';

let s = 7; const chance = () => { s = Math.imul(s, 1103515245) + 12345 | 0; return (s >>> 1) / 2 ** 31; }, some = (a: number, b: number) => a + (b - a) * chance();
/** As `aim` in three-d/index.ts. */
function real(eye: Eye, w: number, h: number): THREE.Camera {
  const far = 1e6; let c: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  if (eye.flat) { const half = eye.at.distanceTo(eye.to) * Math.tan(eye.angle * Math.PI / 360); c = new THREE.OrthographicCamera(-half * w / h, half * w / h, half, -half, -far, far); } else c = new THREE.PerspectiveCamera(eye.angle, w / h, 1, far);
  point(c, eye); offAxis(c, w, h, eye.shift); c.updateProjectionMatrix(); return c;
}
test('the same as the camera of the Renderer: any place, angle, roll, shift, flat or not, any shape of picture', () => {
  let seen = 0, looked = 0;
  for (let k = 0; k < 4000; k++) {
    const orbit = k % 2 === 1, use = `artlux/${orbit ? 'orbit-camera' : 'camera'}@1`, above = k % 20 === 0, i: Record<string, Value> = orbit ? { Yaw: some(-2, 2), Pitch: some(-0.3, 0.3), Distance: some(50, 3000), 'Target X': some(-500, 500), 'Target Y': some(-500, 500), 'Target Z': some(-500, 500), Angle: some(5, 140) }
      : { X: some(-2000, 2000), Y: some(-2000, 2000), Z: some(-2000, 2000), 'Target X': some(-500, 500), 'Target Y': some(-500, 500), 'Target Z': some(-500, 500), Angle: some(5, 140), Flat: chance() < 0.3, Roll: chance() < 0.5 ? 0 : some(-200, 200), 'Shift X': some(-1, 1), 'Shift Y': some(-1, 1) };
    if (above && !orbit) Object.assign(i, { 'Target X': i.X, 'Target Z': i.Z });
    const m = around.find(m => m.use === use)!, eye = m.make(null!, i) as Eye; m.update(null!, eye, i); const h = Math.round(some(200, 2000)), w = Math.round(some(200, 3000)), c = real(eye, w, h), l = lensOf({ use, in: i });
    for (let j = 0; j < 4; j++) {
      const p = new THREE.Vector3(some(-800, 800), some(-800, 800), some(-800, 800)), z = -p.clone().applyMatrix4(c.matrixWorldInverse).z, q = p.clone().project(c), r = onScreen(l, p.toArray(), w / h); if (!eye.flat && z < 1) { if (z < 0) assert.equal(r.seen, false); continue; }
      const x = q.x * 500 * w / h, y = -q.y * 500; if (Math.abs(x) > 5e4 || Math.abs(y) > 5e4) continue; const d = Math.hypot(r.x - x, r.y - y); assert.ok(d < 1e-3 * Math.max(1, Math.hypot(x, y) / 100), `${use} ${JSON.stringify(i)}: ${r.x} ${r.y} is not ${x} ${y}`); looked++;
      if (Math.abs(Math.abs(q.x) - 1) > 1e-6 && Math.abs(Math.abs(q.y) - 1) > 1e-6) assert.equal(r.seen, Math.abs(q.x) < 1 && Math.abs(q.y) < 1); seen += +r.seen;
      // Scale: a short stick across the look, there.
      const e = p.clone().add(new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0).multiplyScalar(0.01)).project(c), long = (e.x - q.x) * 500 * w / h; const g = p.clone().add(new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1).multiplyScalar(0.01)).project(c), high = (g.y - q.y) * 500; assert.ok(Math.abs(Math.hypot(long, 0) / 0.01 - r.scale) < 0.02 * r.scale + 1e-3 && Math.abs(high / 0.01 - r.scale) < 0.02 * r.scale + 1e-3, `Scale ${r.scale}, seen ${long / 0.01} ${high / 0.01}`);
    }
  }
  assert.ok(looked > 5000 && seen > 1000, `${looked} ${seen}`);
  const u = usualEye(), a = lensOf(null); assert.ok(Math.hypot(a.at[0] - u.at.x, a.at[1] - u.at.y, a.at[2] - u.at.z) < 1e-6, 'without a camera: the one that the Renderer takes');
});
test('a ring stays on its fish though the graph hears of it one image later; and on the same fish when others go', () => {
  const f = new Flock(), w = { count: 60, length: 60, speed: 200, space: [0, 0, 0, 1200, 500, 600] as const, together: 0.5, apart: 0.5, same: 0.5, spread: 0.2, seed: 1, come: [], flee: [], reach: 250, rocks: [], others: new Float32Array(0) }, row = { all: [], at: NaN } as Parameters<typeof follow>[0]; const off: number[] = [], late: number[] = []; let before: { x: number; y: number; z: number; v: number[]; here: boolean }[] = [];
  const now = () => { const t = new Float64Array(f.n * TOLD); f.give(w as never, t); const ids: number[] = [], m: number[] = []; for (let k = 0; k < f.n; k++) if (t[k * TOLD + 8]! > 1e-3) { ids.push(k); m.push(...Array(12).fill(0), t[k * TOLD]!, t[k * TOLD + 1]!, t[k * TOLD + 2]!, 1); } return { count: ids.length, m: Float32Array.from(m), ids: Uint32Array.from(ids) }; };
  for (let k = 0; k < 600; k++) {
    f.go(w as never, 1 / 60); const p = now();
    if (k > 60) row.all.forEach((o, j) => { const b = before[j]!, i = p.ids.indexOf(o.id) * 16; off.push(Math.hypot(b.x + b.v[0]! / 60 - p.m[i + 12]!, b.y + b.v[1]! / 60 - p.m[i + 13]!, b.z + b.v[2]! / 60 - p.m[i + 14]!)); late.push(Math.hypot(b.x - p.m[i + 12]!, b.y - p.m[i + 13]!, b.z - p.m[i + 14]!)); });
    follow(row, p, 12, k * 1000 / 60); before = row.all.map(o => ({ ...o, v: [...o.v] }));
  }
  // One that turns away from another in this very image cannot be foreseen: that is a hundredth of them, and some units.
  const share = (l: number[], q: number) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)]!; assert.equal(row.all.length, 12); assert.ok(share(off, 0.5) < 0.05 && share(off, 0.99) < 1.2 && share(off, 1) < 5, `off by ${[0.5, 0.99, 1].map(q => share(off, q))}`); assert.ok(share(late, 0.5) > 2, `without the speed ${share(late, 0.5)}`);
  const ids = row.all.map(o => o.id), p = now(), keep = [...p.ids.keys()].filter(k => ![2, 5].includes(p.ids[k]!)), less = { count: keep.length, ids: Uint32Array.from(keep, k => p.ids[k]!), m: Float32Array.from(keep.flatMap(k => [...p.m.slice(k * 16, k * 16 + 16)])) }; follow(row, less, 12, 1e4); const after = row.all.map(o => o.id);
  assert.deepEqual(after.filter((_, k) => ![2, 5].includes(ids[k]!)), ids.filter(i => ![2, 5].includes(i)), 'the others keep their place'); assert.equal(new Set(after).size, 12, 'and two new ones take the free ones');
});
