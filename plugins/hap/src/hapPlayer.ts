import * as hapDecode from './hapDecode';
import * as hapGL from './hapGL';
import * as enginePreview from './enginePreview';
import { hapFrameAt } from './hapFrame';

// Surface-side HAP playback (for VIDEO surfaces whose file is HAP). Each active source loops
// off a shared play clock; every frame we pull the current frame index from the native decoder
// (hapDecode) and paint it onto a canvas that the surface compositor draws like Spout/NDI.
// Timeline LAYER clips use a separate, playhead-driven path in services/timeline.ts.

// `pgen`: the engine preview generation last taken (enginePreview.ts) — -1 when the canvas is the decoder's own.
type Src = { canvas: hapGL.DecodeCanvas | null; index: number; pgen: number };

const active = new Map<string, Src>();
let playing = true;
let clock = 0;          // seconds of playback elapsed (advances only while playing)
let clockOriginMs = 0;  // performance.now() (ms) at clock==0 — monotonic, drift-free
let raf = 0;

function tick(now: number): void {
  raf = requestAnimationFrame(tick);
  // Derive the clock from a fixed origin (not += dt) so it never accumulates rAF jitter/drift —
  // the source-frame cadence then stays uniform against the display refresh.
  if (playing) clock = (now - clockOriginMs) / 1000;
  for (const [path, s] of active) {
    const info = hapDecode.getInfo(path);
    if (!info || info.frameCount <= 0) continue;
    // round (not floor) centres the sampling phase: the average display error drops from a whole
    // source frame to half a frame, which is what removes the visible beat/judder.
    // The native engine draws this film and sends the editor its frame (enginePreview.ts): show THAT, decode nothing.
    // The clock above still runs — it is what the engine follows (getHapClockUs).
    const pv = enginePreview.fresh(path);
    if (pv) {
      if (pv.gen !== s.pgen) { s.canvas = pv.canvas; s.index = pv.idx; s.pgen = pv.gen; }
      continue;
    }
    const idx = ((hapFrameAt(clock, info.fps) % info.frameCount) + info.frameCount) % info.frameCount;
    const got = hapDecode.getFrame(path, idx); // decode-ahead ring hides decode/IPC latency
    if (got && (got.index !== s.index || s.pgen >= 0)) { s.canvas = hapGL.uploadFrame(path, got.frame); s.index = got.index; s.pgen = -1; } // GPU decompress
  }
}

function ensureRaf(): void {
  if (!raf) { clockOriginMs = performance.now() - clock * 1000; raf = requestAnimationFrame(tick); }
}

// Probe + register a path. Resolves true if HAP (decoded here), false if not (caller falls
// back to a normal <video>). Idempotent.
export async function open(path: string): Promise<boolean> {
  const info = await hapDecode.ensureOpen(path);
  if (!info) return false;
  if (!active.has(path)) {
    active.set(path, { canvas: null, index: -1, pgen: -1 });
    ensureRaf();
  }
  return true;
}

export function close(path: string): void {
  active.delete(path);
  enginePreview.forget(path);
  hapGL.release(path);
  hapDecode.release(path);
}

export function setPlaying(p: boolean): void {
  if (p === playing) return;
  playing = p;
  if (p) clockOriginMs = performance.now() - clock * 1000; // re-anchor the monotonic clock on resume
}

export function isHap(path: string): boolean | undefined {
  return hapDecode.isHap(path);
}

export function getHapCanvas(path: string): hapGL.DecodeCanvas | null {
  const s = active.get(path);
  return s && s.index >= 0 ? s.canvas : null;
}

// Decoded frame index currently painted on this source's canvas — changes only when tick() actually
// uploaded a new frame (see the `got.index !== s.index` gate above). The canvas is reused in place,
// so this is the only way a consumer can tell a new frame from a repeated one.
export function getHapGeneration(path: string): number | undefined {
  const s = active.get(path);
  return s && s.index >= 0 ? s.index : undefined;
}

// H4K (native engine): the surface playback CLOCK, µs — tick() shows frame round(clock × fps) of it. The engine follows
// THIS (it reads the file itself), so it is not held to the frames this window managed to decode.
export function getHapClockUs(path: string): number | undefined {
  return active.has(path) ? clock * 1e6 : undefined;
}

export function getHapAspect(path: string): number | null {
  const info = hapDecode.getInfo(path);
  return info && info.width > 0 && info.height > 0 ? info.width / info.height : null;
}
