// What of a mesh with many copies is in the picture. three.js leaves out a whole mesh or nothing, and shells all around a pole are one mesh: a part of it is always
// seen. Here the copies that are seen stand first on the card, after them those that only throw a shadow into the picture, and the rest behind. So it stays one call:
// the picture draws the first of them, the shadow some more. For each eye by itself.
import * as THREE from 'three';
import type { Part3 } from './entity.ts';
import { ROW } from './swim.ts';

/** `use: false`: all is drawn, as if there were no choice; `all`: it is made, and says that all are seen. For tests that compare. `from`: a mesh with fewer triangles costs less than the choice. `most`: copies that the processor looks at one by one. */
export const CULL = { use: true, all: false, from: 20_000, most: 20_000 };
/** The sides of a picture as four planes: inside, all four numbers are above 0. Before and behind do not count: there is nothing there that costs. `wide` 1.05: a picture 5 % larger. */
export function sidesOf(c: THREE.Camera, wide: number, out = new Float64Array(16)): Float64Array {
  const e = M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements;
  for (let k = 0; k < 4; k++) {
    const row = k >> 1, sign = k & 1 ? -1 : 1, x = wide * e[3]! + sign * e[row]!, y = wide * e[7]! + sign * e[row + 4]!, z = wide * e[11]! + sign * e[row + 8]!, w = wide * e[15]! + sign * e[row + 12]!, l = Math.hypot(x, y, z) || 1;
    out[k * 4] = x / l; out[k * 4 + 1] = y / l; out[k * 4 + 2] = z / l; out[k * 4 + 3] = w / l;
  }
  return out;
}
const M = new THREE.Matrix4();
const inside = (p: Float64Array, x: number, y: number, z: number, r: number): boolean => p[0]! * x + p[1]! * y + p[2]! * z + p[3]! >= -r && p[4]! * x + p[5]! * y + p[6]! * z + p[7]! >= -r && p[8]! * x + p[9]! * y + p[10]! * z + p[11]! >= -r && p[12]! * x + p[13]! * y + p[14]! * z + p[15]! >= -r;

/** Who looks: the picture and a larger one around it, and the same for each lamp that throws a shadow. */
export interface Eyes { near: Float64Array; wide: Float64Array; lamps: { near: Float64Array; wide: Float64Array }[]; /** A lamp shines to all sides: whatever throws a shadow is drawn for it. */ round: boolean }
export function eyesOf(c: THREE.Camera, lights: readonly (THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight)[]): Eyes {
  const lamps: Eyes['lamps'] = []; let round = false;
  for (const l of lights) if (l.castShadow) {
    if (!(l as THREE.DirectionalLight).isDirectionalLight) { round = true; continue; }
    // As three.js will do it a moment later, when it draws the shadow.
    l.updateMatrixWorld(); (l as THREE.DirectionalLight).target.updateMatrixWorld(); l.shadow.updateMatrices(l); lamps.push({ near: sidesOf(l.shadow.camera, 1.002), wide: sidesOf(l.shadow.camera, 1.05) });
  }
  return { near: sidesOf(c, 1.002), wide: sidesOf(c, 1.05), lamps, round };
}
export const sameEyes = (a: Eyes | null, b: Eyes | null): boolean => a === b || !!a && !!b && a.round === b.round && a.lamps.length === b.lamps.length && [a, ...a.lamps].every((x, i) => { const y = i ? b.lamps[i - 1]!.near : b.near; return x.near.every((v, k) => v === y[k]); });

/** 2: in the picture. 1: only its shadow may be. 0: not needed. */
function kind(e: Eyes, wide: boolean, casts: boolean, x: number, y: number, z: number, r: number): number {
  if (inside(wide ? e.wide : e.near, x, y, z, r)) return 2;
  if (!casts) return 0; if (e.round) return 1;
  for (const l of e.lamps) if (inside(wide ? l.wide : l.near, x, y, z, r)) return 1;
  return 0;
}
/** What was chosen: `has` for each thing (a copy, or a cell of a crowd), and how many copies are seen, and how many only throw. */
export interface Cut { has: Uint8Array; seen: number; thrown: number }
/** Everything is seen, in the order of the cells. */
export const whole = (n: number, seen: number): Cut => ({ has: new Uint8Array(n).fill(2), seen, thrown: 0 });
let want = new Uint8Array(0);
/** Chooses among balls (x, y, z, r). `same`: what was chosen before still holds all that is needed and not much more, so nothing has to be written. `null`: nearly all is seen, and the choice is not worth it. */
export function choose(balls: Float32Array, n: number, weights: Uint32Array | null, eyes: Eyes, casts: boolean, old: Cut | null): Cut | null | 'same' {
  const was = old?.has.length === n ? old.has : null; let seen = 0, thrown = 0, all = 0, had = 0, lacks = !was; if (want.length < n) want = new Uint8Array(n);
  for (let i = 0, a = 0; i < n; i++, a += 4) {
    const x = balls[a]!, y = balls[a + 1]!, z = balls[a + 2]!, r = balls[a + 3]!, w = weights ? weights[i]! : 1, k = kind(eyes, true, casts, x, y, z, r); all += w;
    want[i] = k; if (k === 2) seen += w; else if (k) thrown += w;
    if (was) { const h = was[i]!; if (h === 2) had += w; else if (!lacks && k > h && kind(eyes, false, casts, x, y, z, r) > h) lacks = true; }
  }
  if (seen > all * 0.9 || CULL.all) return old ? null : 'same';
  if (!lacks && had <= seen * 1.05 + all * 0.02) return 'same';
  return { has: want.slice(0, n), seen, thrown };
}
/** Those that are seen, those that only throw, the rest: each in the order that they had. */
export function sorted(has: Uint8Array, base: Uint32Array | null): Uint32Array {
  const n = has.length, out = new Uint32Array(n); let at = 0;
  for (let k = 2; k >= 0; k--) for (let i = 0; i < n; i++) { const c = base ? base[i]! : i; if (has[c] === k) out[at++] = c; }
  return out;
}

/** The ball around each copy. `s`: around the thing itself. */
export function ballsOf(m: Float32Array, n: number, s: THREE.Sphere, out: Float32Array | null, rows: Float32Array | null = null, each = 1): Float32Array {
  const to = out?.length === n * 4 ? out : new Float32Array(n * 4), { x: cx, y: cy, z: cz } = s.center;
  for (let i = 0, a = 0, o = 0; i < n; i++, a += 16, o += 4) {
    const x0 = m[a]!, y0 = m[a + 1]!, z0 = m[a + 2]!, x1 = m[a + 4]!, y1 = m[a + 5]!, z1 = m[a + 6]!, x2 = m[a + 8]!, y2 = m[a + 9]!, z2 = m[a + 10]!;
    to[o] = x0 * cx + x1 * cy + x2 * cz + m[a + 12]!; to[o + 1] = y0 * cx + y1 * cy + y2 * cz + m[a + 13]!; to[o + 2] = z0 * cx + z1 * cy + z2 * cz + m[a + 14]!;
    // Leaning sides together reach further than the longest alone: the root of all squares is never too small.
    const long = Math.max(x0 * x0 + y0 * y0 + z0 * z0, x1 * x1 + y1 * y1 + z1 * z1, x2 * x2 + y2 * y2 + z2 * z2), leans = Math.abs(x0 * x1 + y0 * y1 + z0 * z1) + Math.abs(x0 * x2 + y0 * y2 + z0 * z2) + Math.abs(x1 * x2 + y1 * y2 + z1 * z2); let r = s.radius * Math.sqrt(long + 2 * leans) * 1.001;
    // What swims bends to the side (ixSwim): a part of its length, and its thickness turns with it.
    if (rows) { const k = Math.floor(i / each) * ROW, l = Math.hypot(rows[k + 4]!, rows[k + 5]!, rows[k + 6]!); if (l > 0) r = r * 2.5 + (0.14 * Math.abs(rows[k + 7]!) + 0.36 * Math.abs(rows[k + 11]!)) / l; }
    to[o + 3] = r;
  }
  return to;
}
const B = new THREE.Box3(), P = new THREE.Vector3(), R = new THREE.Vector3();
export function around(balls: Float32Array, n: number, out: THREE.Sphere): THREE.Sphere { if (n === 1) { out.center.fromArray(balls); out.radius = balls[3]!; return out; } B.makeEmpty(); for (let o = 0; o < n * 4; o += 4) { R.setScalar(balls[o + 3]!); P.fromArray(balls, o); B.expandByPoint(P.clone().sub(R)); B.expandByPoint(P.add(R)); } return B.getBoundingSphere(out); }

// ── What moves in itself ──
/** For each bone the ball around the points that hang on it, where they were bound. Null: no such ball can be trusted. */
const BONES = new WeakMap<THREE.BufferGeometry, { bind: THREE.Matrix4; n: number; balls: Float32Array | null }>();
/** How far each form moves a point at most, and the ball without any: that of three.js holds them all already. */
const FORMS = new WeakMap<THREE.BufferGeometry, { far: Float32Array; ball: THREE.Sphere } | null>();
function bones(g: THREE.BufferGeometry, skin: THREE.SkinnedMesh): Float32Array | null {
  const n = skin.skeleton.bones.length, old = BONES.get(g); if (old?.n === n && old.bind.equals(skin.bindMatrix)) return old.balls; // The copies of one file share it.
  const p = g.attributes.position!, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, lo = new Float32Array(n * 3).fill(Infinity), hi = new Float32Array(n * 3).fill(-Infinity); let good = !!si && !!sw;
  for (let i = 0; good && i < p.count; i++) {
    P.fromBufferAttribute(p, i).applyMatrix4(skin.bindMatrix); let sum = 0;
    for (let k = 0; k < 4; k++) { const w = sw!.getComponent(i, k), b = si!.getComponent(i, k); sum += w; if (w <= 0) continue; if (!(b < n)) { good = false; break; } for (let c = 0; c < 3; c++) { const v = P.getComponent(c); if (v < lo[b * 3 + c]!) lo[b * 3 + c] = v; if (v > hi[b * 3 + c]!) hi[b * 3 + c] = v; } }
    if (Math.abs(sum - 1) > 0.01) good = false; // Only a point that is a mean of its bones stays between them.
  }
  let balls: Float32Array | null = null;
  if (good) { balls = new Float32Array(n * 4); for (let b = 0; b < n; b++) { if (lo[b * 3]! > hi[b * 3]!) { balls[b * 4 + 3] = -1; continue; } let far = 0; for (let c = 0; c < 3; c++) { balls[b * 4 + c] = (lo[b * 3 + c]! + hi[b * 3 + c]!) / 2; far += ((hi[b * 3 + c]! - lo[b * 3 + c]!) / 2) ** 2; } balls[b * 4 + 3] = Math.sqrt(far); } }
  BONES.set(g, { bind: skin.bindMatrix.clone(), n, balls }); return balls;
}
function forms(g: THREE.BufferGeometry): { far: Float32Array; ball: THREE.Sphere } | null {
  const x = FORMS.get(g); if (x !== undefined) return x;
  const l = g.morphAttributes.position, p = g.attributes.position!; if (!l || !g.morphTargetsRelative) { FORMS.set(g, null); return null; }
  const far = new Float32Array(l.length), ball = new THREE.Sphere(); for (const [k, a] of l.entries()) for (let i = 0; i < a.count; i++) far[k] = Math.max(far[k]!, Math.hypot(a.getX(i), a.getY(i), a.getZ(i)));
  B.makeEmpty(); for (let i = 0; i < p.count; i++) B.expandByPoint(P.fromBufferAttribute(p, i)); B.getCenter(ball.center); ball.radius = 0; for (let i = 0; i < p.count; i++) ball.radius = Math.max(ball.radius, P.fromBufferAttribute(p, i).distanceTo(ball.center));
  const made = { far, ball }; FORMS.set(g, made); return made;
}
/** The ball around a thing as it is in this image. Never too small: a point lies between the places where its bones alone would take it. Null: nobody knows. */
export function ballOf(p: Part3, out: THREE.Sphere): THREE.Sphere | null {
  const g = p.geometry; let far = 0, rest = g.boundingSphere!;
  if (p.forms) { const f = forms(g), much = p.forms.morphTargetInfluences; if (!f || !much) return null; rest = f.ball; for (let k = 0; k < f.far.length; k++) far += Math.abs(much[k] ?? 0) * f.far[k]!; }
  if (!p.skin) { out.copy(rest); out.radius += far; return out; }
  const l = bones(g, p.skin), at = p.skin.skeleton.boneMatrices as Float32Array | null; if (!l || !at) return null;
  far *= p.skin.bindMatrix.getMaxScaleOnAxis(); B.makeEmpty();
  for (let b = 0; b * 4 < l.length; b++) { const r = l[b * 4 + 3]!; if (r < 0) continue; M.fromArray(at, b * 16); P.fromArray(l, b * 4).applyMatrix4(M); R.setScalar((r + far) * long(M)); B.expandByPoint(P.clone().sub(R)); B.expandByPoint(P.add(R)); }
  return B.isEmpty() ? null : B.getBoundingSphere(out);
}
/** By how much this makes something longer at most, also when it leans. */
function long(m: THREE.Matrix4): number { const e = m.elements; let s = 0; for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) s += e[k]! ** 2; return Math.min(Math.sqrt(s), Math.sqrt(Math.max(e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2, e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2, e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2) + 2 * (Math.abs(e[0]! * e[4]! + e[1]! * e[5]! + e[2]! * e[6]!) + Math.abs(e[0]! * e[8]! + e[1]! * e[9]! + e[2]! * e[10]!) + Math.abs(e[4]! * e[8]! + e[5]! * e[9]! + e[6]! * e[10]!)))); }

// ── The cells of a crowd ──
/** The points of a crowd that stand near each other lie in one row, and up to `IN_CELL` of them are one cell, from `starts` on. `balls`: around the points alone, as they were laid. */
export interface Cells { order: Uint32Array; a: Float32Array; /** The lists of the crowd in the same order, and what they were made of. */ own: Float32Array | null; of: Float32Array | null; balls: Float32Array; starts: Uint32Array; counts: Uint32Array }
const IN_CELL = 32, SIDE = 32, DRAWERS = SIDE ** 3, apart = (v: number): number => { let r = 0; for (let b = 0; b < 5; b++) r |= (v >> b & 1) << b * 3; return r; }, APART = Uint32Array.from({ length: SIDE }, (_, v) => apart(v));
/** Into drawers along a line that winds through space (Morton), so a hundred thousand need no comparing. */
export function cellsOf(a: Float32Array, n: number): Cells {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0, o = 12; i < n; i++, o += 16) for (let c = 0; c < 3; c++) { const v = a[o + c]!; if (v < lo[c]!) lo[c] = v; if (v > hi[c]!) hi[c] = v; }
  const by = (SIDE - 0.001) / Math.max(1e-6, hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!), drawer = new Uint16Array(n), from = new Uint32Array(DRAWERS + 1), order = new Uint32Array(n);
  for (let i = 0, o = 12; i < n; i++, o += 16) { const d = APART[(a[o]! - lo[0]!) * by | 0]! | APART[(a[o + 1]! - lo[1]!) * by | 0]! << 1 | APART[(a[o + 2]! - lo[2]!) * by | 0]! << 2; drawer[i] = d; from[d + 1]!++; }
  for (let d = 1; d <= DRAWERS; d++) from[d]! += from[d - 1]!; for (let i = 0; i < n; i++) order[from[drawer[i]!]!++] = i;
  const b = new Float32Array(n * 16), begins: number[] = [];
  for (let i = 0; i < n; i++) { const o = order[i]! * 16, t = i * 16; for (let k = 0; k < 16; k++) b[t + k] = a[o + k]!; }
  // The line jumps where a larger cube ends: a cell over such a jump would be as wide as the crowd.
  for (let i = 0, last = 0, was = -1; i < n; i++) { const d = drawer[order[i]!]!, many = i - last; if (!i || many >= IN_CELL || many >= 8 && d >> 6 !== was >> 6 || d >> 9 !== was >> 9) { begins.push(i); last = i; } was = d; }
  const many = begins.length, starts = Uint32Array.from(begins), balls = new Float32Array(many * 4), counts = new Uint32Array(many);
  for (let c = 0; c < many; c++) {
    const to = starts[c + 1] ?? n; B.makeEmpty(); for (let i = starts[c]!; i < to; i++) B.expandByPoint(P.fromArray(b, i * 16 + 12)); counts[c] = to - starts[c]!;
    B.getCenter(P).toArray(balls, c * 4); balls[c * 4 + 3] = B.getSize(R).length() / 2 * 1.001 + 0.001;
  }
  return { order, a: b, own: null, of: null, balls, starts, counts };
}
export function listed(c: Cells, own: Float32Array | null): void { if (c.of === own) return; c.of = own; c.own = own && new Float32Array(own.length); if (own) for (let i = 0; i < c.order.length; i++) for (let k = 0, o = c.order[i]! * 3; k < 3; k++) c.own![i * 3 + k] = own[o + k]!; }
/** The balls of all cells in the scene: for each copy of the crowd, with what stands on the points and how far that goes. */
export function cellBalls(c: Cells, over: Float32Array | null, outer: { m: Float32Array; count: number } | null, room: number): { balls: Float32Array; counts: Uint32Array } {
  const n = c.counts.length, many = outer?.count ?? 1, balls = new Float32Array(n * many * 4), counts = new Uint32Array(n * many), W = new THREE.Matrix4();
  for (let o = 0; o < many; o++) {
    const all = outer ? long(M.fromArray(outer.m, o * 16)) : 1; W.identity(); if (outer) W.fromArray(outer.m, o * 16); if (over) W.multiply(M.fromArray(over)); const by = over ? long(M.fromArray(over)) : 1;
    for (let k = 0; k < n; k++) { const at = (o * n + k) * 4; P.fromArray(c.balls, k * 4).applyMatrix4(W).toArray(balls, at); balls[at + 3] = (c.balls[k * 4 + 3]! * by + room) * all; counts[o * n + k] = c.counts[k]!; }
  }
  return { balls, counts };
}
/** Pieces of the row to draw: which set (part in the copy of the crowd), from which point, how many. First all that is seen, then what only throws; neighbours are one piece. */
export function piecesOf(has: Uint8Array, { starts, counts }: Pick<Cells, 'starts' | 'counts'>, inner: number): Uint32Array {
  const out: number[] = [], cells = counts.length;
  for (const k of [2, 1]) for (let o = 0; o * cells < has.length; o++) for (let i = 0; i < inner; i++) { let last = -1; for (let c = 0; c < cells; c++) if (has[o * cells + c] === k) { if (last === c - 1 && last >= 0) out[out.length - 1]! += counts[c]!; else out.push(o * inner + i, starts[c]!, counts[c]!); last = c; } }
  return Uint32Array.from(out);
}
