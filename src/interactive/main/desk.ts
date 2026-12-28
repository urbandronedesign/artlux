// What only Electron knows of this PC for the outputs: the monitors in real pixels, and where the engine is.
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { app, screen } from 'electron';
import type { BrowserWindow } from 'electron';
import { startRoomEngine } from '@artlux/ix-engine';
import type { Child, EngineEvent, Rect } from '@artlux/ix-engine';
import type { BrowserOutput } from './browser-output.ts';
import { WIN } from './os.ts';
import type { Monitor, OutputsOptions } from './outputs.ts';

/** Electron counts in points, the native engine in pixels: with a scale of 150 % they are not the same, and each monitor has its own scale. A Mac and Linux know only points for a place, and there the browser output takes them as they are. */
const real = (r: Rect): Rect => (WIN ? screen.dipToScreenRect(null, r) : { x: r.x, y: r.y, width: r.width, height: r.height });
export const deskOf = (w: BrowserWindow | null) => (w && !w.isDestroyed() ? screen.getDisplayMatching(w.getNormalBounds()).id : null);
export function monitors(w: BrowserWindow | null): Monitor[] {
  const main = screen.getPrimaryDisplay().id, here = deskOf(w);
  return screen.getAllDisplays().map((d, i) => ({ id: String(d.id), name: d.label || `Monitor ${i + 1}`, bounds: real(d.bounds), work: real(d.workArea), main: d.id === main, app: d.id === here }));
}

function engineFile(): string {
  const exe = process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine', built = join('engine/target/release', exe);
  if (app.isPackaged) return join(process.resourcesPath, 'engine', exe);
  // Working on the app, the engine is often built only in the checkout of Show, beside this one.
  const root = join(__dirname, '../../..'), all = [process.env.ARTLUX_ENGINE, join(root, built), join(root, '../artlux-dev', built)].filter((p): p is string => !!p);
  return all.find(p => existsSync(p)) ?? all.at(-1)!;
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/**
 * The app was killed, and its engine should have ended with it. Now and then it lives on for some seconds, and two of them would send to the same lamps.
 * Only a process that has this number, this program AND was started by the app that wrote it down is ended: the engine of ArtLux Show has the same name.
 */
export async function endOld(file: string): Promise<void> {
  let old: { app?: unknown; pid?: unknown; exe?: unknown };
  try { old = JSON.parse(readFileSync(file, 'utf8')) as typeof old; } catch { return; }
  const { app: by, pid, exe } = old;
  rmSync(file, { force: true });
  if (process.platform !== 'win32' || typeof by !== 'number' || typeof pid !== 'number' || typeof exe !== 'string' || !Number.isInteger(pid) || !alive(pid)) return;
  const is = await new Promise<string>(r => { execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}'; "$($p.ParentProcessId)|$($p.Name)"`], { windowsHide: true, timeout: 8000 }, (_e, out) => r(String(out).trim())); });
  if (is.toLowerCase() !== `${by}|${basename(exe)}`.toLowerCase()) return;
  console.error(`[engine] an old one is still here (${pid}): it is ended`);
  try { process.kill(pid); } catch { /* It went by itself. */ }
  for (let i = 0; i < 40 && alive(pid); i++) await new Promise(r => setTimeout(r, 50));
}
/** What goes to other programs: always drawn by a page of ours. */
export const senderEngine = (page: BrowserOutput): NonNullable<OutputsOptions['send']>['engine'] => o => startRoomEngine({ ...o, path: 'browser', spawn: () => page.spawn(), ...process.env.ARTLUX_IX_SOFTWARE === '1' && { ready: 60_000 } });
/** `hidden`: a test. It never gets the real engine, which would open windows on the screen of whoever works there: only a script that plays one, or the browser output, whose windows are then never shown. `browser`: this one draws the outputs here. It is a part of the app and ends with it, so nothing is written down for `endOld`. */
export function engineFor(hidden: boolean, file: string, browser: BrowserOutput | null): OutputsOptions['engine'] {
  /** Written down for `endOld`, each time another one runs. */
  const noted = (exe: string, on: (e: EngineEvent) => unknown) => { let last: number | null = null; return (e: EngineEvent) => { if (e.kind === 'state' && e.pid !== null && e.pid !== last) { last = e.pid; try { writeFileSync(file, JSON.stringify({ app: process.pid, pid: last, exe })); } catch (x) { console.error('[engine]', x); } } return on(e); }; };
  if (browser && !(hidden && process.env.ARTLUX_IX_ENGINE)) return o => startRoomEngine({ ...o, path: 'browser', spawn: () => browser.spawn(), /* Only a test draws with the processor, and there a Mac needs longer than 10 s for its first shaders. */ ...process.env.ARTLUX_IX_SOFTWARE === '1' && { ready: 60_000 } });
  if (!hidden) return o => { const path = engineFile(); return startRoomEngine({ ...o, path, on: noted(path, o.on) }); };
  // A packaged app cannot be a plain Node (its fuse is off): the test brings one.
  const script = process.env.ARTLUX_IX_ENGINE, node = process.env.ARTLUX_IX_NODE ?? process.execPath;
  return script ? o => startRoomEngine({ ...o, on: noted(node, o.on), path: script, spawn: (path, args): Child => spawn(node, [path, ...args], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }) }) : null;
}
