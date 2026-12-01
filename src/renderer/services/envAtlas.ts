import * as THREE from 'three';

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

/** Halve a half-float or float RGBA equirect until it is no wider than MAX_W (2 × 2 box). */
function shrink(tex: THREE.DataTexture): void {
  let { width: w, height: h, data } = tex.image as { width: number; height: number; data: Uint16Array | Float32Array };
  if (w <= MAX_W) return;
  const half = data instanceof Uint16Array;
  const get = (i: number) => (half ? THREE.DataUtils.fromHalfFloat((data as Uint16Array)[i]) : (data as Float32Array)[i]);
  while (w > MAX_W) {
    const nw = w >> 1, nh = Math.max(1, h >> 1);
    const out = half ? new Uint16Array(nw * nh * 4) : new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
      const a = ((2 * y) * w + 2 * x) * 4 + c, b = a + 4, r = Math.min(2 * y + 1, h - 1) * w * 4 + 2 * x * 4 + c;
      const v = (get(a) + get(b) + get(r) + get(r + 4)) / 4;
      out[(y * nw + x) * 4 + c] = half ? THREE.DataUtils.toHalfFloat(v) : v;
    }
    data = out; w = nw; h = nh;
  }
  tex.image = { width: w, height: h, data } as never;
  tex.needsUpdate = true;
}

/** The panorama at `path` as an equirectangular texture (see above), or null when it cannot be read. */
export async function loadPanorama(path: string): Promise<THREE.DataTexture | null> {
  const bytes = await bytesOf(path);
  if (!bytes) return null;
  const exr = /\.exr$/i.test(path);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
  try {
    const loader = exr
      ? new (await import('three/examples/jsm/loaders/EXRLoader.js')).EXRLoader()
      : new (await import('three/examples/jsm/loaders/HDRLoader.js')).HDRLoader();
    const tex = await loader.loadAsync(url) as THREE.DataTexture;
    shrink(tex);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return tex;
  } catch (e) {
    console.error('[envAtlas] the panorama did not load', path, e);
    return null;
  } finally { URL.revokeObjectURL(url); }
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
