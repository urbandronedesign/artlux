import type { VideoCodecContribution } from '@artlux/sdk/renderer';
import * as hapDecode from './hapDecode';
import * as hapGL from './hapGL';
import * as hapPlayer from './hapPlayer';
import * as enginePreview from './enginePreview';

// The HAP VideoCodec: wraps the surface player (own clock) + the low-level decode ring / GPU
// BC-decompress for the timeline layer + thumbnail paths. Logic moved verbatim from the former
// host callers (services/hapPlayer for surfaces, timeline's syncHapLayer for layers, thumbnailCache).

// Per-layer GL state (keyed by the layer's GL key) — mirrors the old syncHapLayer `lv.hap` index
// tracking so a frame is re-uploaded to the GPU only when the decoded index actually advances.
const layerState = new Map<string, { index: number; canvas: hapGL.DecodeCanvas | null; preview?: boolean }>();

export const hapCodec: VideoCodecContribution = {
  id: 'hap',
  // SDK v2 (E6d): the engine reads the same file (hapimport.rs) and is told the frame index the app shows — or,
  // ahead of the app (E3k), chooses it from the clip time. Any HAP the app plays, the engine draws.
  nativeSource: (path) => ({ kind: 'hap', path }),
  nativeSourceAhead: (path) => ({ kind: 'hap', path }),
  canDecode: (path) => hapDecode.isHapCandidate(path),           // .mov (the demux is ISO-BMFF)
  probe: async (path) => (await hapDecode.ensureOpen(path)) !== null, // open native + cache info, no playback
  probed: (path) => hapDecode.isHap(path),                        // true / false / undefined (probing)
  aspect: (path) => hapPlayer.getHapAspect(path),

  // Surface playback — the free-running clock lives in hapPlayer. Returns false for a non-HAP .mov
  // (e.g. H.264) so the surface compositor falls back to a plain <video>.
  openSurface: (path) => hapPlayer.open(path),
  surfaceFrame: (path) => hapPlayer.getHapCanvas(path),
  closeSurface: (path) => hapPlayer.close(path),
  surfaceGeneration: (path) => hapPlayer.getHapGeneration(path),
  surfaceClockUs: (path) => hapPlayer.getHapClockUs(path),         // H4K: what the native engine follows

  // Timeline layer — playhead-driven exact frame (verbatim from syncHapLayer). `layerKey` scopes the
  // GPU canvas (one per layer); the decode ring is shared per file path inside hapDecode.
  layerFrame: (layerKey, path, clipTimeSec) => {
    const info = hapDecode.getInfo(path);
    if (!info) return null;
    const idx = Math.max(0, Math.min(Math.round(clipTimeSec * info.fps), info.frameCount - 1));
    let st = layerState.get(layerKey);
    if (!st) { st = { index: -1, canvas: null }; layerState.set(layerKey, st); }
    // The engine's preview of this file (enginePreview.ts), when it is the frame this layer wants (± one: the engine picks
    // a clip's frame from the playhead itself) — then nothing is decoded here. Two layers on one file at different
    // times: the one the preview does not match decodes its own, as before.
    const pv = enginePreview.fresh(path);
    if (pv && Math.abs(pv.idx - idx) <= 1) {
      if (!st.preview || st.index !== pv.idx) { st.index = pv.idx; st.preview = true; }
      return pv.canvas;
    }
    // `layerKey` as the ring CONSUMER: a layer's playhead is not the surface player's clock, and the
    // ring retains the union of its consumers' windows rather than only the last caller's.
    const got = hapDecode.getFrame(path, idx, layerKey);
    if (got && (got.index !== st.index || st.preview)) { st.canvas = hapGL.uploadFrame(layerKey, got.frame); st.index = got.index; st.preview = false; }
    return st.canvas;
  },
  releaseLayer: (layerKey) => { hapGL.release(layerKey); layerState.delete(layerKey); hapDecode.releaseConsumer(layerKey); },
  // The decoded index already tracked above — it advances only on the `got.index !== st.index` branch
  // that actually re-uploads, which is precisely "the canvas has new pixels".
  layerGeneration: (layerKey) => { const st = layerState.get(layerKey); return st && st.index >= 0 ? st.index : undefined; },

  setPlaying: (p) => hapPlayer.setPlaying(p),
  preWarm: (path) => { void hapDecode.ensureOpen(path); },
  // Cold start: fill the decode-ahead ring before the host lets the show run, so playback does not
  // open on an empty buffer (see hapDecode.preRoll and the SDK's contract).
  // The gate asks on behalf of a LAYER, so the claim (and the frames counted) must be that layer's —
  // the surface player is elsewhere in the same file. Falls back to the surface consumer when the host
  // does not name a layer, which is what a surface-only pre-roll wants.
  preRoll: (path, atSec, aheadSec, layerKey) => hapDecode.preRoll(path, atSec, aheadSec, layerKey),
  // What this file's decode ring is holding, for the host's residency budget. Raw BC blocks:
  // ~1 MB per 1080p DXT1 frame, ~4 MB per 4K DXT5 — a few of these outweigh a whole pool of <video>s.
  residentBytes: (path) => hapDecode.residentBytes(path),

  // One-shot decode (bypasses the playback prefetch ring) onto a single dedicated GL canvas — used by
  // the thumbnail cache so scrubbing thumbnails never re-centers a live layer's decode-ahead window.
  thumbnail: async (path, timeSec) => {
    const info = hapDecode.getInfo(path) ?? (await hapDecode.ensureOpen(path));
    if (!info) return null;
    const idx = Math.max(0, Math.min(Math.round(timeSec * info.fps), info.frameCount - 1));
    const frame = await hapDecode.decodeFrameRaw(path, idx);
    return frame ? hapGL.uploadFrame('hap-thumb', frame) : null;
  },

  // ── NON-REALTIME: the exact frame, or nothing ──────────────────────────────────────────────────
  // HAP is random-access per frame (every frame is a keyframe of compressed GPU blocks), so "exact"
  // costs a native read and no seek-and-decode-forward. This is the one codec where the exact path is
  // as cheap as the approximate one.
  //
  // ⚠ IT DOES NOT CLAMP, and that is the whole difference from thumbnail() three lines up. That one
  // pins the index into range because a filmstrip wants *a* picture; a render asking past the end of
  // a clip must be told so, not handed the last frame over and over — which would look exactly like
  // a freeze the operator would blame on the encoder.
  //
  // `decodeFrameRaw` bypasses the playback ring, so an offline render never re-centres the decode
  // window of a surface or layer that is still live. The GL canvas is keyed by `layerKey`, so the
  // caller releases it through the ordinary releaseLayer().
  frameExact: async (layerKey, path, timeSec) => {
    const info = hapDecode.getInfo(path) ?? (await hapDecode.ensureOpen(path));
    if (!info || !(info.fps > 0)) return null;
    const idx = Math.round(timeSec * info.fps);
    if (idx < 0 || idx >= info.frameCount) return null; // exact or nothing
    const frame = await hapDecode.decodeFrameRaw(path, idx);
    return frame ? hapGL.uploadFrame(layerKey, frame) : null;
  },

  // Straight off the probed header — HapInfo already carries every field, so this is a re-shape, not
  // a measurement. Null until probed, which the host treats as "ask again once it is open".
  sourceInfo: (path) => {
    const info = hapDecode.getInfo(path);
    if (!info || !(info.fps > 0)) return null;
    return { width: info.width, height: info.height, fps: info.fps, durationSec: info.frameCount / info.fps };
  },
};
