import * as THREE from 'three';
import PanoramaWorker from './panoramaWorker?worker&inline';
import type { Decoded, Job } from './panoramaWorker';
import { mediaUrl } from '../../../shared/mediaUrl';
import { SUNS_MAX, SUN_RATIO, SUN_MIN_SHARE, type EnvSun } from './panoramaLift';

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
function run(job: Job, transfer: Transferable[] = []): Promise<Decoded> {
  if (!worker) {
    worker = new PanoramaWorker();
    worker.onmessage = (e: MessageEvent<Decoded>) => { const r = jobs.get(e.data.id); jobs.delete(e.data.id); r?.(e.data); };
    // A worker that dies answers nothing: fail what it holds, and make a new one next time.
    worker.onerror = (e) => {
      for (const [id, r] of jobs) r({ id, ok: false, error: e.message || 'the panorama worker failed' });
      jobs.clear(); worker?.terminate(); worker = null;
    };
  }
  return new Promise((resolve) => { jobs.set(job.id, resolve); worker!.postMessage(job, transfer); });
}

/** The panorama's pixels as decoded, by path — the LAST one only (16 MB at 2048 × 1024 half-float), so the engine's two
 *  atlases (envAtlasFile, envRestAtlas) and the editor's Rendered look decode a file once, not once each. */
let lastPano: { path: string; p: Promise<Extract<Decoded, { ok: true }> | null> } | null = null;
function pixels(path: string): Promise<Extract<Decoded, { ok: true }> | null> {
  if (lastPano?.path === path) return lastPano.p;
  const p = (async () => {
    const exr = /\.exr$/i.test(path);
    // The worker READS the file (main's streaming scheme): a 100 MB .hdr through IPC was 113 ms of the page thread.
    let d = await run({ kind: 'decode', id: ++jobId, url: mediaUrl(path), exr, maxW: MAX_W });
    if (!d.ok && (d as { fetchFailed?: boolean }).fetchFailed) {
      // A path the scheme does not serve: through IPC, as before — the worker takes the bytes (transferred; a copy
      // when they are a view of a larger buffer it must not take).
      const bytes = await bytesOf(path);
      if (!bytes) return null;
      const own = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
      d = await run({ kind: 'decode', id: ++jobId, bytes: own, exr, maxW: MAX_W }, [own.buffer]);
    }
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
  return d ? panoramaTexture(path, d, d.data.slice()) : null;
}
function panoramaTexture(path: string, d: Extract<Decoded, { ok: true }>, data: Uint16Array | Float32Array): THREE.DataTexture {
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

export { SUNS_MAX, SUN_RATIO, SUN_MIN_SHARE } from './panoramaLift';
export type { EnvSun } from './panoramaLift';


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
  // The lift runs on the worker too (panoramaLift.ts): ~70 ms of the page thread otherwise.
  const d = await pixels(path);
  if (!d) return null;
  const copy = d.data.slice();
  const lifted = await run({ kind: 'lift', id: ++jobId, width: d.width, height: d.height, data: copy, flipY: !/\.exr$/i.test(path) }, [copy.buffer]);
  if (!lifted.ok) { console.error('[envAtlas] the bright part could not be lifted', path, (lifted as { error: string }).error); return null; }
  const tex = panoramaTexture(path, d, lifted.data);
  try {
    const suns = lifted.suns ?? [];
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
