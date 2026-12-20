import * as THREE from 'three';
import PanoramaWorker from './panoramaWorker?worker&inline';
import type { Decoded } from './panoramaWorker';

// P3 (plans/engine-p-pbr-hdri.md) — AN HDRI ENVIRONMENT, FOR BOTH RENDERERS.
//
// loadPanorama: the .hdr / .exr as an equirectangular texture, through three's own loaders (HDRLoader, EXRLoader —
// their colour space, orientation and half floats), and no wider than MAX_W: the editor's Rendered look prefilters
// THIS texture (RenderedMode.tsx), and so does the engine's atlas below, so both see the same panorama. three sizes
// the prefiltered atlas from the panorama's width (a quarter of it a cube face): a 4K panorama's would be 100 MB of
// GPU memory for light that is blurred anyway — 2048 wide keeps 512-texel faces (a 25 MB atlas).
//
// envAtlasFile: the ENGINE's copy — three's WebGPU PMREMGenerator run on a small renderer of its own (not the 3D
// view's: the engine window may be open without it drawing Rendered), the cube-UV atlas read back and stored by main
// (main/envAtlas.ts, cached per file and three revision). The engine reads that atlas exactly as it reads the built-in
// studio room's (view3d.rs env_sample) — three's prefilter is the only one, so the two renderers cannot drift.

/** The widest panorama prefiltered (wider ones are box-filtered down). */
export const MAX_W = 2048;

async function bytesOf(path: string): Promise<Uint8Array | null> {
  return (await window.artlux?.readFile?.(path)) as Uint8Array | null ?? null;
}

// The decode runs on a worker (panoramaWorker.ts): an 8K .hdr is ~2 s of JS, and on the page it froze the editor's
// frames — and the engine's ticks, which come from them — so turning a Virtual cam to Full dropped the output for
// seconds (2026-12-20). One worker, made on first need and kept; jobs answered by id.
let worker: Worker | null = null;
let jobId = 0;
const jobs = new Map<number, (d: Decoded) => void>();
function decode(bytes: Uint8Array, exr: boolean): Promise<Decoded> {
  if (!worker) {
    worker = new PanoramaWorker();
    worker.onmessage = (e: MessageEvent<Decoded>) => { const r = jobs.get(e.data.id); jobs.delete(e.data.id); r?.(e.data); };
    // A worker that dies answers nothing: fail what it holds, and make a new one next time.
    worker.onerror = (e) => {
      for (const [id, r] of jobs) r({ id, ok: false, error: e.message || 'the panorama worker failed' });
      jobs.clear(); worker?.terminate(); worker = null;
    };
  }
  const id = ++jobId;
  return new Promise((resolve) => { jobs.set(id, resolve); worker!.postMessage({ id, bytes, exr, maxW: MAX_W }, [bytes.buffer]); });
}

/** The panorama's pixels as decoded, by path — the LAST one only (16 MB at 2048 × 1024 half-float), so the engine's two
 *  atlases (envAtlasFile, envRestAtlas) and the editor's Rendered look decode a file once, not once each. */
let lastPano: { path: string; p: Promise<Extract<Decoded, { ok: true }> | null> } | null = null;
function pixels(path: string): Promise<Extract<Decoded, { ok: true }> | null> {
  if (lastPano?.path === path) return lastPano.p;
  const p = (async () => {
    const bytes = await bytesOf(path);
    if (!bytes) return null;
    // The worker takes the bytes (transferred): a copy when they are a view of a larger buffer it must not take.
    const own = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
    const d = await decode(own, /\.exr$/i.test(path));
    if (!d.ok) { console.error('[envAtlas] the panorama did not load', path, (d as { error: string }).error); return null; }
    return d;
  })();
  lastPano = { path, p };
  void p.then((d) => { if (!d && lastPano?.p === p) lastPano = null; });
  return p;
}

/** The panorama at `path` as an equirectangular texture (see above), or null when it cannot be read. Each call is a
 *  texture of its own over its own copy of the pixels (liftSuns mutates its texture's). Set up as three's HDRLoader /
 *  EXRLoader leave theirs (DataTextureLoader + their onLoad): linear, no mipmaps, HDR rows top-down, EXR bottom-up. */
export async function loadPanorama(path: string): Promise<THREE.DataTexture | null> {
  const d = await pixels(path);
  if (!d) return null;
  const data = d.data.slice();
  const tex = new THREE.DataTexture(data, d.width, d.height, (d.format ?? THREE.RGBAFormat) as THREE.PixelFormat, d.type as THREE.TextureDataType);
  tex.colorSpace = (d.colorSpace as THREE.ColorSpace | undefined) ?? THREE.LinearSRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.flipY = !/\.exr$/i.test(path);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

// The engine's atlases: one promise per panorama path (a failed one is forgotten, so a fixed file is tried again).
const atlases = new Map<string, Promise<string | null>>();
let maker: Promise<{ r: InstanceType<typeof import('three/webgpu').WebGPURenderer>; W: typeof import('three/webgpu') } | null> | null = null;

/** A small WebGPU renderer of its own, for prefiltering only. */
function renderer() {
  maker ??= (async () => {
    try {
      const W = await import('three/webgpu');
      const r = new W.WebGPURenderer();
      await r.init();
      if (!(r.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) { console.warn('[envAtlas] no WebGPU — the engine keeps its studio room'); return null; }
      return { r, W };
    } catch (e) { console.error('[envAtlas] no renderer to prefilter with', e); return null; }
  })();
  return maker;
}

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
 * whole) are lifted: in `tex` their pixels are dimmed to T (hue kept), and each becomes a light carrying exactly what
 * was taken — Σ (L − T) dω — from its light-weighted mean direction, as wide as that light is spread. The image and the
 * lights add up to the panorama: nothing is lit twice, nothing is lost (the "rest" atlas made from `tex` is what the
 * engine's image-based light reads when it lifts them). Mutates `tex`.
 */
export function liftSuns(tex: THREE.DataTexture): EnvSun[] {
  const { width: W, height: H, data } = tex.image as { width: number; height: number; data: Uint16Array | Float32Array };
  const half = data instanceof Uint16Array;
  const get = (i: number) => (half ? THREE.DataUtils.fromHalfFloat((data as Uint16Array)[i]) : (data as Float32Array)[i]);
  const set = (i: number, v: number) => { if (half) (data as Uint16Array)[i] = THREE.DataUtils.toHalfFloat(v); else (data as Float32Array)[i] = v; };
  // Row r's elevation: three's loaders say which way the rows run (HDRLoader flipY: row 0 the top; EXRLoader: the bottom).
  const top = (r: number) => (tex.flipY ? r : H - 1 - r);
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
  tex.needsUpdate = true;
  return suns;
}

/** Prefilter `tex` with three's PMREM and store the atlas (with its sidecar) under `key`; the file, or null. */
async function prefilterStore(key: string, tex: THREE.DataTexture, label: string, meta?: string): Promise<string | null> {
  const api = window.artlux;
  const g = await renderer();
  if (!g || !api?.envAtlasPut) return null;
  const t0 = performance.now();
  const pm = new g.W.PMREMGenerator(g.r);
  const rt = pm.fromEquirectangular(tex as never);
  const px = await g.r.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height) as ArrayBufferView;
  const w = rt.width, h = rt.height;
  pm.dispose(); rt.dispose();
  if (px.byteLength !== w * h * 8) { console.error(`[envAtlas] the atlas read back ${px.byteLength} bytes for ${w} x ${h} half-float RGBA`); return null; }
  const file = await api.envAtlasPut(key, w, h, new Uint8Array(px.buffer, px.byteOffset, px.byteLength), meta);
  console.info(`[envAtlas] ${label}: ${w} x ${h} atlas in ${Math.round(performance.now() - t0)} ms → ${file}`);
  return file;
}

/** P5: the panorama with its bright patches lifted out (liftSuns) — the engine's image-based light when it casts their
 *  shadows with rays — and those patches as lights. Cached like the full atlas (its own key; the lights in the
 *  sidecar). null when it cannot be made; `suns` empty when the panorama has no patch worth lifting. */
async function makeRest(path: string): Promise<{ file: string; suns: EnvSun[] } | null> {
  const api = window.artlux;
  if (!api?.envAtlasGet || !api.envAtlasPut) return null;
  const hit = await api.envAtlasGet(path, `${THREE.REVISION}|rest1|${SUN_RATIO}|${SUN_MIN_SHARE}|${SUNS_MAX}`);
  if (!hit) return null;
  if (hit.file && hit.meta) {
    try { return { file: hit.file, suns: (JSON.parse(hit.meta) as { suns: EnvSun[] }).suns ?? [] }; } catch { /* made again */ }
  }
  const tex = await loadPanorama(path);
  if (!tex) return null;
  try {
    const suns = liftSuns(tex);
    const file = await prefilterStore(hit.key, tex, `${path} (bright part lifted: ${suns.length} light${suns.length === 1 ? '' : 's'})`, JSON.stringify({ suns }));
    return file ? { file, suns } : null;
  } finally { tex.dispose(); }
}

const rests = new Map<string, Promise<{ file: string; suns: EnvSun[] } | null>>();
/** P5: the engine's "rest" atlas of the panorama at `path` and the lights lifted out of it (see makeRest), made once. */
export function envRestAtlas(path: string): Promise<{ file: string; suns: EnvSun[] } | null> {
  let p = rests.get(path);
  if (!p) {
    p = makeRest(path).catch((e) => { console.error('[envAtlas] the lifted atlas failed', path, e); return null; });
    rests.set(path, p);
    void p.then((r) => { if (!r && rests.get(path) === p) rests.delete(path); });
  }
  return p;
}

async function make(path: string): Promise<string | null> {
  const api = window.artlux;
  if (!api?.envAtlasGet || !api.envAtlasPut) return null;
  const hit = await api.envAtlasGet(path, THREE.REVISION);
  if (!hit) return null;
  if (hit.file) return hit.file;
  const g = await renderer();
  const tex = await loadPanorama(path);
  if (!g || !tex) return null;
  const t0 = performance.now();
  const pm = new g.W.PMREMGenerator(g.r);
  const rt = pm.fromEquirectangular(tex as never);
  const px = await g.r.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height) as ArrayBufferView;
  const w = rt.width, h = rt.height;
  pm.dispose(); rt.dispose(); tex.dispose();
  if (px.byteLength !== w * h * 8) { console.error(`[envAtlas] the atlas read back ${px.byteLength} bytes for ${w} x ${h} half-float RGBA`); return null; }
  const file = await api.envAtlasPut(hit.key, w, h, new Uint8Array(px.buffer, px.byteOffset, px.byteLength));
  console.info(`[envAtlas] ${path}: ${w} x ${h} atlas in ${Math.round(performance.now() - t0)} ms → ${file}`);
  return file;
}

/** The engine's prefiltered atlas of the panorama at `path` (a file main stores), made once; null if it cannot be. */
export function envAtlasFile(path: string): Promise<string | null> {
  let p = atlases.get(path);
  if (!p) {
    p = make(path).catch((e) => { console.error('[envAtlas] failed', path, e); return null; });
    atlases.set(path, p);
    void p.then((f) => { if (!f && atlases.get(path) === p) atlases.delete(path); });
  }
  return p;
}
