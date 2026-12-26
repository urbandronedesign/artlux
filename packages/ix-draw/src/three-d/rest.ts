// A model with bones, or with forms that change, as numbers: where its corners are now, and where they were when it was made. The graphics card moves
// them for the picture; points that stand on such a model must know the same places.
import * as THREE from 'three';

/** Remembers for each mesh of a copy the one it was copied from: that one never moves. */
export function restOf(copy: THREE.Object3D, from: THREE.Object3D): void { copy.userData.rest = from; copy.children.forEach((k, i) => { const f = from.children[i]; if (f) restOf(k, f); }); }

const V = new THREE.Vector3(), W = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Vector4(), Q = new THREE.Vector4();
/** One corner as the shader of three.js moves it: first the forms, then the bones. Without bones it is told before the matrix of its mesh. */
export function cornerOf(mesh: THREE.Mesh): (corner: number, out: Float64Array | Float32Array, at: number) => void {
  const g = mesh.geometry, p = g.attributes.position!, forms = mesh.morphTargetInfluences?.length ? g.morphAttributes.position : undefined, much = mesh.morphTargetInfluences ?? [], skin = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? mesh as THREE.SkinnedMesh : null, bones = skin?.skeleton, si = g.attributes.skinIndex as THREE.BufferAttribute | undefined, sw = g.attributes.skinWeight as THREE.BufferAttribute | undefined;
  return (k, out, at) => {
    V.fromBufferAttribute(p, k);
    if (forms) { S.copy(V); forms.forEach((f, j) => { const a = much[j] ?? 0; if (a) { W.fromBufferAttribute(f, k); if (!g.morphTargetsRelative) W.sub(S); V.addScaledVector(W, a); } }); }
    if (skin && bones && si && sw) {
      I.fromBufferAttribute(si, k); Q.fromBufferAttribute(sw, k); S.copy(V).applyMatrix4(skin.bindMatrix); V.set(0, 0, 0);
      for (let j = 0; j < 4; j++) { const a = Q.getComponent(j); if (a) V.addScaledVector(W.copy(S).applyMatrix4(M.fromArray(bones.boneMatrices as unknown as number[], I.getComponent(j) * 16)), a); }
    }
    out[at] = V.x; out[at + 1] = V.y; out[at + 2] = V.z;
  };
}
/** All its corners as it was made. The scene of the file stands still, so this is the same in every run. */
export function atRest(mesh: THREE.Mesh): Float32Array {
  let top: THREE.Object3D = mesh; while (top.parent) top = top.parent; top.updateMatrixWorld(true); (mesh as THREE.SkinnedMesh).skeleton?.update();
  const n = mesh.geometry.attributes.position!.count, out = new Float32Array(n * 3), of = cornerOf(mesh); for (let k = 0; k < n; k++) of(k, out, k * 3);
  return out;
}
