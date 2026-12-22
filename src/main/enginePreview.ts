// THE EDITOR'S PREVIEW OF THE ENGINE'S FILMS, main half (engine half: engine/artlux-engine/src/preview.rs — the
// protocol is written out there; renderer half: the SDK's createEnginePreviews, in plugins/hap and plugins/mp4).
//
// While the engine draws the show, the editor decoded every HAP / MP4 film a second time only to show it on its Stage:
// ~300 % of a core for a 4K HAP Q scene (the H4K soak). The engine already has each frame on the GPU, so it shrinks it
// (≤ PREVIEW_MAX on its longer side) into a keyed-mutex D3D11 texture per film — the Spout addon's kind; this module
// imports it per frame as an Electron shared texture and relays it to the editor window over the preload's
// shared-texture relay — the Spout plugin's road — and the editor stops decoding that film while they come.
//
// WHEN (`wanted`): only while nothing the APP draws could show a preview — the engine owns the wire (or the output is
// off) AND every projector output. The editor's picture of a film also feeds the app's own LED sampling and the
// projector windows the app keeps; a 1024-pixel preview there would put a soft picture on the show. Anything else —
// the engine refusing a document, an output it could not open, the engine dying — turns previews off, and the editor
// is decoding again within its freshness window (enginePreview.ts FRESH_MS).
//
// SYNC is the texture's KEYED MUTEX (key 0): the engine takes it to write a frame, Chromium to read one — nothing to
// free here. (A first version shared bare D3D12 textures in a ring freed from here: Chromium's GPU process died 1–3
// times a run — preview.rs has the account.)
// HANDLES: the engine duplicated each film's handle into THIS process and closes it itself after `previewForget`
// (Node cannot close a handle); a handle is never imported after its film's `previewGone`.
import { BrowserWindow, sharedTexture } from 'electron';
import { ENGINE_PREVIEW_CHANNEL } from '../../shared/protocol';
import * as logger from './logger';
import { isMainEntryUrl } from './runProfile';

/** The preview's longer side, in pixels — the Stage shows a film at a fraction of a 4K monitor. */
export const PREVIEW_MAX = 1024;
interface Ring { path: string; kind: string; w: number; h: number; handles: Buffer[] }
const rings = new Map<number, Ring>();
let on = false;
let write: (line: string) => void = () => { /* not attached */ };
let warned = false;
let delivered = 0;
// An import this machine refused: previews stay off for this run (the editor decodes) rather than fail every frame.
let broken = false;

export function attach(w: (line: string) => void): void { write = w; sendWatch(); }

// ── WATCHED SURFACES (plans/vp-ux.md §5.1, the VP Camera View) ─────────────────────────────────────────────────────
// A surface the editor cannot draw itself (a Virtual camera: only the engine renders it) previewed through the SAME
// door, kind "surface". It replaces nothing the app draws, so it is NOT gated on the wire's owner (`wanted` above): it
// runs exactly while a Camera View is mounted and names the surface. ≤ WATCH_MAX px, ≤ 20 Hz (the engine throttles).
export const WATCH_MAX = 960;
let watched: string[] = [];
function sendWatch(): void {
  if (!available()) return;
  write(JSON.stringify({ type: 'previewWatch', pid: process.pid, max: WATCH_MAX, surfaces: watched }));
}
/** The surfaces the editor's Camera View shows (kept, and re-sent to a restarted engine by `attach`). */
export function watch(ids: string[]): void {
  const next = [...new Set(ids.filter((x) => typeof x === 'string' && x))].sort();
  if (next.join('|') === watched.join('|')) return;
  watched = next;
  sendWatch();
}

// `ARTLUX_ENGINE_PREVIEW=0`: the editor decodes its films itself, as before (A/B, test:engine-preview, a fallback).
const OFF = process.env.ARTLUX_ENGINE_PREVIEW === '0';
function available(): boolean {
  return !OFF && process.platform === 'win32' && typeof sharedTexture?.importSharedTexture === 'function' && typeof sharedTexture?.sendSharedTexture === 'function';
}

/**
 * The editor window: the main entry, not a projector, docs or splash page — HEADLESS INCLUDED (2026-12-20). A headless
 * run draws no Stage, but its timeline still asks each layer's codec for its frame at display rate, so without a preview
 * the app decoded every film AGAIN, at full size, for nobody: the truck scan as 5760x2880 HAP Q cost ~2.5 cores, and the
 * app's frame loop stalled ~1 s under it — the engine ticks on the app's ticks, so the wire froze with it. A 1024-px
 * preview is a fraction of that, and a show machine runs headless.
 */
function editor(): BrowserWindow | null {
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed() || w.webContents.isDestroyed()) continue;
    if (isMainEntryUrl(w.webContents.getURL())) return w;
  }
  return null;
}

/**
 * Turn previews on or off. `engineUp`: the engine said hello; `app`: why the APP still draws something a preview could
 * reach (null = nothing — the engine owns the wire or the output is off, and every projector output).
 */
export function refresh(engineUp: boolean, app: string | null): void {
  const want = engineUp && app === null && !broken && available() && editor() !== null;
  if (want === on) return;
  on = want;
  write(want ? JSON.stringify({ type: 'previewOn', pid: process.pid, max: PREVIEW_MAX }) : '{"type":"previewOff"}');
  logger.log('info', 'engine', want ? 'preview-on' : 'preview-off', want ? { max: PREVIEW_MAX } : { why: engineUp ? (app ?? 'no editor window') : 'the engine is not up' });
  console.log(want ? `[engine] the editor previews the engine's films (≤ ${PREVIEW_MAX} px) — it stops decoding them` : `[engine] the editor decodes its films itself${app ? ` (${app})` : ''}`);
}

/** The engine went away: its rings with it (their handles in this process leak — only the engine could close them). */
export function reset(): void {
  if (rings.size) logger.log('info', 'engine', 'preview-rings-lost', { rings: rings.size });
  rings.clear();
  on = false;
}

/** An engine message about previews; false when it is not one. */
export function message(m: Record<string, unknown>): boolean {
  switch (m.type) {
    case 'previewSlots': {
      const rid = Number(m.rid);
      const handles = Array.isArray(m.handles) ? (m.handles as unknown[]).map((h) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(String(h))); return b; }) : [];
      rings.set(rid, { path: String(m.path ?? ''), kind: String(m.kind ?? 'hap'), w: Number(m.w), h: Number(m.h), handles });
      return true;
    }
    case 'previewGone': {
      const rid = Number(m.rid);
      rings.delete(rid);
      write(JSON.stringify({ type: 'previewForget', rid }));
      return true;
    }
    case 'preview': {
      deliver(Number(m.rid), Number(m.slot), Number(m.idx));
      return true;
    }
    default: return false;
  }
}

function deliver(rid: number, slot: number, idx: number): void {
  const r = rings.get(rid);
  const handle = r?.handles[slot];
  if (!r || !handle) return;   // a ring already gone: the engine forgets it on our previewForget
  const win = on || r.kind === 'surface' ? editor() : null;
  if (!win) return;
  let imported: Electron.SharedTextureImported | null = null;
  try {
    const frame = win.webContents.mainFrame;
    if (!frame) return;
    void frame.url;   // a disposed frame throws here rather than inside the send (see the Spout plugin's deliver)
    imported = sharedTexture.importSharedTexture({
      textureInfo: { pixelFormat: 'bgra', codedSize: { width: r.w, height: r.h }, visibleRect: { x: 0, y: 0, width: r.w, height: r.h }, handle: { ntHandle: handle } },
    });
    const sent = imported;
    sharedTexture.sendSharedTexture({ frame, importedSharedTexture: sent }, ENGINE_PREVIEW_CHANNEL, { path: r.path, kind: r.kind, idx, w: r.w, h: r.h })
      .then(() => { if (++delivered === 1) console.log(`[engine] preview: first frame delivered — ${r.path} at ${r.w}×${r.h}`); },
        () => { /* a dropped frame — the next one follows */ })
      // Our reference released on settle — never earlier (a send in flight), never forgotten (a leak per frame).
      .finally(() => { try { sent.release(); } catch { /* already gone */ } });
  } catch (e) {
    try { imported?.release(); } catch { /* already gone */ }
    // A frame disposed mid-teardown is not a refusal (the window is closing); anything else turns previews off.
    if (/disposed|destroyed/i.test((e as Error)?.message ?? '')) return;
    if (!warned) { warned = true; console.warn('[engine] preview import failed — the editor decodes its films itself:', (e as Error)?.message ?? e); logger.log('warn', 'engine', 'preview-import-failed', { detail: String((e as Error)?.message ?? e) }); }
    broken = true;
    if (on) { on = false; write('{"type":"previewOff"}'); }
  }
}
