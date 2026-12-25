// Shapes by their proportions: 200 boxes of 200 sizes are one shape, stretched by the matrix of each copy.
// Proportions that change the form itself (how round, how thick) are counted in steps that nobody sees.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const KEPT = 96;
/** How finely the proportions of a form are counted. `line`: in equal steps, for a share of something. `part`: in steps that grow with it, for what may be much smaller or larger; never 0. */
export interface Grain { line(v: number): number; part(v: number): number }
const short = (v: number) => +v.toPrecision(6), equal = (n: number) => (v: number) => Math.round(v * n) / n, relative = (n: number) => (v: number) => short(2 ** (Math.round(Math.log2(Math.max(THIN, v)) * n) / n));
/** Thinner than this a form is not made. */
export const THIN = 2 ** -16;
/** Nobody sees the steps of the first. The others are for a node with many forms (`MOST_FORMS`): each is half as fine as the one before. */
export const GRAINS: Grain[] = [{ line: equal(256), part: v => v < 1 / 8 ? relative(32)(v) : equal(256)(v) }, ...Array.from({ length: 9 }, (_, k) => { const n = 32 / 2 ** k; return { line: equal(Math.max(1, n * 4)), part: relative(n) }; })];
export const step = GRAINS[0]!.line;
/** For one node. Each form is a call of its own to the card. */
export const MOST_FORMS = 64;

export class Shapes {
  private readonly all = new Map<string, { g: THREE.BufferGeometry; users: number }>();
  take(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let x = this.all.get(key);
    if (x) this.all.delete(key); else { const g = make(); g.computeBoundingSphere(); g.userData.key = key; x = { g, users: 0 }; }
    this.all.set(key, x); x.users++; // The last used stands last.
    return x.g;
  }
  give(g: THREE.BufferGeometry): void {
    const x = this.all.get(g.userData.key as string);
    if (x) x.users--;
    if (this.all.size > KEPT) for (const [k, x] of this.all) { if (x.users <= 0) { x.g.dispose(); this.all.delete(k); if (this.all.size <= KEPT) break; } }
  }
  dispose(): void { for (const x of this.all.values()) x.g.dispose(); this.all.clear(); }
}

/** One wide, high and deep; `r`: its corners, for a box of these proportions (the largest side is 1). */
export function box(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  if (r <= 0) return new THREE.BoxGeometry(1, 1, 1);
  return new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2)).scale(1 / w, 1 / h, 1 / d);
}
/** Lying in the plane of the picture, clockwise from the top. `tube`: half its thickness, for a radius of 1. */
export function torus(tube: number, part: number, detail: number): THREE.BufferGeometry {
  const whole = part >= 1, arc = Math.PI * 2 * part, round = Math.max(3, Math.min(48, Math.round(detail / 2))), g = new THREE.TorusGeometry(1, tube, round, Math.max(3, Math.ceil(detail * part)), arc);
  if (whole) return g;
  // The circle must look along the ring: down at its beginning, up at its end.
  const face = (a: number, down: boolean) => { const c = new THREE.CircleGeometry(tube, round); c.rotateX(down ? Math.PI / 2 : -Math.PI / 2); c.translate(1, 0, 0); c.rotateZ(a); return c; };
  const all = mergeGeometries([g, face(0, true), face(arc, false)]);
  g.dispose();
  return all.rotateZ(Math.PI / 2 - arc);
}
