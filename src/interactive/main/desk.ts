// What only Electron knows of this PC for the outputs: the monitors in real pixels, and where the engine is.
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { app, screen } from 'electron';
import type { BrowserWindow } from 'electron';
import { startRoomEngine } from '@artlux/ix-engine';
import type { Child, EngineEvent, Rect } from '@artlux/ix-engine';
import type { Monitor, OutputsOptions } from './outputs.ts';

/** Electron counts in points, the engine in pixels: with a scale of 150 % they are not the same, and each monitor has its own scale. */
const real = (r: Rect, scale: number): Rect => (process.platform === 'win32' ? screen.dipToScreenRect(null, r) : { x: Math.round(r.x * scale), y: Math.round(r.y * scale), width: Math.round(r.width * scale), height: Math.round(r.height * scale) });
export const deskOf = (w: BrowserWindow | null) => (w && !w.isDestroyed() ? screen.getDisplayMatching(w.getNormalBounds()).id : null);
export function monitors(w: BrowserWindow | null): Monitor[] {
  const main = screen.getPrimaryDisplay().id, here = deskOf(w);
  return screen.getAllDisplays().map((d, i) => ({ id: String(d.id), name: d.label || `Monitor ${i + 1}`, bounds: real(d.bounds, d.scaleFactor), work: real(d.workArea, d.scaleFactor), main: d.id === main, app: d.id === here }));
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
/** `hidden`: a test. It never gets the real engine, which would open windows on the screen of whoever works there: only a script that plays one. */
export function engineFor(hidden: boolean, file: string): OutputsOptions['engine'] {
  /** Written down for `endOld`, each time another one runs. */
  const noted = (exe: string, on: (e: EngineEvent) => unknown) => { let last: number | null = null; return (e: EngineEvent) => { if (e.kind === 'state' && e.pid !== null && e.pid !== last) { last = e.pid; try { writeFileSync(file, JSON.stringify({ app: process.pid, pid: last, exe })); } catch (x) { console.error('[engine]', x); } } return on(e); }; };
  if (!hidden) return o => { const path = engineFile(); return startRoomEngine({ ...o, path, on: noted(path, o.on) }); };
  // A packaged app cannot be a plain Node (its fuse is off): the test brings one.
  const script = process.env.ARTLUX_IX_ENGINE, node = process.env.ARTLUX_IX_NODE ?? process.execPath;
  return script ? o => startRoomEngine({ ...o, on: noted(node, o.on), path: script, spawn: (path, args): Child => spawn(node, [path, ...args], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }) }) : null;
}
