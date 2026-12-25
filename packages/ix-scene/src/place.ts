// The input "Transform" of a Layer: where the whole layer stands. Pure.
import * as THREE from 'three';
import type { Point, PuckPose, Value } from '@artlux/ix-contracts';
import type { TableSize, View } from './camera.ts';

export interface Place {
  /** For the group around the layer. */
  m: THREE.Matrix4;
  /** Flattened: what carries a light back to where it stood before. */
  up: THREE.Matrix4 | null;
  /** Pressed into a line or a point: nothing of it can be seen. */
  nothing: boolean;
}
/** `undefined`: nothing arrives, or null. `null`: it is not a transform. */
export function readTransform(v: Value | undefined): readonly number[] | undefined | null {
  if (v === undefined || v === null) return undefined;
  const m = typeof v === 'object' && 'kind' in v && v.kind === 'transform' ? v.m : null;
  return Array.isArray(m) && m.length === 16 && m.every(x => typeof x === 'number' && Number.isFinite(x)) ? m : null;
}
const FLAT = 1e-3;
export function placeOf(e: readonly number[]): Place {
  const m = new THREE.Matrix4().fromArray(e as number[]), c = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  // Only a place, a turn and a size can stand here: with a perspective, light and shadow would go wrong.
  m.elements[3] = m.elements[7] = m.elements[11] = 0; m.elements[15] = 1;
  c.forEach((v, i) => v.setFromMatrixColumn(m, i)); // Not extractBasis: of a flat one it gives the axes of the world.
  const flat = c.flatMap((v, i) => v.length() < FLAT ? [i] : []);
  if (!flat.length) return { m, up: null, nothing: Math.abs(m.determinant()) < 1e-12 };
  if (flat.length > 1) return { m, up: null, nothing: true };
  // A size of 0 in one direction leaves no direction for the light to come from: it turns black. So it stays a hair thick.
  const n = flat[0]!, across = new THREE.Vector3().crossVectors(c[(n + 1) % 3]!, c[(n + 2) % 3]!);
  if (across.length() < 1e-9) return { m, up: null, nothing: true };
  across.normalize();
  const at = new THREE.Vector3().setFromMatrixPosition(m), full = m.clone();
  const put = (to: THREE.Matrix4, k: number) => { c[n]!.copy(across).multiplyScalar(k); to.makeBasis(...c).setPosition(at); };
  put(m, FLAT); put(full, 1);
  return { m, up: full.multiply(m.clone().invert()), nothing: false };
}

/** A place of the ground of the scene, seen from the camera → the place of the layer's own ground that is seen there. Null: its ground is seen from the side. */
export function toLayer(at: Point, p: Place | null, view: View, height: number): Point | null {
  if (!p) return at;
  // Origin + u·X + v·Z = camera + s·(place − camera): right also for a layer that is lifted, tilted or flat.
  const x = new THREE.Vector3().setFromMatrixColumn(p.m, 0), z = new THREE.Vector3().setFromMatrixColumn(p.m, 2), eye = new THREE.Vector3(view.x, height, view.y), way = new THREE.Vector3(at.x, 0, at.y).sub(eye);
  const s = new THREE.Matrix3().set(x.x, z.x, -way.x, x.y, z.y, -way.y, x.z, z.z, -way.z);
  if (p.nothing || Math.abs(s.determinant()) < 1e-9 * height) return null;
  const r = eye.sub(new THREE.Vector3().setFromMatrixPosition(p.m)).applyMatrix3(s.invert());
  return { x: r.x, y: r.y };
}
/** A puck as the layer meets it: its place and its angle, so that a layer that was moved and turned still behaves the same around it. */
export function puckIn(p: PuckPose, at: Point, place: Place | null, view: View, height: number): PuckPose | null {
  if (!place) return { ...p, at };
  // Angle 0: its front points to the top of the table.
  const a = THREE.MathUtils.degToRad(p.angle), here = toLayer(at, place, view, height), ahead = toLayer({ x: at.x + Math.sin(a), y: at.y - Math.cos(a) }, place, view, height);
  // In a mirror a hand turns the other way round.
  const e = place.m.elements, mirrored = e[0]! * e[10]! - e[8]! * e[2]! < 0;
  return here && ahead ? { ...p, at: here, turned: mirrored ? -p.turned : p.turned, angle: THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(Math.atan2(ahead.x - here.x, here.y - ahead.y)), 360) } : null;
}
/** The camera goes with the layer that asked for it. */
export function viewFrom(v: View, p: Place | null): View | null {
  if (!p) return v;
  const at = new THREE.Vector3(v.x, 0, v.y).applyMatrix4(p.m), e = p.m.elements, size = Math.sqrt(Math.abs(e[0]! * e[10]! - e[8]! * e[2]!));
  return p.nothing || size < FLAT ? null : { x: at.x, y: at.z, width: v.width * size };
}
/** Straight above the middle of the table, for a lens of `fov` degrees. */
export const heightOf = (t: TableSize, fov: number): number => t.height / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
