// THE ENGINE'S PREVIEW OF A FILM, renderer half (engine: engine/artlux-engine/src/preview.rs; main:
// src/main/enginePreview.ts — the protocol and the WHEN are written out there).
//
// While the native engine draws the show, it sends the editor each new frame of every HAP film it draws, shrunk to at
// most 1024 pixels on its longer side, as a GPU texture (the preload's shared-texture relay, as Spout's frames come).
// While those keep coming for a file, the surface player and the timeline layers SHOW them instead of decoding the
// file themselves — the decode this replaces cost ~300 % of a core for a 4K HAP Q scene (the H4K soak), only to draw
// a picture a quarter that size on the Stage.
//
// FRESHNESS is the switch back. Main turns previews off whenever the app draws something they could reach (its own
// LEDs, a projector window it keeps), and the engine can die: either way frames stop, and after FRESH_MS the player
// decodes the file itself again — no message has to arrive for that. A paused film sends nothing new either, so it
// too goes back to the player's own (single, cached) frame.
//
// ⚠ EVERY FRAME IS CLOSED HERE, at once: it is copied into this file's own canvas (a GPU copy at preview size), which
// is what the consumers keep — a canvas, as the decoder gave them — and the engine's slot is free again.
import { ENGINE_PREVIEW_CHANNEL } from '../../../shared/protocol';

/** How long a preview stands for the film after it arrived — a few frames of a 24–60 fps film. */
export const FRESH_MS = 400;

export interface Preview {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  /** The film's frame index the engine drew (what the decoder would have shown at this clock). */
  idx: number;
  /** Bumps with every new frame drawn into `canvas`. */
  gen: number;
  at: number;
}

const byPath = new Map<string, Preview & { ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D }>();
let listening = false;
let shown = 0;

function canvasOf(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function onMessage(e: MessageEvent): void {
  const d = e.data as { kind?: string; channel?: string; meta?: { path?: string; idx?: number; w?: number; h?: number }; frame?: VideoFrame };
  if (d?.kind !== 'artlux:shared-texture' || d.channel !== ENGINE_PREVIEW_CHANNEL || !d.frame) return;
  const frame = d.frame;
  try {
    const path = d.meta?.path;
    const w = d.meta?.w ?? frame.displayWidth, h = d.meta?.h ?? frame.displayHeight;
    if (!path || !(w > 0) || !(h > 0)) return;
    let p = byPath.get(path);
    if (!p || p.canvas.width !== w || p.canvas.height !== h) {
      const canvas = canvasOf(w, h);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
      if (!ctx) return;
      p = { canvas, ctx, idx: -1, gen: p?.gen ?? 0, at: 0 };
      byPath.set(path, p);
    }
    p.ctx.clearRect(0, 0, w, h);
    p.ctx.drawImage(frame, 0, 0, w, h);
    p.idx = d.meta?.idx ?? p.idx;
    p.gen++;
    p.at = performance.now();
    if (++shown === 1) console.log(`[hap] showing the engine's preview of ${path} (${w}×${h}) — not decoding it here`);
  } catch {
    /* a frame we could not draw is a dropped frame — the next one, or the decoder after FRESH_MS, follows */
  } finally {
    try { frame.close(); } catch { /* already closed */ }
  }
}

/** Start receiving (idempotent; a page without the relay simply never gets a frame). */
export function listen(): void {
  if (listening || typeof window === 'undefined') return;
  window.addEventListener('message', onMessage);
  listening = true;
}

/** The engine's current preview of `path`, or null when none came within FRESH_MS (then decode it yourself). */
export function fresh(path: string): Preview | null {
  const p = byPath.get(path);
  return p && performance.now() - p.at < FRESH_MS ? p : null;
}

/** A file no longer played here: its canvas goes. */
export function forget(path: string): void { byPath.delete(path); }
