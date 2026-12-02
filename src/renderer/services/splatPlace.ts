// G1-3 (plans/engine-g-gaussian-splats.md) — PLACING A SCANNED VENUE: the maths behind the scan's tools, pure (no
// three, no DOM) so a test runs it as it is (scripts/test-splat-place.cjs).
//
//   · findFloor — the scan's FLOOR: the plane most of it rests on. RANSAC over the preview points (a trial plane through
//     three of them; its inliers within 1 % of the scan's size), each trial scored by how many points it holds, how
//     ONE-SIDED the scan is about it (a floor has the room above it; a wall through the middle of a scan does not), and
//     how near "up" it already faces — a gentle prior (×0.8–1): it tells the floor from the ceiling (both are one-sided;
//     only the floor's room is ABOVE it) but must not out-vote the floor's size (a Z-up scan's walls face +Y). The winner
//     is refitted to its inliers by least squares (the plane through their centroid, normal = the covariance's smallest
//     eigenvector).
//   · levelPose — the model's rotation and height that put that floor level at y = 0.
//   · similarity — the move + turn + uniform scale taking points picked ON THE SCAN (its own coordinates) onto the same
//     points picked on the venue (world): Horn's closed form (the rotation is the top eigenvector of a 4 × 4 symmetric
//     matrix, as a quaternion), Umeyama's scale. Three pairs are enough; more average out a careless click.
//   · eulerXYZ — a rotation as the degrees SceneModel.rotation holds (three's Euler 'XYZ', the order
//     applyModelTransform sets).

export type V3 = [number, number, number];
export type M3 = [[number, number, number], [number, number, number], [number, number, number]];
export type Quat = [number, number, number, number]; // w, x, y, z

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.sqrt(dot(a, a));
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Symmetric eigen-decomposition (Jacobi): eigenvalues and the eigenvectors as COLUMNS. */
export function eigenSym(a: number[][]): { values: number[]; vectors: number[][] } {
  const n = a.length;
  const m = a.map((r) => r.slice());
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += m[p][q] * m[p][q];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(m[p][q]) < 1e-300) continue;
      const th = (m[q][q] - m[p][p]) / (2 * m[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const kp = m[k][p], kq = m[k][q]; m[k][p] = c * kp - s * kq; m[k][q] = s * kp + c * kq; }
      for (let k = 0; k < n; k++) { const pk = m[p][k], qk = m[q][k]; m[p][k] = c * pk - s * qk; m[q][k] = s * pk + c * qk; }
      for (let k = 0; k < n; k++) { const kp = v[k][p], kq = v[k][q]; v[k][p] = c * kp - s * kq; v[k][q] = s * kp + c * kq; }
    }
  }
  return { values: m.map((r, i) => r[i]), vectors: v };
}

/** Bounds of `pts` (x y z …) between two percentiles on each axis — a scan's floaters and sky left out. */
export function robustBounds(pts: Float32Array, lo = 0.02, hi = 0.98): { min: V3; max: V3 } {
  const n = Math.floor(pts.length / 3);
  const step = Math.max(1, Math.floor(n / 20000));
  const min: V3 = [0, 0, 0], max: V3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const v: number[] = [];
    for (let i = 0; i < n; i += step) v.push(pts[i * 3 + k]);
    v.sort((a, b) => a - b);
    min[k] = v[Math.floor(lo * (v.length - 1))] ?? 0;
    max[k] = v[Math.floor(hi * (v.length - 1))] ?? 0;
  }
  return { min, max };
}

export interface Floor { normal: V3; d: number; inliers: number; share: number }

/** The plane the scan stands on (n·p + d = 0, n pointing into the room), or null when no plane holds 3 % of it. */
export function findFloor(pts: Float32Array, seed = 1): Floor | null {
  const n = Math.floor(pts.length / 3);
  if (n < 30) return null;
  let r = seed >>> 0 || 1;
  const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
  const P = (i: number): V3 => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]];
  // A subsample to score against (20 000 points is plenty for a plane's inlier count).
  const step = Math.max(1, Math.floor(n / 20000));
  const sample: V3[] = [];
  for (let i = 0; i < n; i += step) sample.push(P(i));
  const b = robustBounds(pts);
  const size = len(sub(b.max, b.min)) || 1;
  const tol = 0.01 * size;
  let best: { n: V3; d: number; score: number } | null = null;
  // 3 000 trials: a floor holding a fifth of a cluttered scan is drawn as a triple (0.2³) ~24 times — 600 left it to luck
  // (one seed in three lost the atelier's floor to a side wall). ~100 ms on 20 000 points.
  for (let t = 0; t < 3000; t++) {
    const a = P(Math.floor(rnd() * n)), bb = P(Math.floor(rnd() * n)), c = P(Math.floor(rnd() * n));
    const nn = cross(sub(bb, a), sub(c, a));
    if (len(nn) < 1e-12 * size * size) continue;
    let nrm = norm(nn);
    let d = -dot(nrm, a);
    let inl = 0, above = 0, below = 0;
    for (const p of sample) { const e = dot(nrm, p) + d; if (Math.abs(e) <= tol) inl++; else if (e > 0) above++; else below++; }
    // Into the room: the side most of the scan is on.
    if (below > above) { nrm = [-nrm[0], -nrm[1], -nrm[2]]; d = -d; const x = above; above = below; below = x; }
    const oneSided = above / Math.max(1, above + below);
    // "Up" only BREAKS TIES (and tells the floor from the ceiling, whose room is below it): it once weighed 0.25 → 1 and a
    // Z-UP capture (Nerfstudio orients its scenes +Z up) lost its floor — 43 % of the scan — to a wall holding 25 % that
    // happened to face +Y: the owner's atelier came in on its side (2026-12-02).
    const score = inl * oneSided * oneSided * (0.8 + 0.2 * Math.max(0, nrm[1]));
    if (!best || score > best.score) best = { n: nrm, d, score };
  }
  if (!best) return null;
  // Refit to the winner's inliers (all points, not the subsample): the plane through their centroid, normal = the
  // direction of least spread.
  const inl: V3[] = [];
  for (let i = 0; i < n; i++) { const p = P(i); if (Math.abs(dot(best.n, p) + best.d) <= tol) inl.push(p); }
  if (inl.length < Math.max(3, 0.03 * n)) return null;
  const c: V3 = [0, 0, 0];
  for (const p of inl) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  c[0] /= inl.length; c[1] /= inl.length; c[2] /= inl.length;
  const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of inl) { const q = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cov[i][j] += q[i] * q[j]; }
  const e = eigenSym(cov);
  const k = e.values.indexOf(Math.min(...e.values));
  let normal = norm([e.vectors[0][k], e.vectors[1][k], e.vectors[2][k]]);
  if (dot(normal, best.n) < 0) normal = [-normal[0], -normal[1], -normal[2]];
  return { normal, d: -dot(normal, c), inliers: inl.length, share: inl.length / n };
}

/** The rotation (as a quaternion) taking unit `a` onto unit `b` by the shortest turn. */
export function quatBetween(a: V3, b: V3): Quat {
  const c = dot(a, b);
  if (c < -0.999999) {
    // Opposite: half a turn about any axis square to `a`.
    const ax = norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    return [0, ax[0], ax[1], ax[2]];
  }
  const x = cross(a, b);
  const q: Quat = [1 + c, x[0], x[1], x[2]];
  const l = Math.hypot(...q);
  return q.map((v) => v / l) as Quat;
}
export function quatToM3([w, x, y, z]: Quat): M3 {
  return [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
}
export const m3v = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];

/** three's Euler 'XYZ' (degrees) of rotation matrix `m` — Euler.setFromRotationMatrix, the order the model uses. */
export function eulerXYZ(m: M3): V3 {
  const D = 180 / Math.PI;
  const y = Math.asin(Math.max(-1, Math.min(1, m[0][2])));
  if (Math.abs(m[0][2]) < 0.9999999) return [Math.atan2(-m[1][2], m[2][2]) * D, y * D, Math.atan2(-m[0][1], m[0][0]) * D];
  return [Math.atan2(m[2][1], m[1][1]) * D, y * D, 0];
}

/** The pose (rotation degrees, position) that levels `floor` at y = 0 for a model scaled by `scale` (uniform), keeping
 *  its x / z. */
export function levelPose(floor: Floor, scale: number, keep: { x: number; z: number }): { rotation: V3; position: V3 } {
  const q = quatBetween(floor.normal, [0, 1, 0]);
  // The floor's own point (−d n) lands at height −d · scale after the turn: lift by d · scale.
  return { rotation: eulerXYZ(quatToM3(q)), position: [keep.x, floor.d * scale, keep.z] };
}

export interface Similarity { rotation: M3; scale: number; translation: V3; rms: number }

/** The similarity taking `src` (picked on the scan, its coordinates) onto `dst` (the same points on the venue, world):
 *  dst ≈ s R src + t. Horn's quaternion rotation, Umeyama's scale; `rms` the residual in dst's units. */
export function similarity(src: V3[], dst: V3[]): Similarity | null {
  const n = Math.min(src.length, dst.length);
  if (n < 3) return null;
  const mean = (a: V3[]): V3 => { const c: V3 = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += a[i][k] / n; return c; };
  const ms = mean(src), md = mean(dst);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let ss = 0;
  for (let i = 0; i < n; i++) {
    const a = sub(src[i], ms), b = sub(dst[i], md);
    ss += dot(a, a);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += a[r] * b[c];
  }
  if (ss < 1e-18) return null;
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
  const e = eigenSym(N);
  const k = e.values.indexOf(Math.max(...e.values));
  const q: Quat = [e.vectors[0][k], e.vectors[1][k], e.vectors[2][k], e.vectors[3][k]];
  const R = quatToM3(q);
  let num = 0;
  for (let i = 0; i < n; i++) num += dot(sub(dst[i], md), m3v(R, sub(src[i], ms)));
  const s = num / ss;
  if (!(s > 0)) return null;
  const Rm = m3v(R, ms);
  const t: V3 = [md[0] - s * Rm[0], md[1] - s * Rm[1], md[2] - s * Rm[2]];
  let err = 0;
  for (let i = 0; i < n; i++) { const p = m3v(R, src[i]); const r = sub([s * p[0] + t[0], s * p[1] + t[1], s * p[2] + t[2]], dst[i]); err += dot(r, r); }
  return { rotation: R, scale: s, translation: t, rms: Math.sqrt(err / n) };
}

/** G1-3b: the floor through three points CLICKED on it (the scan's own coordinates) — SuperSplat's "Align to Grid".
 *  "Up" is the side most of `pts` (the scan's preview) lies on; `flip` turns it over (a scan picked from below). A
 *  normal within 3° of one of the scan's own axes snaps to that axis — a Z-up capture levels by an exact quarter turn,
 *  not 89.7°. Null when the three points are (nearly) on one line. */
export function floorFromPoints(a: V3, b: V3, c: V3, pts?: Float32Array, flip = false): Floor | null {
  const raw = cross(sub(b, a), sub(c, a));
  const l = len(raw);
  const span = Math.max(len(sub(b, a)), len(sub(c, a)), len(sub(c, b)), 1e-9);
  if (l < 1e-3 * span * span) return null;
  let n = norm(raw);
  for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]) {
    if (Math.abs(dot(n, ax)) > Math.cos((3 * Math.PI) / 180)) { n = dot(n, ax) > 0 ? ax : [-ax[0], -ax[1], -ax[2]]; break; }
  }
  // The plane passes through the three points' centroid (after a snap the points are no longer exactly on it).
  const c0: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  let d = -dot(n, c0);
  if (pts) {
    // Only points CLEARLY off the plane vote (beyond 1 % of the scan's size): the floor's own splats lie on it, and their
    // rounding either side once outvoted the room above — a floor that is most of the scan came out upside down (the
    // engine-window pick test, once its floor was made as dense as a real one).
    const b = robustBounds(pts);
    const tol = 0.01 * (len(sub(b.max, b.min)) || 1);
    let above = 0, below = 0;
    const step = Math.max(1, Math.floor(pts.length / 3 / 20000));
    for (let i = 0; i < pts.length / 3; i += step) { const e = n[0] * pts[i * 3] + n[1] * pts[i * 3 + 1] + n[2] * pts[i * 3 + 2] + d; if (e > tol) above++; else if (e < -tol) below++; }
    if (below > above) { n = [-n[0], -n[1], -n[2]]; d = -d; }
  }
  if (flip) { n = [-n[0], -n[1], -n[2]]; d = -d; }
  return { normal: n, d, inliers: 3, share: 0 };
}
