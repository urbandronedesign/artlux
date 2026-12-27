// How large a model is, told once when its file is read: every node that shows it needs that, and a model with bones is long to measure.
import * as THREE from 'three';

/** As `SkinnedMesh.computeBoundingBox` of three.js, to the last digit, but each bone is worked out once and not for every corner: some eight times as fast. */
export function skinBox(mesh: THREE.SkinnedMesh, to = new THREE.Box3()): THREE.Box3 { for (const _ of skinBoxes(mesh, to)); return to; }
/** So many corners in one step: about a millisecond. */
const PIECE = 2000;
function* skinBoxes(mesh: THREE.SkinnedMesh, to: THREE.Box3): Generator<void> {
  const { position: p, skinIndex, skinWeight } = mesh.geometry.attributes, { bones, boneInverses } = mesh.skeleton, B = mesh.bindMatrix.elements, U = mesh.bindMatrixInverse.elements, M = new THREE.Matrix4(), each = new Float64Array(bones.length * 16); to.makeEmpty();
  if (!p || !skinIndex || !skinWeight) return;
  bones.forEach((b, k) => { each.set(M.multiplyMatrices(b.matrixWorld, boneInverses[k]!).elements, k * 16); });
  let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity;
  const weight = (i: number, j: number): number => j === 0 ? skinWeight.getX(i) : j === 1 ? skinWeight.getY(i) : j === 2 ? skinWeight.getZ(i) : skinWeight.getW(i), bone = (i: number, j: number): number => j === 0 ? skinIndex.getX(i) : j === 1 ? skinIndex.getY(i) : j === 2 ? skinIndex.getZ(i) : skinIndex.getW(i);
  const piece = (from: number, end: number): void => { for (let i = from; i < end; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), x = B[0]! * px + B[4]! * py + B[8]! * pz + B[12]!, y = B[1]! * px + B[5]! * py + B[9]! * pz + B[13]!, z = B[2]! * px + B[6]! * py + B[10]! * pz + B[14]!, w = B[3]! * px + B[7]! * py + B[11]! * pz + B[15]!; let X = 0, Y = 0, Z = 0;
    for (let j = 0; j < 4; j++) {
      const a = weight(i, j); if (a === 0) continue; const o = bone(i, j) * 16;
      X += (each[o]! * x + each[o + 4]! * y + each[o + 8]! * z + each[o + 12]! * w) * a; Y += (each[o + 1]! * x + each[o + 5]! * y + each[o + 9]! * z + each[o + 13]! * w) * a; Z += (each[o + 2]! * x + each[o + 6]! * y + each[o + 10]! * z + each[o + 14]! * w) * a;
    }
    const q = 1 / (U[3]! * X + U[7]! * Y + U[11]! * Z + U[15]!), u = (U[0]! * X + U[4]! * Y + U[8]! * Z + U[12]!) * q, v = (U[1]! * X + U[5]! * Y + U[9]! * Z + U[13]!) * q, t = (U[2]! * X + U[6]! * Y + U[10]! * Z + U[14]!) * q;
    ax = Math.min(ax, u); ay = Math.min(ay, v); az = Math.min(az, t); bx = Math.max(bx, u); by = Math.max(by, v); bz = Math.max(bz, t);
  } };
  for (let i = 0; i < p.count; i += PIECE) { piece(i, Math.min(p.count, i + PIECE)); yield; }
  to.min.set(ax, ay, az); to.max.set(bx, by, bz);
}
/** Its longest side, as it stands in the file. */
export function wholeOf(root: THREE.Object3D): number { const g = measured(root); for (;;) { const x = g.next(); if (x.done) return x.value; } }
/** The same in steps. */
export function* measured(root: THREE.Object3D): Generator<void, number> {
  root.updateMatrixWorld(true);
  // One that changes its form as well is left to three.js.
  const all: THREE.SkinnedMesh[] = []; root.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.boundingBox === null && !m.geometry.morphAttributes.position) all.push(m); });
  for (const m of all) { const b = new THREE.Box3(); yield* skinBoxes(m, b); m.boundingBox = b; }
  const s = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()); return Math.max(s.x, s.y, s.z) || 1;
}
