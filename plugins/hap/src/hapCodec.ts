import type { VideoCodecContribution } from '@artlux/sdk/renderer';
import * as hapDecode from './hapDecode';
import * as hapGL from './hapGL';
import * as hapPlayer from './hapPlayer';
import * as enginePreview from './enginePreview';
import { hapFrameAt } from './hapFrame';

// The HAP VideoCodec: wraps the surface player (own clock) + the low-level decode ring / GPU
// BC-decompress for the timeline layer + thumbnail paths. Logic moved verbatim from the former
// host callers (services/hapPlayer for surfaces, timeline's syncHapLayer for layers, thumbnailCache).

// Per-layer GL state (keyed by the layer's GL key) — mirrors the old syncHapLayer `lv.hap` index
// tracking so a frame is re-uploaded to the GPU only when the decoded index actually advances.
// WHAT THE EDITOR'S TIMELINE LAYERS DID WITH A HAP FILM, logged every 5 s when the engine previewed it and the editor
// decoded anyway: a 5.7K HAP Q layer decoded here costs ~2.5 cores (main reads + un-Snappies, the renderer uploads), so a
// preview that keeps missing is the editor's stutter (found 2026-12-20, the truck scan as HAP Q). `missed` counts the
// frames the preview was not within one of, with how far off it was (preview − wanted).
const tally = new Map<string, { preview: number; missed: number; none: number; off: Map<number, number>; at: number }>();
function previewTally(path: string, what: 'preview' | 'missed' | 'none', off: number): void {
  let t = tally.get(path);
  const now = performance.now();
  if (!t) { t = { preview: 0, missed: 0, none: 0, off: new Map(), at: now }; tally.set(path, t); }
  t[what]++;
  if (what === 'missed') t.off.set(off, (t.off.get(off) ?? 0) + 1);
  if (now - t.at < 5000) return;
  if (t.missed > 0 && t.preview + t.missed > 0) {
    const offs = [...t.off].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([o, n]) => `${o > 0 ? '+' : ''}${o}×${n}`).join(' ');
    console.log(`[hap] ${path.split(/[\\/]/).pop()}: the timeline took the engine's preview ${t.preview}×, decoded itself ${t.missed}× (preview off by ${offs}), no preview ${t.none}×`);
  }
  tally.set(path, { preview: 0, missed: 0, none: 0, off: new Map(), at: now });
}

/** How far the engine's preview may be from a layer's frame and still be shown instead of a decode (see layerFrame). */
const PREVIEW_NEAR_S = 0.25;
/** How many calls in a row the preview may be far (a jump it has not caught up with) before this layer decodes itself. */
const PREVIEW_JUMP_FRAMES = 12;
const layerState = new Map<string, { index: number; canvas: hapGL.DecodeCanvas | null; preview?: boolean; far?: number }>();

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
    const idx = Math.max(0, Math.min(hapFrameAt(clipTimeSec, info.fps), info.frameCount - 1));
    let st = layerState.get(layerKey);
    if (!st) { st = { index: -1, canvas: null }; layerState.set(layerKey, st); }
    // The engine's preview of this file (enginePreview.ts), when it is near the frame this layer wants — then nothing is
    // decoded here. Two layers on one file at different times: the one the preview does not match decodes its own.
    // ⚠ "NEAR" IS A QUARTER SECOND, NOT ONE FRAME. The preview rides engine → main → editor and arrives 2–5 frames behind
    // the playhead; at ± 1 the editor rejected it 30–65 % of the time on the truck scan as 5.7K HAP Q and decoded the full
    // frame itself — ~2.5 cores (main read + un-Snappy, renderer upload), the editor at 43 fps, and its ticks (which ARE
    // the engine's) lost with it, so the wire stuttered too; the decode also delayed the previews through main, so it fed
    // itself (2026-12-20). What the editor shows is a picture of the engine's output, so a frame late there is harmless.
    const pv = enginePreview.fresh(path);
    if (pv && Math.abs(pv.idx - idx) <= Math.max(1, Math.round(info.fps * PREVIEW_NEAR_S))) {
      if (!st.preview || st.index !== pv.idx) { st.index = pv.idx; st.preview = true; }
      st.far = 0;
      previewTally(path, 'preview', 0);
      return pv.canvas;
    }
    // A JUMP the preview has not caught up with yet — a loop region's wrap, a seek — is a few frames far, then near
    // again: keep showing the preview through it rather than decode one full frame here (at the truck scan's 0–14.2 s
    // region, 2 full 5.7K decodes at every wrap). Far for longer, it is another layer of this file at another time:
    // decode.
    if (pv && st.preview && (st.far ?? 0) < PREVIEW_JUMP_FRAMES) {
      st.far = (st.far ?? 0) + 1;
      previewTally(path, 'preview', 0);
      return pv.canvas;
    }
    previewTally(path, pv ? 'missed' : 'none', pv ? pv.idx - idx : 0);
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
    const idx = Math.max(0, Math.min(hapFrameAt(timeSec, info.fps), info.frameCount - 1));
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
    const idx = hapFrameAt(timeSec, info.fps);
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
