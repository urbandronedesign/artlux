// UX4 (plans/vp-ux.md §6) — WHERE THE CAMERA'S PICTURE LANDS ON THE SCREENS: the geometry of the inner-frustum border,
// pure (no three, no React), so test:vp-overlay can hold it to exact numbers.
//
// THE IDEA. A model projected from a tracked camera shows the picture wherever the camera's (overscanned) frustum
// meets it: |ndc.x| ≤ 1 and |ndc.y| ≤ 1 and the point between the near and far planes — the same test the shared
// projected-mapping shader makes per fragment (Simulator3D/projectedMapping.ts: the edge ramp runs over
// [1 − soft, 1] of |ndc|, then a hard z clip). In homogeneous clip space "ndc.x = k" is `x − k·w = 0`, and since
// clip = M · (p, 1) is LINEAR in the world point p, each such condition is a PLANE in world space (through the camera's
// eye). So the border is not sampled or rasterised: it is where four planes cut the screen's triangles, exactly —
// which is why it can be checked to the pixel against the projected picture, and why it draws on both renderers as
// plain line segments (no shader to port to the node backend).
//
// THREE LEVELS on one matrix (the overscanned one the engine and the editor project with — vpProjection.vpViewProj):
//   • PICTURE EDGE  k = 1            — the outermost pixel of the projected picture (overscan included);
//   • CAMERA FRAME  k = 1/(1+overscan) — what the lens actually frames; outside it, the overscan band (latency margin);
//   • FEATHER START k = 1 − soft     — where the edge ramp begins (the picture fades out from here to the edge).
// The band between the frame and the picture edge is also returned as triangles (shaded in the 3D view).
//
// COST. A screen is a handful of triangles to a few thousand; a triangle wholly outside the picture or wholly inside the
// frame is rejected on its three vertices before any clipping, so only the ones the border actually crosses are cut.

export interface OverlayLevels { picture: number; frame: number; feather: number }

/** The three levels for a camera's overscan (fraction) and a screen's feather (NDC), all on the overscanned matrix. */
export function overlayLevels(overscan: number, soft: number): OverlayLevels {
  const ov = Math.max(0, Math.min(1, overscan || 0));
  return { picture: 1, frame: 1 / (1 + ov), feather: Math.max(0, 1 - Math.max(0, soft || 0)) };
}

/** Where the results go: fixed-capacity arrays the 3D view uploads in place (the WebGPU-safe way, GridLabels.tsx). */
export interface OverlayOut {
  /** Line segments, 6 floats each (two world points), per level. */
  picture: Float32Array; nPicture: number;
  frame: Float32Array; nFrame: number;
  feather: Float32Array; nFeather: number;
  /** The overscan band as triangles, 9 floats each. */
  band: Float32Array; nBand: number;
}

export function makeOverlayOut(maxSegments: number, maxTris: number): OverlayOut {
  return {
    picture: new Float32Array(maxSegments * 6), nPicture: 0,
    frame: new Float32Array(maxSegments * 6), nFrame: 0,
    feather: new Float32Array(maxSegments * 6), nFeather: 0,
    band: new Float32Array(maxTris * 9), nBand: 0,
  };
}
export function clearOverlay(o: OverlayOut): void { o.nPicture = 0; o.nFrame = 0; o.nFeather = 0; o.nBand = 0; }

type V3 = [number, number, number];
type Plane = [number, number, number, number];   // a·x + b·y + c·z + d ≥ 0 is inside

/** Row `r` of a column-major 4×4 (three's Matrix4.toArray order) as a plane's coefficients. */
const row = (m: readonly number[], r: number): Plane => [m[r], m[4 + r], m[8 + r], m[12 + r]];
const comb = (a: Plane, sa: number, b: Plane, sb: number): Plane => [a[0] * sa + b[0] * sb, a[1] * sa + b[1] * sb, a[2] * sa + b[2] * sb, a[3] * sa + b[3] * sb];
const side = (pl: Plane, p: V3): number => pl[0] * p[0] + pl[1] * p[1] + pl[2] * p[2] + pl[3];

/**
 * The frustum at level k as 6 inside-planes: [x ≤ k·w, x ≥ −k·w, y ≤ k·w, y ≥ −k·w, z ≥ −w (near), z ≤ w (far)].
 * Tags 0–3 are the SIDES (a border runs along them); 4–5 the clip range (never drawn).
 */
export function frustumPlanes(m: readonly number[], k: number): Plane[] {
  const x = row(m, 0), y = row(m, 1), z = row(m, 2), w = row(m, 3);
  return [comb(w, k, x, -1), comb(w, k, x, 1), comb(w, k, y, -1), comb(w, k, y, 1), comb(w, 1, z, 1), comb(w, 1, z, -1)];
}

// A convex polygon with a TAG per edge (edge i runs from vertex i to i+1): −1 = an edge of the original triangle, or
// the index of the clipping plane that made it. After clipping, the edges tagged with a side plane are the border.
interface Poly { p: V3[]; t: number[] }

function clip(poly: Poly, pl: Plane, tag: number): Poly {
  const { p, t } = poly;
  const n = p.length;
  const out: Poly = { p: [], t: [] };
  if (!n) return out;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    const da = side(pl, a), db = side(pl, b);
    const ain = da >= 0, bin = db >= 0;
    if (ain) { out.p.push(a); out.t.push(t[i]); }
    if (ain !== bin) {
      const u = da / (da - db);
      const q: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      out.p.push(q);
      // Leaving: the edge from here runs ALONG the plane to the re-entry point. Entering: it is the rest of edge i.
      out.t.push(ain ? tag : t[i]);
    }
  }
  return out;
}
const clipAll = (poly: Poly, planes: readonly Plane[], tagBase: number): Poly => {
  let q = poly;
  for (let i = 0; i < planes.length && q.p.length >= 3; i++) q = clip(q, planes[i], tagBase + i);
  return q;
};

/**
 * Push a point toward the camera's eye by a small fraction of its distance. The point stays ON the same ray from the
 * eye, so the camera sees it at the SAME ndc (the border's whole meaning is preserved), while the 3D view's depth test
 * sees it just in front of the screen — no z-fighting, and still hidden behind anything really nearer.
 */
const LIFT = 0.004;
function lifted(p: V3, eye: V3): V3 {
  return [p[0] + (eye[0] - p[0]) * LIFT, p[1] + (eye[1] - p[1]) * LIFT, p[2] + (eye[2] - p[2]) * LIFT];
}

function emitSides(poly: Poly, eye: V3, arr: Float32Array, n: number): number {
  const cap = arr.length / 6;
  const { p, t } = poly;
  for (let i = 0; i < p.length && n < cap; i++) {
    if (t[i] < 0 || t[i] > 3) continue;   // original edge, or the near / far clip — not a border
    const a = lifted(p[i], eye), b = lifted(p[(i + 1) % p.length], eye);
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7) continue;
    arr.set(a, n * 6); arr.set(b, n * 6 + 3);
    n++;
  }
  return n;
}

function emitFan(poly: Poly, eye: V3, o: OverlayOut): void {
  const cap = o.band.length / 9;
  for (let i = 1; i + 1 < poly.p.length && o.nBand < cap; i++) {
    o.band.set(lifted(poly.p[0], eye), o.nBand * 9);
    o.band.set(lifted(poly.p[i], eye), o.nBand * 9 + 3);
    o.band.set(lifted(poly.p[i + 1], eye), o.nBand * 9 + 6);
    o.nBand++;
  }
}

/**
 * Add one screen's overlay to `o`. `tris` = world-space triangles, 9 floats each; `m` = the camera's overscanned
 * world → clip (column-major); `eye` = its position. Appends (call clearOverlay first for a fresh frame).
 */
export function addScreenOverlay(tris: Float32Array, nTris: number, m: readonly number[], eye: V3, lv: OverlayLevels, o: OverlayOut): void {
  const outer = frustumPlanes(m, lv.picture);
  const inner = frustumPlanes(m, lv.frame);
  const feath = lv.feather < lv.picture - 1e-6 && lv.feather > 0 ? frustumPlanes(m, lv.feather) : null;
  // The band = inside the picture AND outside the frame, a non-convex ring cut into four convex pieces:
  // right (x ≥ kf·w), left (x ≤ −kf·w), and top / bottom between them.
  const notIn = inner.slice(0, 4).map((pl) => comb(pl, -1, pl, 0));   // the four side planes, flipped
  const pieces: Plane[][] = [[notIn[0]], [notIn[1]], [inner[0], inner[1], notIn[2]], [inner[0], inner[1], notIn[3]]];
  const a: V3 = [0, 0, 0], b: V3 = [0, 0, 0], c: V3 = [0, 0, 0];
  for (let i = 0; i < nTris; i++) {
    const k = i * 9;
    a[0] = tris[k]; a[1] = tris[k + 1]; a[2] = tris[k + 2];
    b[0] = tris[k + 3]; b[1] = tris[k + 4]; b[2] = tris[k + 5];
    c[0] = tris[k + 6]; c[1] = tris[k + 7]; c[2] = tris[k + 8];
    // QUICK REJECTS: wholly outside one plane of the picture → nothing; wholly inside every plane of the frame (and so
    // of the picture and the feather, which are wider… unless the feather is narrower than the frame — then test it).
    let out = false;
    for (const pl of outer) if (side(pl, a) < 0 && side(pl, b) < 0 && side(pl, c) < 0) { out = true; break; }
    if (out) continue;
    const allIn = (planes: Plane[]): boolean => planes.every((pl) => side(pl, a) >= 0 && side(pl, b) >= 0 && side(pl, c) >= 0);
    if (allIn(inner) && (!feath || allIn(feath))) continue;
    const tri: Poly = { p: [[a[0], a[1], a[2]], [b[0], b[1], b[2]], [c[0], c[1], c[2]]], t: [-1, -1, -1] };
    // Each level is the boundary of the triangle clipped to that level's frustum.
    const inPic = clipAll(tri, outer, 0);
    if (inPic.p.length < 3) continue;
    o.nPicture = emitSides(inPic, eye, o.picture, o.nPicture);
    o.nFrame = emitSides(clipAll(tri, inner, 0), eye, o.frame, o.nFrame);
    if (feath) o.nFeather = emitSides(clipAll(tri, feath, 0), eye, o.feather, o.nFeather);
    // The band, from the part inside the picture (its near / far clip already applied).
    for (const pc of pieces) emitFan(clipAll(inPic, pc, 100), eye, o);
  }
}
