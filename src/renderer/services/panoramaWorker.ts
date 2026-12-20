// THE PANORAMA'S DECODE, OFF THE PAGE (envAtlas.ts loadPanorama). An 8K .hdr is ~2 s of RGBE → half-float JS and a
// 2 × 2 box down to MAX_W: on the editor's own thread that froze every frame — and with them the engine's ticks, which
// come from the editor's frame loop — so switching a Virtual cam to Full dropped the output for seconds
// (2026-12-20, vp-truck: two 1.95 s gaps in requestAnimationFrame AND in a 20 ms timer, the CPU profile all
// RGBEByteToRGBHalf / toHalfFloat / shrink). Here it runs on a worker thread; the page gets the finished pixels.
//
// Bundled inline (`?worker&inline`, a blob URL — as splatDraw's sort): a file:// module worker is not something the
// packaged app should depend on.
import { DataUtils } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

/** The widest panorama returned (wider ones are box-filtered down) — envAtlas.ts MAX_W, sent with each job. */
type Job = { id: number; bytes: Uint8Array; exr: boolean; maxW: number };
type Pixels = Uint16Array | Float32Array;
export type Decoded = { id: number; ok: true; width: number; height: number; data: Pixels; type: number; format?: number; colorSpace?: string }
  | { id: number; ok: false; error: string };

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

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, bytes, exr, maxW } = e.data;
  try {
    const loader = exr ? new EXRLoader() : new HDRLoader();
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const t = loader.parse(buf) as { width: number; height: number; data: Pixels; type: number; format?: number; colorSpace?: string };
    const s = shrink(t.width, t.height, t.data, maxW);
    const msg: Decoded = { id, ok: true, width: s.w, height: s.h, data: s.data, type: t.type, format: t.format, colorSpace: t.colorSpace };
    (self as unknown as Worker).postMessage(msg, [s.data.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String((err as Error)?.message ?? err) } satisfies Decoded);
  }
};
