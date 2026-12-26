// Which copy of a crowd is under a finger. Its places are only on the card, so they are counted here once more, but only at a touch, and only for the
// few points near the line from the eye through the finger. In an image without a touch nothing of this runs.
import * as THREE from 'three';
import { matrixOf, type Job } from './card.ts';
import { roomOf } from './crowd.ts';

const T = new THREE.Matrix4(), BACK = new THREE.Matrix4(), RAY = new THREE.Ray(), ONE = new THREE.Mesh(), HITS: THREE.Intersection[] = [], F = new Float32Array(16);
/** How far a part goes from the middle of its copy, over all parts inside. */
export function thingOf(inner: { m: Float32Array; count: number }, s: THREE.Sphere): number {
  let far = 0; const m = inner.m; for (let a = 0; a < inner.count * 16; a += 16) {
    const c = s.center, x = m[a]! * c.x + m[a + 4]! * c.y + m[a + 8]! * c.z + m[a + 12]!, y = m[a + 1]! * c.x + m[a + 5]! * c.y + m[a + 9]! * c.z + m[a + 13]!, z = m[a + 2]! * c.x + m[a + 6]! * c.y + m[a + 10]! * c.z + m[a + 14]!;
    far = Math.max(far, Math.hypot(x, y, z) + s.radius * Math.sqrt(Math.max(m[a]! ** 2 + m[a + 1]! ** 2 + m[a + 2]! ** 2, m[a + 4]! ** 2 + m[a + 5]! ** 2 + m[a + 6]! ** 2, m[a + 8]! ** 2 + m[a + 9]! ** 2 + m[a + 10]! ** 2)));
  } return far;
}
/** As `raycast` of an InstancedMesh: `instanceId` is the number in the order of drawing. */
export function touch(mesh: THREE.InstancedMesh, j: Job, ray: THREE.Raycaster, out: THREE.Intersection[]): void {
  const g = mesh.geometry, outer = j.outer?.count ?? 1, s = j.crowd.seats, n = s.count; if (!mesh.material || !n) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const far = roomOf(j.crowd, thingOf(j.inner, g.boundingSphere!)), most = far * far, a = s.a; ONE.geometry = g; ONE.material = mesh.material;
  for (let o = 0; o < outer; o++) {
    // The line, seen from where the points lie: there each is three numbers, and nothing has to be multiplied.
    T.copy(mesh.matrixWorld); if (j.outer) T.multiply(BACK.fromArray(j.outer.m, o * 16)); if (j.crowd.over) T.multiply(BACK.fromArray(j.crowd.over)); RAY.copy(ray.ray).applyMatrix4(BACK.copy(T).invert()); RAY.direction.normalize();
    const { origin: p, direction: d } = RAY, px = p.x, py = p.y, pz = p.z, dx = d.x, dy = d.y, dz = d.z;
    if (!Number.isFinite(px + dx)) continue;
    for (let k = 0; k < n; k++) {
      const q = j.order ? j.order[k]! : k, e = q * 16, x = a[e + 12]! - px, y = a[e + 13]! - py, z = a[e + 14]! - pz, t = x * dx + y * dy + z * dz; if (t < -far || x * x + y * y + z * z - t * t > most) continue;
      for (let i = 0; i < j.inner.count; i++) {
        matrixOf(j, o, i, q, F, 0); ONE.matrixWorld.multiplyMatrices(mesh.matrixWorld, BACK.fromArray(F)); ONE.raycast(ray, HITS);
        for (const h of HITS) { h.instanceId = (o * j.inner.count + i) * n + k; h.object = mesh; out.push(h); } HITS.length = 0;
      }
    }
  }
}

const FAR = 65536, LOTS = new Uint32Array(FAR + 1); let DEEP = new Uint16Array(0);
/** The points from back to front along x, y, z. Sorted into 65,536 drawers and not one against the other: a hundred thousand need a millisecond. */
export function byDepth(a: Float32Array, n: number, x: number, y: number, z: number, old: Uint32Array | null): Uint32Array {
  const out = old?.length === n ? old : new Uint32Array(n); if (DEEP.length < n) DEEP = new Uint16Array(n);
  let low = Infinity, high = -Infinity; for (let k = 0, o = 12; k < n; k++, o += 16) { const d = a[o]! * x + a[o + 1]! * y + a[o + 2]! * z; if (d < low) low = d; if (d > high) high = d; }
  const by = high > low ? (FAR - 1) / (high - low) : 0; LOTS.fill(0);
  for (let k = 0, o = 12; k < n; k++, o += 16) { const d = (a[o]! * x + a[o + 1]! * y + a[o + 2]! * z - low) * by | 0; DEEP[k] = d; LOTS[d + 1]!++; }
  for (let k = 1; k <= FAR; k++) LOTS[k]! += LOTS[k - 1]!;
  for (let k = 0; k < n; k++) out[LOTS[DEEP[k]!]!++] = k;
  return out;
}
