// Virtual production — main-process half.
//
// WHY THIS PLUGIN IS CROSS-PROCESS (and not renderer-only like augmenta): the FreeD sockets are bound by the native
// engine (plans/virtual-production.md §3, Rule 1 — the pose never crosses IPC on the show path), and the engine is
// main's child. The renderer cannot talk to it except through main, and the host's main plugin context is where
// main lends the engine's VP door (`ctx.vp`, packages/sdk/src/main.ts). So this half is a thin RELAY, nothing more:
//   renderer → `plugin:vp:configure` (the whole tracked-camera set) → engineHost.noteVp → the engine's `vp` message;
//   engine's `vpPose` line (≤30 Hz, throttled again in engineHost) → `plugin:vp:pose` → the renderer's UI store;
//   `plugin:vp:status` — can tracking run here, and if not, why (engine off on this platform, off in Preferences…).
// It parses no packet and holds no socket: a FreeD decode outside the engine is a verify:invariants failure.
// UX6: TAKES land here too (plan §3's "takes, file export"): main picks the file (inside the project, so it travels with
// it), the engine records into it, and at stop main writes the CSV and the OpenTrackIO file for post beside it
// (vpTakeFile.ts, vpOpenTrackIO.ts).

import { app, dialog, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';
import { takeCsv, takeFileName } from './vpTakeFile';
import { takeOpenTrackIO } from './vpOpenTrackIO';

/** Write a take's CSV and OpenTrackIO files beside it (from the take file — they can always be made again). Each that
 *  fails is reported and the others still written: the `.vptake.jsonl` IS the take. */
function writeExports(abs: string, projectPath: unknown): { csv: string | null; otio: string | null; tcIn?: string | null; tcOut?: string | null; why: string } {
  let text: string;
  try { text = readFileSync(abs, 'utf-8'); } catch (e) { return { csv: null, otio: null, why: `the take file could not be read: ${(e as Error).message}` }; }
  const base = abs.replace(/\.vptake\.jsonl$/, '');
  const whys: string[] = [];
  let csv: string | null = null, otio: string | null = null, tcIn: string | null | undefined, tcOut: string | null | undefined;
  try {
    const out = takeCsv(text);
    writeFileSync(`${base}.csv`, out.csv, 'utf-8');
    csv = stored(projectPath, `${base}.csv`);
    tcIn = out.summary.tcIn; tcOut = out.summary.tcOut;
  } catch (e) { whys.push(`the CSV could not be written: ${(e as Error).message}`); }
  try {
    const out = takeOpenTrackIO(text, { uuid: randomUUID });
    writeFileSync(`${base}.opentrackio.jsonl`, out.text, 'utf-8');
    otio = stored(projectPath, `${base}.opentrackio.jsonl`);
  } catch (e) { whys.push(`the OpenTrackIO file could not be written: ${(e as Error).message}`); }
  return { csv, otio, tcIn, tcOut, why: whys.join('; ') };
}

/** Where a take goes: `<project folder>/assets/takes/` (it travels with a portable project), else userData/vp-takes. */
function takeDir(projectPath: unknown): string {
  return typeof projectPath === 'string' && projectPath ? join(dirname(projectPath), 'assets', 'takes') : join(app.getPath('userData'), 'vp-takes');
}
/** The path the project stores: relative to the project's folder when inside it (portable), else absolute. */
function stored(projectPath: unknown, abs: string): string {
  if (typeof projectPath !== 'string' || !projectPath) return abs;
  const r = relative(dirname(projectPath), abs);
  return r && !r.startsWith('..') && !isAbsolute(r) ? r.split('\\').join('/') : abs;
}
function absOf(projectPath: unknown, file: string): string {
  return isAbsolute(file) || typeof projectPath !== 'string' || !projectPath ? file : resolve(dirname(projectPath), file);
}
let takeOpen: { abs: string; projectPath: unknown } | null = null;

let poseUnsub: (() => void) | null = null;

export const plugin: MainPlugin = {
  manifest: { id: 'virtual-production', name: 'Virtual Production', version: '0.0.0' },

  activate(ctx: MainPluginContext): void {
    const vp = ctx.vp;
    ctx.ipc.handle('vp:status', () => vp?.status() ?? { on: false, state: 'off', why: 'this build has no engine link' });
    ctx.ipc.on('vp:configure', (json) => { if (typeof json === 'string') vp?.configure(json); });
    // VP4 §5.3: the LTC input (the engine opens the sound card) and the list of inputs to pick it from.
    ctx.ipc.on('vp:ltc', (json) => { if (typeof json === 'string') vp?.configureLtc?.(json); });
    ctx.ipc.handle('vp:ltcDevices', () => vp?.ltcDevices?.() ?? []);
    // VP-K K1: the camera inputs for a Camera feed surface (DeckLinks, ffmpeg for camera files).
    // VP-K K1: pick a recorded plate (the K0 footage) for a Camera feed surface.
    ctx.ipc.handle('vp:pickPlate', async () => {
      const r = await dialog.showOpenDialog({ title: 'Choose a recorded plate', properties: ['openFile'],
        filters: [{ name: 'Camera files', extensions: ['mov', 'mxf', 'mp4', 'v210plate'] }, { name: 'All files', extensions: ['*'] }] });
      return r.canceled ? null : r.filePaths[0] ?? null;
    });
    ctx.ipc.handle('vp:plateDevices', () => vp?.plateDevices?.() ?? { decklink: [], ffmpeg: false, decklinkWhy: 'this build has no engine link' });
    // VP4 §5.4: measure a camera's tracking delay (resolves after the measuring window with the engine's answer).
    ctx.ipc.handle('vp:measureDelay', (req) => vp?.measureDelay?.(req as { camera: string; surface: string; seconds?: number }) ?? { ok: false, why: 'this build has no engine link' });
    ctx.ipc.on('vp:cancelDelay', (cam) => { if (typeof cam === 'string') vp?.cancelDelay?.(cam); });
    // VP-UX §5.1: the Camera View's surfaces — the engine previews exactly these (≤ 960 px, ≤ 20 Hz), [] = none.
    ctx.ipc.on('vp:watchPictures', (ids) => vp?.watchPictures?.(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []));
    // UX6 — RECORD TAKE. Start: a fresh file under the project (never overwriting: name, name_2, …) and the engine opens it.
    ctx.ipc.handle('vp:takeStart', async (req) => {
      const r = (req ?? {}) as { projectPath?: unknown; name?: unknown; cams?: unknown; meta?: unknown; record?: unknown };
      if (!vp?.take) return { ok: false, why: 'this build cannot record takes' };
      const dir = takeDir(r.projectPath);
      const base = takeFileName(String(r.name ?? 'take'));
      let abs = join(dir, `${base}.vptake.jsonl`);
      for (let i = 2; existsSync(abs); i++) abs = join(dir, `${base}_${i}.vptake.jsonl`);
      // K7-2: `record.surface` = a green-screen Stage's key — the engine records its plate + matte beside the take file.
      const rec = r.record && typeof (r.record as { surface?: unknown }).surface === 'string' ? { surface: (r.record as { surface: string }).surface } : undefined;
      const a = await vp.take({ op: 'start', path: abs, cams: Array.isArray(r.cams) ? r.cams.filter((x): x is string => typeof x === 'string') : [], meta: r.meta ?? null, ...(rec ? { record: rec } : {}) });
      if (!a.ok) return a;
      takeOpen = { abs, projectPath: r.projectPath };
      return { ok: true, file: stored(r.projectPath, abs) };
    });
    // Stop: the engine flushes and closes; then the CSV + OpenTrackIO are written beside it (a failure there keeps the take —
    // the JSONL IS the take; the exports are made from it, and can be made again: vp:takeExport).
    ctx.ipc.handle('vp:takeStop', async () => {
      if (!vp?.take) return { ok: false, why: 'this build cannot record takes' };
      const a = await vp.take({ op: 'stop' });
      const open = takeOpen; takeOpen = null;
      if (!a.ok || !open) return a;
      const x = writeExports(open.abs, open.projectPath);
      if (x.tcIn !== undefined) Object.assign(a, { tcIn: x.tcIn, tcOut: x.tcOut });
      // K7-2: the plate + matte the engine recorded — their paths stored relative, like the take file's.
      const pm = (a as { plate?: { plate?: string; matte?: string; frames?: string; count?: number; dropped?: number; why?: string } }).plate;
      const media = pm ? (pm.why ? { why: pm.why, ...(pm.dropped ? { dropped: pm.dropped } : {}) }
        : { plate: pm.plate && stored(open.projectPath, pm.plate), matte: pm.matte && stored(open.projectPath, pm.matte), index: pm.frames && stored(open.projectPath, pm.frames), frames: pm.count ?? 0, dropped: pm.dropped ?? 0 }) : undefined;
      return { ...a, plate: undefined, ...(media ? { media } : {}), file: stored(open.projectPath, open.abs), csv: x.csv, otio: x.otio, csvWhy: x.why || undefined };
    });
    // Write a take's CSV + OpenTrackIO again from its take file (a take recorded before the OpenTrackIO export, or a
    // file deleted by hand). Never while that take is still recording.
    ctx.ipc.handle('vp:takeExport', (req) => {
      const r = (req ?? {}) as { projectPath?: unknown; file?: unknown };
      if (typeof r.file !== 'string') return { ok: false, why: 'no take file' };
      const abs = absOf(r.projectPath, r.file);
      if (takeOpen?.abs === abs) return { ok: false, why: 'this take is still recording' };
      if (!existsSync(abs)) return { ok: false, why: `the take file is not there: ${r.file}` };
      const x = writeExports(abs, r.projectPath);
      return x.csv || x.otio ? { ok: true, csv: x.csv, otio: x.otio, why: x.why || undefined } : { ok: false, why: x.why };
    });
    // VP-K K4: an AI person mask for a Key (vpAssist.ts) → the engine, as is.
    ctx.ipc.on('vp:keyMask', (json) => { if (typeof json === 'string') vp?.keyMask?.(json); });
    ctx.ipc.on('vp:takeReveal', (req) => {
      const r = (req ?? {}) as { projectPath?: unknown; file?: unknown };
      if (typeof r.file !== 'string') return;
      const abs = absOf(r.projectPath, r.file);
      if (existsSync(abs)) shell.showItemInFolder(abs); else void shell.openPath(dirname(abs));
    });
    ctx.ipc.handle('vp:takeExists', (req) => {
      const r = (req ?? {}) as { projectPath?: unknown; file?: unknown };
      return typeof r.file === 'string' && existsSync(absOf(r.projectPath, r.file));
    });
    // The pose copy is UI-only; when no window is open `send` simply goes nowhere.
    poseUnsub = vp?.onPose((msg) => ctx.ipc.send('vp:pose', msg)) ?? null;
  },

  deactivate(): void { poseUnsub?.(); poseUnsub = null; },

  status: () => ({ state: 'ok', detail: 'tracked cameras → native engine (FreeD)' }),
};
