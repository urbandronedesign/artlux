// P5 — THE PANORAMA'S BRIGHT PART, LIFTED OUT AS LIGHTS: pure (no DOM, no GPU), so the panorama worker runs it off the
// editor's page thread (panoramaWorker.ts) — on the page it was ~70 ms of every first Full look (2026-12-20 trace).
// envAtlas.ts re-exports what the rest of the app reads (EnvSun, the constants, liftSuns over a texture).
import { DataUtils } from 'three';

/** An equirect's pixels as three's loaders give them: RGBA half floats (or floats), rows top-down when `flipY`. */
export interface Panorama { width: number; height: number; data: Uint16Array | Float32Array; flipY: boolean }

/** P5: one of the panorama's bright patches, lifted out as a light — its direction in the PANORAMA's frame (three's
 *  equirect convention: the engine turns it by the environment's rotation), the cosine of its cone's half-angle (how
 *  wide its light is — the shadows' softness), and its irradiance at normal incidence (Σ (L − T) dω, linear RGB; × the environment's intensity later). */
export interface EnvSun { dir: [number, number, number]; cos: number; e: [number, number, number] }

/** At most this many patches are lifted out (the engine's lights block holds four). */
export const SUNS_MAX = 4;
/** A pixel is "bright" above this many times the panorama's average radiance (Σ L dω / 4π): a clear sky's sun is
 *  ~10⁴ ×, a studio's softboxes ~20–50 ×, a white cyclorama ~2 ×, so the sun and the lamps are lifted and the room
 *  stays. */
export const SUN_RATIO = 8;
/** A patch carrying less than this share of the panorama's whole light stays in the image (not worth a ray). */
export const SUN_MIN_SHARE = 0.02;

/**
 * P5 (plans/engine-p-pbr-hdri.md) — THE PANORAMA'S BRIGHT PART, LIFTED OUT AS LIGHTS, so the engine can cast its
 * shadows with rays. A pixel brighter than T (SUN_RATIO × the average) is bright; 4-connected bright pixels (wrapping
 * round in azimuth) are a patch; the SUNS_MAX patches with the most light above T (each at least SUN_MIN_SHARE of the
 * whole) are lifted: in `img` their pixels are dimmed to T (hue kept), and each becomes a light carrying exactly what
 * was taken — Σ (L − T) dω — from its light-weighted mean direction, as wide as that light is spread. The image and the
 * lights add up to the panorama: nothing is lit twice, nothing is lost (the "rest" atlas made from `img` is what the
 * engine's image-based light reads when it lifts them). Mutates `img.data`.
 */
export function liftSunsPixels(img: Panorama): EnvSun[] {
  const { width: W, height: H, data } = img;
  const half = data instanceof Uint16Array;
  const get = (i: number) => (half ? DataUtils.fromHalfFloat((data as Uint16Array)[i]) : (data as Float32Array)[i]);
  const set = (i: number, v: number) => { if (half) (data as Uint16Array)[i] = DataUtils.toHalfFloat(v); else (data as Float32Array)[i] = v; };
  // Row r's elevation: three's loaders say which way the rows run (HDRLoader flipY: row 0 the top; EXRLoader: the bottom).
  const top = (r: number) => (img.flipY ? r : H - 1 - r);
  const lum = new Float32Array(W * H);
  const dw = new Float32Array(H);
  let power = 0;
  for (let r = 0; r < H; r++) {
    const el = (0.5 - (top(r) + 0.5) / H) * Math.PI;
    dw[r] = (2 * Math.PI / W) * (Math.PI / H) * Math.cos(el);
    for (let c = 0; c < W; c++) {
      const i = r * W + c, k = i * 4;
      const l = 0.2126 * get(k) + 0.7152 * get(k + 1) + 0.0722 * get(k + 2);
      lum[i] = l > 0 && Number.isFinite(l) ? l : 0;
      power += lum[i] * dw[r];
    }
  }
  const T = SUN_RATIO * power / (4 * Math.PI);
  if (!(T > 0)) return [];
  // The patches: a flood fill over the bright pixels (wrapping in azimuth).
  const label = new Int32Array(W * H).fill(-1);
  const patches: { px: number[]; excess: number }[] = [];
  const stack: number[] = [];
  for (let i0 = 0; i0 < W * H; i0++) {
    if (lum[i0] <= T || label[i0] >= 0) continue;
    const id = patches.length, px: number[] = [];
    let excess = 0;
    label[i0] = id; stack.push(i0);
    while (stack.length) {
      const i = stack.pop()!;
      px.push(i);
      const r = (i / W) | 0, c = i - r * W;
      excess += (lum[i] - T) * dw[r];
      const nb = [r * W + ((c + 1) % W), r * W + ((c + W - 1) % W), r > 0 ? i - W : -1, r < H - 1 ? i + W : -1];
      for (const j of nb) if (j >= 0 && lum[j] > T && label[j] < 0) { label[j] = id; stack.push(j); }
    }
    patches.push({ px, excess });
  }
  const kept = patches.filter((q) => q.excess >= SUN_MIN_SHARE * power).sort((a, b) => b.excess - a.excess).slice(0, SUNS_MAX);
  const suns: EnvSun[] = [];
  for (const q of kept) {
    const e = [0, 0, 0], d = [0, 0, 0];
    let omega = 0;
    for (const i of q.px) {
      const r = (i / W) | 0, c = i - r * W, k = i * 4;
      const el = (0.5 - (top(r) + 0.5) / H) * Math.PI, az = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
      const keep = T / lum[i];   // dimmed to T, hue kept: what is taken per channel is v × (1 − T / L)
      for (let ch = 0; ch < 3; ch++) { const v = get(k + ch); e[ch] += v * (1 - keep) * dw[r]; set(k + ch, v * keep); }
      const wgt = (lum[i] - T) * dw[r];
      d[0] += Math.cos(el) * Math.cos(az) * wgt; d[1] += Math.sin(el) * wgt; d[2] += Math.cos(el) * Math.sin(az) * wgt;
      omega += dw[r];
    }
    const n = Math.hypot(d[0], d[1], d[2]) || 1;
    const m = [d[0] / n, d[1] / n, d[2] / n];
    // HOW WIDE — where its light IS, not every pixel over T: a sun's glow is bright too, and the patch's whole solid
    // angle made the 2K sky's sun 4.4° across (shadows ten times too soft). The light-weighted mean square angle from
    // its direction, as a uniform disc's (⟨θ²⟩ = R² / 2), capped by the patch's own solid angle.
    let s2 = 0, sw = 0;
    for (const i of q.px) {
      const r = (i / W) | 0, c = i - r * W;
      const el = (0.5 - (top(r) + 0.5) / H) * Math.PI, az = ((c + 0.5) / W - 0.5) * 2 * Math.PI;
      const dot = Math.cos(el) * Math.cos(az) * m[0] + Math.sin(el) * m[1] + Math.cos(el) * Math.sin(az) * m[2];
      const wgt = (lum[i] - T) * dw[r];
      s2 += Math.acos(Math.max(-1, Math.min(1, dot))) ** 2 * wgt; sw += wgt;
    }
    const halfPatch = Math.acos(Math.max(-1, 1 - omega / (2 * Math.PI)));
    // At least half a pixel of the panorama (a sun smaller than one pixel still has the pixel's size).
    const half = Math.min(halfPatch, Math.max(Math.sqrt(2 * s2 / Math.max(sw, 1e-12)), Math.PI / H / 2));
    suns.push({ dir: [m[0], m[1], m[2]], cos: Math.cos(half), e: [e[0], e[1], e[2]] });
  }
  return suns;
}
