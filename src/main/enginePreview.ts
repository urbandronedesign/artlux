// THE EDITOR'S PREVIEW OF THE ENGINE'S FILMS, main half (engine half: engine/artlux-engine/src/preview.rs — the
// protocol is written out there; renderer half: plugins/hap/src/enginePreview.ts).
//
// While the engine draws the show, the editor decoded every HAP film a second time only to show it on its Stage: ~300 %
// of a core for a 4K HAP Q scene (the H4K soak), against a few percent for the engine's own decode. The engine already
// has each frame on the GPU, so it shrinks it (≤ PREVIEW_MAX on its longer side) into a small ring of shareable
// textures; this module imports each frame as an Electron shared texture and relays it to the editor window over the
// preload's shared-texture relay — the Spout plugin's road — and the editor stops decoding that film while they come.
//
// WHEN (`wanted`): only while nothing the APP draws could show a preview — the engine owns the wire (or the output is
// off) AND every projector output. The editor's picture of a film also feeds the app's own LED sampling and the
// projector windows the app keeps; a 1024-pixel preview there would put a soft picture on the show. Anything else —
// the engine refusing a document, an output it could not open, the engine dying — turns previews off, and the editor
// is decoding again within its freshness window (enginePreview.ts FRESH_MS).
//
// SLOTS: the engine draws into a slot only while it is free, and a slot is freed here only once the editor has
// REPLACED the frame it showed from it (the next frame of that ring was delivered) — never while it is on screen.
// HANDLES: the engine duplicated each slot's handle into THIS process and closes them itself after `previewForget`
// (Node cannot close a handle); a handle is never imported after its ring's `previewGone`.
import { BrowserWindow, sharedTexture } from 'electron';
import { ENGINE_PREVIEW_CHANNEL } from '../../shared/protocol';
import * as logger from './logger';

/** The preview's longer side, in pixels — the Stage shows a film at a fraction of a 4K monitor. */
export const PREVIEW_MAX = 1024;

interface Ring { path: string; w: number; h: number; handles: Buffer[]; shown: number | null }
const rings = new Map<number, Ring>();
let on = false;
let write: (line: string) => void = () => { /* not attached */ };
let warned = false;
let delivered = 0;
// An import this machine refused: previews stay off for this run (the editor decodes) rather than fail every frame.
let broken = false;

export function attach(w: (line: string) => void): void { write = w; }

// `ARTLUX_ENGINE_PREVIEW=0`: the editor decodes its films itself, as before (A/B, test:engine-preview, a fallback).
const OFF = process.env.ARTLUX_ENGINE_PREVIEW === '0';
function available(): boolean {
  return !OFF && process.platform === 'win32' && typeof sharedTexture?.importSharedTexture === 'function' && typeof sharedTexture?.sendSharedTexture === 'function';
}

/** The editor window (the main entry, not a projector, docs or splash page; not headless — it draws no Stage). */
function editor(): BrowserWindow | null {
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed() || w.webContents.isDestroyed()) continue;
    const u = w.webContents.getURL();
    if (/index\.html/.test(u) && !/headless=1/.test(u)) return w;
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
      rings.set(rid, { path: String(m.path ?? ''), w: Number(m.w), h: Number(m.h), handles, shown: null });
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

function free(rid: number, slot: number): void { write(JSON.stringify({ type: 'previewFree', rid, slot })); }

function deliver(rid: number, slot: number, idx: number): void {
  const r = rings.get(rid);
  const handle = r?.handles[slot];
  if (!r || !handle) return;   // a ring already gone: the engine forgets it on our previewForget
  const win = on ? editor() : null;
  if (!win) { free(rid, slot); return; }
  let imported: Electron.SharedTextureImported | null = null;
  try {
    const frame = win.webContents.mainFrame;
    if (!frame) { free(rid, slot); return; }
    void frame.url;   // a disposed frame throws here rather than inside the send (see the Spout plugin's deliver)
    imported = sharedTexture.importSharedTexture({
      textureInfo: { pixelFormat: 'bgra', codedSize: { width: r.w, height: r.h }, visibleRect: { x: 0, y: 0, width: r.w, height: r.h }, handle: { ntHandle: handle } },
    });
    const sent = imported;
    sharedTexture.sendSharedTexture({ frame, importedSharedTexture: sent }, ENGINE_PREVIEW_CHANNEL, { path: r.path, idx, w: r.w, h: r.h })
      .then(() => {
        // The editor now shows THIS slot: the one it showed before is free to draw into again.
        if (r.shown !== null && r.shown !== slot) free(rid, r.shown);
        r.shown = slot;
        if (++delivered === 1) console.log(`[engine] preview: first frame delivered — ${r.path} at ${r.w}×${r.h}`);
      }, () => free(rid, slot))
      // Our reference released on settle — never earlier (a send in flight), never forgotten (a leak per frame).
      .finally(() => { try { sent.release(); } catch { /* already gone */ } });
  } catch (e) {
    try { imported?.release(); } catch { /* already gone */ }
    free(rid, slot);
    // A frame disposed mid-teardown is not a refusal (the window is closing); anything else turns previews off.
    if (/disposed|destroyed/i.test((e as Error)?.message ?? '')) return;
    if (!warned) { warned = true; console.warn('[engine] preview import failed — the editor decodes its films itself:', (e as Error)?.message ?? e); logger.log('warn', 'engine', 'preview-import-failed', { detail: String((e as Error)?.message ?? e) }); }
    broken = true;
    if (on) { on = false; write('{"type":"previewOff"}'); }
  }
}
