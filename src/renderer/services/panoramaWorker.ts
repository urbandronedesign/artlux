// THE PANORAMA'S DECODE, OFF THE PAGE (envAtlas.ts loadPanorama). An 8K .hdr is ~2 s of RGBE → half-float JS and a
// 2 × 2 box down to MAX_W: on the editor's own thread that froze every frame — and with them the engine's ticks, which
// come from the editor's frame loop — so switching a Virtual cam to Full dropped the output for seconds
// (2026-12-20, vp-truck: two 1.95 s gaps in requestAnimationFrame AND in a 20 ms timer, the CPU profile all
// RGBEByteToRGBHalf / toHalfFloat / shrink). Here it runs on a worker thread; the page gets the finished pixels.
//
// What was left on the page after that (2026-12-20 trace, the 130 ms gaps): the FILE's bytes arriving there (a 100 MB
// .hdr through IPC — 113 ms of the page thread deserialising it) and liftSuns (~70 ms). So the worker FETCHES the file
// itself (`url`: artlux-media://, main's streaming scheme — the bytes never touch the page; `bytes` only when the
// scheme refuses it), and lifts the suns too (`lift`, panoramaLift.ts).
//
// Bundled inline (`?worker&inline`, a blob URL — as splatDraw's sort): a file:// module worker is not something the
// packaged app should depend on.
import { DataUtils } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { liftSunsPixels, type EnvSun } from './panoramaLift';

type Pixels = Uint16Array | Float32Array;
/** Decode a panorama — read from `url` (or the `bytes` given) — no wider than `maxW`. */
type DecodeJob = { kind: 'decode'; id: number; url?: string; bytes?: Uint8Array; exr: boolean; maxW: number };
/** Lift the bright part out of these pixels (transferred; given back lifted). */
type LiftJob = { kind: 'lift'; id: number; width: number; height: number; data: Pixels; flipY: boolean };
export type Job = DecodeJob | LiftJob;
export type Decoded = { id: number; ok: true; width: number; height: number; data: Pixels; type: number; format?: number; colorSpace?: string; suns?: EnvSun[] }
  | { id: number; ok: false; error: string; fetchFailed?: boolean };

/** Halve a half-float or float RGBA equirect until it is no wider than `maxW` (2 × 2 box) — what the page did. */
function shrink(w: number, h: number, data: Pixels, maxW: number): { w: number; h: number; data: Pixels } {
  const half = data instanceof Uint16Array;
  while (w > maxW) {
    const src = data;
    const get = (i: number) => (half ? DataUtils.fromHalfFloat((src as Uint16Array)[i]) : (src as Float32Array)[i]);
    const nw = w >> 1, nh = Math.max(1, h >> 1);
    const out = half ? new Uint16Array(nw * nh * 4) : new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
      const a = ((2 * y) * w + 2 * x) * 4 + c, b = a + 4, r = Math.min(2 * y + 1, h - 1) * w * 4 + 2 * x * 4 + c;
      const v = (get(a) + get(b) + get(r) + get(r + 4)) / 4;
      out[(y * nw + x) * 4 + c] = half ? DataUtils.toHalfFloat(v) : v;
    }
    data = out; w = nw; h = nh;
  }
  return { w, h, data };
}

const post = (msg: Decoded, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

async function decode(job: DecodeJob): Promise<void> {
  const { id, url, bytes, exr, maxW } = job;
  let buf: ArrayBuffer;
  if (url) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      buf = await r.arrayBuffer();
    } catch (err) {
      // The page falls back to reading the file through IPC (a path the scheme does not serve, a scheme refused).
      post({ id, ok: false, error: String((err as Error)?.message ?? err), fetchFailed: true });
      return;
    }
  } else if (bytes) {
    buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  } else { post({ id, ok: false, error: 'no file to decode' }); return; }
  const loader = exr ? new EXRLoader() : new HDRLoader();
  const t = loader.parse(buf) as { width: number; height: number; data: Pixels; type: number; format?: number; colorSpace?: string };
  const s = shrink(t.width, t.height, t.data, maxW);
  post({ id, ok: true, width: s.w, height: s.h, data: s.data, type: t.type, format: t.format, colorSpace: t.colorSpace }, [s.data.buffer]);
}

self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  try {
    if (job.kind === 'lift') {
      const suns = liftSunsPixels({ width: job.width, height: job.height, data: job.data, flipY: job.flipY });
      post({ id: job.id, ok: true, width: job.width, height: job.height, data: job.data, type: 0, suns }, [job.data.buffer]);
      return;
    }
    decode(job).catch((err) => post({ id: job.id, ok: false, error: String((err as Error)?.message ?? err) }));
  } catch (err) {
    post({ id: job.id, ok: false, error: String((err as Error)?.message ?? err) });
  }
};
