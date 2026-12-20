// VP-K K4 — THE AI ASSIST'S PERSON MASK, made here, for every Key with **AI assist** on (plans/vp-keyer.md §2 item 4).
//
// K4-2 (owner, 2026-12-05: ONNX Runtime + DirectML): the ENGINE now makes the mask itself (engine assist.rs) wherever its
// runtime and model are present; this module is the FALLBACK — it stands down for every Key the engine covers.
// The first mask source, chosen because it adds NO binary: MediaPipe's landscape selfie segmenter (Apache-2.0, 256 ×
// 144, ~250 KB — staged offline by scripts/fetch-mediapipe-assets.cjs beside the pose models) through
// @mediapipe/tasks-vision, which the app already ships for pose tracking, on the GPU delegate. It reads the ENGINE'S
// PREVIEW of the Key's plate (the Camera View's door: ≤ 960 px, ≤ 20 Hz — VpCameraView `want` / `receiver`), segments
// it, and sends the confidence as 8-bit bytes to the engine (`vp:keyMask` → main → engine `keyMask`), where the keyer
// uses it only where it is SURE, judged over a margin as wide as its lag (keyer.rs MATTE, runtime.rs keyed).
//
// What this path costs is LAG — the preview's age, the segmenter's time, two hops of IPC — so the mask trails a moving
// actor by a few frames; the engine ignores one older than 0.4 s. An in-engine runtime (TensorRT / ONNX) would cut it:
// the owner's decision (plans/vp-keyer.md §7 q4). This module is the measurable baseline.
//
// Lazy and fail-soft, like the pose plugin: nothing loads until a Key asks for it; a machine where the module or the
// model cannot load says so in the Key's status (`assistError`) and keys without it.

import * as vpStore from './vpStore';
import { receiver, want } from './VpCameraView';

interface MpMask { getAsFloat32Array(): Float32Array; width: number; height: number; close(): void }
interface MpSegmenter {
  segmentForVideo(src: HTMLCanvasElement | OffscreenCanvas, ts: number): { confidenceMasks?: MpMask[]; close?(): void };
  close(): void;
}
interface MpModule {
  FilesetResolver: { forVisionTasks(base: string): Promise<unknown> };
  ImageSegmenter: { createFromOptions(fs: unknown, o: unknown): Promise<MpSegmenter> };
}

const HZ = 20;
let seg: MpSegmenter | null = null;
let loading: Promise<MpSegmenter | null> | null = null;
let failed: string | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
const lastGen = new Map<string, number>();
const stats = { masks: 0, inferMs: 0, at: 0 };

/** Why the assist cannot run here (null = fine / not tried). */
export const assistError = (): string | null => failed;
/** The segmenter's mean time per mask (ms), and masks sent. */
export const assistStats = (): { masks: number; inferMs: number } => ({ masks: stats.masks, inferMs: stats.inferMs });

async function load(): Promise<MpSegmenter | null> {
  if (seg) return seg;
  if (failed) return null;
  loading ??= (async () => {
    try {
      const mod = await import('@mediapipe/tasks-vision') as unknown as MpModule;
      const base = new URL('mediapipe/', document.baseURI).href;
      const fileset = await mod.FilesetResolver.forVisionTasks(base + 'wasm');
      seg = await mod.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: `${base}models/selfie_segmenter_landscape.tflite`, delegate: 'GPU' },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
      });
      return seg;
    } catch (e) {
      failed = `the AI segmenter could not load here: ${(e as Error)?.message ?? e}`;
      console.warn('[vp] assist:', failed);
      return null;
    }
  })();
  return loading;
}

function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The Keys asking for the assist: (key surface id, its plate surface id). */
function assisted(): { key: string; plate: string }[] {
  const all = vpStore.surfaceListFull() as { id: string; content?: { type?: string; key?: { assist?: boolean; plate?: string } } }[];
  return all.filter((s) => s.content?.type === 'VP_KEY' && s.content.key?.assist === true && !!s.content.key?.plate).map((s) => ({ key: s.id, plate: s.content!.key!.plate! }));
}

async function step(): Promise<void> {
  // K4-2: a Key the ENGINE makes masks for (ONNX Runtime + DirectML, every plate frame, no IPC) needs nothing from here —
  // this segmenter is the fallback where the engine cannot run its own (no runtime / model, another platform).
  const engine = new Set(vpStore.assistLines().filter((a) => a.source === 'engine' && !a.err).map((a) => a.surface));
  const keys = assisted().filter((k) => !engine.has(k.key));
  const wanted = new Set(keys.map((k) => `assist:${k.key}`));
  // Withdraw the watches of Keys no longer assisted (the engine stops sending their plates' previews).
  for (const k of [...lastGen.keys()]) if (!wanted.has(k)) { want(k, null); lastGen.delete(k); }
  if (!keys.length) return;
  for (const k of keys) want(`assist:${k.key}`, k.plate);
  const s = await load();
  if (!s) return;
  const ipc = vpStore.pluginIpc();
  for (const k of keys) {
    const p = receiver().fresh(k.plate);
    if (!p || lastGen.get(`assist:${k.key}`) === p.gen) continue;   // no new plate picture: nothing new to segment
    lastGen.set(`assist:${k.key}`, p.gen);
    const t0 = performance.now();
    let r: ReturnType<MpSegmenter['segmentForVideo']> | null = null;
    try {
      r = s.segmentForVideo(p.canvas, t0);
      const m = r.confidenceMasks?.[0];
      if (!m) continue;
      const f = m.getAsFloat32Array();
      const bytes = new Uint8Array(f.length);
      for (let i = 0; i < f.length; i++) bytes[i] = Math.max(0, Math.min(255, Math.round(f[i] * 255)));
      ipc?.send('vp:keyMask', JSON.stringify({ surface: k.key, w: m.width, h: m.height, data: toBase64(bytes) }));
      stats.masks++;
      stats.inferMs = stats.inferMs * 0.9 + (performance.now() - t0) * 0.1;
    } catch (e) {
      failed = `the AI segmenter failed: ${(e as Error)?.message ?? e}`;
      console.warn('[vp] assist:', failed);
    } finally {
      try { r?.confidenceMasks?.forEach((x) => x.close()); r?.close?.(); } catch { /* already freed */ }
    }
  }
}

// A test hook (scripts/test-vp-assist-e2e.cjs): the segmenter's cost, never read by the app.
if (typeof window !== 'undefined') (window as unknown as { __vpAssist?: unknown }).__vpAssist = { stats: assistStats, error: assistError };

/** Start the assist loop (main window only; idle — a few checks a second — while no Key asks for it). */
export function startAssist(): () => void {
  let busy = false;
  timer = setInterval(() => { if (busy) return; busy = true; void step().finally(() => { busy = false; }); }, 1000 / HZ);
  return () => {
    if (timer) clearInterval(timer);
    timer = null;
    for (const k of lastGen.keys()) want(k, null);
    lastGen.clear();
    try { seg?.close(); } catch { /* */ }
    seg = null; loading = null;
  };
}
