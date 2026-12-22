// A SCAN'S ARRAYS FOR THE EDITOR'S 3D VIEW — pure (no DOM, no GPU), so splatWorker.ts builds them off the page.
//
// 2026-12-21 (owner: "do 1"): the first visit to a 3D view with the 1 M-splat truck scan held the editor's page for
// ~250 ms building these — previewMesh 62 ms (the picking preview's matrices, colours and bounds), makeSplatDraw's
// loops and the cut's ~100 MB arriving through IPC 184 ms (Chromium trace, the vp-truck replay). Moved here unchanged;
// the page only wraps the finished arrays in three's objects (splatDraw.ts makeSplatDraw, SplatObject meshFrom).
import { Color, SRGBColorSpace } from 'three';

/** A splat in the cache's GPU form (splat.rs `pack`): 48 bytes. */
export const SPLAT_BYTES = 48;

/** What splatDraw.ts draws from: per splat 16 floats (centre, opacity, covariance, colour, normal), its centre for the
 *  depth sort, and its SH words (the engine's layout, a splat's bytes padded to whole words). */
export interface SplatArrays { n: number; data: Float32Array; centres: Float32Array; shWords: Uint32Array; deg: number; words: number; albedoK: number }

export function splatArrays(gpu: Uint8Array, sh: Uint8Array | null, shDegree: number, shBytes: number, albedoK: number): SplatArrays {
  const n = Math.floor(gpu.byteLength / SPLAT_BYTES);
  const dv = new DataView(gpu.buffer, gpu.byteOffset, gpu.byteLength);
  const data = new Float32Array(Math.max(1, n) * 16);
  const centres = new Float32Array(Math.max(1, n) * 3);
  for (let i = 0; i < n; i++) {
    const o = i * SPLAT_BYTES, d = i * 16;
    for (let k = 0; k < 10; k++) data[d + k] = dv.getFloat32(o + k * 4, true);   // centre, opacity, covariance
    // The colour as stored — DISPLAY values: the SH is added to it there (as the engine and the trainer do), then made linear.
    data[d + 12] = gpu[o + 40] / 255; data[d + 13] = gpu[o + 41] / 255; data[d + 14] = gpu[o + 42] / 255;
    // G7-2b: its NORMAL (the cache's octahedral word — splat.rs oct_normal), for the Relit look: C.z, C.w, D.w.
    const w = dv.getUint32(o + 44, true);
    const ex = (w & 0xffff) / 65535 * 2 - 1, ey = (w >>> 16) / 65535 * 2 - 1;
    let nx = ex, ny = ey; const nz = 1 - Math.abs(ex) - Math.abs(ey);
    if (nz < 0) { const t = -nz; nx += nx >= 0 ? -t : t; ny += ny >= 0 ? -t : t; }
    const nl = Math.hypot(nx, ny, nz) || 1;
    data[d + 10] = nx / nl; data[d + 11] = ny / nl; data[d + 15] = nz / nl;
    centres[i * 3] = data[d]; centres[i * 3 + 1] = data[d + 1]; centres[i * 3 + 2] = data[d + 2];
  }
  // G7-2: the SH, a splat's bytes padded to whole words (the engine's layout: u8 (x · 128) + 128, [coefficient][rgb]).
  const deg = sh && shBytes ? shDegree : 0;
  const words = deg ? Math.ceil(shBytes / 4) : 1;
  const shWords = new Uint32Array(Math.max(1, n) * words);
  if (deg && sh) { const b = new Uint8Array(shWords.buffer); for (let i = 0; i < n; i++) b.set(sh.subarray(i * shBytes, (i + 1) * shBytes), i * words * 4); }
  return { n, data, centres, shWords, deg, words, albedoK };
}

/** The crop as the engine applies it (the capture's own coordinates). */
export type Crop = { on?: boolean; min: number[]; max: number[] } | null | undefined;

/** The picking preview (x y z f32 + RGBA8 a point) as an InstancedMesh's arrays: one small octahedron a point, sized from
 *  the scan's spacing — √(area / count), the area that of its ROBUST bounds (2nd–98th percentile on each axis: a scan's
 *  floaters and sky would otherwise make the box, and every point, huge) — in the points' colours (linear), with the
 *  mesh's bounds (the instances' extent ± the octahedron's size: what three's computeBoundingBox would find). */
export interface PreviewArrays { count: number; matrices: Float32Array; colors: Float32Array; min: [number, number, number]; max: [number, number, number] }

export function previewArrays(b: Uint8Array, crop?: Crop): PreviewArrays {
  const n = Math.floor(b.byteLength / 16);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const px = (i: number, k: number) => dv.getFloat32(i * 16 + k * 4, true);
  const pct = (k: number, q: number) => {
    const v: number[] = [];
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 20000))) v.push(px(i, k));
    v.sort((a, c) => a - c);
    return v[Math.min(v.length - 1, Math.floor(q * (v.length - 1)))] ?? 0;
  };
  const ext = [0, 1, 2].map((k) => Math.max(1e-3, pct(k, 0.98) - pct(k, 0.02)));
  const area = 2 * (ext[0] * ext[1] + ext[1] * ext[2] + ext[2] * ext[0]);
  const r = Math.min(Math.max(0.6 * Math.sqrt(area / Math.max(1, n)), 0.002), 0.25);
  const m = new Float32Array(Math.max(1, n) * 16);
  const colors = new Float32Array(Math.max(1, n) * 3);
  const c = new Color();
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  // G1-3: the crop as the engine applies it (the capture's own coordinates) — a point outside is not shown.
  const inside = (i: number) => !crop?.on || [0, 1, 2].every((k) => px(i, k) >= crop.min[k] && px(i, k) <= crop.max[k]);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (!inside(i)) continue;
    const o = j * 16;
    const x = px(i, 0), y = px(i, 1), z = px(i, 2);
    m[o] = r; m[o + 5] = r; m[o + 10] = r; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z;
    if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
    // The preview's colours are display (sRGB) values; three works in linear.
    const bo = i * 16;
    c.setRGB(b[bo + 12] / 255, b[bo + 13] / 255, b[bo + 14] / 255, SRGBColorSpace);
    colors[j * 3] = c.r; colors[j * 3 + 1] = c.g; colors[j * 3 + 2] = c.b;
    j++;
  }
  if (!j) return { count: 0, matrices: m, colors, min: [0, 0, 0], max: [0, 0, 0] };
  return { count: j, matrices: m, colors, min: [lo[0] - r, lo[1] - r, lo[2] - r], max: [hi[0] + r, hi[1] + r, hi[2] + r] };
}

/** The preview's positions (its own coordinates) — what the panel's tools compute from (pointPick.splatPreviews). */
export function previewPositions(b: Uint8Array): Float32Array {
  const n = Math.floor(b.byteLength / 16);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = dv.getFloat32(i * 16 + k * 4, true);
  return out;
}
